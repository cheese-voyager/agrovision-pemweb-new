(() => {
  "use strict";

  const API = "/api/fields";
  const rows = document.getElementById("rows");
  const alertBox = document.getElementById("alert");

  const modal = document.getElementById("modal");
  const form = document.getElementById("form");
  const btnAdd = document.getElementById("btn-add");
  const btnClose = document.getElementById("btn-close");
  const btnCancel = document.getElementById("btn-cancel");
  const modalTitle = document.getElementById("modal-title");

  const btnLogout = document.getElementById("btn-logout");

  const user = window.AgroVisionAuth?.getUser?.();
  const isAdmin = user?.role === "admin";

  // ✅ aman dari konflik nama (form.id itu milik form, bukan input hidden)
  const F = (name) => form?.elements?.namedItem(name);

  function showAlert(msg) {
    if (!alertBox) return;
    alertBox.textContent = msg;
    alertBox.classList.remove("hidden");
  }
  function hideAlert() {
    if (!alertBox) return;
    alertBox.classList.add("hidden");
    alertBox.textContent = "";
  }

  function openModal(mode, data) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");

    form.reset();
    hideAlert();

    const idEl = F("id");
    const nameEl = F("name");
    const locationEl = F("location");
    const areaEl = F("area_ha");
    const statusEl = F("status");
    const notesEl = F("notes");

    if (mode === "edit") {
      modalTitle.textContent = "Edit Field";
      if (idEl) idEl.value = data.id ?? "";
      if (nameEl) nameEl.value = data.name || "";
      if (locationEl) locationEl.value = data.location || "";
      if (areaEl) areaEl.value = data.area_ha ?? "";
      if (statusEl) statusEl.value = data.status || "Unknown";
      if (notesEl) notesEl.value = data.notes || "";
    } else {
      modalTitle.textContent = "Tambah Field";
      if (idEl) idEl.value = "";
      if (statusEl) statusEl.value = "Unknown";
    }
  }

  function closeModal() {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }

  async function load() {
    hideAlert();
    rows.innerHTML = `<tr><td class="px-4 py-4 text-slate-500" colspan="6">Loading...</td></tr>`;

    try {
      const res = await fetch(API);
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        rows.innerHTML = "";
        showAlert(json.msg || "Gagal load fields");
        return;
      }

      // ✅ robust: dukung response array langsung ATAU {data:[...]}
      const list = Array.isArray(json) ? json : (Array.isArray(json.data) ? json.data : []);

      if (!list.length) {
        rows.innerHTML = `<tr><td class="px-4 py-6 text-slate-500" colspan="6">Belum ada data.</td></tr>`;
        return;
      }

      // optional: biar konsisten urut berdasarkan id
      list.sort((a, b) => Number(a.id) - Number(b.id));

      rows.innerHTML = list.map((r, idx) => {
        const no = idx + 1; // ✅ nomor urut baris 1..N

        const actions = isAdmin
          ? `
            <button data-act="edit" data-id="${r.id}"
              class="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
              Edit
            </button>
            <button data-act="del" data-id="${r.id}"
              class="px-3 py-1 rounded-lg bg-rose-500 text-white">
              Del
            </button>
          `
          : `<span class="text-slate-500">-</span>`;

        return `
          <tr>
            <td class="px-4 py-3 text-slate-600 dark:text-slate-300">${no}</td>
            <td class="px-4 py-3 font-medium">${r.name ?? ""}</td>
            <td class="px-4 py-3">${r.location ?? ""}</td>
            <td class="px-4 py-3">${r.area_ha ?? ""}</td>
            <td class="px-4 py-3">${r.status ?? ""}</td>
            <td class="px-4 py-3">
              <div class="flex gap-2">${actions}</div>
            </td>
          </tr>
        `;
      }).join("");
    } catch (err) {
      rows.innerHTML = "";
      showAlert(err?.message || "Error load fields");
    }
  }

  async function createOrUpdate(payload, id) {
    const method = id ? "PATCH" : "POST";
    const url = id ? `${API}/${id}` : API;

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.msg || "Gagal simpan");
  }

  async function remove(id) {
    const res = await fetch(`${API}/${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.msg || "Gagal hapus");
  }

  // Events
  btnLogout?.addEventListener("click", () => window.AgroVisionAuth?.signOut?.());

  btnAdd?.addEventListener("click", () => {
    if (!isAdmin) return showAlert("Hanya admin yang boleh tambah/edit/hapus.");
    openModal("add");
  });

  btnClose?.addEventListener("click", closeModal);
  btnCancel?.addEventListener("click", closeModal);
  modal?.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  rows?.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;

    if (!isAdmin) return showAlert("Hanya admin yang boleh tambah/edit/hapus.");

    const act = btn.dataset.act;
    const id = btn.dataset.id;

    try {
      if (act === "edit") {
        const res = await fetch(`${API}/${id}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.msg || "Gagal ambil detail");
        openModal("edit", data);
      }

      if (act === "del") {
        if (!confirm("Yakin hapus field ini?")) return;
        await remove(id);
        await load();
      }
    } catch (err) {
      showAlert(err.message);
    }
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdmin) return showAlert("Hanya admin yang boleh tambah/edit/hapus.");

    try {
      const payload = {
        name: (F("name")?.value || "").trim(),
        location: (F("location")?.value || "").trim(),
        area_ha: F("area_ha")?.value ? Number(F("area_ha").value) : null,
        status: F("status")?.value || "Unknown",
        notes: (F("notes")?.value || "").trim()
      };

      const idVal = (F("id")?.value || "").trim();
      const id = idVal ? Number(idVal) : null;

      await createOrUpdate(payload, id);
      closeModal();
      await load();
    } catch (err) {
      showAlert(err.message);
    }
  });

  // init
  if (!isAdmin) showAlert("Login sebagai admin untuk CRUD. (Operator hanya view)");
  load();
})();