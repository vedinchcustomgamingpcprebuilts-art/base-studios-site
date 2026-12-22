import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.BASE_STUDIOS_AUTH || {};
const configured = Boolean(config.supabaseUrl && config.supabasePublishableKey);
const supabase = configured
  ? createClient(config.supabaseUrl, config.supabasePublishableKey)
  : null;

const status = document.querySelector("[data-account-status]");
const signinActions = document.querySelector("[data-signin-actions]");
const signoutButton = document.querySelector("[data-signout]");
const identity = document.querySelector("[data-account-identity]");
const ownerBadge = document.querySelector("[data-account-owner]");
const ownerHistoryLink = document.querySelector("[data-owner-history-link]");
const library = document.querySelector("[data-account-library]");
const downloads = document.querySelector("[data-account-downloads]");
const licenses = document.querySelector("[data-account-licenses]");
const reviewDialog = document.querySelector("[data-review-dialog]");
let checkoutStarted = false;

function setStatus(message, kind = "") {
  if (!status) return;
  status.textContent = message;
  status.dataset.state = kind;
}

async function startCheckout(sku, targetStatus = status) {
  if (!supabase || !sku) return;
  const { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    window.location.href = `account.html?buy=${encodeURIComponent(sku)}`;
    return;
  }
  if (targetStatus) {
    targetStatus.hidden = false;
    targetStatus.textContent = "Opening secure Stripe checkout…";
    targetStatus.dataset.state = "";
  }
  const { data, error } = await supabase.functions.invoke("create-checkout-session", {
    body: { sku, requestId: crypto.randomUUID() },
  });
  if (error || !data?.url) {
    if (targetStatus) {
      targetStatus.textContent = data?.error || "Checkout could not start. Please try again.";
      targetStatus.dataset.state = "error";
    }
    return;
  }
  window.location.assign(data.url);
}

async function copyText(value, button) {
  try {
    await navigator.clipboard.writeText(value);
    const original = button.textContent;
    button.textContent = "Copied";
    window.setTimeout(() => { button.textContent = original; }, 1400);
  } catch {
    button.textContent = "Copy unavailable";
    window.setTimeout(() => { button.textContent = "Copy"; }, 1800);
  }
}

function renderLicenseKeys(items = []) {
  if (!licenses) return;
  licenses.replaceChildren();
  for (const item of items) {
    const card = document.createElement("article");
    card.className = "account-license-card";
    const title = document.createElement("h3");
    title.textContent = item.name;
    const configPath = document.createElement("p");
    configPath.className = "account-license-path";
    configPath.textContent = item.product === "vortex-anticheat" || item.product === "baseduels"
      ? item.product === "baseduels" ? "plugins/BaseDuels/config.yml" : "plugins/VortexAC/config.yml"
      : item.product === "essencecore"
        ? "config/essencecore/license.properties"
        : "config/essenceessentials.json";
    const keyRow = document.createElement("div");
    keyRow.className = "account-license-key-row";
    const key = document.createElement("code");
    key.className = "account-license-key";
    key.textContent = item.key;
    const copyKey = document.createElement("button");
    copyKey.className = "filter-clear account-license-copy";
    copyKey.type = "button";
    copyKey.textContent = "Copy key";
    copyKey.addEventListener("click", () => copyText(item.key, copyKey));
    keyRow.append(key, copyKey);

    const endpointLabel = document.createElement("span");
    endpointLabel.className = "account-license-label";
    endpointLabel.textContent = "Verification URL";
    const endpointRow = document.createElement("div");
    endpointRow.className = "account-license-key-row";
    const endpoint = document.createElement("code");
    endpoint.className = "account-license-key account-license-url";
    endpoint.textContent = item.verificationUrl;
    const copyUrl = document.createElement("button");
    copyUrl.className = "filter-clear account-license-copy";
    copyUrl.type = "button";
    copyUrl.textContent = "Copy URL";
    copyUrl.addEventListener("click", () => copyText(item.verificationUrl, copyUrl));
    endpointRow.append(endpoint, copyUrl);

    const fields = document.createElement("p");
    fields.className = "account-license-fields";
    fields.textContent = item.product === "vortex-anticheat" || item.product === "baseduels"
      ? `Set license.key in config.yml. This key uses a separate ${item.product === "baseduels" ? "BaseDuels" : "Vortex Anti-Cheat"} verifier and binds to the first public server IP that verifies it.`
      : item.product === "essencecore"
        ? "Set verification-url and license-key in license.properties."
        : "Set licenseVerificationUrl and licenseKey in essenceessentials.json.";
    card.append(title, configPath, keyRow, endpointLabel, endpointRow, fields);
    licenses.append(card);
  }
  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "account-empty";
    empty.textContent = "License keys appear here for active BaseDuels, Vortex Anti-Cheat, EssenceCore, and Essence Essentials purchases.";
    licenses.append(empty);
  }
}

