import { createClient } from "npm:@supabase/supabase-js@2";
import { jsonResponse, optionsResponse } from "../_shared/http.ts";
import { requireUser } from "../_shared/auth.ts";
import { issueOwnerLicenseKey, issuePurchaseLicenseKey, type EssenceLicenseProduct } from "../_shared/license.ts";
import { issueBaseDuelsOwnerLicenseKey, issueBaseDuelsPurchaseLicenseKey } from "../_shared/baseduels-license.ts";

const verificationUrl = "https://mluffosbqvkciwozvlzf.supabase.co/functions/v1/verify-license";
const baseDuelsVerificationUrl = "https://mluffosbqvkciwozvlzf.supabase.co/functions/v1/verify-baseduels-license";
type StoreLicenseProduct = EssenceLicenseProduct | "baseduels";
const licenseName: Record<EssenceLicenseProduct, string> = {
  essencecore: "EssenceCore",
  essenceteams: "EssenceTeams",
  essenceessentials: "Essence Essentials",
  "vortex-anticheat": "Vortex Anti-Cheat",
};
const productsBySku: Record<string, EssenceLicenseProduct[]> = {
  essencecore: ["essencecore"],
  essenceteams: ["essenceteams"],
  "essence-essentials": ["essenceessentials"],
  "essence-suite": ["essencecore", "essenceessentials", "essenceteams"],
  "vortex-anticheat": ["vortex-anticheat"],
};

const fileBySku = {
  essenceteams: [{ name: "EssenceTeams (JAR)", path: "essenceteams.jar", kind: "plugin" }],
  essencecore: [
    { name: "EssenceCore (JAR)", path: "essencecore.jar", kind: "plugin" },
    { name: "EssenceSMP Texture Pack", path: "essencesmp.zip", kind: "texture-pack" },
  ],
  "essence-essentials": [
    { name: "Essence Essentials (JAR)", path: "essence-essentials.jar", kind: "plugin" },
  ],
  "essence-suite": [
    { name: "EssenceCore (JAR)", path: "essencecore.jar", kind: "plugin" },
    { name: "EssenceSMP Texture Pack", path: "essencesmp.zip", kind: "texture-pack" },
    { name: "Essence Essentials (JAR)", path: "essence-essentials.jar", kind: "plugin" },
    { name: "EssenceTeams (JAR)", path: "essenceteams.jar", kind: "plugin" },
  ],
  "vortex-anticheat": [
    { name: "Vortex Anti-Cheat (JAR)", path: "vortex-anticheat.jar", kind: "plugin" },
  ],
  baseduels: [
    { name: "BaseDuels (JAR)", path: "baseduels.jar", kind: "plugin" },
  ],
} as const;

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return optionsResponse(origin);
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, origin);

  const user = await requireUser(request);
  if (!user) return jsonResponse({ error: "Sign in to view your plugin library." }, 401, origin);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const { data: ownerAccess, error: ownerError } = await admin
    .from("store_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (ownerError) return jsonResponse({ error: "Could not load your plugin library." }, 500, origin);

  const isStoreOwner = ownerAccess?.role === "super_admin";
  let entitledSkus: string[];
  let licenseKeys: Array<{ product: StoreLicenseProduct; name: string; key: string; verificationUrl: string }> = [];
  const licenseSecret = Deno.env.get("LICENSE_KEY_SECRET");
  const baseDuelsSecret = Deno.env.get("BASEDUELS_LICENSE_KEY_SECRET");
  if (isStoreOwner) {
    entitledSkus = ["essenceteams", "essencecore", "essence-essentials", "vortex-anticheat", "baseduels"];
    if (licenseSecret) {
      licenseKeys = await Promise.all((Object.keys(licenseName) as EssenceLicenseProduct[]).map(async (product) => ({
        product,
        name: licenseName[product],
        key: await issueOwnerLicenseKey(licenseSecret, user.id, product),
        verificationUrl,
      })));
    }
    if (baseDuelsSecret) {
      licenseKeys.push({
        product: "baseduels",
        name: "BaseDuels",
        key: await issueBaseDuelsOwnerLicenseKey(baseDuelsSecret, user.id),
        verificationUrl: baseDuelsVerificationUrl,
      });
    }
  } else {
    const { data: purchases, error: purchaseError } = await admin
      .from("store_purchases")
      .select("id, user_id, sku")
      .eq("user_id", user.id)
      .eq("active", true)
      .order("id", { ascending: false });
    if (purchaseError) return jsonResponse({ error: "Could not load your plugin library." }, 500, origin);
    entitledSkus = (purchases || []).map((purchase) => purchase.sku);
    if (licenseSecret) {
      const purchaseForProduct = new Map<EssenceLicenseProduct, { id: number; user_id: string }>();
      for (const purchase of purchases || []) {
        for (const product of productsBySku[purchase.sku] || []) {
          if (!purchaseForProduct.has(product)) purchaseForProduct.set(product, purchase);
        }
      }
      licenseKeys = await Promise.all([...purchaseForProduct].map(async ([product, purchase]) => ({
        product,
        name: licenseName[product],
        key: await issuePurchaseLicenseKey(licenseSecret, purchase.id, purchase.user_id, product),
        verificationUrl,
      })));
    }
    const baseDuelsPurchase = (purchases || []).find((purchase) => purchase.sku === "baseduels");
    if (baseDuelsSecret && baseDuelsPurchase) {
      licenseKeys.push({
        product: "baseduels",
        name: "BaseDuels",
        key: await issueBaseDuelsPurchaseLicenseKey(baseDuelsSecret, baseDuelsPurchase.id, baseDuelsPurchase.user_id),
        verificationUrl: baseDuelsVerificationUrl,
      });
    }
  }

  const downloads = [];
  const seenSkus = new Set<string>();
  const seenDownloadPaths = new Set<string>();
  for (const sku of entitledSkus) {
    const productDownloads = fileBySku[sku as keyof typeof fileBySku];
    if (!productDownloads || seenSkus.has(sku)) continue;
    seenSkus.add(sku);
    for (const product of productDownloads) {
      if (seenDownloadPaths.has(product.path)) continue;
      seenDownloadPaths.add(product.path);
      const { data, error: fileError } = await admin.storage
        .from("plugin-downloads")
        .createSignedUrl(product.path, 300, { download: product.path });
      if (!fileError && data?.signedUrl) {
        downloads.push({ name: product.name, url: data.signedUrl, kind: product.kind });
      }
    }
  }

  return jsonResponse({ downloads, licenseKeys, owner: isStoreOwner }, 200, origin);
});
