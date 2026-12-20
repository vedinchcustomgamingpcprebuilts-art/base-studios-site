import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyLicenseKey, type EssenceLicenseProduct } from "../_shared/license.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-essence-product, x-essence-version, x-essence-server-id, x-essence-server-ip",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
};

function reply(
  status: "valid" | "invalid" | "revoked" | "unavailable",
  httpStatus = 200,
  reason?: string,
): Response {
  return new Response(JSON.stringify(reason ? { status, reason } : { status }), { status: httpStatus, headers });
}

const entitlingSkus: Record<EssenceLicenseProduct, string[]> = {
  essencecore: ["essencecore", "essence-suite"],
  essenceessentials: ["essence-essentials", "essence-suite"],
};

function trustedClientIp(request: Request): string | null {
  // Supabase's gateway sets cf-connecting-ip for incoming requests. Do not fall back
  // to x-forwarded-for because its value can contain caller-controlled entries.
  const ip = request.headers.get("cf-connecting-ip")?.trim();
  if (!ip || ip.length > 45 || ip.includes(",") || !/^[0-9a-fA-F:.]+$/.test(ip)) return null;
  return ip;
}

function licenseReference(claim: Awaited<ReturnType<typeof verifyLicenseKey>>): string {
  if (!claim) throw new Error("Missing verified license claim");
  return claim.kind === "purchase"
    ? `purchase:${claim.purchaseId}:${claim.userId}:${claim.product}`
    : `owner:${claim.userId}:${claim.product}`;
}

async function checkFirstIpBinding(
  admin: ReturnType<typeof createClient>,
  claim: NonNullable<Awaited<ReturnType<typeof verifyLicenseKey>>>,
  clientIp: string,
): Promise<boolean | null> {
  const { data, error } = await admin.rpc("bind_store_license_ip", {
    p_license_ref: licenseReference(claim),
    p_product: claim.product,
    p_client_ip: clientIp,
  });
  if (error) {
    console.error("License IP binding check failed:", error.message);
    return null;
  }
  return data === true;
}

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
      if (!purchase.active) return reply("revoked");
      if (product === "essencecore" || product === "essenceessentials") {
        const clientIp = trustedClientIp(request);
        if (!clientIp) return reply("unavailable", 503, "client_ip_unavailable");
        const matchesBinding = await checkFirstIpBinding(admin, claim, clientIp);
        if (matchesBinding === null) return reply("unavailable", 503);
        if (!matchesBinding) return reply("invalid", 200, "ip_mismatch");
      }
      return reply("valid");
    }

    const { data: owner, error } = await admin
      .from("store_admins")
      .select("role")
      .eq("user_id", claim.userId)
      .maybeSingle();
    if (error) return reply("unavailable", 503);
    if (owner?.role !== "super_admin") return reply("revoked");
    if (product === "essencecore" || product === "essenceessentials") {
      const clientIp = trustedClientIp(request);
      if (!clientIp) return reply("unavailable", 503, "client_ip_unavailable");
      const matchesBinding = await checkFirstIpBinding(admin, claim, clientIp);
      if (matchesBinding === null) return reply("unavailable", 503);
      if (!matchesBinding) return reply("invalid", 200, "ip_mismatch");
    }
    return reply("valid");
  } catch (error) {
    console.error("License verification failed:", error instanceof Error ? error.message : "unknown error");
    return reply("unavailable", 503);
  }
});
