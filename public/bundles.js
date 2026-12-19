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
  const bundleTotalCents = Math.round(subtotalCents * 0.97);
  const savingsCents = subtotalCents - bundleTotalCents;
  const suiteName = document.querySelector("#suite-title")?.textContent?.trim() || "Plugin Suite";

  offer.querySelector("[data-bundle-subtotal]").textContent = money(subtotalCents);
  offer.querySelector("[data-bundle-savings]").textContent = `${money(savingsCents)} saved (3%)`;
  offer.querySelector("[data-bundle-total]").textContent = money(bundleTotalCents);

  const productList = offer.querySelector("[data-bundle-items]");
  products.forEach((product) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const price = document.createElement("strong");
    name.textContent = product.name;
    price.textContent = money(product.priceCents);
    item.append(name, price);
    productList.append(item);
  });

  const subject = `${suiteName} bundle purchase`;
  const message = [
    `Hi Base Studios,`,
    `I would like to buy the ${suiteName} bundle.`,
    "",
    ...products.map((product) => `${product.name}: ${money(product.priceCents)}`),
    `Suite total: ${money(subtotalCents)}`,
    `3% bundle discount: -${money(savingsCents)}`,
    `Bundle total: ${money(bundleTotalCents)}`,
    "",
    "Please send me the payment instructions.",
  ].join("\n");
  offer.querySelector("[data-bundle-buy]").href =
    `mailto:basestudios@basestudios.org?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
})();
