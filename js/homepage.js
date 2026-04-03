/* global fb, $u */
(function () {
  const unsub = [];
  let promoIndex = 0;
  let promoTimer = null;
  let selectedCategoryId = null;
  let userLatLng = null;

  function isBetweenTs(startTime, endTime) {
    const now = Date.now();
    const s = startTime?.toDate ? startTime.toDate().getTime() : new Date(startTime || 0).getTime();
    const e = endTime?.toDate ? endTime.toDate().getTime() : new Date(endTime || 0).getTime();
    return now >= s && now <= e;
  }

  function mountPromotions() {
    const sk = document.getElementById("promoSkeleton");
    const car = document.getElementById("promoCarousel");
    const slides = document.getElementById("promoSlides");
    const dots = document.getElementById("promoDots");
    const prev = document.getElementById("promoPrev");
    const next = document.getElementById("promoNext");
    if (!sk || !car || !slides || !dots || !prev || !next) return;

    const q = fb.db.collection("promotions").where("isActive", "==", true).orderBy("priorityScore", "desc");
    const off = q.onSnapshot(
      (snap) => {
        const promos = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((p) => isBetweenTs(p.startTime, p.endTime))
          .slice(0, 5);

        if (!promos.length) {
          sk.classList.add("hidden");
          car.classList.add("hidden");
          return;
        }

        sk.classList.add("hidden");
        car.classList.remove("hidden");

        slides.innerHTML = "";
        dots.innerHTML = "";

        promos.forEach((p, idx) => {
          const s = document.createElement("div");
          s.className = "slide";
          s.innerHTML = `<img class="slide__img" alt="" />`;
          s.querySelector("img").src = p.image || "";
          s.addEventListener("click", () => {
            if (p.restaurantId) {
              window.location.href = `./restaurant.html?id=${encodeURIComponent(p.restaurantId)}`;
              return;
            }
            if (p.discountCode) {
              localStorage.setItem("lastPromoCode", p.discountCode);
              $u.toast("info", "Promo selected", `Code: ${p.discountCode}`);
            }
          });
          slides.appendChild(s);

          const d = document.createElement("button");
          d.className = "dot" + (idx === 0 ? " is-active" : "");
          d.type = "button";
          d.addEventListener("click", () => setPromoIndex(idx, promos.length));
          dots.appendChild(d);
        });

        promoIndex = Math.min(promoIndex, promos.length - 1);
        setPromoIndex(promoIndex, promos.length);

        if (promoTimer) window.clearInterval(promoTimer);
        promoTimer = window.setInterval(() => {
          setPromoIndex((promoIndex + 1) % promos.length, promos.length);
        }, 5000);

        prev.onclick = () => setPromoIndex((promoIndex - 1 + promos.length) % promos.length, promos.length);
        next.onclick = () => setPromoIndex((promoIndex + 1) % promos.length, promos.length);
      },
      (err) => $u.toast("error", "Promotions failed", err?.message || "Try again")
    );
    unsub.push(off);
  }

  function setPromoIndex(idx, total) {
    promoIndex = idx;
    const slides = document.getElementById("promoSlides");
    const dots = document.getElementById("promoDots");
    if (!slides || !dots) return;
    slides.style.transform = `translateX(-${idx * 100}%)`;
    Array.from(dots.children).forEach((d, i) => d.classList.toggle("is-active", i === idx));
  }

  function mountCategories() {
    const row = document.getElementById("categoriesRow");
    if (!row) return;
    const off = fb.db
      .collection("categories")
      .orderBy("priority", "asc")
      .onSnapshot(
        (snap) => {
          const cats = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          row.innerHTML = "";

          const all = document.createElement("button");
          all.type = "button";
          all.className = "cat-chip" + (!selectedCategoryId ? " is-active" : "");
          all.textContent = "All";
          all.onclick = () => {
            selectedCategoryId = null;
            mountTopRated();
            mountNearYou();
            mountTrending();
            mountCategories();
          };
          row.appendChild(all);

          cats.forEach((c) => {
            const el = document.createElement("button");
            el.type = "button";
            el.className = "cat-chip" + (selectedCategoryId === c.id ? " is-active" : "");
            el.textContent = `${c.icon ? c.icon + " " : ""}${c.name || "Category"}`;
            el.onclick = () => {
              selectedCategoryId = c.id;
              mountTopRated();
              mountNearYou();
              mountTrending();
              mountCategories();
            };
            row.appendChild(el);
          });
        },
        (err) => $u.toast("error", "Categories failed", err?.message || "Try again")
      );
    unsub.push(off);
  }

  function restaurantCard(r) {
    const el = document.createElement("div");
    el.className = "restaurant-card";
    el.innerHTML = `
      <img class="restaurant-card__img" alt="" />
      <div class="restaurant-card__body">
        <p class="restaurant-card__title"></p>
        <div class="restaurant-card__meta">
          <span>⭐ ${Number(r.rating || 0).toFixed(1)}</span>
          <span>${Number(r.deliveryTime || 0)} min</span>
          <span>Fee ${$u.money(r.deliveryFee || 0)}</span>
        </div>
        <div class="muted" style="font-size:12px">${r.cuisineType || ""}</div>
      </div>
    `;
    el.querySelector("img").src = r.bannerImage || "";
    el.querySelector(".restaurant-card__title").textContent = r.name || "Restaurant";
    el.onclick = () => (window.location.href = `./restaurant.html?id=${encodeURIComponent(r.id)}`);
    return el;
  }

  function restaurantTile(r, extraPillText) {
    const el = document.createElement("div");
    el.className = "restaurant-tile";
    el.innerHTML = `
      <img class="restaurant-tile__img" alt="" />
      <div class="restaurant-tile__body">
        <div class="row-between">
          <strong style="font-size:14px"></strong>
          <span class="pill">⭐ ${Number(r.rating || 0).toFixed(1)}</span>
        </div>
        <div class="muted" style="font-size:12px">${r.cuisineType || ""}</div>
        <div class="row-between">
          <span class="muted" style="font-size:12px">${Number(r.deliveryTime || 0)} min</span>
          <span class="pill">${extraPillText || `Fee ${$u.money(r.deliveryFee || 0)}`}</span>
        </div>
      </div>
    `;
    el.querySelector("img").src = r.bannerImage || "";
    el.querySelector("strong").textContent = r.name || "Restaurant";
    el.onclick = () => (window.location.href = `./restaurant.html?id=${encodeURIComponent(r.id)}`);
    return el;
  }

  function mountTopRated() {
    const row = document.getElementById("topRatedRow");
    if (!row) return;
    row.innerHTML = `
      <div class="skeleton restaurant-card-skeleton"></div>
      <div class="skeleton restaurant-card-skeleton"></div>
      <div class="skeleton restaurant-card-skeleton"></div>
    `;

    // rating >= 4.0 with Firestore requires an index; we still apply client filter.
    let q = fb.db
      .collection("restaurants")
      .where("isApproved", "==", true)
      .where("isOpen", "==", true)
      .limit(60);
    if (selectedCategoryId) q = q.where("categoryIds", "array-contains", selectedCategoryId);

    const off = q.onSnapshot(
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((r) => Number(r.rating || 0) >= 4)
          .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0) || Number(b.totalOrders || 0) - Number(a.totalOrders || 0))
          .slice(0, 5);
        row.innerHTML = "";
        list.forEach((r) => row.appendChild(restaurantCard(r)));
        if (!list.length) row.innerHTML = `<div class="muted">No restaurants found.</div>`;
      },
      (err) => $u.toast("error", "Top rated failed", err?.message || "Try again")
    );
    unsub.push(off);
  }

  function requestLocation() {
    const meta = document.getElementById("nearYouMeta");
    if (!navigator.geolocation) {
      if (meta) meta.textContent = "Location not supported";
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userLatLng = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (meta) meta.textContent = "Using your location";
        mountNearYou();
      },
      () => {
        if (meta) meta.textContent = "Location permission denied";
        userLatLng = null;
        mountNearYou();
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function mountNearYou() {
    const row = document.getElementById("nearYouRow");
    if (!row) return;
    row.innerHTML = `
      <div class="skeleton restaurant-tile-skeleton"></div>
      <div class="skeleton restaurant-tile-skeleton"></div>
      <div class="skeleton restaurant-tile-skeleton"></div>
      <div class="skeleton restaurant-tile-skeleton"></div>
    `;

    let q = fb.db.collection("restaurants").where("isApproved", "==", true).where("isOpen", "==", true).limit(80);
    if (selectedCategoryId) q = q.where("categoryIds", "array-contains", selectedCategoryId);

    const off = q.onSnapshot(
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const filtered = userLatLng
          ? list
              .map((r) => {
                const lat = r.location?.lat;
                const lng = r.location?.lng;
                const dist = lat != null && lng != null ? $u.getDistanceKm(userLatLng.lat, userLatLng.lng, lat, lng) : Infinity;
                return { ...r, _dist: dist };
              })
              .filter((r) => r._dist <= 10)
              .sort((a, b) => a._dist - b._dist)
          : [];

        row.innerHTML = "";
        (filtered.length ? filtered : []).slice(0, 8).forEach((r) => {
          row.appendChild(restaurantTile(r, `${r._dist.toFixed(1)} km away`));
        });
        if (!filtered.length) row.innerHTML = `<div class="muted">Enable location to see nearby restaurants.</div>`;
      },
      (err) => $u.toast("error", "Near you failed", err?.message || "Try again")
    );
    unsub.push(off);
  }

  function mountTrending() {
    const row = document.getElementById("trendingRow");
    if (!row) return;

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const off = fb.db
      .collection("orders")
      .where("createdAt", ">=", since)
      .onSnapshot(
        async (snap) => {
          const counts = new Map();
          snap.docs.forEach((d) => {
            const o = d.data();
            if (!o.restaurantId) return;
            counts.set(o.restaurantId, (counts.get(o.restaurantId) || 0) + 1);
          });
          const topIds = Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([id]) => id);

          row.innerHTML = "";
          if (!topIds.length) {
            row.innerHTML = `<div class="muted">No trending data yet.</div>`;
            return;
          }

          // Firestore "in" max 10
          const restSnap = await fb.db
            .collection("restaurants")
            .where(fb.firebase.firestore.FieldPath.documentId(), "in", topIds)
            .get();
          let list = restSnap.docs.map((d) => ({ id: d.id, ...d.data(), _count: counts.get(d.id) || 0 }));
          list = list
            .filter((r) => r.isApproved && r.isOpen)
            .filter((r) => (selectedCategoryId ? (r.categoryIds || []).includes(selectedCategoryId) : true))
            .sort((a, b) => b._count - a._count);

          list.forEach((r) => row.appendChild(restaurantTile(r, `${r._count} orders`)));
        },
        (err) => $u.toast("error", "Trending failed", err?.message || "Try again")
      );
    unsub.push(off);
  }

  function init() {
    $u.initThemeToggle();
    mountPromotions();
    mountCategories();
    mountTopRated();
    requestLocation();
    mountTrending();
  }

  document.addEventListener("DOMContentLoaded", init);
  $u.onPageHide(() => {
    if (promoTimer) window.clearInterval(promoTimer);
    unsub.splice(0).forEach((u) => u && u());
  });
})();

