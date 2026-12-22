import Stripe from "npm:stripe@18.0.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "sk_missing");
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const expectedAmounts: Record<string, number[]> = {
  essencecore: [399],
  "essence-essentials": [399],
  // Keep already-open checkouts valid while new sessions use the $14.99 price plus coupon.
  "vortex-anticheat": [799, 1499],
  baseduels: [399],
  essenceteams: [399, 199],
  "essence-suite": [798, 398, 1197, 597],
};
const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const signature = request.headers.get("Stripe-Signature");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!signature || !webhookSecret || !Deno.env.get("STRIPE_SECRET_KEY")) {
    return new Response("Webhook is not configured.", { status: 503 });
  }

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await request.text(), signature, webhookSecret, undefined, cryptoProvider,
    );
  } catch {
    return new Response("Invalid Stripe signature.", { status: 400 });
  }

  try {
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
      const eventSession = event.data.object as Stripe.Checkout.Session;
      const session = await stripe.checkout.sessions.retrieve(eventSession.id);
      if (session.payment_status === "paid") {
        const userId = session.metadata?.user_id;
        const sku = session.metadata?.sku;
        if (!userId || !["essencecore", "essence-essentials", "essenceteams", "vortex-anticheat", "baseduels", "essence-suite"].includes(sku || "") || session.mode !== "payment") {
          return new Response("Checkout metadata is incomplete.", { status: 400 });
        }
        if (session.currency !== "usd" || !expectedAmounts[sku!].includes(session.amount_subtotal || 0)) {
          return new Response("Checkout subtotal does not match the catalog.", { status: 400 });
        }
        const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null;
        const { error } = await admin.rpc("fulfill_store_purchase", {
          p_event_id: event.id,
          p_user_id: userId,
          p_sku: sku,
          p_session_id: session.id,
          p_payment_intent_id: paymentIntentId,
        });
        if (error) throw error;
      }
    } else if (event.type === "charge.refunded") {
      const eventCharge = event.data.object as Stripe.Charge;
      const charge = await stripe.charges.retrieve(eventCharge.id);
      if (charge.amount_refunded >= charge.amount && typeof charge.payment_intent === "string") {
        const { error } = await admin.rpc("revoke_refunded_purchase", {
          p_event_id: event.id,
          p_payment_intent_id: charge.payment_intent,
        });
        if (error) throw error;
      }
    }
    return Response.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook fulfillment failed:", error instanceof Error ? error.message : "unknown error");
    return new Response("Fulfillment could not be recorded. Stripe may retry this event.", { status: 500 });
  }
});
