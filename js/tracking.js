/* global fb, $u, authApi, L */
(function () {
  const unsub = [];
  let map = null;
  let markers = { restaurant: null, customer: null, rider: null };
  let riderAnim = { lat: null, lng: null, t: null };

  const steps = [
    { k: "pending", label: "Order Placed" },
    { k: "accepted", label: "Accepted by Restaurant" },
    { k: "preparing", label: "Being Prepared" },
    { k: "ready", label: "Ready for Pickup" },
    { k: "assigned", label: "Rider Assigned" },
    { k: "picked", label: "Picked Up" },
    { k: "ontheway", label: "On the Way" },
    { k: "delivered", label: "Delivered" },
  ];

  function renderTimeline(status) {
    const host = document.getElementById("statusTimeline");
    if (!host) return;
    const idx = steps.findIndex((s) => s.k === status);
    host.innerHTML = "";
    steps.forEach((s, i) => {
      const el = document.createElement("div");
      const done = i <= idx;
      const isCur = i === idx;
      el.className = "list__item";
      el.style.borderColor = done ? "rgba(255,75,58,.45)" : "var(--border)";
      el.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px">
          <span class="badge" style="background:${done ? "var(--primary)" : "var(--border)"}; color:${
        done ? "white" : "var(--muted)"
      }">${done ? "✓" : "•"}</span>
          <div>
            <strong>${$u.escapeHtml(s.label)}</strong>
            <div class="muted" style="font-size:12px">${$u.escapeHtml(s.k)}</div>
          </div>
        </div>
        <div style="font-weight:900; color:${isCur ? "var(--primary)" : "var(--muted)"}">${
        isCur ? "Now" : done ? "Done" : ""
      }</div>
      `;
      if (isCur) {
        el.animate([{ transform: "scale(1)" }, { transform: "scale(1.01)" }, { transform: "scale(1)" }], {
          duration: 900,
          iterations: Infinity,
        });
      }
      host.appendChild(el);
    });
  }

  function initMap() {
    const el = document.getElementById("map");
    if (!el) return;
    map = L.map(el, { zoomControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
    }).addTo(map);
    map.setView([24.8607, 67.0011], 12); // default
  }

  function setPin(which, lat, lng, label) {
    if (!map) return;
    if (markers[which]) {
      markers[which].setLatLng([lat, lng]);
    } else {
      markers[which] = L.marker([lat, lng]).addTo(map);
      if (label) markers[which].bindPopup(label);
    }
  }

  function fitPins() {
    if (!map) return;
    const pts = Object.values(markers)
      .filter(Boolean)
      .map((m) => m.getLatLng());
    if (!pts.length) return;
    const bounds = L.latLngBounds(pts);
    map.fitBounds(bounds.pad(0.25));
  }

  function animateRiderTo(lat, lng) {
    if (!map || !markers.rider) return;
    const from = markers.rider.getLatLng();
    const to = L.latLng(lat, lng);
    const start = performance.now();
    const dur = 700;
    if (riderAnim.t) cancelAnimationFrame(riderAnim.t);

    const step = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const cur = L.latLng(from.lat + (to.lat - from.lat) * p, from.lng + (to.lng - from.lng) * p);
      markers.rider.setLatLng(cur);
      if (p < 1) riderAnim.t = requestAnimationFrame(step);
    };
    riderAnim.t = requestAnimationFrame(step);
  }

  async function mount() {
    $u.initThemeToggle();
    const ctx = await authApi.ensureAuth();
    if (!ctx) {
      $u.toast("error", "Login required", "Please login to view tracking.");
      window.location.href = "./login.html";
      return;
    }

    initMap();
    const orderId = $u.getParam("orderId");
    if (!orderId) {
      $u.toast("error", "Missing order", "No orderId provided.");
      window.location.href = "./customer-dashboard.html#orders";
      return;
    }

    const off = fb.db
      .collection("orders")
      .doc(orderId)
      .onSnapshot(
        async (snap) => {
          if (!snap.exists) {
            $u.toast("error", "Not found", "Order does not exist.");
            return;
          }
          const o = { id: snap.id, ...snap.data() };
          renderTimeline(o.status);
          renderDetails(o);

          // customer pin
          if (o.deliveryAddress?.lat != null && o.deliveryAddress?.lng != null) {
            setPin("customer", o.deliveryAddress.lat, o.deliveryAddress.lng, "Delivery");
          }

          // restaurant pin
          if (o.restaurantId) {
            const rSnap = await fb.db.collection("restaurants").doc(o.restaurantId).get();
            const r = rSnap.data();
            if (r?.location?.lat != null && r?.location?.lng != null) {
              setPin("restaurant", r.location.lat, r.location.lng, r.name || "Restaurant");
            }
          }

          // rider realtime
          if (o.riderId) listenRider(o.riderId);

          fitPins();
        },
        (err) => $u.toast("error", "Tracking failed", err?.message || "Try again")
      );
    unsub.push(off);
  }

  function renderDetails(o) {
    const host = document.getElementById("orderDetails");
    if (!host) return;
    host.innerHTML = `
      <div class="list">
        <div class="list__item"><span>Status</span><strong>${$u.escapeHtml(o.status || "")}</strong></div>
        <div class="list__item"><span>Total</span><strong>${$u.money(o.totalPrice || 0)}</strong></div>
        <div class="list__item"><span>Restaurant</span><strong>${$u.escapeHtml(o.restaurantId || "")}</strong></div>
        <div class="list__item"><span>Rider</span><strong>${$u.escapeHtml(o.riderId || "—")}</strong></div>
      </div>
      <h4 style="margin:14px 0 10px">Items</h4>
      <div class="list">
        ${(o.items || [])
          .map(
            (it) =>
              `<div class="list__item"><span>${$u.escapeHtml(it.name || "")} <span class="muted">x${Number(
                it.qty || 0
              )}</span></span><strong>${$u.money(Number(it.price || 0) * Number(it.qty || 0))}</strong></div>`
          )
          .join("")}
      </div>
    `;
  }

  function listenRider(riderId) {
    // prevent multiple rider listeners
    if (unsub.some((u) => u && u._rider === riderId)) return;
    const off = fb.db
      .collection("riders")
      .doc(riderId)
      .onSnapshot(
        (snap) => {
          if (!snap.exists) return;
          const r = snap.data();
          const lat = r.currentLocation?.lat;
          const lng = r.currentLocation?.lng;
          if (lat == null || lng == null) return;
          if (!markers.rider) {
            setPin("rider", lat, lng, "Rider");
            fitPins();
          } else {
            animateRiderTo(lat, lng);
          }
        },
        (err) => $u.toast("error", "Rider location failed", err?.message || "Try again")
      );
    off._rider = riderId;
    unsub.push(off);
  }

  document.addEventListener("DOMContentLoaded", mount);
  $u.onPageHide(() => {
    unsub.splice(0).forEach((u) => u && u());
    if (riderAnim.t) cancelAnimationFrame(riderAnim.t);
  });
})();

