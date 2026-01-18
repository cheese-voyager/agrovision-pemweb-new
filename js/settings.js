(() => {
  "use strict";

  console.log("Settings JS loaded");

  /* ===============================
     CONFIG
  ================================= */
  const API_BASE = "";
  const LOGOUT_URL = `/api/auth/logout`;
  const REQUEST_TIMEOUT_MS = 2500;

  /* ===============================
     DOM
  ================================= */
  const themeLightBtn = document.querySelector("#theme-light");
  const themeDarkBtn = document.querySelector("#theme-dark");
  const languageSelect = document.querySelector("#language-select");
  const logoutBtn = document.querySelector("#logout-btn");

  /* ===============================
     THEME UI
  ================================= */
  function setActiveThemeCard(theme) {
    const setCard = (btn, isActive) => {
      if (!btn) return;
      btn.setAttribute("aria-pressed", String(isActive));
      btn.classList.toggle("ring-2", isActive);
      btn.classList.toggle("ring-green-500", isActive);
      btn.classList.toggle("border-green-500", isActive);
    };

    setCard(themeLightBtn, theme === "light");
    setCard(themeDarkBtn, theme === "dark");
  }

  function setTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";

    if (window.AgroVisionTheme && typeof window.AgroVisionTheme.setTheme === "function") {
      window.AgroVisionTheme.setTheme(t);
      setActiveThemeCard(t);
      return;
    }

    try { localStorage.setItem("agrovision-theme", t); } catch (e) {}
    document.documentElement.classList.toggle("dark", t === "dark");
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.style.colorScheme = t;
    setActiveThemeCard(t);
  }

  function loadTheme() {
    if (window.AgroVisionTheme && typeof window.AgroVisionTheme.getTheme === "function") {
      const t = window.AgroVisionTheme.getTheme();
      setActiveThemeCard(t);
      return;
    }

    let theme = "light";
    try { theme = localStorage.getItem("agrovision-theme") || "light"; } catch (e) {}
    setTheme(theme);
  }

  /* ===============================
     LANGUAGE
  ================================= */
  function setLanguage(lang) {
    const locale = lang === "id" ? "id" : "en";

    if (window.AgroVisionI18N && typeof window.AgroVisionI18N.setLocale === "function") {
      window.AgroVisionI18N.setLocale(locale, { reload: true });
      return;
    }

    try { localStorage.setItem("agrovision-lang", locale); } catch (e) {}
    try { window.location.reload(); } catch (e) {}
  }

  function loadLanguage() {
    let lang = "en";

    if (window.AgroVisionI18N && typeof window.AgroVisionI18N.getLocale === "function") {
      lang = window.AgroVisionI18N.getLocale();
    } else {
      try { lang = localStorage.getItem("agrovision-lang") || "en"; } catch (e) {}
    }

    if (languageSelect) languageSelect.value = lang;
  }

  /* ===============================
     LOGOUT (FIXED)
  ================================= */
  async function logout() {
    // kalau auth.js ada, pakai itu
    if (window.AgroVisionAuth && typeof window.AgroVisionAuth.signOut === "function") {
      window.AgroVisionAuth.signOut();
      return;
    }

    // fallback: bersihin token lalu ke login
    try { localStorage.removeItem("agrovision-token"); } catch (e) {}
    window.location.href = "login.html";
  }

  /* ===============================
     EVENTS
  ================================= */
  if (themeLightBtn) themeLightBtn.addEventListener("click", () => setTheme("light"));
  if (themeDarkBtn) themeDarkBtn.addEventListener("click", () => setTheme("dark"));
  if (languageSelect) languageSelect.addEventListener("change", () => setLanguage(languageSelect.value));

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      const ok = window.confirm("Are you sure you want to log out?");
      if (!ok) return;
      logout();
    });
  }

  window.addEventListener("storage", (e) => {
    if (!e) return;
    if (e.key === "agrovision-theme") loadTheme();
    if (e.key === "agrovision-lang") loadLanguage();
  });

  window.addEventListener("agrovision:themechange", (e) => {
    try {
      const t = e?.detail?.theme;
      if (t) setActiveThemeCard(t);
    } catch (err) {}
  });

  /* ===============================
     INIT
  ================================= */
  loadTheme();
  loadLanguage();
})();

