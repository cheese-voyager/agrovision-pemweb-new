(() => {
  "use strict";
  const TOKEN_KEY = "agrovision-token";

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  }
  function clearToken() {
    try { localStorage.removeItem(TOKEN_KEY); } catch {}
  }

  function decodeJwt(token) {
    try {
      const payload = token.split(".")[1];
      const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
      return JSON.parse(json);
    } catch {
      return null;
    }
  }

  function getUser() {
    const t = getToken();
    return t ? decodeJwt(t) : null;
  }

  function isPublicPage() {
    const p = (location.pathname || "").toLowerCase();
    return p.endsWith("/login.html") || p.endsWith("/register.html");
  }

  // guard page
  if (!isPublicPage() && !getToken()) {
    location.href = "/login.html";
    return;
  }

  // attach token ke fetch same-origin
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const headers = new Headers(init.headers || {});
    const t = getToken();

    const url = typeof input === "string" ? input : (input?.url || "");
    const sameOrigin = url.startsWith("/") || url.startsWith(location.origin);

    if (t && sameOrigin) headers.set("Authorization", `Bearer ${t}`);

    const res = await realFetch(input, { ...init, headers });

    if (res.status === 401 && !isPublicPage()) {
      clearToken();
      location.href = "/login.html";
    }
    return res;
  };

  function signOut() {
    clearToken();
    location.href = "/login.html";
  }

  window.AgroVisionAuth = { getToken, getUser, signOut };
})();