# Base Studios Minecraft plugins

The storefront has two suite pages:

- `/essence.html` — EssenceSMP Plugin Suite, currently featuring EssenceCore.
- `/vortex.html` — Vortex Plugin Suite, currently featuring Vortex Anti-Cheat.

## Run locally

1. Install Node.js LTS.
2. Run `npm install`.
3. Run `npm start` and open `http://localhost:4242`.

The suite and product pages are ready to preview. Product features, prices, license terms, and purchase links are intentionally not invented; add those details before enabling sales.

## Stripe setup

The server-side Stripe checkout and paid download routes need to be mapped to the real plugins before use. Set Stripe secrets in `.env`, keep them server-side, configure the matching product tax codes for Managed Payments, and place the plugin ZIPs in `downloads/`. Never put a secret key in client-side code.
