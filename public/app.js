const suites = {
  essence: { title: "Essence Plugin Suite", product: "EssenceCore", label: "CORE SERVER PLUGIN", description: "Meet EssenceCore, the first plugin in the Essence Plugin Suite. Product details and purchasing information are coming soon." },
  vortex: { title: "Vortex Plugin Suite", product: "Vortex Anti-Cheat", label: "SERVER SECURITY PLUGIN", description: "Meet Vortex Anti-Cheat, the first plugin in the Vortex Plugin Suite. Product details and purchasing information are coming soon." },
};
const key = location.pathname.split("/").filter(Boolean).pop()?.replace(".html", "");
const suite = suites[key];
if (suite) {
  document.title = `${suite.title} — Base Studios`;
  document.querySelector("#suite-title").textContent = suite.title;
  document.querySelector("#product-name").textContent = suite.product;
  document.querySelector("#product-label").textContent = suite.label;
  document.querySelector("#product-description").textContent = suite.description;
}
