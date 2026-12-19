import Stripe from "npm:stripe@18.0.0";
import { jsonResponse, optionsResponse } from "../_shared/http.ts";
import { requireUser } from "../_shared/auth.ts";

const products = {
  essencecore: { price: "STRIPE_PRICE_ESSENCECORE", amount: 399, returnPath: "/essence.html#essencecore" },
  "vortex-anticheat": { price: "STRIPE_PRICE_VORTEX_ANTICHEAT", amount: 799, returnPath: "/vortex.html#vortex-anti-cheat" },
} as const;

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (request.method === "OPTIONS") return optionsResponse(origin);
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, origin);

  const user = await requireUser(request);
  if (!user) return jsonResponse({ error: "Sign in before checkout." }, 401, origin);

  let body: { sku?: string; requestId?: string };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid checkout request." }, 400, origin);
  }
  const sku = body.sku as keyof typeof products;
  const requestId = body.requestId || "";
  if (!(sku in products) || !/^[0-9a-f-]{36}$/i.test(requestId)) {
    return jsonResponse({ error: "Choose a valid plugin to buy." }, 400, origin);
  }

  const priceId = Deno.env.get(products[sku].price);
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey || !priceId?.startsWith("price_")) {
    return jsonResponse({ error: "Checkout is not configured yet." }, 503, origin);
  }

  try {
    const stripe = new Stripe(stripeKey);
    const price = await stripe.prices.retrieve(priceId);
    if (!price.active || price.currency !== "usd" || price.unit_amount !== products[sku].amount) {
      return jsonResponse({ error: "This product's Stripe price needs to be checked." }, 503, origin);
    }
    const siteUrl = (Deno.env.get("SITE_URL") || "https://basestudios.org").replace(/\/$/, "");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      managed_payments: { enabled: true },
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: user.id,
      customer_email: user.email || undefined,
      metadata: { user_id: user.id, sku },
      success_url: `${siteUrl}/account.html?checkout=success`,
      cancel_url: `${siteUrl}${products[sku].returnPath}`,
    }, { idempotencyKey: `checkout-${user.id}-${requestId}` });

    if (!session.url) return jsonResponse({ error: "Stripe did not return a checkout link." }, 502, origin);
    return jsonResponse({ url: session.url }, 200, origin);
  } catch (error) {
    console.error("Stripe Checkout could not be created:", error instanceof Error ? error.message : "unknown error");
    return jsonResponse({ error: "Could not start checkout. Try again in a moment." }, 502, origin);
  }
});
