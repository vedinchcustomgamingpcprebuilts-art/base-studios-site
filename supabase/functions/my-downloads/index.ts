import { createClient } from "npm:@supabase/supabase-js@2";
import { jsonResponse, optionsResponse } from "../_shared/http.ts";
import { requireUser } from "../_shared/auth.ts";

const fileBySku = {
  essencecore: [
    { name: "EssenceCore", path: "essencecore.zip", kind: "plugin" },
    { name: "EssenceSMP Texture Pack", path: "essencesmp.zip", kind: "texture-pack" },
  ],
  "essence-essentials": [
    { name: "Essence Essentials (JAR)", path: "essence-essentials.jar", kind: "plugin" },
    { name: "Essence Essentials (ZIP)", path: "essence-essentials.zip", kind: "plugin" },
  ],
  "essence-suite": [
    { name: "EssenceCore", path: "essencecore.zip", kind: "plugin" },
    { name: "EssenceSMP Texture Pack", path: "essencesmp.zip", kind: "texture-pack" },
    { name: "Essence Essentials (JAR)", path: "essence-essentials.jar", kind: "plugin" },
    { name: "Essence Essentials (ZIP)", path: "essence-essentials.zip", kind: "plugin" },
  ],
  "vortex-anticheat": [
    { name: "Vortex Anti-Cheat", path: "vortex-anticheat.zip", kind: "plugin" },
  ],
  baseduels: [
    { name: "BaseDuels", path: "baseduels.zip", kind: "plugin" },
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
  if (isStoreOwner) {
    entitledSkus = ["essencecore", "essence-essentials", "vortex-anticheat", "baseduels"];
  } else {
    const { data: purchases, error: purchaseError } = await admin
      .from("store_purchases")
      .select("sku")
      .eq("user_id", user.id)
      .eq("active", true);
    if (purchaseError) return jsonResponse({ error: "Could not load your plugin library." }, 500, origin);
    entitledSkus = (purchases || []).map((purchase) => purchase.sku);
  }

  const downloads = [];
  const seenSkus = new Set<string>();
  for (const sku of entitledSkus) {
    const productDownloads = fileBySku[sku as keyof typeof fileBySku];
    if (!productDownloads || seenSkus.has(sku)) continue;
    seenSkus.add(sku);
    for (const product of productDownloads) {
      const { data, error: fileError } = await admin.storage
        .from("plugin-downloads")
        .createSignedUrl(product.path, 300, { download: product.path });
      if (!fileError && data?.signedUrl) {
        downloads.push({ name: product.name, url: data.signedUrl, kind: product.kind });
      }
    }
  }

  return jsonResponse({ downloads, owner: isStoreOwner }, 200, origin);
});
