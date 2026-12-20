import { createClient } from "npm:@supabase/supabase-js@2";
import { verifyBaseDuelsLicenseKey, type BaseDuelsLicenseClaim } from "../_shared/baseduels-license.ts";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-baseduels-version, x-baseduels-server-id",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "no-store, max-age=0",
  "Content-Type": "application/json; charset=utf-8",
};

function reply(status: "valid" | "invalid" | "revoked" | "unavailable", httpStatus = 200): Response {
  return new Response(JSON.stringify({ status }), { status: httpStatus, headers });
}

function trustedClientIp(request: Request): string | null {
  // The Supabase gateway supplies this header. Never trust caller-controlled forwarded IP chains.
  const ip = request.headers.get("cf-connecting-ip")?.trim();
  if (!ip || ip.length > 45 || ip.includes(",") || !/^[0-9a-fA-F:.]+$/.test(ip)) return null;
  return ip;
}

function licenseReference(claim: BaseDuelsLicenseClaim): string {
  return claim.kind === "purchase"
    ? `purchase:${claim.purchaseId}:${claim.userId}:baseduels`
    : `owner:${claim.userId}:baseduels`;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return reply("invalid", 405);

  const version = request.headers.get("X-BaseDuels-Version")?.trim();
  const serverId = request.headers.get("X-BaseDuels-Server-ID")?.trim();
  const bearer = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!version || version.length > 64 || !serverId || serverId.length > 128 || !bearer) return reply("invalid");

  const secret = Deno.env.get("BASEDUELS_LICENSE_KEY_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !supabaseUrl || !serviceRoleKey) return reply("unavailable", 503);

  try {
    const claim = await verifyBaseDuelsLicenseKey(secret, bearer);
    if (!claim) return reply("invalid");

    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
    if (claim.kind === "purchase") {
      const { data: purchase, error } = await admin
        .from("store_purchases")
        .select("sku, active")
        .eq("id", claim.purchaseId)
        .eq("user_id", claim.userId)
        .maybeSingle();
      if (error) return reply("unavailable", 503);
      if (!purchase || purchase.sku !== "baseduels") return reply("invalid");
      if (!purchase.active) return reply("revoked");
    } else {
      const { data: owner, error } = await admin
        .from("store_admins")
        .select("role")
        .eq("user_id", claim.userId)
        .maybeSingle();
      if (error) return reply("unavailable", 503);
      if (owner?.role !== "super_admin") return reply("revoked");
    }

    const clientIp = trustedClientIp(request);
    if (!clientIp) return reply("unavailable", 503);
    const { data: matchesBinding, error: bindingError } = await admin.rpc("bind_baseduels_license_ip", {
      p_license_ref: licenseReference(claim),
      p_client_ip: clientIp,
    });
    if (bindingError) {
      console.error("BaseDuels IP binding check failed:", bindingError.message);
      return reply("unavailable", 503);
    }
    return matchesBinding === true ? reply("valid") : reply("invalid");
  } catch (error) {
    console.error("BaseDuels license verification failed:", error instanceof Error ? error.message : "unknown error");
    return reply("unavailable", 503);
  }
});
