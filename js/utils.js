/* global fb */
(function () {
  function qs(sel, root = document) {
    return root.querySelector(sel);
  }
  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function getParam(name) {
    const u = new URL(window.location.href);
    return u.searchParams.get(name);
  }

  function money(n) {
    const v = Number(n || 0);
    return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  }

  function debounce(fn, wait = 300) {
    let t;
    return (...args) => {
      window.clearTimeout(t);
      t = window.setTimeout(() => fn(...args), wait);
    };
  }

  function toast(type, title, msg) {
    const host = qs("#toastHost");
    if (!host) return;
    const el = document.createElement("div");
    el.className = `toast toast--${type}`;
    el.innerHTML = `<p class="toast__title"></p><p class="toast__msg"></p>`;
    el.querySelector(".toast__title").textContent = title;
    el.querySelector(".toast__msg").textContent = msg || "";
    host.appendChild(el);
    window.setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      window.setTimeout(() => el.remove(), 250);
    }, 3000);
  }

  function confirmModal({ title, message, confirmText = "Confirm", cancelText = "Cancel" }) {
    return new Promise((resolve) => {
      const host = qs("#modalHost");
      if (!host) return resolve(false);
      host.classList.remove("hidden");
      host.setAttribute("aria-hidden", "false");
      host.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal__head">
            <h3 class="modal__title">${escapeHtml(title || "Confirm")}</h3>
            <button class="icon-btn" type="button" data-close="1" aria-label="Close">✕</button>
          </div>
          <div class="modal__body">
            <p class="muted" style="margin:0">${escapeHtml(message || "")}</p>
          </div>
          <div class="modal__foot">
            <button class="btn btn--secondary" type="button" data-cancel="1">${escapeHtml(
              cancelText
            )}</button>
            <button class="btn btn--primary" type="button" data-confirm="1">${escapeHtml(
              confirmText
            )}</button>
          </div>
        </div>
      `;

      const cleanup = (val) => {
        host.classList.add("hidden");
        host.setAttribute("aria-hidden", "true");
        host.innerHTML = "";
        resolve(val);
      };

      host.addEventListener(
        "click",
        (e) => {
          const t = e.target;
          if (!(t instanceof HTMLElement)) return;
          if (t.dataset.confirm) cleanup(true);
          if (t.dataset.cancel || t.dataset.close) cleanup(false);
          if (t === host) cleanup(false);
        },
        { once: true }
      );
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function getDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function setTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("theme", t);
  }
  function initThemeToggle() {
    const saved = localStorage.getItem("theme");
    if (saved) setTheme(saved);
    const btn = qs("#themeToggle");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") || "light";
      setTheme(cur === "dark" ? "light" : "dark");
    });
  }

  function serverTimestamp() {
    if (!window.fb?.firebase?.firestore?.FieldValue?.serverTimestamp) {
      throw new Error("Firebase not initialized. Fix js/firebase-config.js first.");
    }
    return window.fb.firebase.firestore.FieldValue.serverTimestamp();
  }

  function onPageHide(fn) {
    window.addEventListener("pagehide", fn, { once: true });
    // Some environments block unload/beforeunload; pagehide is enough for cleanup.
  }

  window.$u = {
    qs,
    qsa,
    getParam,
    money,
    debounce,
    toast,
    confirmModal,
    escapeHtml,
    getDistanceKm,
    initThemeToggle,
    serverTimestamp,
    onPageHide,
  };
})();

