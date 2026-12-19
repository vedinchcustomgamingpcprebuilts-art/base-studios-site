import { createClient } from "npm:@supabase/supabase-js@2";
import { jsonResponse, optionsResponse } from "../_shared/http.ts";
import { requireUser } from "../_shared/auth.ts";

const fileBySku = {
  essencecore: { name: "EssenceCore", path: "essencecore.zip" },
  "vortex-anticheat": { name: "Vortex Anti-Cheat", path: "vortex-anticheat.zip" },
  baseduels: { name: "BaseDuels", path: "baseduels.zip" },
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
  const { data: purchases, error } = await admin
    .from("store_purchases")
    .select("sku")
    .eq("user_id", user.id)
    .eq("active", true);
  if (error) return jsonResponse({ error: "Could not load your plugin library." }, 500, origin);

  const downloads = [];
  const seenSkus = new Set<string>();
  for (const purchase of purchases || []) {
    const product = fileBySku[purchase.sku as keyof typeof fileBySku];
    if (!product || seenSkus.has(purchase.sku)) continue;
    seenSkus.add(purchase.sku);
    const { data, error: fileError } = await admin.storage
      .from("plugin-downloads")
      .createSignedUrl(product.path, 300, { download: product.path });
    if (!fileError && data?.signedUrl) downloads.push({ name: product.name, url: data.signedUrl });
  }

  return jsonResponse({ downloads }, 200, origin);
});
