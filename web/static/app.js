const state = {
  view: "dashboard",
  catalogTab: "area",
  schema: [],
  catalogs: {},
  faces: {},
  personas: [],
  biometricos: [],
  accesos: [],
  reportes: [],
};

const VIEW_META = {
  dashboard: { title: "Panel Principal", sub: "Resumen general del sistema biométrico universitario", actionLabel: null },
  personas: { title: "Personas y Credenciales", sub: "Gestión de estudiantes, docentes, administrativos y credenciales", actionLabel: "+ Nueva Persona" },
  biometricos: { title: "Equipos Biométricos", sub: "Inventario, tipo de sensor y estado operativo de dispositivos", actionLabel: "+ Nuevo Equipo" },
  accesos: { title: "Registro de Accesos", sub: "Control de marcaciones", actionLabel: "+ Registrar Acceso" },
  reportes: { title: "Reportes Mensuales", sub: "Consolidado mensual de asistencias y observaciones", actionLabel: "+ Nuevo Reporte" },
  catalogos: { title: "Catálogos Académicos y Sistema", sub: "Administración de áreas, carreras, roles, semestres, puntos de acceso y credenciales", actionLabel: "+ Nuevo Ítem" },
};

const CATALOG_META = {
  area: { label: "Áreas", pk: "IDAREA", cols: ["IDAREA", "NOMBREAREA", "DESCAREA"], headers: ["ID Área", "Nombre", "Descripción"] },
  carrera: { label: "Carreras", pk: "IDCARRERA", cols: ["IDCARRERA", "IDAREA", "NOMBRECARRERA", "DESCCARRERA"], headers: ["ID Carrera", "ID Área", "Carrera", "Descripción"] },
  extension_facultad: { label: "Extensiones / Facultades", pk: "IDEXTENFACU", cols: ["IDEXTENFACU", "NOMBREEXTENFACU", "DESCEXTENFACU"], headers: ["ID Extensión", "Nombre", "Descripción"] },
  rol: { label: "Roles", pk: "IDROL", cols: ["IDROL", "NOMBREROL", "DESCROL"], headers: ["ID Rol", "Rol", "Descripción"] },
  semestre: { label: "Semestres", pk: "IDSEMESTRE", cols: ["IDSEMESTRE", "NOMBRESEMESTRE", "DESCSEMESTRE"], headers: ["ID Semestre", "Semestre", "Descripción"] },
  tipo_biometrico: { label: "Tipos de Biométrico", pk: "IDTBIOMETRICO", cols: ["IDTBIOMETRICO", "NOMBRETBIOMETRICO", "DESCTBIOMETRICO"], headers: ["ID Tipo", "Nombre", "Descripción"] },
  estado_biometrico: { label: "Estados de Biométrico", pk: "IDESTADO", cols: ["IDESTADO", "NOMBREESTADO", "DESCRIPCION"], headers: ["ID Estado", "Estado", "Descripción"] },
  punto_de_acceso: { label: "Puntos de Acceso", pk: "IDPACCESO", cols: ["IDPACCESO", "NOMBREPACCESO", "DESCRIPCION"], headers: ["ID Punto", "Nombre", "Descripción"] },
  credencial_biometrica: { label: "Credenciales Biométricas", pk: "IDCREDENCIAL", cols: ["IDCREDENCIAL", "NOMBREPERSONAASIGNADA"], headers: ["ID Credencial", "Persona Asignada"] },
  usuario_ti: { label: "Administradores TI", pk: "CIPERSONA", cols: ["CIPERSONA", "CONTRASENA", "NOMBREADMIN", "CARGO", "ACTIVO"], headers: ["Cédula", "Contraseña", "Nombre", "Cargo", "Activo (1/0)"] },
};

const SCHEMA_TABLES = [
  { name: "AREA", cols: ["PK IDAREA", "NOMBREAREA", "DESCAREA"] },
  { name: "CARRERA", cols: ["PK IDCARRERA", "FK IDAREA → AREA", "NOMBRECARRERA", "DESCCARRERA"] },
  { name: "EXTENSION_FACULTAD", cols: ["PK IDEXTENFACU", "NOMBREEXTENFACU", "DESCEXTENFACU"] },
  { name: "ROL", cols: ["PK IDROL", "NOMBREROL", "DESCROL"] },
  
  { name: "CREDENCIAL_BIOMETRICA", cols: ["PK IDCREDENCIAL", "NOMBREPERSONAASIGNADA"] },
  { name: "PERSONA", cols: ["PK CIPERSONA", "FK IDROL", "FK IDSEMESTRE", "FK IDCARRERA", "FK IDEXTENFACU", "FK IDCREDENCIAL", "NOMBREPERSONA", "APELLIDOPERSONA", "FECHANACIMIENTO", "CORREOINSTITUCIONAL", "TELEFONO"] },
  { name: "TIPO_BIOMETRICO", cols: ["PK IDTBIOMETRICO", "NOMBRETBIOMETRICO", "DESCTBIOMETRICO"] },
  { name: "ESTADO_BIOMETRICO", cols: ["PK IDESTADO", "NOMBREESTADO", "DESCRIPCION"] },
  { name: "BIOMETRICO", cols: ["PK IDBIOMETRICO", "FK IDTBIOMETRICO", "FK IDESTADO"] },
  { name: "PUNTO_DE_ACCESO", cols: ["PK IDPACCESO", "NOMBREPACCESO", "DESCRIPCION"] },
  { name: "DETALLESBIOMETRICO", cols: ["PK/FK CIPERSONA → PERSONA", "FK IDBIOMETRICO", "FK IDPACCESO", "FECHA"] },
  { name: "REPORTE_MENSUAL", cols: ["PK NROREPORTE", "FK CIPERSONA → DETALLESBIOMETRICO", "FECHAREPORTE", "TOTALACCESOS", "OBSERVACIONESREPORTE", "NOMBREPERSONAACCESO"] },
];

