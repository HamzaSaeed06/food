/* global fb, $u */
(function () {
  const unsub = [];

  function dashboardForRole(role) {
    if (role === "admin") return "./admin-dashboard.html";
    if (role === "vendor") return "./vendor-dashboard.html";
    if (role === "rider") return "./rider-dashboard.html";
    return "./customer-dashboard.html";
  }

  async function getUserDoc(uid) {
    const snap = await fb.db.collection("users").doc(uid).get();
    return snap.exists ? snap.data() : null;
  }

  async function ensureAuth() {
    return new Promise((resolve) => {
      const off = fb.auth.onAuthStateChanged((u) => {
        off();
        resolve(u || null);
      });
    });
  }

  async function requireRole(roles) {
    const user = await ensureAuth();
    if (!user) {
      $u.toast("error", "Login required", "Please login to continue.");
      window.location.href = "./login.html";
      return null;
    }
    const doc = await getUserDoc(user.uid);
    if (!doc?.isActive) {
      $u.toast("error", "Access denied", "Your account is inactive.");
      await fb.auth.signOut();
      window.location.href = "./login.html";
      return null;
    }
    if (!roles.includes(doc.role)) {
      window.location.href = dashboardForRole(doc.role);
      return null;
    }
    return { user, profile: doc };
  }

  function renderAuthArea({ user, profile }) {
    const host = document.getElementById("authArea");
    if (!host) return;
    host.innerHTML = "";

    if (!user) {
      const a = document.createElement("a");
      a.className = "btn btn--secondary";
      a.href = "./login.html";
      a.textContent = "Login / Register";
      host.appendChild(a);
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "dropdown";

    const btn = document.createElement("button");
    btn.className = "icon-btn";
    btn.type = "button";
    btn.innerHTML = `
      <img class="avatar" alt="User" src="${profile?.profileImage || "./"}" onerror="this.style.display='none'"/>
      <span>${(profile?.name || "Account").split(" ")[0]}</span>
    `;

    const menu = document.createElement("div");
    menu.className = "dropdown__menu hidden";
    menu.innerHTML = `
      <button class="dropdown__item" type="button" data-go="profile">Profile</button>
      <button class="dropdown__item" type="button" data-go="orders">Orders</button>
      <button class="dropdown__item" type="button" data-go="dash">Dashboard</button>
      <button class="dropdown__item" type="button" data-go="logout">Logout</button>
    `;

    btn.addEventListener("click", () => menu.classList.toggle("hidden"));
    document.addEventListener("click", (e) => {
      if (!wrap.contains(e.target)) menu.classList.add("hidden");
    });

    menu.addEventListener("click", async (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      const go = t.dataset.go;
      if (!go) return;
      if (go === "logout") {
        try {
          await fb.auth.signOut();
        } catch (err) {
          $u.toast("error", "Logout failed", err?.message || "Try again");
        }
        return;
      }
      if (go === "dash") window.location.href = dashboardForRole(profile.role);
      if (go === "orders") window.location.href = "./customer-dashboard.html#orders";
      if (go === "profile") window.location.href = "./customer-dashboard.html";
    });

    wrap.appendChild(btn);
    wrap.appendChild(menu);
    host.appendChild(wrap);
  }

  function initAuthUi() {
    $u.initThemeToggle();
    const off = fb.auth.onAuthStateChanged(async (user) => {
      if (!user) {
        renderAuthArea({ user: null, profile: null });
        return;
      }
      const profile = await getUserDoc(user.uid);
      if (!profile) {
        renderAuthArea({ user, profile: { name: user.email || "Account", role: "customer" } });
        return;
      }
      renderAuthArea({ user, profile });
    });
    unsub.push(off);
    $u.onPageHide(() => unsub.splice(0).forEach((u) => u && u()));
  }

  async function onLogin(email, password) {
    try {
      const cred = await fb.auth.signInWithEmailAndPassword(email, password);
      const profile = await getUserDoc(cred.user.uid);
      if (!profile?.isActive) {
        $u.toast("error", "Account inactive", "Contact support.");
        await fb.auth.signOut();
        return;
      }
      window.location.href = dashboardForRole(profile?.role || "customer");
    } catch (err) {
      $u.toast("error", "Login failed", err?.message || "Try again");
    }
  }

  async function onRegister({ name, email, phone, password, role }) {
    try {
      const cred = await fb.auth.createUserWithEmailAndPassword(email, password);
      const uid = cred.user.uid;
      const doc = {
        name,
        email,
        phone,
        address: "",
        role,
        profileImage: "",
        createdAt: $u.serverTimestamp(),
        isActive: true,
        favoriteRestaurantIds: [],
        savedAddresses: [],
      };
      await fb.db.collection("users").doc(uid).set(doc, { merge: true });

      if (role === "vendor") {
        $u.toast("info", "Next step", "Register your restaurant in Vendor dashboard.");
      }
      window.location.href = dashboardForRole(role);
    } catch (err) {
      $u.toast("error", "Registration failed", err?.message || "Try again");
    }
  }

  function initLoginPage() {
    $u.initThemeToggle();
    const tabLogin = document.getElementById("tabLogin");
    const tabReg = document.getElementById("tabRegister");
    const loginForm = document.getElementById("loginForm");
    const regForm = document.getElementById("registerForm");
    if (!loginForm || !regForm || !tabLogin || !tabReg) return;

    const setTab = (which) => {
      const isLogin = which === "login";
      tabLogin.classList.toggle("is-active", isLogin);
      tabReg.classList.toggle("is-active", !isLogin);
      loginForm.classList.toggle("hidden", !isLogin);
      regForm.classList.toggle("hidden", isLogin);
    };
    tabLogin.addEventListener("click", () => setTab("login"));
    tabReg.addEventListener("click", () => setTab("register"));

    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = document.getElementById("loginEmail").value.trim();
      const password = document.getElementById("loginPassword").value;
      onLogin(email, password);
    });

    regForm.addEventListener("submit", (e) => {
      e.preventDefault();
      onRegister({
        name: document.getElementById("regName").value.trim(),
        email: document.getElementById("regEmail").value.trim(),
        phone: document.getElementById("regPhone").value.trim(),
        password: document.getElementById("regPassword").value,
        role: document.getElementById("regRole").value,
      });
    });
  }

  function initRoleGuards() {
    const path = window.location.pathname.toLowerCase();
    if (path.endsWith("customer-dashboard.html")) requireRole(["customer"]);
    if (path.endsWith("vendor-dashboard.html")) requireRole(["vendor"]);
    if (path.endsWith("admin-dashboard.html")) requireRole(["admin"]);
    if (path.endsWith("rider-dashboard.html")) requireRole(["rider"]);
  }

  document.addEventListener("DOMContentLoaded", () => {
    initAuthUi();
    initLoginPage();
    initRoleGuards();
  });

  window.authApi = {
    requireRole,
    ensureAuth,
    getUserDoc,
    dashboardForRole,
  };
})();

