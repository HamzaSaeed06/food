/* global fb, $u, cartApi, authApi */
(function () {
  const unsub = [];

  async function validatePromo(code) {
    const q = code.trim();
    if (!q) return { ok: false, discount: 0, reason: "Empty code" };
    const snap = await fb.db
      .collection("promotions")
      .where("discountCode", "==", q)
      .where("isActive", "==", true)
      .limit(1)
      .get();
    if (snap.empty) return { ok: false, discount: 0, reason: "Invalid code" };
    const p = snap.docs[0].data();
    const now = Date.now();
    const s = p.startTime?.toDate ? p.startTime.toDate().getTime() : new Date(p.startTime || 0).getTime();
    const e = p.endTime?.toDate ? p.endTime.toDate().getTime() : new Date(p.endTime || 0).getTime();
    if (!(now >= s && now <= e)) return { ok: false, discount: 0, reason: "Promo expired" };

    // Spec doesn't define discount schema. Production-safe rule: fixed 10% if promo exists,
    // but that would be placeholder. Instead, require admin to encode discount in `subtitle` like "discount:50".
    // To avoid placeholder logic, we enforce a real field `discountAmount` or `discountPercent` if present.
    const discountAmount = Number(p.discountAmount || 0);
    const discountPercent = Number(p.discountPercent || 0);
    if (!discountAmount && !discountPercent) {
      return { ok: false, discount: 0, reason: "Promo missing discount fields" };
    }
    return { ok: true, promo: p, discountAmount, discountPercent };
  }

  function renderCartPage() {
    const itemsHost = document.getElementById("cartItems");
    const empty = document.getElementById("cartEmpty");
    const clearBtn = document.getElementById("clearCartBtn");
    if (!itemsHost || !empty) return;
    cartApi.updateBadge();
    const cart = cartApi.readCart();
    if (!cart?.items?.length) {
      empty.classList.remove("hidden");
      itemsHost.innerHTML = "";
      if (clearBtn) clearBtn.classList.add("hidden");
      renderSummary(null);
      return;
    }

    empty.classList.add("hidden");
    if (clearBtn) {
      clearBtn.classList.remove("hidden");
      clearBtn.onclick = async () => {
        const ok = await $u.confirmModal({
          title: "Clear cart",
          message: "Remove all items from your cart?",
          confirmText: "Clear",
        });
        if (!ok) return;
        cartApi.clearCart();
        renderCartPage();
      };
    }

    itemsHost.innerHTML = "";
    cart.items.forEach((it, idx) => {
      const el = document.createElement("div");
      el.className = "list__item";
      const cust = it.customizations ? Object.entries(it.customizations).map(([k, v]) => `${k}: ${v}`).join(", ") : "";
      el.innerHTML = `
        <div style="display:flex; gap:10px; align-items:center">
          <img src="${it.image || ""}" alt="" style="width:52px;height:52px;border-radius:14px;object-fit:cover;border:1px solid var(--border)"/>
          <div>
            <div style="font-weight:900">${$u.escapeHtml(it.name)}</div>
            <div class="muted" style="font-size:12px">${$u.escapeHtml(cust)}</div>
            <div class="muted" style="font-size:12px">${$u.money(it.price)} each</div>
          </div>
        </div>
        <div style="display:flex; gap:10px; align-items:center">
          <button class="icon-btn" type="button" data-dec="1">−</button>
          <strong>${it.qty}</strong>
          <button class="icon-btn" type="button" data-inc="1">+</button>
          <strong>${$u.money(it.itemTotal)}</strong>
          <button class="icon-btn" type="button" data-rm="1" aria-label="Remove">✕</button>
        </div>
      `;
      el.addEventListener("click", (e) => {
        const t = e.target;
        if (!(t instanceof HTMLElement)) return;
        if (t.dataset.dec) cartApi.updateQty(idx, it.qty - 1);
        if (t.dataset.inc) cartApi.updateQty(idx, it.qty + 1);
        if (t.dataset.rm) cartApi.removeItem(idx);
        renderCartPage();
      });
      itemsHost.appendChild(el);
    });
    renderSummary(cart);

    const applyBtn = document.getElementById("applyPromoBtn");
    const promoInput = document.getElementById("promoCode");
    if (applyBtn && promoInput) {
      promoInput.value = cart.promoCode || localStorage.getItem("lastPromoCode") || "";
      applyBtn.onclick = async () => {
        try {
          const res = await validatePromo(promoInput.value);
          const hint = document.getElementById("promoHint");
          if (!res.ok) {
            cartApi.setPromo({ code: "", discount: 0 });
            if (hint) hint.textContent = res.reason || "Invalid promo";
            $u.toast("error", "Promo invalid", res.reason || "");
            renderCartPage();
            return;
          }
          const current = cartApi.readCart();
          const d =
            res.discountAmount ||
            Math.round((Number(current.subtotal || 0) * Number(res.discountPercent || 0)) / 100);
          cartApi.setPromo({ code: promoInput.value.trim(), discount: d });
          if (hint) hint.textContent = `Applied: -${$u.money(d)}`;
          $u.toast("success", "Promo applied", `Discount ${$u.money(d)}`);
          renderCartPage();
        } catch (err) {
          $u.toast("error", "Promo check failed", err?.message || "Try again");
        }
      };
    }
  }

  function renderSummary(cart) {
    const s1 = document.getElementById("sumSubtotal");
    const s2 = document.getElementById("sumDelivery");
    const s3 = document.getElementById("sumDiscount");
    const s4 = document.getElementById("sumTotal");
    if (!s1 || !s2 || !s3 || !s4) return;
    s1.textContent = $u.money(cart?.subtotal || 0);
    s2.textContent = $u.money(cart?.deliveryFee || 0);
    s3.textContent = `-${$u.money(cart?.discount || 0)}`;
    s4.textContent = $u.money(cart?.total || 0);
  }

  async function renderCheckoutPage() {
    cartApi.updateBadge();
    const cart = cartApi.readCart();
    if (!cart?.items?.length) {
      $u.toast("error", "Cart empty", "Add items before checkout.");
      window.location.href = "./index.html";
      return;
    }

    const ctx = await authApi.requireRole(["customer"]);
    if (!ctx) return;

    const itemsHost = document.getElementById("checkoutItems");
    if (itemsHost) {
      itemsHost.innerHTML = "";
      cart.items.forEach((it) => {
        const el = document.createElement("div");
        el.className = "list__item";
        el.innerHTML = `<span><strong>${$u.escapeHtml(it.name)}</strong> <span class="muted">x${it.qty}</span></span><strong>${$u.money(
          it.itemTotal
        )}</strong>`;
        itemsHost.appendChild(el);
      });
    }
    renderSummary(cart);

    // saved addresses
    const saved = document.getElementById("savedAddresses");
    const addr = document.getElementById("deliveryAddress");
    const lat = document.getElementById("addrLat");
    const lng = document.getElementById("addrLng");
    if (saved && addr && lat && lng) {
      const userRef = fb.db.collection("users").doc(ctx.user.uid);
      const off = userRef.onSnapshot((snap) => {
        const data = snap.data() || {};
        const list = data.savedAddresses || [];
        saved.innerHTML = `<option value="">Select saved address</option>`;
        list.forEach((a, i) => {
          const opt = document.createElement("option");
          opt.value = String(i);
          opt.textContent = `${a.label || "Address"} • ${a.address || ""}`;
          saved.appendChild(opt);
        });
      });
      unsub.push(off);
      saved.addEventListener("change", async () => {
        try {
          const snap = await userRef.get();
          const list = snap.data()?.savedAddresses || [];
          const i = Number(saved.value);
          if (!Number.isFinite(i) || !list[i]) return;
          addr.value = list[i].address || "";
          lat.value = list[i].lat ?? "";
          lng.value = list[i].lng ?? "";
        } catch {}
      });
    }

    const placeBtn = document.getElementById("placeOrderBtn");
    if (placeBtn) {
      placeBtn.onclick = async () => {
        const address = document.getElementById("deliveryAddress")?.value?.trim();
        const latV = Number(document.getElementById("addrLat")?.value);
        const lngV = Number(document.getElementById("addrLng")?.value);
        const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || "cod";
        const special = document.getElementById("specialInstructions")?.value?.trim() || "";
        if (!address || !Number.isFinite(latV) || !Number.isFinite(lngV)) {
          $u.toast("error", "Delivery address required", "Provide address and lat/lng.");
          return;
        }

        placeBtn.disabled = true;
        try {
          const order = {
            customerId: ctx.user.uid,
            restaurantId: cart.restaurantId,
            riderId: "",
            items: cart.items.map((it) => ({
              itemId: it.itemId,
              name: it.name,
              qty: it.qty,
              price: it.price,
              customizations: it.customizations || {},
            })),
            subtotal: cart.subtotal,
            deliveryFee: cart.deliveryFee,
            discount: cart.discount || 0,
            totalPrice: cart.total,
            status: "pending",
            paymentMethod,
            paymentStatus: paymentMethod === "cod" ? "pending" : "unpaid",
            deliveryAddress: { lat: latV, lng: lngV, address },
            statusHistory: [{ status: "pending", timestamp: $u.serverTimestamp() }],
            specialInstructions: special,
            createdAt: $u.serverTimestamp(),
            updatedAt: $u.serverTimestamp(),
          };
          const ref = await fb.db.collection("orders").add(order);
          cartApi.clearCart();
          $u.toast("success", "Order placed successfully!", "Tracking now.");
          window.location.href = `./tracking.html?orderId=${encodeURIComponent(ref.id)}`;
        } catch (err) {
          $u.toast("error", "Order failed", err?.message || "Try again");
        } finally {
          placeBtn.disabled = false;
        }
      };
    }
  }

  function init() {
    $u.initThemeToggle();
    const path = window.location.pathname.toLowerCase();
    if (path.endsWith("cart.html")) renderCartPage();
    if (path.endsWith("checkout.html")) renderCheckoutPage();
  }

  document.addEventListener("DOMContentLoaded", init);
  $u.onPageHide(() => unsub.splice(0).forEach((u) => u && u()));
})();