const IS_CLOUD = !["127.0.0.1", "localhost"].includes(window.location.hostname);

const cloudStore = {
  getAdded: () => JSON.parse(localStorage.getItem("uleam_cloud_added_accesos") || "[]"),
  setAdded: (arr) => localStorage.setItem("uleam_cloud_added_accesos", JSON.stringify(arr)),
  getDeleted: () => new Set(JSON.parse(localStorage.getItem("uleam_cloud_deleted_accesos") || "[]").map(String)),
  addDeleted: (id) => {
    const s = cloudStore.getDeleted();
    s.add(String(id));
    localStorage.setItem("uleam_cloud_deleted_accesos", JSON.stringify([...s]));
  },
  mergeAccesos: (serverList) => {
    if (!IS_CLOUD) return serverList;
    const del = cloudStore.getDeleted();
    const added = cloudStore.getAdded().filter((a) => !del.has(String(a.IDDETALLE)));
    const seen = new Set(added.map((a) => `${a.CIPERSONA}|${a.FECHA}`));
    const rest = (serverList || []).filter((a) => !del.has(String(a.IDDETALLE)) && !seen.has(`${a.CIPERSONA}|${a.FECHA}`));
    return [...added, ...rest];
  },
};

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !url.startsWith("/api/auth/")) {
    showLogin();
  }
  if (!res.ok) throw new Error(data.error || "Error en la operación");
  return data;
}

