(() => {
  const saleEndsAt = Date.parse("2027-02-01T05:00:00Z");
  const saleActive = Date.now() < saleEndsAt;
  const formatPrice = (cents) => new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);

  document.querySelectorAll("[data-sale-announcement]").forEach((message) => {
    message.hidden = !saleActive;
  });
  document.querySelectorAll("[data-sale-default]").forEach((message) => {
    message.hidden = saleActive;
  });

  document.querySelectorAll("[data-sale-pricing]").forEach((pricing) => {
    const regularCents = Number.parseInt(pricing.dataset.regularCents, 10);
    const saleCents = Number.parseInt(pricing.dataset.saleCents, 10);
    const bundleCents = Number.parseInt(pricing.dataset.afterSaleCents, 10);
    const current = pricing.querySelector("[data-sale-current]");
    if (!Number.isInteger(regularCents) || !Number.isInteger(saleCents) || !current) return;
    const bundledSuite = pricing.hasAttribute("data-bundle-display-pricing") && Number.isInteger(bundleCents);
    current.textContent = formatPrice(saleActive ? saleCents : bundledSuite ? bundleCents : regularCents);
    const original = pricing.querySelector("[data-sale-original]");
    const badge = pricing.querySelector("[data-sale-badge]");
    if (original) original.toggleAttribute("hidden", !saleActive && !bundledSuite);
    if (badge) {
      badge.toggleAttribute("hidden", !saleActive && !bundledSuite);
      if (bundledSuite) badge.textContent = saleActive ? "50% OFF" : "3% OFF";
    }
  });

  if (!document.querySelector("[data-sale-pricing]")) return;

  document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    try {
      const product = JSON.parse(script.textContent);
      if (product["@type"] !== "Product" || !product.offers) return;
      product.offers.price = saleActive ? "1.99" : "3.99";
      if (saleActive) product.offers.priceValidUntil = "2027-01-31";
      else delete product.offers.priceValidUntil;
      script.textContent = JSON.stringify(product);
    } catch {
      // Leave unrelated structured data untouched.
    }
  });
})();
