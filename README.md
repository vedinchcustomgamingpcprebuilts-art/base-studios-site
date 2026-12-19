# Base Studios Minecraft plugins

The storefront has two suite pages:

- `/essence.html` — EssenceSMP Plugin Suite, currently featuring EssenceCore.
- `/vortex.html` — Vortex Plugin Suite, currently featuring Vortex Anti-Cheat.

## Run locally

1. Install Node.js LTS.
2. Run `npm install`.
3. Run `npm start` and open `http://localhost:4242`.

The suite and product pages are ready to preview.

## Support form setup

The Contact Support buttons open a form that submits through Web3Forms. Its public access key is configured in `public/support.js`; Web3Forms uses this client-side key to route submissions to `basestudios@basestudios.org`. Keep Stripe secret keys server-side in `.env` and out of browser code.

## Stripe setup

The server-side Stripe checkout and paid download routes need to be mapped to the real plugins before use. Set Stripe secrets in `.env`, keep them server-side, configure the matching product tax codes for Managed Payments, and place the plugin ZIPs in `downloads/`. Never put a secret key in client-side code.