// ===============================
// Simulator UI (dummy drone data)
// ===============================
(() => {
  const badge = document.getElementById("sim-badge");
  const dot = document.getElementById("sim-dot");
  const text = document.getElementById("sim-text");
  const msg = document.getElementById("sim-msg");

  const btnStart = document.getElementById("btn-sim-start");
  const btnStop = document.getElementById("btn-sim-stop");
  const btnReset = document.getElementById("btn-sim-reset");
  const btnRefresh = document.getElementById("btn-sim-refresh");

  if (!badge || !dot || !text || !btnStart || !btnStop || !btnReset || !btnRefresh) return;

  function setDot(state) {
    // state: "idle" | "on" | "off" | "error"
    dot.className =
      state === "on"
        ? "inline-flex h-2 w-2 rounded-full bg-emerald-500"
        : state === "off"
        ? "inline-flex h-2 w-2 rounded-full bg-rose-500"
        : state === "error"
        ? "inline-flex h-2 w-2 rounded-full bg-amber-500"
        : "inline-flex h-2 w-2 rounded-full bg-slate-400";
  }

  function showMsg(s, tone = "info") {
    msg.classList.remove("hidden");

    // reset class
    msg.className =
      "mt-4 rounded-xl px-4 py-3 text-sm border " +
      (tone === "ok"
        ? "border-emerald-400/20 bg-emerald-500/10 text-emerald-200 dark:border-emerald-400/20 dark:bg-emerald-500/10"
        : tone === "bad"
        ? "border-rose-400/20 bg-rose-500/10 text-rose-200 dark:border-rose-400/20 dark:bg-rose-500/10"
        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200");

    msg.textContent = s;
  }

  async function fetchJson(url, options = {}) {
    const res = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.msg || `HTTP ${res.status}`);
    return data;
  }

  async function refreshStatus() {
    try {
      text.textContent = "Checking…";
      setDot("idle");

      const st = await fetchJson("/api/sim/status");
      const running = !!st.telemetry_running;

      if (running) {
        text.textContent = "RUNNING";
        setDot("on");
      } else {
        text.textContent = "STOPPED";
        setDot("off");
      }

      return st;
    } catch (e) {
      text.textContent = "ERROR";
      setDot("error");
      showMsg("Gagal cek status simulator. Pastikan backend sudah ada route /api/sim/* dan kamu sudah login.", "bad");
    }
  }

  btnStart.addEventListener("click", async () => {
    try {
      btnStart.disabled = true;
      showMsg("Starting simulator…");

      const out = await fetchJson("/api/sim/start", {
        method: "POST",
        body: JSON.stringify({ reset: false })
      });

      showMsg(`Simulator started ✅ (droneId: ${out.droneId}, fieldId: ${out.fieldId})`, "ok");
      await refreshStatus();
    } catch (e) {
      showMsg(`Gagal start: ${e.message}`, "bad");
    } finally {
      btnStart.disabled = false;
    }
  });

  btnStop.addEventListener("click", async () => {
    try {
      btnStop.disabled = true;
      showMsg("Stopping simulator…");

      await fetchJson("/api/sim/stop", { method: "POST", body: JSON.stringify({}) });
      showMsg("Simulator stopped ✅", "ok");
      await refreshStatus();
    } catch (e) {
      showMsg(`Gagal stop: ${e.message}`, "bad");
    } finally {
      btnStop.disabled = false;
    }
  });

  btnReset.addEventListener("click", async () => {
    if (!confirm("Reset data? Ini akan menghapus semua telemetry & soil_readings.")) return;

    try {
      btnReset.disabled = true;
      showMsg("Clearing telemetry & soil data…");

      await fetchJson("/api/sim/reset-data", { method: "POST", body: JSON.stringify({}) });
      showMsg("Data cleared ✅ (telemetry & soil_readings kosong)", "ok");
    } catch (e) {
      showMsg(`Gagal reset: ${e.message}`, "bad");
    } finally {
      btnReset.disabled = false;
    }
  });

  btnRefresh.addEventListener("click", refreshStatus);

  // auto refresh on load
  refreshStatus();
})();