function toast(msg, type = "success") {
  const box = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function esc(val) {
  return String(val ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function estadoBadge(nombre, idEstado) {
  const cls = idEstado === 1 ? "badge-success" : idEstado === 2 ? "badge-warning" : idEstado === 4 ? "badge-danger" : "badge-info";
  return `<span class="badge ${cls}">${esc(nombre || "Sin estado")}</span>`;
}

async function loadAll() {
  const [schemaRes, catalogsRes, facesRes] = await Promise.all([
    api("/api/schema"),
    api("/api/catalogos"),
    api("/api/faces"),
  ]);
  state.schema = schemaRes.tables || [];
  state.catalogs = catalogsRes;
  state.faces = facesRes || {};
  document.getElementById("sidebar-table-count").textContent = `${state.schema.length} tablas · Sync automático`;
  await Promise.all([loadDashboard(), loadPersonas(), loadBiometricos(), loadAccesos(), loadReportes()]);
  renderCatalogTabs();
  renderCatalogTable();
}

async function loadDashboard() {
  const data = await api("/api/dashboard");
  const c = data.counts;
  document.getElementById("dashboard-kpis").innerHTML = [
    { label: "Personas Registradas", value: c.personas, sub: `${c.credenciales} credenciales emitidas` },
    { label: "Equipos Biométricos", value: c.biometricos, sub: `${c.biometricos_activos} activos en línea` },
    { label: "Puntos de Acceso", value: c.puntos_acceso, sub: "Campus y facultades" },
    { label: "Registros Biométricos", value: c.detalles, sub: "En DETALLESBIOMETRICO" },
    { label: "Reportes Mensuales", value: c.reportes, sub: `${c.carreras} carreras activas` },
  ].map((k) => `
    <div class="kpi-card">
      <div class="kpi-label">${k.label}</div>
      <div class="kpi-value">${k.value}</div>
      <div class="kpi-sub">${k.sub}</div>
    </div>
  `).join("");

  const maxEst = Math.max(1, ...data.por_estado.map((x) => x.TOTAL));
  document.getElementById("chart-estados").innerHTML = data.por_estado.map((x) => `
    <div>
      <div class="bar-row-top"><span>${esc(x.NOMBREESTADO)}</span><strong>${x.TOTAL}</strong></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(x.TOTAL / maxEst) * 100}%"></div></div>
    </div>
  `).join("");

  const maxTip = Math.max(1, ...data.por_tipo.map((x) => x.TOTAL));
  document.getElementById("chart-tipos").innerHTML = data.por_tipo.map((x) => `
    <div>
      <div class="bar-row-top"><span>${esc(x.NOMBRETBIOMETRICO)}</span><strong>${x.TOTAL}</strong></div>
      <div class="bar-track"><div class="bar-fill" style="width:${(x.TOTAL / maxTip) * 100}%"></div></div>
    </div>
  `).join("");

  const mergedUltimos = cloudStore.mergeAccesos(data.ultimos_accesos);
  document.getElementById("dashboard-ultimos-accesos").innerHTML = mergedUltimos.length
    ? mergedUltimos.slice(0, 15).map((a) => `
      <tr>
        <td><code>${esc(a.CIPERSONA)}</code></td>
        <td>${esc(a.NOMBREPERSONA)} ${esc(a.APELLIDOPERSONA)}</td>
        <td><strong>${esc(a.IDBIOMETRICO)}</strong></td>
        <td>${esc(a.NOMBRETBIOMETRICO)}</td>
        <td>${esc(a.NOMBREPACCESO)}</td>
        <td>${esc(a.FECHA)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="6" class="muted">Sin registros aún.</td></tr>`;
}

async function loadPersonas(q = "") {
  state.personas = await api(`/api/personas?q=${encodeURIComponent(q)}`);
  document.getElementById("personas-count").textContent = `${state.personas.length} registros`;
  document.getElementById("tbody-personas").innerHTML = state.personas.map((p) => {
    const face = state.faces[p.CIPERSONA];
    const initials = `${(p.NOMBREPERSONA || "")[0] || ""}${(p.APELLIDOPERSONA || "")[0] || ""}`.toUpperCase() || "?";
    const avatarHtml = face?.photo
      ? `<img src="${esc(face.photo)}?t=${Date.now()}" class="avatar" alt="Foto" />`
      : `<span class="avatar-empty">${esc(initials)}</span>`;
    return `
    <tr>
      <td>${avatarHtml}</td>
      <td><code>${esc(p.CIPERSONA)}</code></td>
      <td><strong>${esc(p.NOMBREPERSONA)} ${esc(p.APELLIDOPERSONA)}</strong></td>
      <td><span class="badge badge-info">${esc(p.NOMBREROL || p.IDROL)}</span></td>
      <td>${esc(p.NOMBRECARRERA || p.IDCARRERA)}</td>
      <td>${esc(p.NOMBREEXTENFACU || p.IDEXTENFACU)}</td>
      <td>${esc(p.CORREOINSTITUCIONAL)}</td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="openPhotoCapture('${esc(p.CIPERSONA)}')">Foto</button>
        <button class="btn btn-secondary btn-sm" onclick="editPersona('${esc(p.CIPERSONA)}')">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('/api/personas/${encodeURIComponent(p.CIPERSONA)}')">Eliminar</button>
      </td>
    </tr>
  `;
  }).join("");
}

async function loadBiometricos() {
  state.biometricos = await api("/api/biometricos");
  document.getElementById("tbody-biometricos").innerHTML = state.biometricos.map((b) => `
    <tr>
      <td><code>${esc(b.IDBIOMETRICO)}</code></td>
      <td><strong>${esc(b.NOMBRETBIOMETRICO || b.IDTBIOMETRICO)}</strong></td>
      <td>${esc(b.DESCTBIOMETRICO)}</td>
      <td>${estadoBadge(b.NOMBREESTADO, b.IDESTADO)}</td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="editBiometrico('${esc(b.IDBIOMETRICO)}')">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('/api/biometricos/${encodeURIComponent(b.IDBIOMETRICO)}')">Eliminar</button>
      </td>
    </tr>
  `).join("");
}

async function loadAccesos() {
  const serverAccesos = await api("/api/accesos");
  state.accesos = cloudStore.mergeAccesos(serverAccesos);
  document.getElementById("tbody-accesos").innerHTML = state.accesos.map((a) => `
    <tr>
      <td><code>${esc(a.CIPERSONA)}</code></td>
      <td><strong>${esc(a.NOMBREPERSONA)} ${esc(a.APELLIDOPERSONA)}</strong></td>
      <td>${esc(a.IDBIOMETRICO)} (${esc(a.NOMBRETBIOMETRICO)})</td>
      <td>${esc(a.NOMBREPACCESO || a.IDPACCESO)}</td>
      <td>${esc(a.FECHA)}</td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="editAcceso(${a.IDDETALLE})">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('/api/accesos/${a.IDDETALLE}')">Eliminar</button>
      </td>
    </tr>
  `).join("");
}

async function loadReportes() {
  state.reportes = await api("/api/reportes");
  document.getElementById("tbody-reportes").innerHTML = state.reportes.map((r) => `
    <tr>
      <td><strong>#${esc(r.NROREPORTE)}</strong></td>
      <td><code>${esc(r.CIPERSONA)}</code></td>
      <td>${esc(r.NOMBREPERSONAACCESO || `${r.NOMBREPERSONA || ""} ${r.APELLIDOPERSONA || ""}`)}</td>
      <td>${esc(r.NOMBRECARRERA || "-")}</td>
      <td>${esc(r.FECHAREPORTE)}</td>
      <td><span class="badge badge-info">${esc(r.TOTALACCESOS)}</span></td>
      <td>${esc(r.OBSERVACIONESREPORTE)}</td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="editReporte(${r.NROREPORTE})">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('/api/reportes/${r.NROREPORTE}')">Eliminar</button>
      </td>
    </tr>
  `).join("");
}

function renderCatalogTabs() {
  const available = Object.entries(CATALOG_META).filter(([k]) => Object.prototype.hasOwnProperty.call(state.catalogs, k));
  if (available.length && !available.some(([k]) => k === state.catalogTab)) {
    state.catalogTab = available[0][0];
  }
  document.getElementById("catalog-tabs").innerHTML = available.map(([k, v]) => `
    <button class="tab-btn ${state.catalogTab === k ? "active" : ""}" onclick="selectCatalog('${k}')">${v.label}</button>
  `).join("");
}

window.selectCatalog = (key) => {
  state.catalogTab = key;
  renderCatalogTabs();
  renderCatalogTable();
};

function renderCatalogTable() {
  const key = state.catalogTab;
  const meta = CATALOG_META[key];
  const rows = state.catalogs[key] || [];
  document.getElementById("catalog-title").textContent = meta.label;
  document.getElementById("thead-catalog").innerHTML = `<tr>${meta.headers.map((h) => `<th>${h}</th>`).join("")}<th>Acciones</th></tr>`;
  document.getElementById("tbody-catalog").innerHTML = rows.map((row) => `
    <tr>
      ${meta.cols.map((c) => `<td>${esc(row[c])}</td>`).join("")}
      <td>
        <button class="btn btn-secondary btn-sm" onclick="editCatalog('${key}', '${esc(row[meta.pk])}')">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('/api/catalogos/${key}/${encodeURIComponent(row[meta.pk])}')">Eliminar</button>
      </td>
    </tr>
  `).join("");
}

function switchView(view) {
  state.view = view;
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  document.querySelectorAll(".view").forEach((s) => s.classList.toggle("active", s.id === `view-${view}`));
  const meta = VIEW_META[view];
  document.getElementById("view-title").textContent = meta.title;
  document.getElementById("view-subtitle").textContent = meta.sub;
  const btn = document.getElementById("btn-primary-action");
  if (meta.actionLabel) {
    btn.style.display = "inline-block";
    btn.textContent = meta.actionLabel;
  } else {
    btn.style.display = "none";
  }
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

document.getElementById("search-personas").addEventListener("input", (e) => {
  loadPersonas(e.target.value);
});

document.getElementById("btn-primary-action").addEventListener("click", () => {
  if (state.view === "personas") openPersonaModal();
  else if (state.view === "biometricos") openBiometricoModal();
  else if (state.view === "accesos") openAccesoModal();
  else if (state.view === "reportes") openReporteModal();
  else if (state.view === "catalogos") openCatalogModal(state.catalogTab);
});

document.getElementById("btn-add-catalog").addEventListener("click", () => openCatalogModal(state.catalogTab));

document.getElementById("btn-export-csv").addEventListener("click", () => {
  const headers = ["NROREPORTE", "CIPERSONA", "NOMBREPERSONAACCESO", "FECHAREPORTE", "TOTALACCESOS", "OBSERVACIONESREPORTE"];
  const lines = [headers.join(",")].concat(
    state.reportes.map((r) => headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","))
  );
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "reporte_mensual_biometrico.csv";
  a.click();
});

window.deleteItem = async (url) => {
  if (!confirm("¿Seguro que deseas eliminar este registro?")) return;
  if (IS_CLOUD && url.startsWith("/api/accesos/")) {
    const id = decodeURIComponent(url.split("/api/accesos/")[1].split("?")[0]);
    cloudStore.addDeleted(id);
    cloudStore.setAdded(cloudStore.getAdded().filter((a) => String(a.IDDETALLE) !== String(id)));
  }
  try {
    await api(url, { method: "DELETE" });
    toast("Registro eliminado");
    await loadAll();
  } catch (err) {
    if (IS_CLOUD && url.startsWith("/api/accesos/")) {
      toast("Registro eliminado");
      await loadAll();
      return;
    }
    if (err.message.includes("FOREIGN KEY") || err.message.includes("referenciado")) {
      if (confirm("Este registro está vinculado a accesos, reportes u otras tablas.\n\n¿Deseas eliminar también sus registros relacionados?")) {
        try {
          await api(`${url}?cascade=true`, { method: "DELETE" });
          toast("Registro y dependencias eliminados");
          await loadAll();
          return;
        } catch (err2) {
          toast(err2.message, "error");
          return;
        }
      }
    }
    toast(err.message, "error");
  }
};

// MODAL ENGINE
let modalSubmitHandler = null;
const backdrop = document.getElementById("modal-backdrop");
const formEl = document.getElementById("modal-form");

function openModal(title, fields, initial = {}, onSubmit) {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-fields").innerHTML = fields.map((f) => {
    const val = initial[f.name] ?? f.default ?? "";
    const ro = f.readonly ? "readonly" : "";
    const req = f.required ? "required" : "";
    if (f.type === "select") {
      return `
        <div class="form-field ${f.full ? "full" : ""}">
          <label>${f.label}</label>
          <select name="${f.name}" ${req}>
            <option value="">-- Seleccionar --</option>
            ${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(val) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
          </select>
        </div>
      `;
    }
    return `
      <div class="form-field ${f.full ? "full" : ""}">
        <label>${f.label}</label>
        <input type="${f.type || "text"}" name="${f.name}" value="${esc(val)}" ${ro} ${req} />
      </div>
    `;
  }).join("");
  modalSubmitHandler = onSubmit;
  backdrop.classList.remove("hidden");
}

function closeModal() {
  backdrop.classList.add("hidden");
  modalSubmitHandler = null;
}

document.getElementById("modal-close").onclick = closeModal;
document.getElementById("modal-cancel").onclick = closeModal;

formEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!modalSubmitHandler) return;
  const data = Object.fromEntries(new FormData(formEl).entries());
  try {
    await modalSubmitHandler(data);
    closeModal();
    await loadAll();
  } catch (err) {
    toast(err.message, "error");
  }
});

