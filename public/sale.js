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

  const productPrices = {
    "EssenceTeams": { regular: "3.99", sale: "1.99" },
    "EssenceCore": { regular: "3.99", sale: "1.99" },
    "Essence Essentials": { regular: "3.99", sale: "1.99" },
    "BaseDuels": { regular: "3.99", sale: "1.99" },
    "Vortex Anti-Cheat": { regular: "14.99", sale: "7.99", ongoing: true },
    "EssenceSMP Plugin Suite": { regular: "11.97", sale: "5.97", bundle: "11.61" },
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    try {
      const product = JSON.parse(script.textContent);
      const prices = productPrices[product.name];
      if (product["@type"] !== "Product" || !product.offers || !prices) return;
      const discounted = saleActive || prices.ongoing || Boolean(prices.bundle);
      product.offers.price = prices.ongoing ? prices.sale : saleActive ? prices.sale : prices.bundle || prices.regular;
      product.offers.priceCurrency = "USD";
      if (discounted) {
        product.offers.priceSpecification = {
          "@type": "UnitPriceSpecification",
          priceType: "https://schema.org/StrikethroughPrice",
          price: prices.regular,
          priceCurrency: "USD",
        };
      } else {
        delete product.offers.priceSpecification;
      }
      if (saleActive && !prices.ongoing) product.offers.priceValidUntil = "2027-01-31";
      else delete product.offers.priceValidUntil;
      script.textContent = JSON.stringify(product);
    } catch {
      // Leave unrelated structured data untouched.
    }
  });
})();
