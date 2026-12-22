// Add each new plugin here once to have it appear as its own catalog listing.
const products = [
  {
    name: "EssenceTeams",
    suite: "ESSENCESMP PLUGIN SUITE",
    description: "EssenceTeams makes it easy for players to create teams and play together. Players can invite friends, manage their team, set shared homes, chat with teammates, and team up with other groups. It also includes team levels, leaderboards, LuckPerms support, and admin commands to keep everything running smoothly.",
    platform: "FABRIC · MINECRAFT 1.21.11 · SERVER-SIDE",
    software: ["Fabric"],
    versions: ["1.21.11"],
    priceCents: 399,
    salePriceCents: 199,
    href: "essenceteams.html",
    artClass: "essence-essentials-art",
    coverImage: "essenceteams-cover.png",
    coverAlt: "EssenceTeams artwork",
  },
  {
    name: "EssenceCore",
    suite: "ESSENCESMP PLUGIN SUITE",
    description: "EssenceCore adds unique races, unlockable abilities, and an Essence Shard progression system to your SMP. It also includes custom crafting, combat logging protection, staff tools, voice chat support, and performance mods in one package.",
    platform: "FABRIC · MINECRAFT 1.21.11",
    software: ["Fabric"],
    versions: ["1.21.11"],
    priceCents: 399,
    salePriceCents: 199,
    href: "essencecore.html",
    artClass: "essence-core-art",
    coverImage: "essencecore-cover.png",
    coverAlt: "EssenceCore independent product cover",
  },
  {
    name: "Vortex Anti-Cheat",
    suite: "INDEPENDENT PLUGIN",
    description: "Passive movement and combat checks with staff review alerts for Minecraft 1.21.4–26.4. Requires Paper/Purpur 1.21.11 and PacketEvents, installed separately.",
    platform: "PAPER + PURPUR 1.21.11 · MINECRAFT 1.21.4–26.4 · V1.0.1",
    software: ["Paper", "Purpur"],
    versions: ["1.21.4", "1.21.5", "1.21.6", "1.21.7", "1.21.8", "1.21.9", "1.21.10", "1.21.11", "26.1", "26.2", "26.3", "26.4"],
    priceCents: 799,
    compareAtCents: 1499,
    discount: "47% OFF",
    href: "vortex.html#vortex-anti-cheat",
    artClass: "vortex-ac-art",
    coverImage: "vortex-anticheat-cover.png",
    coverAlt: "Vortex Anti-Cheat independent product cover",
  },
  {
    name: "BaseDuels",
    suite: "INDEPENDENT PLUGIN",
    description: "Ranked ELO matchmaking and direct player duels for Paper 1.21.11, with safe arena placement, seven ranks, and persistent match history.",
    platform: "PAPER · MINECRAFT 1.21.11",
    software: ["Paper"],
    versions: ["1.21.11"],
    priceCents: 399,
    salePriceCents: 199,
    href: "baseduels.html",
    artClass: "baseduels-art",
    coverImage: "baseduels-cover.png?v=baseduels-1",
    coverAlt: "BaseDuels logo",
  },
  {
    name: "Essence Essentials",
    suite: "ESSENCESMP PLUGIN SUITE",
    description: "A server-side Fabric mod with homes, warps, teleport requests, spawn, kits, player preferences, and utility commands for Minecraft 1.21.11.",
    platform: "FABRIC · MINECRAFT 1.21.11 · SERVER-SIDE",
    software: ["Fabric"],
    versions: ["1.21.11"],
    priceCents: 399,
    salePriceCents: 199,
    href: "essence-essentials.html",
    artClass: "essence-essentials-art",
    coverImage: "essence-essentials-cover.png",
    coverAlt: "Essence Essentials Fabric mod artwork",
  },
];