function opts(list, valKey, labelKey) {
  return (list || []).map((x) => ({ value: x[valKey], label: `${x[labelKey]} (${x[valKey]})` }));
}

function openPersonaModal(existing = null) {
  const isEdit = !!existing;
  openModal(isEdit ? "Editar Persona" : "Nueva Persona", [
    { name: "CIPERSONA", label: "Cédula / CI", required: true, readonly: isEdit },
    { name: "NOMBREPERSONA", label: "Nombres", required: true },
    { name: "APELLIDOPERSONA", label: "Apellidos", required: true },
    { name: "IDROL", label: "Rol", type: "select", options: opts(state.catalogs.rol, "IDROL", "NOMBREROL") },
    { name: "IDCARRERA", label: "Carrera", type: "select", options: opts(state.catalogs.carrera, "IDCARRERA", "NOMBRECARRERA") },
    { name: "IDEXTENFACU", label: "Extensión / Facultad", type: "select", options: opts(state.catalogs.extension_facultad, "IDEXTENFACU", "NOMBREEXTENFACU") },
    { name: "FECHANACIMIENTO", label: "Fecha de Nacimiento", type: "date" },
    { name: "CORREOINSTITUCIONAL", label: "Correo Institucional", type: "email" },
    { name: "TELEFONO", label: "Teléfono" },
  ], existing || {}, async (data) => {
    await api("/api/personas", { method: isEdit ? "PUT" : "POST", body: JSON.stringify(data) });
    toast(isEdit ? "Persona actualizada" : "Persona registrada");
  });
}

