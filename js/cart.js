/* global $u */
(function () {
  const KEY = "cart";

  function readCart() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeCart(cart) {
    localStorage.setItem(KEY, JSON.stringify(cart));
    updateBadge();
  }

  function clearCart() {
    localStorage.removeItem(KEY);
    updateBadge();
  }

  function getItemCount(cart) {
    if (!cart?.items?.length) return 0;
    return cart.items.reduce((sum, it) => sum + Number(it.qty || 0), 0);
  }

  function updateBadge() {
    const badge = document.getElementById("cartBadge");
    if (!badge) return;
    const cart = readCart();
    const count = getItemCount(cart);
    badge.textContent = String(count);
    badge.classList.toggle("hidden", count <= 0);
  }

  function normalizeCustomizations(customizations) {
    if (!customizations) return {};
    const out = {};
    Object.keys(customizations).forEach((k) => {
      out[k] = customizations[k];
    });
    return out;
  }

  function sameCustomizations(a, b) {
    const ka = Object.keys(a || {});
    const kb = Object.keys(b || {});
    if (ka.length !== kb.length) return false;
    return ka.every((k) => a[k] === b[k]);
  }

  async function ensureRestaurantOrConfirm({ restaurantId, restaurantName }) {
    const cart = readCart();
    if (!cart || !cart.restaurantId) return true;
    if (cart.restaurantId === restaurantId) return true;

    const ok = await $u.confirmModal({
      title: "Clear cart?",
      message: `Your cart has items from ${cart.restaurantName}. Clear it and add from ${restaurantName}?`,
      confirmText: "Clear & Add",
      cancelText: "Cancel",
    });
    if (!ok) return false;
    clearCart();
    return true;
  }

  async function addToCart({
    restaurantId,
    restaurantName,
    itemId,
    name,
    price,
    image,
    qty = 1,
    customizations = {},
    deliveryFee = 0,
  }) {
    const allowed = await ensureRestaurantOrConfirm({ restaurantId, restaurantName });
    if (!allowed) return false;

    const cart = readCart() || {
      restaurantId,
      restaurantName,
      items: [],
      subtotal: 0,
      deliveryFee: Number(deliveryFee || 0),
      discount: 0,
      promoCode: "",
      total: 0,
    };

    cart.restaurantId = restaurantId;
    cart.restaurantName = restaurantName;
    cart.deliveryFee = Number(deliveryFee || 0);

    const normCust = normalizeCustomizations(customizations);
    const existing = cart.items.find(
      (it) => it.itemId === itemId && sameCustomizations(it.customizations, normCust)
    );

    if (existing) {
      existing.qty += qty;
      existing.itemTotal = existing.qty * existing.price;
    } else {
      cart.items.push({
        itemId,
        name,
        price: Number(price || 0),
        image: image || "",
        qty,
        customizations: normCust,
        itemTotal: Number(price || 0) * qty,
      });
    }

    recompute(cart);
    writeCart(cart);
    $u.toast("success", "Item added to cart", name);
    return true;
  }

  function updateQty(index, qty) {
    const cart = readCart();
    if (!cart?.items?.[index]) return;
    cart.items[index].qty = Math.max(1, Number(qty || 1));
    cart.items[index].itemTotal = cart.items[index].qty * cart.items[index].price;
    recompute(cart);
    writeCart(cart);
  }

  function removeItem(index) {
    const cart = readCart();
    if (!cart?.items?.[index]) return;
    cart.items.splice(index, 1);
    if (cart.items.length === 0) {
      clearCart();
      return;
    }
    recompute(cart);
    writeCart(cart);
  }

  function recompute(cart) {
    cart.subtotal = cart.items.reduce((sum, it) => sum + Number(it.itemTotal || 0), 0);
    cart.discount = Number(cart.discount || 0);
    cart.total = Math.max(0, cart.subtotal + Number(cart.deliveryFee || 0) - cart.discount);
  }

  function setPromo({ code, discount }) {
    const cart = readCart();
    if (!cart) return;
    cart.promoCode = code || "";
    cart.discount = Number(discount || 0);
    recompute(cart);
    writeCart(cart);
  }

  window.cartApi = {
    readCart,
    writeCart,
    clearCart,
    updateBadge,
    addToCart,
    updateQty,
    removeItem,
    setPromo,
  };

  document.addEventListener("DOMContentLoaded", updateBadge);
})();