const catalog = document.querySelector("[data-independent-products]");
const newYearSaleEndsAt = Date.parse("2027-02-01T05:00:00Z");
const filterPanel = document.querySelector("[data-filter-panel]");
const filterToggle = document.querySelector("[data-filter-toggle]");
const softwareFilter = document.querySelector("[data-software-filter]");
const versionFilter = document.querySelector("[data-version-filter]");
const filterCount = document.querySelector("[data-filter-count]");
const catalogResults = document.querySelector("[data-catalog-results]");
const menuToggle = document.querySelector("[data-menu-toggle]");
const navigation = document.querySelector("#catalog-navigation");
const formatPrice = (cents) => new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
}).format(cents / 100);

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderProduct(product) {
  const card = makeElement("article", "product-card independent-product-card");
  const artwork = makeElement("a", `independent-product-art ${product.artClass}`);
  artwork.href = product.href;
  artwork.setAttribute("aria-label", `View ${product.name}`);
  const cover = makeElement("img", "independent-product-cover");
  cover.src = product.coverImage;
  cover.alt = product.coverAlt;
  cover.loading = "lazy";
  cover.decoding = "async";
  artwork.append(cover, makeElement("span", "independent-art-label", product.suite));

  const details = makeElement("div", "independent-product-meta");
  const copy = makeElement("div", "independent-product-copy");
  copy.append(
    makeElement("span", "product-category", product.suite),
    makeElement("h3", "product-name", product.name),
    makeElement("p", "product-tagline", product.description),
    makeElement("span", "independent-product-platform", product.platform),
  );

  const price = makeElement("div", "independent-product-price");
  const saleActive = product.salePriceCents && Date.now() < newYearSaleEndsAt;
  if (saleActive || product.compareAtCents) {
    price.append(makeElement("s", "independent-compare-price", formatPrice(saleActive ? product.priceCents : product.compareAtCents)));
  }
  price.append(makeElement("strong", "independent-current-price", product.priceCents == null ? "Coming soon" : formatPrice(saleActive ? product.salePriceCents : product.priceCents)));
  if (saleActive) {
    price.append(makeElement("span", "discount-label", "50% OFF"));
  } else if (product.discount) price.append(makeElement("span", "discount-label", product.discount));
  copy.append(price);

  const link = makeElement("a", "text-link", "View plugin ↗");
  link.href = product.href;
  details.append(copy, link);
  card.append(artwork, details);
  return card;
}

function fillFilterOptions(select, values) {
  [...new Set(values)].sort((a, b) => a.localeCompare(b)).forEach((value) => {
    select.add(new Option(value, value));
  });
}

function activeProducts() {
  const software = softwareFilter.value;
  const version = versionFilter.value;
  return products.filter((product) =>
    (!software || product.software.includes(software)) &&
    (!version || product.versions.includes(version)),
  );
}

function renderCatalog() {
  const matches = activeProducts();
  const activeFilters = Number(Boolean(softwareFilter.value)) + Number(Boolean(versionFilter.value));
  filterCount.textContent = String(activeFilters);
  catalogResults.textContent = `${matches.length} ${matches.length === 1 ? "plugin" : "plugins"} found`;

  if (matches.length) {
    catalog.replaceChildren(...matches.map(renderProduct));
    return;
  }

  const empty = makeElement("div", "independent-no-results");
  empty.append(
    makeElement("h3", "", "No plugins match those filters."),
    makeElement("p", "", "Try another server software or Minecraft version."),
  );
  catalog.replaceChildren(empty);
}

function closeFilters() {
  filterPanel.hidden = true;
  filterToggle.setAttribute("aria-expanded", "false");
}

if (catalog) {
  fillFilterOptions(softwareFilter, products.flatMap((product) => product.software));
  fillFilterOptions(versionFilter, products.flatMap((product) => product.versions));
  renderCatalog();

  filterToggle.addEventListener("click", () => {
    const isOpening = filterPanel.hidden;
    filterPanel.hidden = !isOpening;
    filterToggle.setAttribute("aria-expanded", String(isOpening));
    if (isOpening) softwareFilter.focus();
  });

  filterPanel.addEventListener("submit", (event) => {
    event.preventDefault();
    renderCatalog();
    closeFilters();
  });

  document.querySelector("[data-filter-clear]").addEventListener("click", () => {
    softwareFilter.value = "";
    versionFilter.value = "";
    renderCatalog();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !filterPanel.hidden) {
      closeFilters();
      filterToggle.focus();
    }
  });
}

if (menuToggle && navigation) {
  const closeMenu = () => {
    navigation.dataset.open = "false";
    menuToggle.setAttribute("aria-expanded", "false");
  };

  menuToggle.addEventListener("click", () => {
    const isOpening = navigation.dataset.open !== "true";
    navigation.dataset.open = String(isOpening);
    menuToggle.setAttribute("aria-expanded", String(isOpening));
  });

  navigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navigation.dataset.open === "true") {
      closeMenu();
      menuToggle.focus();
    }
  });
}