window.editPersona = (ci) => openPersonaModal(state.personas.find((p) => p.CIPERSONA === ci));

function openBiometricoModal(existing = null) {
  const isEdit = !!existing;
  openModal(isEdit ? "Editar Equipo Biométrico" : "Nuevo Equipo Biométrico", [
    { name: "IDBIOMETRICO", label: "ID Biométrico", required: true, readonly: isEdit },
    { name: "IDTBIOMETRICO", label: "Tipo de Biométrico", type: "select", required: true, options: opts(state.catalogs.tipo_biometrico, "IDTBIOMETRICO", "NOMBRETBIOMETRICO") },
    { name: "IDESTADO", label: "Estado", type: "select", required: true, options: opts(state.catalogs.estado_biometrico, "IDESTADO", "NOMBREESTADO") },
  ], existing || {}, async (data) => {
    await api("/api/biometricos", { method: isEdit ? "PUT" : "POST", body: JSON.stringify(data) });
    toast(isEdit ? "Equipo actualizado" : "Equipo registrado");
  });
}

window.editBiometrico = (id) => openBiometricoModal(state.biometricos.find((b) => b.IDBIOMETRICO === id));

function localNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function openAccesoModal(existing = null) {
  const isEdit = !!existing;
  const now = localNow();
  const fields = [
    ...(isEdit ? [{ name: "IDDETALLE", label: "ID Registro", required: true, readonly: true }] : []),
    { name: "CIPERSONA", label: "Persona (CI)", type: "select", required: true, options: state.personas.map((p) => ({ value: p.CIPERSONA, label: `${p.NOMBREPERSONA} ${p.APELLIDOPERSONA} (${p.CIPERSONA})` })) },
    { name: "IDBIOMETRICO", label: "Equipo Biométrico", type: "select", required: true, options: state.biometricos.map((b) => ({ value: b.IDBIOMETRICO, label: `${b.IDBIOMETRICO} - ${b.NOMBRETBIOMETRICO}` })) },
    { name: "IDPACCESO", label: "Punto de Acceso", type: "select", required: true, options: opts(state.catalogs.punto_de_acceso, "IDPACCESO", "NOMBREPACCESO") },
    { name: "FECHA", label: "Fecha y Hora (YYYY-MM-DD HH:MM:SS)", default: now, required: true },
  ];
  openModal(isEdit ? "Editar Registro de Acceso" : "Nuevo Registro de Acceso", fields, existing || {}, async (data) => {
    await api("/api/accesos", { method: isEdit ? "PUT" : "POST", body: JSON.stringify(data) });
    if (!isEdit && IS_CLOUD) {
      const p = state.personas.find((x) => x.CIPERSONA === data.CIPERSONA);
      const b = state.biometricos.find((x) => x.IDBIOMETRICO === data.IDBIOMETRICO);
      const pa = (state.catalogs.punto_de_acceso || []).find((x) => x.IDPACCESO === data.IDPACCESO);
      const added = cloudStore.getAdded();
      added.unshift({
        IDDETALLE: Date.now(),
        CIPERSONA: data.CIPERSONA,
        NOMBREPERSONA: p?.NOMBREPERSONA || "",
        APELLIDOPERSONA: p?.APELLIDOPERSONA || "",
        IDBIOMETRICO: data.IDBIOMETRICO,
        NOMBRETBIOMETRICO: b?.NOMBRETBIOMETRICO || "",
        IDPACCESO: data.IDPACCESO,
        NOMBREPACCESO: pa?.NOMBREPACCESO || "",
        FECHA: data.FECHA,
      });
      cloudStore.setAdded(added);
    }
    toast(isEdit ? "Acceso actualizado" : "Acceso registrado");
  });
}

