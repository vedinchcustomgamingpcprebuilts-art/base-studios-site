(() => {
  const ACCESS_KEY = "YOUR_WEB3FORMS_ACCESS_KEY";
  const dialog = document.createElement("dialog");
  dialog.className = "support-dialog";
  dialog.id = "support-dialog";
  dialog.setAttribute("aria-labelledby", "support-title");
  dialog.innerHTML = `
    <div class="support-dialog-inner">
      <div class="support-dialog-heading">
        <div><div class="eyebrow"><span class="eyebrow-line"></span> BASE STUDIOS SUPPORT</div><h2 id="support-title">How can we help?</h2></div>
        <button class="support-close" type="button" aria-label="Close support form">&times;</button>
      </div>
      <form class="support-form" novalidate>
        <label for="support-email">Your email <span aria-hidden="true">*</span></label>
        <input id="support-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required autofocus />
        <label for="support-subject">Subject or issue type <span class="support-optional">OPTIONAL</span></label>
        <select id="support-subject" name="subject"><option value="">Choose an issue</option><option>Purchase question</option><option>Plugin setup</option><option>Bug report</option><option>Other</option></select>
        <label for="support-message">Message <span aria-hidden="true">*</span></label>
        <textarea id="support-message" name="message" rows="5" placeholder="Tell us what you need help with..." required></textarea>
        <input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none" />
        <p class="support-status" role="status" aria-live="polite"></p>
        <button class="button button-dark support-submit" type="submit"><span class="support-submit-label">Send message</span><span aria-hidden="true">↗</span></button>
      </form>
    </div>`;
  document.body.append(dialog);

  const form = dialog.querySelector(".support-form");
  const status = dialog.querySelector(".support-status");
  const submitButton = dialog.querySelector(".support-submit");
  const submitLabel = dialog.querySelector(".support-submit-label");
  const closeButton = dialog.querySelector(".support-close");
  let lastTrigger = null;

  document.querySelectorAll("[data-support-open]").forEach((trigger) => {
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-controls", dialog.id);
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      lastTrigger = trigger;
      status.textContent = "";
      status.className = "support-status";
      dialog.showModal();
      dialog.querySelector("#support-email").focus();
    });
  });

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (lastTrigger?.isConnected) lastTrigger.focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.className = "support-status";
    status.textContent = "Sending your message…";
    submitButton.disabled = true;
    submitLabel.textContent = "Sending…";

    try {
      if (ACCESS_KEY === "YOUR_WEB3FORMS_ACCESS_KEY") {
        throw new Error("The support form has not been connected yet.");
      }
      const payload = Object.fromEntries(new FormData(form).entries());
      payload.access_key = ACCESS_KEY;
      payload.subject = payload.subject || "Base Studios Support";
      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) throw new Error("Support form submission failed.");
      form.reset();
      status.classList.add("is-success");
      status.textContent = "Thanks — your message was sent. We’ll reply to your email.";
    } catch (error) {
      console.error("Support form error:", error);
      status.classList.add("is-error");
      status.textContent = ACCESS_KEY === "YOUR_WEB3FORMS_ACCESS_KEY"
        ? "The support form is being set up. Please try again later."
        : "We couldn’t send your message. Please try again in a moment.";
    } finally {
      submitButton.disabled = false;
      submitLabel.textContent = "Send message";
    }
  });
})();