async function loadDownloads() {
  if (!supabase || !downloads) return;
  const { data, error } = await supabase.functions.invoke("my-downloads", { body: {} });
  downloads.replaceChildren();
  if (error) {
    if (ownerBadge) ownerBadge.hidden = true;
    if (ownerHistoryLink) ownerHistoryLink.hidden = true;
    if (licenses) {
      licenses.replaceChildren();
      const message = document.createElement("p");
      message.className = "account-empty";
      message.textContent = "License keys could not be loaded. Refresh this page to try again.";
      licenses.append(message);
    }
    setStatus("Your account is signed in. Downloads will appear here once the plugin library is connected.", "pending");
    return;
  }
  if (ownerBadge) ownerBadge.hidden = data?.owner !== true;
  if (ownerHistoryLink) ownerHistoryLink.hidden = data?.owner !== true;
  renderLicenseKeys(data?.licenseKeys || []);
  const accountDownloads = (data?.downloads || []).filter((item) => {
    if (!item?.url || !item?.name || item.kind === "source") return false;
    try {
      const filePath = new URL(item.url, window.location.href).pathname.toLowerCase();
      return item.kind === "texture-pack" ? filePath.endsWith(".zip") : filePath.endsWith(".jar");
    } catch {
      return false;
    }
  });
  for (const item of accountDownloads) {
    const card = document.createElement("article");
    card.className = "account-download-card";
    const title = document.createElement("h3");
    title.textContent = item.name;
    const link = document.createElement("a");
    link.className = "button button-light";
    link.href = item.url;
    link.textContent = item.kind === "texture-pack" ? "Download texture pack ↘" : "Download plugin JAR ↘";
    link.setAttribute("download", "");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.addEventListener("click", () => {
      if (reviewDialog?.showModal) requestAnimationFrame(() => {
        if (!reviewDialog.open) reviewDialog.showModal();
      });
    });
    card.append(title, link);
    downloads.append(card);
  }
  if (!accountDownloads.length) {
    const empty = document.createElement("p");
    empty.className = "account-empty";
    empty.textContent = data?.downloads?.length
      ? "Your download list is updating. Refresh this page in a moment."
      : new URLSearchParams(location.search).get("checkout") === "success"
        ? "Stripe returned you here. Payment confirmation is still arriving; refresh this page in a moment."
        : "No plugin purchases are linked to this account yet.";
    downloads.append(empty);
  }
}

document.querySelectorAll("[data-review-close]").forEach((button) => {
  button.addEventListener("click", () => reviewDialog?.close());
});

reviewDialog?.addEventListener("click", (event) => {
  if (event.target === reviewDialog) reviewDialog.close();
});

async function renderAccount() {
  if (!supabase) {
    if (signinActions) signinActions.hidden = true;
    if (library) library.hidden = true;
    setStatus("Account checkout setup is not active yet.", "error");
    document.querySelectorAll("[data-buy-product]").forEach((button) => {
      button.setAttribute("aria-disabled", "true");
    });
    return;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!status) return;

  if (!session) {
    if (signinActions) signinActions.hidden = false;
    if (signoutButton) signoutButton.hidden = true;
    if (ownerBadge) ownerBadge.hidden = true;
    if (ownerHistoryLink) ownerHistoryLink.hidden = true;
    if (identity) identity.hidden = true;
    if (library) library.hidden = true;
    setStatus("Sign in with Google or Discord. Your first sign-in creates your account.");
    return;
  }

  if (signinActions) signinActions.hidden = true;
  if (signoutButton) signoutButton.hidden = false;
  if (identity) {
    identity.textContent = `Signed in as ${session.user.email || session.user.user_metadata?.full_name || "Base Studios customer"}`;
    identity.hidden = false;
  }
  if (library) library.hidden = false;
  setStatus("Your account is ready.", "success");
  await loadDownloads();

  const requestedSku = new URLSearchParams(location.search).get("buy");
  if (requestedSku && !checkoutStarted) {
    checkoutStarted = true;
    history.replaceState({}, "", "account.html");
    await startCheckout(requestedSku);
  }
}

document.querySelectorAll("[data-buy-product]").forEach((button) => {
  button.addEventListener("click", async () => {
    const targetStatus = button.parentElement?.querySelector("[data-checkout-status]");
    if (!supabase) {
      if (targetStatus) {
        targetStatus.hidden = false;
        targetStatus.textContent = "Account checkout setup is not active yet.";
        targetStatus.dataset.state = "error";
      }
      return;
    }
    button.disabled = true;
    await startCheckout(button.dataset.buyProduct, targetStatus);
    button.disabled = false;
  });
});

document.querySelectorAll("[data-oauth-provider]").forEach((button) => {
  button.addEventListener("click", async () => {
    if (!supabase) return;
    const provider = button.dataset.oauthProvider;
    const buy = new URLSearchParams(location.search).get("buy");
    const redirectTo = new URL("account.html", location.origin);
    if (buy) redirectTo.searchParams.set("buy", buy);
    setStatus(`Opening ${provider === "google" ? "Google" : "Discord"} sign-in…`);
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: redirectTo.toString() },
    });
    if (error) setStatus("Sign-in could not start. Try again or use the other provider.", "error");
  });
});

signoutButton?.addEventListener("click", async () => {
  if (!supabase) return;
  await supabase.auth.signOut();
  if (identity) identity.hidden = true;
  if (ownerBadge) ownerBadge.hidden = true;
    if (ownerHistoryLink) ownerHistoryLink.hidden = true;
  if (downloads) downloads.replaceChildren();
  renderAccount();
});

if (status) {
  if (supabase) {
    supabase.auth.onAuthStateChange(() => { renderAccount(); });
    renderAccount();
  } else {
    renderAccount();
  }
}
