import type Stripe from "npm:stripe@18.0.0";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

class PurchaseSyncError extends Error {
  constructor(public code: string) { super(code); }
}
async function stripeRead<T>(stage: string, read: () => Promise<T>): Promise<T> {
  try { return await read(); }
  catch (error) {
    const code = typeof error === "object" && error && "code" in error && error.code === "resource_missing" ? "missing"
      : typeof error === "object" && error && "statusCode" in error && typeof error.statusCode === "number" ? `http${error.statusCode}` : "failed";
    throw new PurchaseSyncError(`${stage}_${code}`);
  }
}

// Read the current Stripe state so duplicate and out-of-order events do not use stale payloads.
export async function syncPurchase(
  stripe: Stripe, admin: SupabaseClient, purchase: { id: number; stripe_checkout_session_id: string; stripe_payment_intent_id: string | null },
): Promise<void> {
  let intentId = purchase.stripe_payment_intent_id;
  if (!intentId) {
    const session = await stripeRead("session", () => stripe.checkout.sessions.retrieve(purchase.stripe_checkout_session_id));
    intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || null;
  }
  if (!intentId) throw new PurchaseSyncError("no_intent");
  const intent = await stripeRead("intent", () => stripe.paymentIntents.retrieve(intentId!, { expand: ["latest_charge"] }));
  const charge = intent.latest_charge;
  if (!charge || typeof charge === "string" || !charge.paid) throw new PurchaseSyncError("no_paid_charge");
  const disputes = charge.disputed ? await stripeRead("dispute", () => stripe.disputes.list({ charge: charge.id, limit: 1 })) : null;
  const disputeStatus = disputes?.data[0]?.status || null;
  const refundStatus = charge.amount_refunded >= charge.amount && charge.amount > 0
    ? "refunded" : charge.amount_refunded > 0 ? "partial" : "none";
  const revoke = refundStatus === "refunded" || disputeStatus === "lost";
  const { error } = await admin.from("store_purchases").update({
    stripe_payment_intent_id: intentId,
    paid_amount: charge.amount, currency: charge.currency,
    paid_at: new Date(charge.created * 1000).toISOString(),
    refunded_amount: charge.amount_refunded, refund_status: refundStatus,
    dispute_status: disputeStatus, payment_synced_at: new Date().toISOString(),
    ...(revoke ? { active: false } : {}),
  }).eq("id", purchase.id);
  if (error) throw new PurchaseSyncError("database_update");
}

export async function syncByIntent(stripe: Stripe, admin: SupabaseClient, intentId: string): Promise<void> {
  const { data, error } = await admin.from("store_purchases")
    .select("id, stripe_checkout_session_id, stripe_payment_intent_id")
    .eq("stripe_payment_intent_id", intentId).maybeSingle();
  if (error) throw error;
  // Other Stripe charges and events arriving before fulfillment have no purchase yet.
  if (data) await syncPurchase(stripe, admin, data);
}