window.editAcceso = (id) => openAccesoModal(state.accesos.find((a) => a.IDDETALLE === id));

function openReporteModal(existing = null) {
  const isEdit = !!existing;
  const now = localNow();
  openModal(isEdit ? "Editar Reporte Mensual" : "Nuevo Reporte Mensual", [
    { name: "NROREPORTE", label: "Nro. Reporte", type: "number", required: true, readonly: isEdit },
    { name: "CIPERSONA", label: "Persona (con registro biométrico)", type: "select", required: true, options: state.accesos.map((a) => ({ value: a.CIPERSONA, label: `${a.NOMBREPERSONA} ${a.APELLIDOPERSONA} (${a.CIPERSONA})` })) },
    { name: "NOMBREPERSONAACCESO", label: "Nombre Persona Acceso", required: true },
    { name: "FECHAREPORTE", label: "Fecha del Reporte", default: now, required: true },
    { name: "TOTALACCESOS", label: "Total de Accesos", type: "number", default: 1, required: true },
    { name: "OBSERVACIONESREPORTE", label: "Observaciones", full: true },
  ], existing || {}, async (data) => {
    await api("/api/reportes", { method: isEdit ? "PUT" : "POST", body: JSON.stringify(data) });
    toast(isEdit ? "Reporte actualizado" : "Reporte creado");
  });
}

window.editReporte = (nro) => openReporteModal(state.reportes.find((r) => r.NROREPORTE === nro));

function openCatalogModal(key, existing = null) {
  const meta = CATALOG_META[key];
  const isEdit = !!existing;
  const fields = meta.cols.map((col, idx) => {
    if (key === "carrera" && col === "IDAREA") {
      return { name: col, label: meta.headers[idx], type: "select", required: true, options: opts(state.catalogs.area, "IDAREA", "NOMBREAREA") };
    }
    return {
      name: col,
      label: meta.headers[idx],
      type: key === "estado_biometrico" && col === "IDESTADO" ? "number" : "text",
      required: col === meta.pk,
      readonly: isEdit && col === meta.pk,
    };
  });
  openModal(`${isEdit ? "Editar" : "Nuevo"} — ${meta.label}`, fields, existing || {}, async (data) => {
    await api(`/api/catalogos/${key}`, { method: isEdit ? "PUT" : "POST", body: JSON.stringify(data) });
    toast("Catálogo guardado");
  });
}

window.editCatalog = (key, pkVal) => {
  const meta = CATALOG_META[key];
  const item = (state.catalogs[key] || []).find((x) => String(x[meta.pk]) === String(pkVal));
  openCatalogModal(key, item);
};

// === RECONOCIMIENTO FACIAL POR CAMARA ===
let faceModelsReady = false;
let faceFallbackMode = false;
let camStream = null;
let camTimer = null;

