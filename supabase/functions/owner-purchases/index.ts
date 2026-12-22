import Stripe from "npm:stripe@18.0.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { requireUser } from "../_shared/auth.ts";
import { jsonResponse, optionsResponse } from "../_shared/http.ts";
import { syncPurchase } from "../_shared/stripe-purchase.ts";

async function configureWebhook(): Promise<Response> {
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/stripe-webhook`;
  const required: Stripe.WebhookEndpointUpdateParams.EnabledEvent[] = [
    "checkout.session.completed", "checkout.session.async_payment_succeeded", "charge.refunded", "refund.updated",
    "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed",
    "charge.dispute.funds_withdrawn", "charge.dispute.funds_reinstated",
  ];
  for await (const endpoint of stripe.webhookEndpoints.list({ limit: 100 })) {
    if (endpoint.url !== url || endpoint.status !== "enabled") continue;
    if (!endpoint.enabled_events.includes("*")) {
      const events = [...new Set([...endpoint.enabled_events, ...required])] as Stripe.WebhookEndpointUpdateParams.EnabledEvent[];
      await stripe.webhookEndpoints.update(endpoint.id, { enabled_events: events });
    }
    return Response.json({ configured: true });
  }
  return Response.json({ configured: false, error: "Enabled Stripe webhook endpoint not found." }, { status: 409 });
}

async function backfillHistory(before: string | null): Promise<Response> {
  if (before && !/^[1-9][0-9]{0,17}$/.test(before)) return Response.json({ error: "Invalid cursor." }, { status: 400 });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } });
  const { data, error } = await admin.rpc("owner_purchase_history", { p_before: before, p_limit: 21 });
  if (error) return Response.json({ error: "history_query", code: error.code }, { status: 500 });
  const rows = (data || []).slice(0, 20);
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY")!);
  const failures: string[] = [];
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i + 4).filter((row: { payment_synced_at: string | null }) => !row.payment_synced_at)
      .map(async (row: Parameters<typeof syncPurchase>[2]) => {
        try { await syncPurchase(stripe, admin, row); }
        catch (error) {
          const code = typeof error === "object" && error && "code" in error ? String(error.code) : "sync_error";
          failures.push(/^[a-zA-Z0-9_]{1,64}$/.test(code) ? code : "sync_error");
        }
      }));
  }
  return Response.json({ nextCursor: (data || []).length > 20 ? String(rows[19].id) : null, failures });
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return optionsResponse(origin);
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, origin);
  // A short-lived deployment secret permits setup and historical synchronization only.
  const setupKey = Deno.env.get("OWNER_PURCHASE_SETUP_TOKEN");
  if (setupKey && request.headers.get("Authorization") === `Bearer ${setupKey}`) {
    try {
      const body = await request.json();
      if (body.backfill === true) return await backfillHistory(body.before || null);
      return await configureWebhook();
    }
    catch { return Response.json({ configured: false, error: "Setup failed." }, { status: 502 }); }
  }
  const user = await requireUser(request);
  if (!user) return jsonResponse({ error: "Sign in to continue." }, 401, origin);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } });
  const { data: role, error: roleError } = await admin.from("store_admins").select("role").eq("user_id", user.id).maybeSingle();
  if (roleError || role?.role !== "super_admin") return jsonResponse({ error: "Owner access required." }, 403, origin);
  let body: { before?: string; refresh?: boolean };
  try { body = await request.json(); } catch { return jsonResponse({ error: "Invalid request." }, 400, origin); }
  const before = body.before || null;
  if (before && !/^[1-9][0-9]{0,17}$/.test(before)) return jsonResponse({ error: "Invalid cursor." }, 400, origin);
  const { data, error } = await admin.rpc("owner_purchase_history", { p_before: before, p_limit: 21 });
  if (error) return jsonResponse({ error: "Could not load purchases." }, 500, origin);
  const rows = (data || []).slice(0, 20);
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey) return jsonResponse({ error: "Stripe is not configured." }, 503, origin);
  const stripe = new Stripe(stripeKey);
  let syncFailures = 0;
  // Limit concurrent Stripe requests while backfilling older purchases.
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i + 4).filter((row: { payment_synced_at: string | null }) => body.refresh || !row.payment_synced_at)
      .map(async (row: Parameters<typeof syncPurchase>[2]) => {
        try { await syncPurchase(stripe, admin, row); } catch { syncFailures++; }
      }));
  }
  const { data: fresh, error: refreshError } = await admin.rpc("owner_purchase_history", { p_before: before, p_limit: 21 });
  if (refreshError) return jsonResponse({ error: "Could not refresh purchases." }, 500, origin);
  const results = (fresh || []).slice(0, 20).map(({ stripe_checkout_session_id, stripe_payment_intent_id, ...row }: Record<string, unknown>) => row);
  return jsonResponse({ purchases: results, nextCursor: (fresh || []).length > 20 ? String(results[19].id) : null, syncFailures }, 200, origin);
});
