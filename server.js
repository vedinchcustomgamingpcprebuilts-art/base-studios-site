require("dotenv").config();

const express = require("express");
const Stripe = require("stripe");
const path = require("path");
const fs = require("fs");

const app = express();
const port = Number(process.env.PORT || 4242);
const siteUrl = (process.env.SITE_URL || `http://localhost:${port}`).replace(/\/$/, "");
const priceBySku = {
  echo: process.env.STRIPE_PRICE_ECHO,
  pulse: process.env.STRIPE_PRICE_PULSE,
  glow: process.env.STRIPE_PRICE_GLOW,
  drift: process.env.STRIPE_PRICE_DRIFT,
};
const catalog = {
  echo: { name: "Echo Field", amount: 3900 },
  pulse: { name: "Soft Focus", amount: 4900 },
  glow: { name: "Blue Hour", amount: 2900 },
  drift: { name: "Slow Bloom", amount: 3900 },
};
const downloadBySku = {
  echo: path.join(__dirname, "downloads", "echo-field.zip"),
  pulse: path.join(__dirname, "downloads", "soft-focus.zip"),
  glow: path.join(__dirname, "downloads", "blue-hour.zip"),
  drift: path.join(__dirname, "downloads", "slow-bloom.zip"),
};

function checkoutConfiguration() {
  const stripeReady = Boolean(
    process.env.STRIPE_SECRET_KEY &&
    Object.values(priceBySku).every((price) => price && price.startsWith("price_"))
  );
  const deliveryReady = Object.values(downloadBySku).every((file) => {
    try { return fs.statSync(file).isFile() && fs.statSync(file).size > 0; } catch { return false; }
  });
  return { stripeReady, deliveryReady, ready: stripeReady && deliveryReady };
}

// Stripe needs the raw request body to verify webhook signatures.
app.post("/api/stripe-webhook", express.raw({ type: "application/json" }), (req, res) => {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).send("Stripe webhook is not configured.");
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (error) {
    return res.status(400).send(`Webhook signature verification failed: ${error.message}`);
  }

  if ([
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
  ].includes(event.type)) {
    const session = event.data.object;
    console.log(`Checkout event received: ${event.type} (${session.id})`);
    // Fulfill only after retrieving the current session and confirming payment_status === "paid".
    // Persist event IDs to make fulfillment idempotent; handle async failure by cancelling pending orders.
  }

  res.json({ received: true });
});

app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/config", (_req, res) => {
  const config = checkoutConfiguration();
  res.json({ checkoutReady: config.ready });
});

app.post("/api/create-checkout-session", async (req, res) => {
  const config = checkoutConfiguration();
  if (!config.ready) {
    return res.status(503).json({ error: "Checkout is not ready. Configure Stripe and add all plugin downloads. See README." });
  }

  const items = req.body?.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
    return res.status(400).json({ error: "Your cart is empty or invalid." });
  }

  const lineItems = [];
  for (const item of items) {
    const sku = String(item?.sku || "");
    const quantity = Number(item?.quantity);
    const price = priceBySku[sku];
    if (!price || !price.startsWith("price_") || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return res.status(400).json({ error: "One or more products are not ready for checkout." });
    }
    lineItems.push({ price, quantity });
  }

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    for (const item of items) {
      const price = await stripe.prices.retrieve(priceBySku[String(item.sku)]);
      if (!price.active || price.currency !== "usd" || price.unit_amount !== catalog[item.sku].amount) {
        return res.status(400).json({ error: `${catalog[item.sku].name} has a price mismatch. Please contact the studio.` });
      }
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      managed_payments: { enabled: true },
      line_items: lineItems,
      billing_address_collection: "auto",
      customer_creation: "always",
      allow_promotion_codes: true,
      success_url: `${siteUrl}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/?checkout=cancelled`,
      metadata: { store: "base-studios" },
    });
    res.json({ url: session.url });
  } catch (error) {
    console.error("Stripe checkout error:", error.message);
    res.status(502).json({ error: "We couldn't start checkout. Please try again in a moment." });
  }
});

app.get("/api/order", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const sessionId = String(req.query.session_id || "");
  if (!/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId) || !process.env.STRIPE_SECRET_KEY) {
    return res.status(400).json({ error: "This order link is invalid." });
  }
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["line_items.data.price"] });
    if (session.payment_status !== "paid") return res.status(402).json({ error: "Payment has not been confirmed yet." });
    const lineItems = session.line_items?.data || [];
    const purchased = Object.entries(priceBySku).filter(([, price]) => lineItems.some((line) => line.price?.id === price));
    if (!purchased.length) return res.status(404).json({ error: "No plugin downloads were found for this order." });
    res.json({ downloads: purchased.map(([sku]) => ({ name: catalog[sku].name, url: `/api/download/${sku}?session_id=${encodeURIComponent(sessionId)}` })) });
  } catch (error) {
    console.error("Order lookup error:", error.message);
    res.status(404).json({ error: "We couldn't find this order. Please contact support." });
  }
});

app.get("/api/download/:sku", async (req, res) => {
  const sku = req.params.sku;
  const sessionId = String(req.query.session_id || "");
  const file = downloadBySku[sku];
  if (!file || !/^cs_(test|live)_[A-Za-z0-9_]+$/.test(sessionId) || !process.env.STRIPE_SECRET_KEY) {
    return res.status(404).send("Download not found.");
  }
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ["line_items.data.price"] });
    const paidForPlugin = session.payment_status === "paid" &&
      (session.line_items?.data || []).some((line) => line.price?.id === priceBySku[sku]);
    if (!paidForPlugin) return res.status(403).send("A completed purchase is required to download this plugin.");
    return res.download(file, path.basename(file), (error) => {
      if (error && !res.headersSent) res.status(404).send("Plugin file not found.");
    });
  } catch (error) {
    console.error("Download authorization error:", error.message);
    res.status(404).send("We couldn't verify this purchase. Please contact support.");
  }
});

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(port, () => {
  console.log(`Base Studios is running at ${siteUrl}`);
});
