import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const base = "https://basestudios.org";
const saleActive = Date.now() < Date.parse("2027-02-01T05:00:00Z");
const products = [
  { id: "essenceteams", title: "EssenceTeams", description: "EssenceTeams makes it easy for players to create teams and play together. Players can invite friends, manage their team, set shared homes, chat with teammates, and team up with other groups.", page: "essenceteams.html", image: "essenceteams-cover.png", price: "3.99", sale: saleActive ? "1.99" : null },
  { id: "essencecore", title: "EssenceCore", description: "EssenceCore adds unique races, unlockable abilities, and an Essence Shard progression system to your SMP. It also includes custom crafting, combat logging protection, staff tools, voice chat support, and performance mods in one package.", page: "essencecore.html", image: "essencecore-cover.png", price: "3.99", sale: saleActive ? "1.99" : null },
  { id: "essence-essentials", title: "Essence Essentials", description: "Essence Essentials puts the tools your SMP needs in one mod: homes, warps, teleport requests, kits, and staff commands.", page: "essence-essentials.html", image: "essence-essentials-cover.png", price: "3.99", sale: saleActive ? "1.99" : null },
  { id: "baseduels", title: "BaseDuels", description: "Ranked PvP matchmaking and player duels for Minecraft Paper servers.", page: "baseduels.html", image: "baseduels-product.png", price: "3.99", sale: saleActive ? "1.99" : null },
  { id: "vortex-anticheat", title: "Vortex Anti-Cheat", description: "Minecraft anti-cheat plugin for Paper and Purpur servers.", page: "vortex.html", image: "vortex-anticheat-cover.png", price: "14.99", sale: "7.99" },
  { id: "essence-suite", title: "EssenceSMP Plugin Suite", description: "The EssenceCore, Essence Essentials and EssenceTeams mods together for your Minecraft SMP.", page: "essence.html", image: "essence-suite.png", price: "11.97", sale: saleActive ? "5.97" : "11.61" },
];
const escapeXml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const items = products.map((p) => {
  const fields = {
    id: p.id, title: p.title, description: p.description, link: `${base}/${p.page}`,
    image_link: `${base}/${p.image}`, availability: "in_stock", condition: "new",
    brand: "Base Studios", identifier_exists: "no", price: `${p.price} USD`,
    ...(p.sale ? { sale_price: `${p.sale} USD` } : {}),
  };
  return `    <item>\n${Object.entries(fields).map(([k, v]) => `      <g:${k}>${escapeXml(v)}</g:${k}>`).join("\n")}\n    </item>`;
});
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n    <title>Base Studios</title>\n    <link>${base}</link>\n    <description>Base Studios product catalog</description>\n${items.join("\n")}\n  </channel>\n</rss>\n`;
writeFileSync(fileURLToPath(new URL("../public/merchant-feed.xml", import.meta.url)), xml);

