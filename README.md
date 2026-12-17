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

The Contact Support buttons open a form that submits through Web3Forms. Create a Web3Forms access key for `basestudios@basestudios.org`, verify that inbox, then replace `YOUR_WEB3FORMS_ACCESS_KEY` in `public/support.js` with the generated key. The form stays in setup mode until the placeholder is replaced. Web3Forms expects this access key to be used from the browser, so it is public in the page source.

## Stripe setup

The server-side Stripe checkout and paid download routes need to be mapped to the real plugins before use. Set Stripe secrets in `.env`, keep them server-side, configure the matching product tax codes for Managed Payments, and place the plugin ZIPs in `downloads/`. Never put a secret key in client-side code.
