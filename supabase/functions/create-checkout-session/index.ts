import Stripe from "npm:stripe@18.0.0";
import { jsonResponse, optionsResponse } from "../_shared/http.ts";
import { requireUser } from "../_shared/auth.ts";

type CheckoutItem = { price: string; amount: number; salePrice?: string };
type CheckoutProduct = { items: CheckoutItem[]; returnPath: string };
const products: Record<string, CheckoutProduct> = {
  essencecore: {
    items: [{ price: "STRIPE_PRICE_ESSENCECORE", amount: 399 }],
    returnPath: "/essence.html#essencecore",
  },
  "essence-essentials": {
    items: [{ price: "price_1UoX0R04BXA6W325jeUqLKAh", amount: 399 }],
    returnPath: "/essence-essentials.html#essence-essentials",
  },
  "vortex-anticheat": {
    items: [{ price: "price_1UoY7w04BXA6W325fJ3srWzZ", amount: 1499 }],
    returnPath: "/vortex.html#vortex-anti-cheat",
  },
  essenceteams: { items: [{ price: "price_1Upab904BXA6W325Ot1aKNLM", salePrice: "price_1UpabG04BXA6W325bOR0CYvQ", amount: 399 }], returnPath: "/essenceteams.html" },
  baseduels: {
    items: [{ price: "price_1UoSbw04BXA6W325hTgEdcH1", amount: 399 }],
    returnPath: "/baseduels.html#baseduels",
  },
  "essence-suite": {
    items: [
      { price: "price_1Upab904BXA6W325Ot1aKNLM", salePrice: "price_1UpabG04BXA6W325bOR0CYvQ", amount: 399 },
      { price: "STRIPE_PRICE_ESSENCECORE", salePrice: "price_1UoXnm04BXA6W325CLv2pFxD", amount: 399 },
      { price: "price_1UoX0R04BXA6W325jeUqLKAh", salePrice: "price_1UoXnn04BXA6W325eLlumDIh", amount: 399 },
    ],
    returnPath: "/essence.html#essencecore",
  },
} as const;
const newYearSaleEndsAt = Date.parse("2027-02-01T05:00:00Z");
const newYearSaleCoupon = "NEWYEAR_2027_2USD_ALL";
const essenceSuiteBundleCoupon = "ESSENCE_SUITE_3_PERCENT";
const vortexAntiCheatSaleCoupon = "VORTEX_7USD_OFF";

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
  const sku = body.sku || "";
  const requestId = body.requestId || "";
  if (!(sku in products) || !/^[0-9a-f-]{36}$/i.test(requestId)) {
    return jsonResponse({ error: "Choose a valid plugin to buy." }, 400, origin);
  }

  const saleActive = Date.now() < newYearSaleEndsAt;
  const configuredPrices = products[sku].items.map((item) =>
    saleActive && item.salePrice ? item.salePrice : item.price
  );
  const resolvedPriceIds = configuredPrices.map((configuredPrice) =>
    configuredPrice.startsWith("price_") ? configuredPrice : Deno.env.get(configuredPrice)
  );
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey || resolvedPriceIds.some((priceId) => !priceId?.startsWith("price_"))) {
    return jsonResponse({ error: "Checkout is not configured yet." }, 503, origin);
  }

  try {
    const stripe = new Stripe(stripeKey);
    const prices = await Promise.all(resolvedPriceIds.map((priceId) => stripe.prices.retrieve(priceId!)));
    const expectedSubtotal = products[sku].items.reduce((total, item) => {
      const expectedPrice = saleActive && item.salePrice ? 199 : item.amount;
      return total + expectedPrice;
    }, 0);
    const retrievedSubtotal = prices.reduce((total, price) => total + (price.unit_amount || 0), 0);
    if (prices.some((price) => !price.active || price.currency !== "usd") || retrievedSubtotal !== expectedSubtotal) {
      return jsonResponse({ error: "This product's Stripe price needs to be checked." }, 503, origin);
    }
    const siteUrl = (Deno.env.get("SITE_URL") || "https://basestudios.org").replace(/\/$/, "");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      managed_payments: { enabled: true },
      line_items: resolvedPriceIds.map((price) => ({ price: price!, quantity: 1 })),
      ...(sku === "vortex-anticheat"
        ? { discounts: [{ coupon: vortexAntiCheatSaleCoupon }] }
        : saleActive && sku === "essenceteams"
        ? {}
        : saleActive && sku === "essence-suite"
        ? {}
        : saleActive && (sku === "essencecore" || sku === "essence-essentials" || sku === "baseduels")
        ? { discounts: [{ coupon: newYearSaleCoupon }] }
        : sku === "essence-suite" ? { discounts: [{ coupon: essenceSuiteBundleCoupon }] } : {}),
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
