/* global fb, $u, cartApi, authApi */
(function () {
  const unsub = [];
  const countdownTimers = new Map();
  let restaurant = null;
  let profileCtx = null;

  const STATUS_STEPS = [
    { k: "mon", label: "Mon" },
    { k: "tue", label: "Tue" },
    { k: "wed", label: "Wed" },
    { k: "thu", label: "Thu" },
    { k: "fri", label: "Fri" },
    { k: "sat", label: "Sat" },
    { k: "sun", label: "Sun" },
  ];

  function isOpenNow(openingHours) {
    if (!openingHours) return false;
    const d = new Date();
    const dayMap = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const key = dayMap[d.getDay()];
    const slot = openingHours[key];
    if (!slot?.open || !slot?.close) return false;
    const [oh, om] = slot.open.split(":").map(Number);
    const [ch, cm] = slot.close.split(":").map(Number);
    const nowM = d.getHours() * 60 + d.getMinutes();
    const openM = oh * 60 + om;
    const closeM = ch * 60 + cm;
    if (closeM >= openM) return nowM >= openM && nowM <= closeM;
    // crosses midnight
    return nowM >= openM || nowM <= closeM;
  }

  function mountHeader(r) {
    const host = document.getElementById("restaurantHeader");
    if (!host) return;
    const open = isOpenNow(r.openingHours);
    host.innerHTML = `
      <img class="restaurant-banner" alt="" />
      <div class="restaurant-header__body">
        <div class="restaurant-head">
          <div>
            <img class="restaurant-logo" alt="" />
            <h1 class="restaurant-title"></h1>
            <div class="restaurant-sub"></div>
          </div>
          <div style="display:grid; gap:10px; justify-items:end">
            <button id="favBtn" class="icon-btn" type="button" aria-label="Favorite">♡</button>
            <span class="status-badge ${open ? "is-open" : "is-closed"}">${open ? "Open" : "Closed"}</span>
          </div>
        </div>
        <div class="restaurant-badges">
          <span class="status-badge">⭐ ${Number(r.rating || 0).toFixed(1)} (${Number(r.totalReviews || 0)})</span>
          <span class="status-badge">${Number(r.deliveryTime || 0)} min</span>
          <span class="status-badge">Fee ${$u.money(r.deliveryFee || 0)}</span>
          <span class="status-badge">Min ${$u.money(r.minimumOrder || 0)}</span>
        </div>
      </div>
    `;
    host.querySelector(".restaurant-banner").src = r.bannerImage || "";
    host.querySelector(".restaurant-logo").src = r.logoImage || "";
    host.querySelector(".restaurant-title").textContent = r.name || "Restaurant";
    host.querySelector(".restaurant-sub").textContent = r.cuisineType || "";

    const favBtn = host.querySelector("#favBtn");
    if (favBtn) {
      favBtn.addEventListener("click", async () => {
        const ctx = await authApi.ensureAuth();
        if (!ctx) {
          $u.toast("error", "Login required", "Please login to favorite.");
          return;
        }
        try {
          const userDocRef = fb.db.collection("users").doc(ctx.uid);
          const userSnap = await userDocRef.get();
          const cur = userSnap.data()?.favoriteRestaurantIds || [];
          const has = cur.includes(r.id);
          await userDocRef.set(
            {
              favoriteRestaurantIds: has
                ? fb.firebase.firestore.FieldValue.arrayRemove(r.id)
                : fb.firebase.firestore.FieldValue.arrayUnion(r.id),
            },
            { merge: true }
          );
          $u.toast("success", has ? "Removed favorite" : "Added to favorites", r.name);
        } catch (err) {
          $u.toast("error", "Favorite failed", err?.message || "Try again");
        }
      });
    }
  }

  function groupByCategory(items) {
    const map = new Map();
    items.forEach((it) => {
      const cat = it.category || "Menu";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(it);
    });
    return Array.from(map.entries()).map(([category, list]) => ({ category, list }));
  }

  function mountTabs(groups) {
    const tabs = document.getElementById("menuTabs");
    if (!tabs) return;
    tabs.innerHTML = "";
    groups.forEach((g, idx) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tab" + (idx === 0 ? " is-active" : "");
      b.textContent = g.category;
      b.addEventListener("click", () => {
        document.getElementById(`cat-${slug(g.category)}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      tabs.appendChild(b);
    });

    // active highlight on scroll
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const id = visible.target.getAttribute("data-cat");
        Array.from(tabs.children).forEach((t) => t.classList.toggle("is-active", t.textContent === id));
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: [0.1, 0.25, 0.4] }
    );
    $u.onPageHide(() => obs.disconnect());
    groups.forEach((g) => {
      const sec = document.getElementById(`cat-${slug(g.category)}`);
      if (sec) obs.observe(sec);
    });
  }

  function slug(s) {
    return String(s || "")
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/(^-|-$)/g, "");
  }

  function itemCard(it) {
    const el = document.createElement("div");
    el.className = "item-card";
    el.innerHTML = `
      <img class="item-card__img" alt="" />
      <div class="item-card__body">
        <p class="item-card__name"></p>
        <p class="item-card__desc"></p>
        <div class="item-card__foot">
          <span class="price">${$u.money(it.price || 0)}</span>
          <button class="add-btn" type="button" aria-label="Add">+</button>
        </div>
      </div>
    `;
    el.querySelector("img").src = it.image || "";
    el.querySelector(".item-card__name").textContent = it.name || "Item";
    el.querySelector(".item-card__desc").textContent = it.description || "";

    const addBtn = el.querySelector(".add-btn");
    addBtn.disabled = it.isAvailable === false;
    addBtn.addEventListener("click", async () => {
      if (it.customizations?.length) {
        openCustomizationModal(it);
        return;
      }
      await cartApi.addToCart({
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        itemId: it.id,
        name: it.name,
        price: it.price,
        image: it.image,
        qty: 1,
        customizations: {},
        deliveryFee: restaurant.deliveryFee || 0,
      });
    });
    return el;
  }

  function openCustomizationModal(it) {
    const host = document.getElementById("modalHost");
    if (!host) return;

    const groups = it.customizations || [];
    let qty = 1;
    const chosen = {};
    groups.forEach((g) => {
      if (g.options?.length) chosen[g.name] = g.options[0].label;
    });

    const computeExtra = () => {
      let extra = 0;
      groups.forEach((g) => {
        const opt = (g.options || []).find((o) => o.label === chosen[g.name]);
        extra += Number(opt?.extraPrice || 0);
      });
      return extra;
    };

    const render = () => {
      const extra = computeExtra();
      const total = (Number(it.price || 0) + extra) * qty;
      host.innerHTML = `
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal__head">
            <h3 class="modal__title">${$u.escapeHtml(it.name || "Customize")}</h3>
            <button class="icon-btn" type="button" data-close="1" aria-label="Close">✕</button>
          </div>
          <div class="modal__body">
            <div class="muted" style="margin-bottom:10px">${$u.escapeHtml(it.description || "")}</div>
            <div style="display:grid; gap:12px" id="custGroups"></div>
            <div class="row-between" style="margin-top:14px">
              <div class="muted" style="font-weight:800">Quantity</div>
              <div style="display:flex; gap:8px; align-items:center">
                <button class="icon-btn" type="button" data-q="-">−</button>
                <strong>${qty}</strong>
                <button class="icon-btn" type="button" data-q="+">+</button>
              </div>
            </div>
          </div>
          <div class="modal__foot">
            <button class="btn btn--secondary" type="button" data-cancel="1">Cancel</button>
            <button class="btn btn--primary" type="button" data-add="1">Add • ${$u.money(total)}</button>
          </div>
        </div>
      `;

      const groupHost = host.querySelector("#custGroups");
      groups.forEach((g) => {
        const wrap = document.createElement("div");
        wrap.innerHTML = `<div style="font-weight:900; margin-bottom:6px">${$u.escapeHtml(g.name)}</div>`;
        const box = document.createElement("div");
        box.className = "tabs-row";
        (g.options || []).forEach((o) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "tab" + (chosen[g.name] === o.label ? " is-active" : "");
          b.textContent = `${o.label}${Number(o.extraPrice || 0) ? ` (+${$u.money(o.extraPrice)})` : ""}`;
          b.addEventListener("click", () => {
            chosen[g.name] = o.label;
            render();
          });
          box.appendChild(b);
        });
        wrap.appendChild(box);
        groupHost.appendChild(wrap);
      });

      host.classList.remove("hidden");
      host.setAttribute("aria-hidden", "false");
    };

    render();

    host.addEventListener(
      "click",
      async (e) => {
        const t = e.target;
        if (!(t instanceof HTMLElement)) return;
        if (t === host || t.dataset.cancel || t.dataset.close) closeModal();
        if (t.dataset.q === "-") {
          qty = Math.max(1, qty - 1);
          render();
        }
        if (t.dataset.q === "+") {
          qty += 1;
          render();
        }
        if (t.dataset.add) {
          const extra = computeExtra();
          await cartApi.addToCart({
            restaurantId: restaurant.id,
            restaurantName: restaurant.name,
            itemId: it.id,
            name: it.name,
            price: Number(it.price || 0) + extra,
            image: it.image,
            qty,
            customizations: chosen,
            deliveryFee: restaurant.deliveryFee || 0,
          });
          closeModal();
        }
      },
      { once: true }
    );
  }

  function closeModal() {
    const host = document.getElementById("modalHost");
    if (!host) return;
    host.classList.add("hidden");
    host.setAttribute("aria-hidden", "true");
    host.innerHTML = "";
  }

  function mountMenu(items) {
    const featured = items.filter((i) => i.isFeatured === true && i.isAvailable !== false);
    const featuredSection = document.getElementById("featuredSection");
    const featuredRow = document.getElementById("featuredRow");
    if (featuredSection && featuredRow) {
      featuredRow.innerHTML = "";
      if (featured.length) {
        featuredSection.classList.remove("hidden");
        featured.forEach((it) => featuredRow.appendChild(itemCard(it)));
      } else {
        featuredSection.classList.add("hidden");
      }
    }

    const groups = groupByCategory(items.filter((i) => i.isAvailable !== false));
    mountTabs(groups);
    const host = document.getElementById("menuContainer");
    if (!host) return;
    host.innerHTML = "";
    groups.forEach((g) => {
      const sec = document.createElement("div");
      sec.className = "menu-section";
      sec.id = `cat-${slug(g.category)}`;
      sec.setAttribute("data-cat", g.category);
      sec.innerHTML = `<h3 class="menu-section__title"></h3><div class="list" style="gap:12px" data-list="1"></div>`;
      sec.querySelector("h3").textContent = g.category;
      const list = sec.querySelector('[data-list="1"]');
      g.list.forEach((it) => list.appendChild(itemCard(it)));
      host.appendChild(sec);
    });
  }

  function startCountdown(endTime, element) {
    const id = element.id;
    if (countdownTimers.has(id)) window.clearInterval(countdownTimers.get(id));
    const timer = window.setInterval(() => {
      const now = Date.now();
      const distance = (endTime?.toDate ? endTime.toDate().getTime() : new Date(endTime).getTime()) - now;
      if (distance <= 0) {
        window.clearInterval(timer);
        element.textContent = "Deal Expired";
        element.closest(".deal-card")?.remove();
        $u.toast("warning", "Deal expired", "");
        return;
      }
      const hours = Math.floor(distance / 3_600_000);
      const mins = Math.floor((distance % 3_600_000) / 60_000);
      const secs = Math.floor((distance % 60_000) / 1000);
      element.textContent = `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }, 1000);
    countdownTimers.set(id, timer);
  }

  function mountDeals(deals) {
    const sec = document.getElementById("dealsSection");
    const row = document.getElementById("dealsRow");
    if (!sec || !row) return;
    row.innerHTML = "";
    if (!deals.length) {
      sec.classList.add("hidden");
      return;
    }
    sec.classList.remove("hidden");
    deals.forEach((d, idx) => {
      const el = document.createElement("div");
      el.className = "deal-card";
      const discountPercent =
        d.discountPercent != null
          ? Number(d.discountPercent)
          : d.originalPrice
            ? Math.round(((Number(d.originalPrice) - Number(d.discountedPrice)) / Number(d.originalPrice)) * 100)
            : 0;
      const timerId = `dealTimer-${d.id || idx}`;
      el.innerHTML = `
        <img class="deal-card__img" alt="" />
        <div class="deal-card__body">
          <div class="row-between">
            <strong>${$u.escapeHtml(d.title || "Deal")}</strong>
            <span class="pill">-${discountPercent}%</span>
          </div>
          <div class="muted" style="font-size:12px">${$u.escapeHtml(d.description || "")}</div>
          <div class="row-between">
            <div>
              <span class="strike">${$u.money(d.originalPrice || 0)}</span>
              <strong style="margin-left:8px">${$u.money(d.discountedPrice || 0)}</strong>
            </div>
            <span id="${timerId}" class="countdown"></span>
          </div>
        </div>
      `;
      el.querySelector("img").src = d.image || "";
      row.appendChild(el);
      startCountdown(d.endTime, el.querySelector(`#${timerId}`));
    });
  }

  async function canWriteReview({ restaurantId, customerId }) {
    const snap = await fb.db
      .collection("orders")
      .where("restaurantId", "==", restaurantId)
      .where("customerId", "==", customerId)
      .where("status", "==", "delivered")
      .limit(1)
      .get();
    return !snap.empty;
  }

  function mountReviews(restaurantId) {
    const sum = document.getElementById("reviewsSummary");
    const list = document.getElementById("reviewsList");
    if (!sum || !list) return;
    const off = fb.db
      .collection("reviews")
      .where("restaurantId", "==", restaurantId)
      .orderBy("createdAt", "desc")
      .limit(50)
      .onSnapshot(
        (snap) => {
          const reviews = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          const avg = reviews.length ? reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length : 0;
          const breakdown = [1, 2, 3, 4, 5].map((n) => ({
            n,
            c: reviews.filter((r) => Number(r.rating || 0) === n).length,
          }));
          sum.innerHTML = `
            <div class="row-between">
              <div><strong style="font-size:24px">${avg.toFixed(1)}</strong> <span class="muted">/ 5</span></div>
              <div class="muted">${reviews.length} reviews</div>
            </div>
            <div style="display:grid; gap:6px; margin-top:10px">
              ${breakdown
                .reverse()
                .map((b) => `<div class="row-between"><span class="muted">${b.n}★</span><strong>${b.c}</strong></div>`)
                .join("")}
            </div>
          `;

          list.innerHTML = "";
          reviews.forEach((r) => {
            const el = document.createElement("div");
            const dt = r.createdAt?.toDate ? r.createdAt.toDate() : null;
            el.className = "review";
            el.innerHTML = `
              <div class="review__head">
                <div>
                  <div class="review__name">${$u.escapeHtml(r.customerName || "Customer")}</div>
                  <div class="muted" style="font-size:12px">⭐ ${Number(r.rating || 0).toFixed(1)}</div>
                </div>
                <div class="review__date">${dt ? dt.toLocaleDateString() : ""}</div>
              </div>
              <p class="review__comment">${$u.escapeHtml(r.comment || "")}</p>
            `;
            list.appendChild(el);
          });
          if (!reviews.length) list.innerHTML = `<div class="muted">No reviews yet.</div>`;
        },
        (err) => $u.toast("error", "Reviews failed", err?.message || "Try again")
      );
    unsub.push(off);
  }

  async function init() {
    $u.initThemeToggle();
    cartApi.updateBadge();
    const id = $u.getParam("id");
    if (!id) {
      $u.toast("error", "Missing restaurant", "No restaurant id provided.");
      window.location.href = "./index.html";
      return;
    }

    // optional: fetch profile for review eligibility
    const u = await authApi.ensureAuth();
    if (u) {
      const prof = await authApi.getUserDoc(u.uid);
      profileCtx = { uid: u.uid, prof };
    }

    const offR = fb.db
      .collection("restaurants")
      .doc(id)
      .onSnapshot(
        (snap) => {
          if (!snap.exists) {
            $u.toast("error", "Not found", "Restaurant does not exist.");
            window.location.href = "./index.html";
            return;
          }
          restaurant = { id: snap.id, ...snap.data() };
          mountHeader(restaurant);
        },
        (err) => $u.toast("error", "Restaurant failed", err?.message || "Try again")
      );
    unsub.push(offR);

    const offMenu = fb.db
      .collection("menu_items")
      .where("restaurantId", "==", id)
      .orderBy("createdAt", "desc")
      .onSnapshot(
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          mountMenu(items);
        },
        (err) => $u.toast("error", "Menu failed", err?.message || "Try again")
      );
    unsub.push(offMenu);

    const offDeals = fb.db
      .collection("deals")
      .where("restaurantId", "==", id)
      .where("isActive", "==", true)
      .onSnapshot(
        (snap) => {
          const deals = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((d) => {
              const now = Date.now();
              const s = d.startTime?.toDate ? d.startTime.toDate().getTime() : new Date(d.startTime || 0).getTime();
              const e = d.endTime?.toDate ? d.endTime.toDate().getTime() : new Date(d.endTime || 0).getTime();
              return now >= s && now <= e;
            });
          mountDeals(deals);
        },
        (err) => $u.toast("error", "Deals failed", err?.message || "Try again")
      );
    unsub.push(offDeals);

    mountReviews(id);

    const writeBtn = document.getElementById("writeReviewBtn");
    if (writeBtn && profileCtx?.prof?.role === "customer") {
      const allowed = await canWriteReview({ restaurantId: id, customerId: profileCtx.uid });
      writeBtn.classList.toggle("hidden", !allowed);
      writeBtn.addEventListener("click", () => openReviewModal(id));
    }
  }

  function openReviewModal(restaurantId) {
    const host = document.getElementById("modalHost");
    if (!host) return;
    let rating = 5;
    let comment = "";
    host.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal__head">
          <h3 class="modal__title">Write a Review</h3>
          <button class="icon-btn" type="button" data-close="1" aria-label="Close">✕</button>
        </div>
        <div class="modal__body">
          <div class="form">
            <div class="form__row">
              <label class="label">Rating</label>
              <select id="revRating" class="input">
                <option value="5">5</option>
                <option value="4">4</option>
                <option value="3">3</option>
                <option value="2">2</option>
                <option value="1">1</option>
              </select>
            </div>
            <div class="form__row">
              <label class="label">Comment</label>
              <textarea id="revComment" class="input" rows="4" placeholder="Share details..."></textarea>
            </div>
          </div>
        </div>
        <div class="modal__foot">
          <button class="btn btn--secondary" type="button" data-cancel="1">Cancel</button>
          <button class="btn btn--primary" type="button" data-submit="1">Submit</button>
        </div>
      </div>
    `;
    host.classList.remove("hidden");
    host.setAttribute("aria-hidden", "false");

    host.addEventListener(
      "click",
      async (e) => {
        const t = e.target;
        if (!(t instanceof HTMLElement)) return;
        if (t === host || t.dataset.cancel || t.dataset.close) closeModal();
        if (t.dataset.submit) {
          rating = Number(document.getElementById("revRating").value);
          comment = document.getElementById("revComment").value.trim();
          try {
            const orderSnap = await fb.db
              .collection("orders")
              .where("restaurantId", "==", restaurantId)
              .where("customerId", "==", profileCtx.uid)
              .where("status", "==", "delivered")
              .orderBy("createdAt", "desc")
              .limit(1)
              .get();
            if (orderSnap.empty) {
              $u.toast("error", "Not allowed", "You can review after delivery.");
              closeModal();
              return;
            }
            const orderId = orderSnap.docs[0].id;
            await fb.db.collection("reviews").add({
              orderId,
              restaurantId,
              customerId: profileCtx.uid,
              customerName: profileCtx.prof?.name || "",
              rating,
              comment,
              images: [],
              vendorReply: "",
              createdAt: $u.serverTimestamp(),
            });
            $u.toast("success", "Review submitted", "Thanks for your feedback.");
          } catch (err) {
            $u.toast("error", "Review failed", err?.message || "Try again");
          } finally {
            closeModal();
          }
        }
      },
      { once: true }
    );
  }

  document.addEventListener("DOMContentLoaded", init);
  $u.onPageHide(() => {
    unsub.splice(0).forEach((u) => u && u());
    countdownTimers.forEach((t) => window.clearInterval(t));
    countdownTimers.clear();
  });
})();

