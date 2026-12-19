(() => {
  const cards = [...document.querySelectorAll("[data-suite-card]")];
  const panel = document.querySelector("[data-suite-filter-panel]");
  const toggle = document.querySelector("[data-suite-filter-toggle]");
  const softwareFilter = document.querySelector("[data-suite-software-filter]");
  const versionFilter = document.querySelector("[data-suite-version-filter]");
  const filterCount = document.querySelector("[data-suite-filter-count]");
  const results = document.querySelector("[data-suite-results]");
  const noResults = document.querySelector("[data-suite-no-results]");
  const clearButton = document.querySelector("[data-suite-filter-clear]");

  if (!cards.length || !panel || !toggle || !softwareFilter || !versionFilter) return;

  const splitValues = (value) => value.split(",").map((part) => part.trim()).filter(Boolean);

  function fillOptions(select, values) {
    [...new Set(values)].sort((a, b) => a.localeCompare(b)).forEach((value) => {
      select.add(new Option(value, value));
    });
  }

  fillOptions(softwareFilter, cards.flatMap((card) => splitValues(card.dataset.serverSoftware || "")));
  fillOptions(versionFilter, cards.flatMap((card) => splitValues(card.dataset.minecraftVersion || "")));

  function renderSuites() {
    const software = softwareFilter.value.toLowerCase();
    const version = versionFilter.value.toLowerCase();
    let visible = 0;

    cards.forEach((card) => {
      const supportsSoftware = !software || splitValues(card.dataset.serverSoftware || "")
        .some((value) => value.toLowerCase() === software);
      const supportsVersion = !version || splitValues(card.dataset.minecraftVersion || "")
        .some((value) => value.toLowerCase() === version);
      const matches = supportsSoftware && supportsVersion;
      card.hidden = !matches;
      if (matches) visible++;
    });

    const activeFilters = Number(Boolean(software)) + Number(Boolean(version));
    filterCount.textContent = String(activeFilters);
    results.textContent = `${visible} ${visible === 1 ? "plugin suite" : "plugin suites"} found`;
    noResults.hidden = visible > 0;
  }

  function closeFilters() {
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  }

  renderSuites();

  toggle.addEventListener("click", () => {
    const isOpening = panel.hidden;
    panel.hidden = !isOpening;
    toggle.setAttribute("aria-expanded", String(isOpening));
    if (isOpening) softwareFilter.focus();
  });

  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    renderSuites();
    closeFilters();
  });

  clearButton.addEventListener("click", () => {
    softwareFilter.value = "";
    versionFilter.value = "";
    renderSuites();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      closeFilters();
      toggle.focus();
    }
  });
})();
