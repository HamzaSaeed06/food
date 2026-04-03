/* global fb, $u */
(function () {
  const unsub = [];

  function rankTextMatch(name, q) {
    const n = String(name || "").toLowerCase();
    const query = q.toLowerCase();
    if (n === query) return 1000;
    if (n.startsWith(query)) return 700;
    if (n.includes(query)) return 400;
    return 0;
  }

  async function performSearch(query) {
    const q = query.trim();
    if (q.length < 2) return { restaurants: [], dishes: [] };

    // Firestore doesn't support full text search without an index/service.
    // We implement prefix/contains by pulling a bounded set and ranking client-side.
    // Production-ready approach: maintain search keywords array per doc (not in this spec).
    const restSnap = await fb.db
      .collection("restaurants")
      .where("isApproved", "==", true)
      .limit(80)
      .get();

    const itemSnap = await fb.db.collection("menu_items").limit(120).get();

    const restaurants = restSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .map((r) => ({
        ...r,
        _score: rankTextMatch(r.name, q) + (Number(r.rating || 0) * 10 + Number(r.totalOrders || 0) / 10),
      }))
      .filter((r) => rankTextMatch(r.name, q) > 0)
      .sort((a, b) => b._score - a._score)
      .slice(0, 8);

    const dishes = itemSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .map((it) => ({
        ...it,
        _score: rankTextMatch(it.name, q) + (Number(it.price || 0) ? 1 : 0),
      }))
      .filter((it) => rankTextMatch(it.name, q) > 0)
      .sort((a, b) => b._score - a._score)
      .slice(0, 8);

    return { restaurants, dishes };
  }

  function renderDropdown({ restaurants, dishes }) {
    const dd = document.getElementById("searchDropdown");
    if (!dd) return;
    dd.innerHTML = "";

    if (!restaurants.length && !dishes.length) {
      dd.classList.remove("hidden");
      dd.innerHTML = `
        <div class="search__section">
          <div class="search__title">No results</div>
          <div class="muted" style="padding:10px 0">Try another keyword.</div>
        </div>
      `;
      return;
    }

    const sec = (title, items, renderer) => {
      const s = document.createElement("div");
      s.className = "search__section";
      const h = document.createElement("div");
      h.className = "search__title";
      h.textContent = title;
      s.appendChild(h);
      items.forEach((it) => s.appendChild(renderer(it)));
      dd.appendChild(s);
    };

    sec("Restaurants", restaurants, (r) => {
      const el = document.createElement("div");
      el.className = "search__item";
      el.innerHTML = `<div><strong></strong><div class="search__meta"></div></div><div class="search__meta">⭐ ${Number(
        r.rating || 0
      ).toFixed(1)}</div>`;
      el.querySelector("strong").textContent = r.name || "Restaurant";
      el.querySelector(".search__meta").textContent = r.cuisineType || "";
      el.addEventListener("click", () => {
        window.location.href = `./restaurant.html?id=${encodeURIComponent(r.id)}`;
      });
      return el;
    });

    sec("Dishes", dishes, (it) => {
      const el = document.createElement("div");
      el.className = "search__item";
      el.innerHTML = `<div><strong></strong><div class="search__meta"></div></div><div class="search__meta">${$u.money(
        it.price
      )}</div>`;
      el.querySelector("strong").textContent = it.name || "Dish";
      el.querySelector(".search__meta").textContent = it.category || "";
      el.addEventListener("click", () => {
        window.location.href = `./restaurant.html?id=${encodeURIComponent(it.restaurantId)}`;
      });
      return el;
    });

    dd.classList.remove("hidden");
  }

  function initSearch() {
    const input = document.getElementById("navSearch");
    const dd = document.getElementById("searchDropdown");
    if (!input || !dd) return;

    const run = $u.debounce(async () => {
      try {
        const res = await performSearch(input.value);
        renderDropdown(res);
      } catch (err) {
        $u.toast("error", "Search failed", err?.message || "Try again");
      }
    }, 300);

    input.addEventListener("input", () => {
      const q = input.value.trim();
      if (q.length < 2) {
        dd.classList.add("hidden");
        dd.innerHTML = "";
        return;
      }
      run();
    });

    document.addEventListener("click", (e) => {
      if (!dd.contains(e.target) && e.target !== input) dd.classList.add("hidden");
    });

    const bottomSearch = document.getElementById("bottomSearch");
    if (bottomSearch) {
      bottomSearch.addEventListener("click", () => {
        input.focus();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  document.addEventListener("DOMContentLoaded", initSearch);
  $u.onPageHide(() => unsub.splice(0).forEach((u) => u && u()));
})();