async function ensureFaceModels(statusEl) {
  if (faceModelsReady || faceFallbackMode) return;
  if (typeof faceapi === "undefined") {
    faceFallbackMode = true;
    return;
  }
  try {
    statusEl.textContent = "Cargando modelos de reconocimiento facial...";
    const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    faceModelsReady = true;
  } catch {
    faceFallbackMode = true;
  }
}

async function computeDescriptor(sourceEl) {
  if (faceModelsReady && typeof faceapi !== "undefined") {
    const det = await faceapi.detectSingleFace(sourceEl).withFaceLandmarks().withFaceDescriptor();
    if (!det) return null;
    return Array.from(det.descriptor);
  }
  // Fallback perceptual 16x16 si no hay internet o no se detecta modelo
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d");
  ctx.drawImage(sourceEl, 0, 0, 16, 16);
  const d = ctx.getImageData(0, 0, 16, 16).data;
  const vec = [];
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    vec.push(lum);
    sum += lum * lum;
  }
  const norm = Math.sqrt(sum) || 1;
  return vec.map((v) => v / norm);
}

function euclideanDist(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

function stopCameraModal() {
  if (camTimer) { clearInterval(camTimer); camTimer = null; }
  if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; }
  document.getElementById("cam-backdrop").classList.add("hidden");
}

document.getElementById("cam-close").onclick = stopCameraModal;
document.getElementById("cam-cancel").onclick = stopCameraModal;

async function startCameraStream(statusEl) {
  const video = document.getElementById("cam-video");
  camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
  video.srcObject = camStream;
  await video.play();
  statusEl.className = "cam-status";
  statusEl.textContent = "Cámara activa";
}

function captureVideoFrame() {
  const video = document.getElementById("cam-video");
  const canvas = document.getElementById("cam-canvas");
  canvas.width = video.videoWidth || 480;
  canvas.height = video.videoHeight || 360;
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  return { canvas, dataUrl: canvas.toDataURL("image/jpeg", 0.85) };
}

window.openPhotoCapture = async (ci) => {
  const persona = state.personas.find((p) => p.CIPERSONA === ci);
  if (!persona) return;
  const backdropCam = document.getElementById("cam-backdrop");
  const statusEl = document.getElementById("cam-status");
  const actionBtn = document.getElementById("cam-action");
  const uploadLbl = document.getElementById("cam-upload-label");
  document.getElementById("cam-title").textContent = `Foto Biométrica — ${persona.NOMBREPERSONA} ${persona.APELLIDOPERSONA}`;
  document.getElementById("cam-access-opts").style.display = "none";
  uploadLbl.style.display = "inline-block";
  actionBtn.textContent = "Tomar Foto y Guardar";
  backdropCam.classList.remove("hidden");

  await ensureFaceModels(statusEl);
  try {
    await startCameraStream(statusEl);
  } catch {
    statusEl.className = "cam-status err";
    statusEl.textContent = "No se pudo abrir la cámara. Puedes usar 'Subir Foto'.";
  }

  const saveSource = async (sourceEl, dataUrl) => {
    statusEl.className = "cam-status";
    statusEl.textContent = "Procesando rostro...";
    const desc = await computeDescriptor(sourceEl);
    if (!desc) {
      statusEl.className = "cam-status err";
      statusEl.textContent = "No se detectó un rostro claro. Intenta de nuevo.";
      return;
    }
    await api("/api/faces", {
      method: "POST",
      body: JSON.stringify({ CIPERSONA: ci, image: dataUrl, descriptor: desc }),
    });
    toast("Foto biométrica guardada");
    stopCameraModal();
    await loadAll();
  };

  actionBtn.onclick = async () => {
    const { canvas, dataUrl } = captureVideoFrame();
    await saveSource(canvas, dataUrl);
  };

  document.getElementById("cam-file").onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => saveSource(img, reader.result);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
};

