(() => {
  const saleEndsAt = Date.parse("2027-02-01T05:00:00Z");
  const saleActive = Date.now() < saleEndsAt;
  const money = (cents) => new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);

  const products = [...document.querySelectorAll("[data-bundle-item]")]
    .map((element) => ({
      name: element.dataset.productName,
      priceCents: Number.parseInt(saleActive ? element.dataset.salePriceCents || element.dataset.priceCents : element.dataset.priceCents, 10),
    }))
    .filter((product) => product.name && Number.isInteger(product.priceCents) && product.priceCents > 0);
  const offer = document.querySelector("[data-suite-bundle]");
  if (!offer) return;
  if (products.length < 2) {
    offer.hidden = true;
    offer.style.display = "none";
    return;
  }
  offer.hidden = false;
  offer.style.removeProperty("display");

  const subtotalCents = products.reduce((total, product) => total + product.priceCents, 0);
  const savingsCents = saleActive ? 0 : Math.round(subtotalCents * 0.03);
  const bundleTotalCents = subtotalCents - savingsCents;
  const suiteName = document.querySelector("#suite-title")?.textContent?.trim() || "Plugin Suite";

  offer.querySelector("[data-bundle-label]").textContent = saleActive ? "SUITE BUNDLE" : "3% BUNDLE DISCOUNT";
  offer.querySelector("[data-bundle-description]").textContent = saleActive
    ? "Get every plugin in the suite together. New Year sale prices are already applied, with no extra suite discount."
    : "Get every plugin in the suite together and save an extra 3% off current prices.";
  offer.querySelector("[data-bundle-savings-row]").hidden = saleActive;
  offer.querySelector("[data-bundle-subtotal]").textContent = money(subtotalCents);
  offer.querySelector("[data-bundle-savings]").textContent = `${money(savingsCents)} saved (3%)`;
  offer.querySelector("[data-bundle-total]").textContent = money(bundleTotalCents);

  const productList = offer.querySelector("[data-bundle-items]");
  productList.replaceChildren();
  products.forEach((product) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const price = document.createElement("strong");
    name.textContent = product.name;
    price.textContent = money(product.priceCents);
    item.append(name, price);
    productList.append(item);
  });

  offer.querySelector("[data-bundle-buy]").dataset.buyProduct = "essence-suite";
  offer.querySelector("[data-bundle-buy]").textContent = "Buy the full suite ↗";
})();
