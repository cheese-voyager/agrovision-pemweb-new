(() => {
  "use strict";

  const alertBox = document.getElementById("alert");
  const thead = document.getElementById("thead");
  const rowsEl = document.getElementById("rows");

  const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
  const btnAdd = document.getElementById("btn-add");
  const btnLogout = document.getElementById("btn-logout");

  const modal = document.getElementById("modal");
  const modalTitle = document.getElementById("modal-title");
  const form = document.getElementById("form");
  const formBody = document.getElementById("form-body");
  const btnClose = document.getElementById("btn-close");
  const btnCancel = document.getElementById("btn-cancel");

  const user = window.AgroVisionAuth?.getUser?.();
  const isAdmin = user?.role === "admin";

  const API = {
    fields: "/api/fields",
    drones: "/api/drones",
    missions: "/api/missions",
    reports: "/api/reports",
  };

  let activeTab = "drones";
  let cache = { fields: [], drones: [] };
  let editing = null; // { tab, id }

  function showAlert(msg) {
    alertBox.textContent = msg;
    alertBox.classList.remove("hidden");
  }
  function hideAlert() {
    alertBox.classList.add("hidden");
    alertBox.textContent = "";
  }

  function openModal(title) {
    modalTitle.textContent = title;
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
  function closeModal() {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    form.reset();
    formBody.innerHTML = "";
    editing = null;
  }

  async function fetchJson(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.msg || `HTTP ${res.status}`);
    return data;
  }

  async function loadLookups() {
    // need fields + drones for dropdowns
    cache.fields = await fetchJson(API.fields);
    cache.drones = await fetchJson(API.drones);
  }

  function renderThead(cols) {
    thead.innerHTML = cols.map(c => `<th class="px-4 py-3 text-left">${c}</th>`).join("");
  }

  function actionButtons(id) {
    if (!isAdmin) return `<span class="text-slate-500">-</span>`;
    return `
      <button data-act="edit" data-id="${id}" class="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800">Edit</button>
      <button data-act="del" data-id="${id}" class="px-3 py-1 rounded-lg bg-rose-500 text-white">Del</button>
    `;
  }

  function fieldNameById(id) {
    const f = cache.fields.find(x => Number(x.id) === Number(id));
    return f ? f.name : "-";
  }
  function droneNameById(id) {
    const d = cache.drones.find(x => Number(x.id) === Number(id));
    return d ? d.name : "-";
  }

  function formSelect(name, label, options, value) {
    return `
      <div>
        <label class="text-sm">${label}</label>
        <select name="${name}" class="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">
          ${options.map(o => `<option value="${o.value}" ${String(o.value)===String(value)?"selected":""}>${o.label}</option>`).join("")}
        </select>
      </div>
    `;
  }
  function formInput(name, label, value = "", type = "text") {
    return `
      <div>
        <label class="text-sm">${label}</label>
        <input name="${name}" type="${type}" value="${value ?? ""}"
          class="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2" />
      </div>
    `;
  }
  function formTextArea(name, label, value = "") {
    return `
      <div>
        <label class="text-sm">${label}</label>
        <textarea name="${name}" rows="3"
          class="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2">${value ?? ""}</textarea>
      </div>
    `;
  }

  async function loadTable() {
    hideAlert();
    rowsEl.innerHTML = `<tr><td class="px-4 py-4 text-slate-500" colspan="6">Loading...</td></tr>`;

    // refresh lookups every time (simple)
    await loadLookups();

    const data = await fetchJson(API[activeTab]);
    if (!Array.isArray(data) || !data.length) {
      renderThead(["No", "Data", "Actions"]);
      rowsEl.innerHTML = `<tr><td class="px-4 py-4 text-slate-500" colspan="3">Belum ada data.</td></tr>`;
      return;
    }

    if (activeTab === "drones") {
      renderThead(["ID", "Name", "Serial", "Status", "Field", "Actions"]);
      rowsEl.innerHTML = data.map(r => `
        <tr>
          <td class="px-4 py-3">${r.id}</td>
          <td class="px-4 py-3 font-medium">${r.name ?? ""}</td>
          <td class="px-4 py-3">${r.serial_no ?? ""}</td>
          <td class="px-4 py-3">${r.status ?? ""}</td>
          <td class="px-4 py-3">${r.field_id ? fieldNameById(r.field_id) : "-"}</td>
          <td class="px-4 py-3 flex gap-2">${actionButtons(r.id)}</td>
        </tr>
      `).join("");
      return;
    }

    if (activeTab === "missions") {
      renderThead(["ID", "Name", "Field", "Drone", "Status", "Actions"]);
      rowsEl.innerHTML = data.map(r => `
        <tr>
          <td class="px-4 py-3">${r.id}</td>
          <td class="px-4 py-3 font-medium">${r.name ?? ""}</td>
          <td class="px-4 py-3">${fieldNameById(r.field_id)}</td>
          <td class="px-4 py-3">${droneNameById(r.drone_id)}</td>
          <td class="px-4 py-3">${r.status ?? ""}</td>
          <td class="px-4 py-3 flex gap-2">${actionButtons(r.id)}</td>
        </tr>
      `).join("");
      return;
    }

    // reports
    renderThead(["ID", "Field", "Result", "Score", "Summary", "Actions"]);
    rowsEl.innerHTML = data.map(r => `
      <tr>
        <td class="px-4 py-3">${r.id}</td>
        <td class="px-4 py-3">${fieldNameById(r.field_id)}</td>
        <td class="px-4 py-3 font-medium">${r.result ?? ""}</td>
        <td class="px-4 py-3">${r.score ?? ""}</td>
        <td class="px-4 py-3">${(r.summary ?? "").slice(0, 50)}</td>
        <td class="px-4 py-3 flex gap-2">${actionButtons(r.id)}</td>
      </tr>
    `).join("");
  }

  function buildForm(tab, data = {}) {
    const fieldsOpts = cache.fields.map(f => ({ value: f.id, label: `${f.id} - ${f.name}` }));
    const dronesOpts = cache.drones.map(d => ({ value: d.id, label: `${d.id} - ${d.name}` }));

    if (tab === "drones") {
      formBody.innerHTML =
        formInput("name", "Name", data.name) +
        formInput("serial_no", "Serial No", data.serial_no) +
        formSelect("status", "Status", [
          { value: "active", label: "active" },
          { value: "inactive", label: "inactive" },
          { value: "maintenance", label: "maintenance" },
        ], data.status || "inactive") +
        formSelect("field_id", "Field (optional)", [{ value: "", label: "-" }, ...fieldsOpts], data.field_id ?? "");
      return;
    }

    if (tab === "missions") {
      formBody.innerHTML =
        formInput("name", "Name", data.name) +
        formSelect("field_id", "Field", fieldsOpts, data.field_id) +
        formSelect("drone_id", "Drone", dronesOpts, data.drone_id) +
        formSelect("status", "Status", [
          { value: "planned", label: "planned" },
          { value: "running", label: "running" },
          { value: "completed", label: "completed" },
          { value: "cancelled", label: "cancelled" },
        ], data.status || "planned") +
        formTextArea("notes", "Notes", data.notes);
      return;
    }

    // reports
    formBody.innerHTML =
      formSelect("field_id", "Field", fieldsOpts, data.field_id) +
      formSelect("result", "Result", [
        { value: "Unknown", label: "Unknown" },
        { value: "Suitable", label: "Suitable" },
        { value: "Not Suitable", label: "Not Suitable" },
      ], data.result || "Unknown") +
      formInput("score", "Score (optional)", data.score, "number") +
      formTextArea("summary", "Summary", data.summary);
  }

  async function openAdd() {
    if (!isAdmin) return showAlert("Hanya admin yang boleh CRUD.");
    await loadLookups();
    buildForm(activeTab, {});
    editing = null;
    openModal(`Tambah ${activeTab}`);
  }

  async function openEdit(id) {
    if (!isAdmin) return showAlert("Hanya admin yang boleh CRUD.");
    await loadLookups();
    const row = await fetchJson(`${API[activeTab]}/${id}`);
    buildForm(activeTab, row);
    editing = { tab: activeTab, id };
    openModal(`Edit ${activeTab} #${id}`);
  }

  async function saveForm() {
    if (!isAdmin) return showAlert("Hanya admin yang boleh CRUD.");

    const fd = new FormData(form);
    const payload = {};
    fd.forEach((v, k) => (payload[k] = v));

    // normalize numbers + null
    ["field_id", "drone_id"].forEach(k => {
      if (payload[k] === "") delete payload[k];
      else payload[k] = Number(payload[k]);
    });
    if (payload.score === "") delete payload.score;
    else if (payload.score != null) payload.score = Number(payload.score);

    const method = editing ? "PATCH" : "POST";
    const url = editing ? `${API[activeTab]}/${editing.id}` : API[activeTab];

    await fetchJson(url, { method, body: JSON.stringify(payload) });
    closeModal();
    await loadTable();
  }

  async function removeRow(id) {
    if (!isAdmin) return showAlert("Hanya admin yang boleh CRUD.");
    if (!confirm("Yakin hapus data ini?")) return;
    await fetchJson(`${API[activeTab]}/${id}`, { method: "DELETE" });
    await loadTable();
  }

  // events
  btnLogout?.addEventListener("click", () => window.AgroVisionAuth.signOut());

  tabBtns.forEach(btn => {
    btn.addEventListener("click", async () => {
      activeTab = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.remove("ring-2", "ring-emerald-500"));
      btn.classList.add("ring-2", "ring-emerald-500");
      await loadTable();
    });
  });

  btnAdd.addEventListener("click", openAdd);
  btnClose.addEventListener("click", closeModal);
  btnCancel.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  rowsEl.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const id = b.dataset.id;
    const act = b.dataset.act;
    try {
      if (act === "edit") await openEdit(id);
      if (act === "del") await removeRow(id);
    } catch (err) {
      showAlert(err.message);
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await saveForm();
    } catch (err) {
      showAlert(err.message);
    }
  });

  // init
  tabBtns.find(b => b.dataset.tab === activeTab)?.classList.add("ring-2", "ring-emerald-500");
  if (!isAdmin) showAlert("Login sebagai admin untuk CRUD. (Operator hanya view)");
  loadTable();
})();