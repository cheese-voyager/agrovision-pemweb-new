console.log("control-page.js loaded");
(() => {
  "use strict";

  const droneSel = document.getElementById("ctl-drone");
  const fieldSel = document.getElementById("ctl-field");
  const alt = document.getElementById("ctl-alt");
  const altLabel = document.getElementById("ctl-alt-label");
  const logEl = document.getElementById("ctl-log");

  const btnSetAlt = document.getElementById("btn-set-alt");
  const btnStart = document.getElementById("btn-mission-start");
  const btnStop = document.getElementById("btn-mission-stop");
  const btnEmergency = document.getElementById("btn-emergency");

  if (!droneSel || !fieldSel) return;

  const user = window.AgroVisionAuth?.getUser?.();
  const isAdmin = user?.role === "admin";

  function log(msg) {
    const line = `[${new Date().toLocaleTimeString()}] ${msg}\n`;
    logEl.textContent = line + (logEl.textContent || "");
  }

  async function fetchJson(url, options = {}) {
    const res = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.msg || `HTTP ${res.status}`);
    return data;
  }

  async function loadOptions() {
    const drones = await fetchJson("/api/drones");
    const fields = await fetchJson("/api/fields");

    droneSel.innerHTML = drones.length
      ? drones.map(d => `<option value="${d.id}">${d.id} - ${d.name} (${d.status})</option>`).join("")
      : `<option value="">No drones</option>`;

    fieldSel.innerHTML = fields.length
      ? fields.map(f => `<option value="${f.id}">${f.id} - ${f.name}</option>`).join("")
      : `<option value="">No fields</option>`;
  }

  alt.addEventListener("input", () => {
    altLabel.textContent = alt.value;
  });

  btnSetAlt.addEventListener("click", async () => {
    try {
      const drone_id = Number(droneSel.value);
      const target_altitude = Number(alt.value);
      await fetchJson("/api/control/target-altitude", {
        method: "POST",
        body: JSON.stringify({ drone_id, target_altitude })
      });
      log(`Set altitude target = ${target_altitude}m (drone ${drone_id})`);
    } catch (e) {
      log(`ERROR set altitude: ${e.message}`);
    }
  });

  btnStart.addEventListener("click", async () => {
    if (!isAdmin) return log("Only admin can start mission.");
    try {
      const drone_id = Number(droneSel.value);
      const field_id = Number(fieldSel.value);
      const name = `Mission ${new Date().toLocaleTimeString()}`;

      const out = await fetchJson("/api/control/mission/start", {
        method: "POST",
        body: JSON.stringify({ field_id, drone_id, name })
      });

      // simpan mission_id terakhir biar tombol stop gampang
      localStorage.setItem("agrovision-last-mission-id", out.mission.id);
      log(`Mission STARTED: #${out.mission.id} (field ${field_id}, drone ${drone_id})`);
    } catch (e) {
      log(`ERROR start mission: ${e.message}`);
    }
  });

  btnStop.addEventListener("click", async () => {
    if (!isAdmin) return log("Only admin can stop mission.");
    try {
      const mission_id = Number(localStorage.getItem("agrovision-last-mission-id") || 0);
      if (!mission_id) return log("No mission id saved. Start mission first.");

      await fetchJson("/api/control/mission/stop", {
        method: "POST",
        body: JSON.stringify({ mission_id, status: "completed" })
      });

      log(`Mission STOPPED: #${mission_id}`);
    } catch (e) {
      log(`ERROR stop mission: ${e.message}`);
    }
  });

  btnEmergency.addEventListener("click", async () => {
    if (!isAdmin) return log("Only admin can emergency stop.");
    if (!confirm("Emergency STOP?")) return;

    try {
      const drone_id = Number(droneSel.value);
      await fetchJson("/api/control/emergency-stop", {
        method: "POST",
        body: JSON.stringify({ drone_id })
      });
      log(`EMERGENCY STOP executed for drone ${drone_id}`);
    } catch (e) {
      log(`ERROR emergency: ${e.message}`);
    }
  });

  loadOptions().then(() => log("Control panel ready.")).catch(e => log(`Load options failed: ${e.message}`));
})();