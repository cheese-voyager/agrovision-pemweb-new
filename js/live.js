(() => {
  "use strict";

  console.log("Live Camera JS loaded");

  /* ===============================
     CONFIG (edit if your backend differs)
  ================================= */
  const API_BASE = "/api";
  const STREAM_URL = `/video_feed`;         // optional (kalau belum ada, biarin aja)
  const SOIL_URL   = `${API_BASE}/soil/latest`; // /api/soil/latest
  const REQUEST_TIMEOUT_MS = 2500;

  /* ===============================
     DOM
  ================================= */
  const moistureSpan  = document.querySelector("#live-soil-moisture");
  const moistureBar   = document.querySelector("#live-soil-moisture-bar");
  const tempSpan      = document.querySelector("#live-soil-temp");
  const statusSpan    = document.querySelector("#live-soil-status");
  const refreshBtn    = document.querySelector("#refresh-soil");
  const lastUpdated   = document.querySelector("#soil-last-updated");

  const streamEl          = document.querySelector("#live-stream"); // <video> or <img>
  const streamPlaceholder = document.querySelector("#stream-placeholder");

  const streamSubtitle = document.querySelector("#stream-subtitle");
  const streamDot      = document.querySelector("#stream-dot");
  const streamText     = document.querySelector("#stream-text");

  const streamBadgeDot  = document.querySelector("#stream-badge-dot");
  const streamBadgeText = document.querySelector("#stream-badge-text");

  const streamPillDot  = document.querySelector("#stream-pill-dot");
  const streamPillText = document.querySelector("#stream-pill-text");

  const topLiveDot  = document.querySelector("#live-status-dot");
  const topLiveText = document.querySelector("#live-status-text");

  const weatherEl = document.querySelector("#live-weather");
  const recoEl    = document.querySelector("#live-reco");

  // Local camera controls (optional)
  const camSelect = document.querySelector("#camera-select");
  const resSelect = document.querySelector("#camera-res");
  const btnStart  = document.querySelector("#btn-start-cam");
  const btnStop   = document.querySelector("#btn-stop-cam");

  const hasLocalControls = !!(camSelect && resSelect && btnStart && btnStop);

  /* ===============================
     HELPERS
  ================================= */
  function setDot(dotEl, color) {
    if (!dotEl) return;
    const c =
      color === "ok"    ? "bg-emerald-500" :
      color === "warn"  ? "bg-amber-500"   :
      color === "bad"   ? "bg-rose-500"    :
      "bg-slate-400";
    dotEl.className = `inline-flex h-2 w-2 rounded-full ${c}`;
  }

  function setStreamUI(state, mode = "local") {
    // state: "idle" | "live" | "offline" | "error"
    // mode:  "local" | "backend"
    const isLive = state === "live";

    // top bar
    setDot(topLiveDot, isLive ? "ok" : state === "idle" ? "idle" : "bad");
    if (topLiveText) {
      topLiveText.textContent =
        isLive ? "LIVE View"
        : state === "idle" ? "Ready"
        : "Stream Offline";
    }

    // pill
    setDot(streamPillDot, isLive ? "ok" : state === "idle" ? "idle" : "bad");
    if (streamPillText) {
      streamPillText.textContent =
        isLive ? "LIVE"
        : state === "idle" ? "IDLE"
        : "OFFLINE";
    }

    // right header badge
    setDot(streamDot, isLive ? "ok" : state === "idle" ? "idle" : "bad");
    if (streamText) {
      streamText.textContent =
        isLive ? "LIVE"
        : state === "idle" ? "IDLE"
        : "OFFLINE";
    }

    // corner badge
    if (streamBadgeDot) {
      streamBadgeDot.className =
        isLive
          ? "inline-flex h-2 w-2 rounded-full bg-emerald-400"
          : state === "idle"
          ? "inline-flex h-2 w-2 rounded-full bg-slate-300"
          : "inline-flex h-2 w-2 rounded-full bg-rose-400";
    }
    if (streamBadgeText) {
      streamBadgeText.textContent = mode === "backend" ? "BACKEND" : "LOCAL";
    }

    if (streamSubtitle) {
      if (isLive) {
        streamSubtitle.textContent =
          mode === "backend" ? "Streaming from backend camera." : "Streaming from laptop/USB camera.";
      } else if (state === "idle") {
        streamSubtitle.textContent =
          mode === "backend"
            ? "Connecting to camera stream…"
            : "Select a camera, then click Start Camera.";
      } else {
        streamSubtitle.textContent =
          mode === "backend"
            ? "Unable to connect to backend stream."
            : "Unable to start local camera.";
      }
    }
  }

  function setSoilStatusLabel(text) {
    if (!statusSpan) return;

    const t = String(text || "--");
    statusSpan.textContent = t;

    const normalized = t.toLowerCase();
    const isGood =
      normalized.includes("suitable") ||
      normalized.includes("good") ||
      normalized.includes("optimal");

    if (isGood) {
      statusSpan.className =
        "inline-flex items-center px-2 py-1 rounded-full bg-green-50 text-green-700 font-semibold " +
        "dark:bg-green-900/30 dark:text-green-300";
    } else if (t === "--") {
      statusSpan.className =
        "inline-flex items-center px-2 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold " +
        "dark:bg-slate-800 dark:text-slate-200";
    } else {
      statusSpan.className =
        "inline-flex items-center px-2 py-1 rounded-full bg-red-50 text-red-700 font-semibold " +
        "dark:bg-red-900/30 dark:text-red-300";
    }
  }

  function fmtTime(d = new Date()) {
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }

  async function fetchWithTimeout(url, options = {}) {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await fetch(url, { ...options, signal: controller.signal, cache: "no-store" });
    } finally {
      clearTimeout(t);
    }
  }

  function numOrNull(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function clamp(n, min, max) {
    return Math.min(Math.max(n, min), max);
  }

  /* ===============================
     STREAM: BACKEND (MJPEG via <img>)
  ================================= */
  let backendPingTimer = null;

  function connectBackendStream() {
    if (!streamEl) return;

    // only works if <img id="live-stream">
    if (!(streamEl instanceof HTMLImageElement)) {
      console.warn("Backend MJPEG requires <img>. Current #live-stream is not an <img>.");
      setStreamUI("offline", "backend");
      return;
    }

    setStreamUI("idle", "backend");

    const src = `${STREAM_URL}?t=${Date.now()}`;
    streamEl.src = src;

    const onOk = () => {
      if (streamPlaceholder) streamPlaceholder.classList.add("hidden");
      streamEl.classList.remove("hidden");
      setStreamUI("live", "backend");
    };

    const onErr = () => {
      streamEl.classList.add("hidden");
      if (streamPlaceholder) streamPlaceholder.classList.remove("hidden");
      setStreamUI("offline", "backend");
    };

    streamEl.addEventListener("load", onOk, { once: true });
    streamEl.addEventListener("error", onErr, { once: true });

    if (backendPingTimer) clearInterval(backendPingTimer);
    backendPingTimer = setInterval(() => {
      const ping = new Image();
      ping.onload = () => setStreamUI("live", "backend");
      ping.onerror = () => setStreamUI("offline", "backend");
      ping.src = `${STREAM_URL}?ping=${Date.now()}`;
    }, 4000);
  }

  /* ===============================
     STREAM: LOCAL CAMERA (WebRTC)
  ================================= */
  let currentLocalStream = null;

  function stopLocalCamera() {
    if (currentLocalStream) {
      currentLocalStream.getTracks().forEach((t) => t.stop());
      currentLocalStream = null;
    }

    if (streamEl && streamEl instanceof HTMLVideoElement) {
      streamEl.srcObject = null;
      streamEl.classList.add("hidden");
    }

    if (streamPlaceholder) streamPlaceholder.classList.remove("hidden");

    if (btnStop) btnStop.disabled = true;
    if (btnStart) btnStart.disabled = false;

    setStreamUI("idle", "local");
  }

  function parseRes(val) {
    const [w, h] = String(val || "1280x720").split("x").map(Number);
    return {
      w: Number.isFinite(w) ? w : 1280,
      h: Number.isFinite(h) ? h : 720,
    };
  }

  async function listCameras() {
    if (!navigator.mediaDevices?.enumerateDevices) return;

    const devices = await navigator.mediaDevices.enumerateDevices();
    const cams = devices.filter((d) => d.kind === "videoinput");

    const prev = camSelect?.value || "";
    camSelect.innerHTML =
      `<option value="">Select Camera...</option>` +
      cams
        .map((c, i) => {
          const label = c.label || `Camera ${i + 1}`;
          const selected = c.deviceId === prev ? "selected" : "";
          return `<option value="${c.deviceId}" ${selected}>${label}</option>`;
        })
        .join("");
  }

  async function startLocalCamera() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStreamUI("error", "local");
        return;
      }

      if (!(streamEl instanceof HTMLVideoElement)) {
        console.warn("Local camera needs <video id='live-stream'>.");
        setStreamUI("error", "local");
        return;
      }

      stopLocalCamera();
      setStreamUI("idle", "local");

      const deviceId = camSelect?.value || "";
      const { w, h } = parseRes(resSelect?.value);

      const constraints = {
        video: {
          width: { ideal: w },
          height: { ideal: h },
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      currentLocalStream = stream;

      // after permission, labels may appear
      await listCameras();

      streamEl.srcObject = stream;
      streamEl.classList.remove("hidden");
      if (streamPlaceholder) streamPlaceholder.classList.add("hidden");

      if (btnStart) btnStart.disabled = true;
      if (btnStop) btnStop.disabled = false;

      setStreamUI("live", "local");
    } catch (err) {
      console.error(err);
      setStreamUI("error", "local");
      stopLocalCamera();
    }
  }

  /* ===============================
     SOIL DATA
  ================================= */
  function renderSoil({ moisture, temperature, status, weather, recommendation }) {
    const mRaw = numOrNull(moisture);
    const tRaw = numOrNull(temperature);

    if (mRaw === null) {
      if (moistureSpan) moistureSpan.textContent = "--%";
      if (moistureBar) moistureBar.style.width = "0%";
    } else {
      const m = clamp(mRaw, 0, 100);
      if (moistureSpan) moistureSpan.textContent = `${Math.round(m)}%`;
      if (moistureBar) moistureBar.style.width = `${m}%`;
    }

    if (tempSpan) tempSpan.textContent = tRaw === null ? "--°C" : `${tRaw.toFixed(0)}°C`;

    setSoilStatusLabel(status);

    if (weatherEl) weatherEl.textContent = weather ? String(weather) : "—";
    if (recoEl) recoEl.textContent = recommendation ? String(recommendation) : "—";

    if (lastUpdated) lastUpdated.textContent = fmtTime(new Date());
  }

  async function fetchSoilData() {
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.classList.add("opacity-80", "cursor-not-allowed");
    }

    try {
      const res = await fetchWithTimeout(SOIL_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const soil = (data && typeof data.soil === "object") ? data.soil : data;

      const moisture =
        soil?.moisture ?? soil?.soil_moisture ?? soil?.humidity ?? null;

      const temperature =
        soil?.temperature ?? soil?.soil_temp ?? soil?.temp ?? null;

      const status =
        soil?.status ?? soil?.suitability ?? soil?.soil_status ?? "--";

      renderSoil({
        moisture,
        temperature,
        status,
        weather: data?.weather ?? soil?.weather ?? null,
        recommendation: data?.recommendation ?? soil?.recommendation ?? null,
      });
    } catch (err) {
      console.error("Failed to fetch soil data:", err);
      renderSoil({ moisture: null, temperature: null, status: "--" });
    } finally {
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove("opacity-80", "cursor-not-allowed");
      }
    }
  }

  /* ===============================
     INIT
  ================================= */
  function init() {
    setSoilStatusLabel("--");
    if (weatherEl) weatherEl.textContent = "—";
    if (recoEl) recoEl.textContent = "—";
    if (lastUpdated) lastUpdated.textContent = "—";

    if (refreshBtn) refreshBtn.addEventListener("click", fetchSoilData);

    // STREAM MODE:
    // - If local controls exist -> use local camera (video)
    // - Else -> try backend MJPEG (img)
    if (hasLocalControls) {
      setStreamUI("idle", "local");

      btnStart.addEventListener("click", startLocalCamera);
      btnStop.addEventListener("click", stopLocalCamera);

      listCameras().catch(() => {});
      navigator.mediaDevices?.addEventListener?.("devicechange", () => listCameras().catch(() => {}));
    } else {
      connectBackendStream();
    }

    fetchSoilData();
    setInterval(fetchSoilData, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();