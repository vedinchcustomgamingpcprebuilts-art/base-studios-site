import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyLicenseKey, type EssenceLicenseProduct } from "../_shared/license.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-essence-product, x-essence-version, x-essence-server-id",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
};

function reply(status: "valid" | "invalid" | "revoked" | "unavailable", httpStatus = 200): Response {
  return new Response(JSON.stringify({ status }), { status: httpStatus, headers });
}

const entitlingSkus: Record<EssenceLicenseProduct, string[]> = {
  essencecore: ["essencecore", "essence-suite"],
  essenceessentials: ["essence-essentials", "essence-suite"],
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return reply("invalid", 405);

  const product = request.headers.get("X-Essence-Product")?.trim().toLowerCase() as EssenceLicenseProduct | undefined;
  const version = request.headers.get("X-Essence-Version")?.trim();
  const serverId = request.headers.get("X-Essence-Server-ID")?.trim();
  const authorization = request.headers.get("Authorization") || "";
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if ((product !== "essencecore" && product !== "essenceessentials") || !version || version.length > 64 || !serverId || serverId.length > 128 || !bearer) {
    return reply("invalid");
  }

  const secret = Deno.env.get("LICENSE_KEY_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !supabaseUrl || !serviceRoleKey) return reply("unavailable", 503);

  try {
    const claim = await verifyLicenseKey(secret, bearer);
    if (!claim || claim.product !== product) return reply("invalid");

    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    if (claim.kind === "purchase") {
      const { data: purchase, error } = await admin
        .from("store_purchases")
        .select("sku, active")
        .eq("id", claim.purchaseId)
        .eq("user_id", claim.userId)
        .maybeSingle();
      if (error) return reply("unavailable", 503);
      if (!purchase || !entitlingSkus[product].includes(purchase.sku)) return reply("invalid");
      return purchase.active ? reply("valid") : reply("revoked");
    }

    const { data: owner, error } = await admin
      .from("store_admins")
      .select("role")
      .eq("user_id", claim.userId)
      .maybeSingle();
    if (error) return reply("unavailable", 503);
    return owner?.role === "super_admin" ? reply("valid") : reply("revoked");
  } catch (error) {
    console.error("License verification failed:", error instanceof Error ? error.message : "unknown error");
    return reply("unavailable", 503);
  }
});