async function openFaceCheckin() {
  const registered = Object.entries(state.faces).filter(([, f]) => f.descriptor && f.descriptor.length);
  if (!registered.length) {
    toast("Primero guarda la foto de al menos una persona en 'Personas'", "error");
    return;
  }

  const backdropCam = document.getElementById("cam-backdrop");
  const statusEl = document.getElementById("cam-status");
  const actionBtn = document.getElementById("cam-action");
  document.getElementById("cam-title").textContent = "Verificación Facial — Nuevo Acceso";
  document.getElementById("cam-access-opts").style.display = "grid";
  document.getElementById("cam-upload-label").style.display = "none";
  actionBtn.textContent = "Verificar Ahora";

  document.getElementById("cam-bio").innerHTML = state.biometricos
    .map((b) => `<option value="${esc(b.IDBIOMETRICO)}">${esc(b.IDBIOMETRICO)} - ${esc(b.NOMBRETBIOMETRICO || "")}</option>`).join("");
  document.getElementById("cam-punto").innerHTML = (state.catalogs.punto_de_acceso || [])
    .map((pa) => `<option value="${esc(pa.IDPACCESO)}">${esc(pa.NOMBREPACCESO)}</option>`).join("");

  backdropCam.classList.remove("hidden");
  await ensureFaceModels(statusEl);
  try {
    await startCameraStream(statusEl);
    statusEl.textContent = "Escaneando rostro frente a la cámara...";
  } catch {
    statusEl.className = "cam-status err";
    statusEl.textContent = "No se pudo acceder a la cámara del navegador.";
    return;
  }

  let busy = false;
  const verifyOnce = async () => {
    if (busy || !camStream) return;
    busy = true;
    try {
      const { canvas } = captureVideoFrame();
      const desc = await computeDescriptor(canvas);
      if (!desc) {
        statusEl.className = "cam-status";
        statusEl.textContent = "Buscando rostro en la cámara...";
        return;
      }

      let bestCi = null;
      let bestDist = Infinity;
      for (const [ci, f] of registered) {
        const d = euclideanDist(desc, f.descriptor);
        if (d < bestDist) {
          bestDist = d;
          bestCi = ci;
        }
      }

      const threshold = faceModelsReady ? 0.55 : 0.25;
      if (bestCi && bestDist < threshold) {
        clearInterval(camTimer);
        camTimer = null;
        const persona = state.personas.find((p) => p.CIPERSONA === bestCi);
        const nombre = persona ? `${persona.NOMBREPERSONA} ${persona.APELLIDOPERSONA}` : bestCi;
        const sim = Math.max(0, Math.round((1 - bestDist) * 100));
        statusEl.className = "cam-status ok";
        statusEl.textContent = `Coincidencia: ${nombre} (${sim}%) — Registrando acceso...`;

        const now = localNow();
        const bioId = document.getElementById("cam-bio").value || null;
        const puntoId = document.getElementById("cam-punto").value || null;
        const bioObj = state.biometricos.find((b) => b.IDBIOMETRICO === bioId);
        const puntoObj = (state.catalogs.punto_de_acceso || []).find((p) => p.IDPACCESO === puntoId);
        const newRec = {
          IDDETALLE: Date.now(),
          CIPERSONA: bestCi,
          NOMBREPERSONA: persona?.NOMBREPERSONA || "",
          APELLIDOPERSONA: persona?.APELLIDOPERSONA || "",
          IDBIOMETRICO: bioId,
          NOMBRETBIOMETRICO: bioObj?.NOMBRETBIOMETRICO || "",
          IDPACCESO: puntoId,
          NOMBREPACCESO: puntoObj?.NOMBREPACCESO || "",
          FECHA: now,
        };
        if (IS_CLOUD) {
          const added = cloudStore.getAdded();
          added.unshift(newRec);
          cloudStore.setAdded(added);
        }
        try {
          await api("/api/accesos", {
            method: "POST",
            body: JSON.stringify({
              CIPERSONA: bestCi,
              IDBIOMETRICO: bioId,
              IDPACCESO: puntoId,
              FECHA: now,
            }),
          });
        } catch (err) {
          if (!IS_CLOUD) throw err;
        }
        toast(`Acceso registrado automáticamente: ${nombre}`);
        setTimeout(async () => {
          stopCameraModal();
          await loadAll();
        }, 900);
      } else {
        statusEl.className = "cam-status err";
        statusEl.textContent = "Rostro no reconocido. Acércate o mejora la iluminación...";
      }
    } finally {
      busy = false;
    }
  };

  actionBtn.onclick = verifyOnce;
  camTimer = setInterval(verifyOnce, 1000);
}

document.getElementById("btn-face-checkin").addEventListener("click", openFaceCheckin);

// === AUTENTICACIÓN ADMINISTRADORES TI ===
function showLogin() {
  document.getElementById("app-shell").classList.add("hidden");
  document.getElementById("login-screen").classList.remove("hidden");
}

function showApp(user) {
  document.getElementById("admin-name").textContent = user?.NOMBREADMIN || "Administrador TI";
  document.getElementById("admin-cargo").textContent = `${user?.CARGO || "TI"} · CI ${user?.CIPERSONA || ""}`;
  document.getElementById("login-screen").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");
  loadAll().catch((err) => toast(err.message, "error"));
}

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const errBox = document.getElementById("login-error");
  errBox.classList.add("hidden");
  const ci = document.getElementById("login-ci").value.trim();
  const pwd = document.getElementById("login-pwd").value;
  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ CIPERSONA: ci, CONTRASENA: pwd }),
    });
    document.getElementById("login-pwd").value = "";
    showApp(res.user);
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove("hidden");
  }
});

const doLogout = async () => {
  await api("/api/auth/logout", { method: "POST" }).catch(() => {});
  showLogin();
};

document.getElementById("btn-logout").addEventListener("click", doLogout);
document.getElementById("btn-topbar-logout").addEventListener("click", doLogout);

api("/api/auth/me")
  .then((res) => showApp(res.user))
  .catch(() => showLogin());
