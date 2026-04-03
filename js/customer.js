/* global fb, $u, authApi, cartApi */
(function () {
  const unsub = [];

  async function init() {
    $u.initThemeToggle();
    cartApi.updateBadge();
    const ctx = await authApi.requireRole(["customer"]);
    if (!ctx) return;

    const userRef = fb.db.collection("users").doc(ctx.user.uid);
    const offUser = userRef.onSnapshot((snap) => {
      const u = snap.data() || {};
      const n = document.getElementById("pName");
      const p = document.getElementById("pPhone");
      const a = document.getElementById("pAddress");
      if (n) n.value = u.name || "";
      if (p) p.value = u.phone || "";
      if (a) a.value = u.address || "";
      renderAddresses(u.savedAddresses || []);
      renderFavorites(u.favoriteRestaurantIds || []);
    });
    unsub.push(offUser);

    const profileForm = document.getElementById("profileForm");
    if (profileForm) {
      profileForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await userRef.set(
            {
              name: document.getElementById("pName").value.trim(),
              phone: document.getElementById("pPhone").value.trim(),
              address: document.getElementById("pAddress").value.trim(),
              updatedAt: $u.serverTimestamp(),
            },
            { merge: true }
          );
          $u.toast("success", "Profile saved", "");
        } catch (err) {
          $u.toast("error", "Save failed", err?.message || "Try again");
        }
      });
    }

    const addressForm = document.getElementById("addressForm");
    if (addressForm) {
      addressForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const entry = {
          label: document.getElementById("addrLabel").value.trim(),
          address: document.getElementById("addrText").value.trim(),
          lat: Number(document.getElementById("addrLat").value),
          lng: Number(document.getElementById("addrLng").value),
        };
        if (!entry.label || !entry.address || !Number.isFinite(entry.lat) || !Number.isFinite(entry.lng)) {
          $u.toast("error", "Invalid address", "Fill all fields.");
          return;
        }
        try {
          await userRef.set(
            { savedAddresses: fb.firebase.firestore.FieldValue.arrayUnion(entry) },
            { merge: true }
          );
          addressForm.reset();
          $u.toast("success", "Address saved", "");
        } catch (err) {
          $u.toast("error", "Save failed", err?.message || "Try again");
        }
      });
    }

    const offOrders = fb.db
      .collection("orders")
      .where("customerId", "==", ctx.user.uid)
      .orderBy("createdAt", "desc")
      .onSnapshot(
        (snap) => {
          const host = document.getElementById("orderHistory");
          if (!host) return;
          host.innerHTML = "";
          const orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          orders.forEach((o) => {
            const el = document.createElement("div");
            el.className = "list__item";
            el.innerHTML = `
              <div>
                <strong>${$u.escapeHtml(o.restaurantId || "")}</strong>
                <div class="muted" style="font-size:12px">${$u.escapeHtml(o.status || "")}</div>
              </div>
              <div style="display:flex; gap:10px; align-items:center">
                <strong>${$u.money(o.totalPrice || 0)}</strong>
                <a class="btn btn--secondary" href="./tracking.html?orderId=${encodeURIComponent(o.id)}">Track</a>
              </div>
            `;
            host.appendChild(el);
          });
          if (!orders.length) host.innerHTML = `<div class="muted">No orders yet.</div>`;
        },
        (err) => $u.toast("error", "Orders failed", err?.message || "Try again")
      );
    unsub.push(offOrders);
  }

  function renderAddresses(list) {
    const host = document.getElementById("addressList");
    if (!host) return;
    host.innerHTML = "";
    list.forEach((a) => {
      const el = document.createElement("div");
      el.className = "list__item";
      el.innerHTML = `<div><strong>${$u.escapeHtml(a.label || "")}</strong><div class="muted" style="font-size:12px">${$u.escapeHtml(
        a.address || ""
      )}</div></div><div class="muted" style="font-size:12px">${a.lat}, ${a.lng}</div>`;
      host.appendChild(el);
    });
    if (!list.length) host.innerHTML = `<div class="muted">No saved addresses.</div>`;
  }

  async function renderFavorites(ids) {
    const host = document.getElementById("favoriteRestaurants");
    if (!host) return;
    host.innerHTML = "";
    if (!ids.length) {
      host.innerHTML = `<div class="muted">No favorites yet.</div>`;
      return;
    }
    const chunks = [];
    for (let i = 0; i < ids.length; i += 10) chunks.push(ids.slice(i, i + 10));
    for (const c of chunks) {
      const snap = await fb.db
        .collection("restaurants")
        .where(fb.firebase.firestore.FieldPath.documentId(), "in", c)
        .get();
      snap.docs.forEach((d) => {
        const r = { id: d.id, ...d.data() };
        const el = document.createElement("div");
        el.className = "restaurant-tile";
        el.innerHTML = `
          <img class="restaurant-tile__img" alt="" />
          <div class="restaurant-tile__body">
            <div class="row-between">
              <strong style="font-size:14px"></strong>
              <span class="pill">⭐ ${Number(r.rating || 0).toFixed(1)}</span>
            </div>
            <div class="muted" style="font-size:12px">${$u.escapeHtml(r.cuisineType || "")}</div>
          </div>
        `;
        el.querySelector("img").src = r.bannerImage || "";
        el.querySelector("strong").textContent = r.name || "Restaurant";
        el.onclick = () => (window.location.href = `./restaurant.html?id=${encodeURIComponent(r.id)}`);
        host.appendChild(el);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", init);
  $u.onPageHide(() => unsub.splice(0).forEach((u) => u && u()));
})();

