import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.BASE_STUDIOS_AUTH || {};
const client = config.supabaseUrl && config.supabasePublishableKey ? createClient(config.supabaseUrl, config.supabasePublishableKey) : null;
const status = document.querySelector("[data-owner-status]");
const tbody = document.querySelector("[data-owner-rows]");
const table = document.querySelector(".owner-table-wrap");
const pagination = document.querySelector(".owner-pagination");
const prev = document.querySelector("[data-prev]");
const next = document.querySelector("[data-next]");
const refresh = document.querySelector("[data-refresh]");
const names = { essencecore: "EssenceCore", "essence-essentials": "Essence Essentials", essenceteams: "EssenceTeams", "vortex-anticheat": "Vortex Anti-Cheat", baseduels: "BaseDuels", "essence-suite": "EssenceSMP Plugin Suite" };
const cursors = [null];
let page = 0, nextCursor = null, loading = false;

function money(amount, currency) {
  if (amount == null || !currency) return "Unknown";
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(amount / 100); }
  catch { return `${amount} minor units (${currency})`; }
}
function cell(row, value, detail) {
  const td = document.createElement("td"); td.textContent = value;
  if (detail) { const small = document.createElement("small"); small.textContent = detail; td.append(small); }
  row.append(td);
}
function render(purchases) {
  tbody.replaceChildren();
  for (const p of purchases) {
    const row = document.createElement("tr");
    cell(row, p.buyer_email || "Unknown buyer", `Purchase #${p.id}`);
    cell(row, names[p.sku] || p.sku);
    cell(row, p.paid_at ? new Date(p.paid_at).toLocaleString() : "Unknown", p.paid_at ? "" : `Recorded ${new Date(p.created_at).toLocaleString()} · Stripe sync unavailable`);
    cell(row, money(p.paid_amount, p.currency));
    const refund = p.refund_status === "refunded" ? "Fully refunded" : p.refund_status === "partial" ? "Partially refunded" : p.refund_status === "none" ? "No refund" : "Unknown";
    cell(row, refund, [p.refunded_amount > 0 ? `Refunded ${money(p.refunded_amount, p.currency)}` : "", p.dispute_status ? `Bank dispute: ${p.dispute_status.replaceAll("_", " ")}` : ""].filter(Boolean).join(" · "));
    cell(row, p.active ? "Active" : "Revoked");
    tbody.append(row);
  }
}
async function load(force = false) {
  if (loading) return;
  if (!client) { status.textContent = "Account sign-in is not configured."; return; }
  const { data: { session } } = await client.auth.getSession();
  if (!session) { status.textContent = "Sign in through My Account to view purchase history."; return; }
  loading = true; refresh.disabled = prev.disabled = next.disabled = true;
  status.textContent = force ? "Refreshing from Stripe…" : "Loading purchase history…";
  const { data, error } = await client.functions.invoke("owner-purchases", { body: { before: cursors[page], refresh: force } });
  loading = false; refresh.disabled = false;
  if (error || !data) {
    table.hidden = pagination.hidden = true;
    status.textContent = error?.context?.status === 403 ? "Owner access required." : "Could not load purchase history. Try again.";
    return;
  }
  render(data.purchases || []); nextCursor = data.nextCursor;
  table.hidden = !data.purchases?.length; pagination.hidden = !page && !nextCursor;
  prev.disabled = page === 0; next.disabled = !nextCursor;
  status.textContent = data.syncFailures ? `Some purchases could not be synced with Stripe (${data.syncFailures}). Refresh to retry.` : data.purchases?.length ? `Purchase history · Page ${page + 1}` : "No purchases yet.";
}
refresh.addEventListener("click", () => load(true));
next.addEventListener("click", () => { if (!nextCursor || loading) return; cursors[++page] = nextCursor; load(); });
prev.addEventListener("click", () => { if (!page || loading) return; page--; load(); });
load();
