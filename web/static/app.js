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
  reportes: { title: "Reportes Mensuales", sub: "Consolidado general automático (día 1 de cada mes) y generación manual", actionLabel: null },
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
  usuario_ti: { label: "Administradores TI", pk: "CIPERSONA", cols: ["CIPERSONA", "CONTRASENA", "NOMBREADMIN", "CARGO", "ACTIVO"], headers: ["Usuario", "Contraseña", "Nombre", "Cargo", "Activo"] },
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

let lastBootstrapSig = "";

async function loadAll(silent = false) {
  const data = await api("/api/bootstrap");
  const sig = JSON.stringify([data.accesos, data.personas, data.biometricos, data.reportes, data.catalogos]);
  if (silent && sig === lastBootstrapSig) return;
  lastBootstrapSig = sig;
  state.catalogs = data.catalogos || {};
  state.faces = data.faces || {};
  state.personas = data.personas || [];
  state.biometricos = data.biometricos || [];
  state.accesos = data.accesos || [];
  state.reportes = data.reportes || [];
  document.getElementById("sidebar-table-count").textContent = `${data.table_count || 0} tablas · Sync automático`;
  renderDashboard(data.dashboard);
  renderPersonas();
  renderBiometricos();
  renderAccesos();
  renderReportes();
  renderCatalogTabs();
  renderCatalogTable();
}

function renderDashboard(data) {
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

  document.getElementById("dashboard-ultimos-accesos").innerHTML = data.ultimos_accesos.length
    ? data.ultimos_accesos.map((a) => `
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
  renderPersonas();
}

function renderPersonas() {
  document.getElementById("personas-count").textContent = `${state.personas.length} registros`;
  document.getElementById("tbody-personas").innerHTML = state.personas.map((p) => {
    const face = state.faces[p.CIPERSONA];
    const initials = `${(p.NOMBREPERSONA || "")[0] || ""}${(p.APELLIDOPERSONA || "")[0] || ""}`.toUpperCase() || "?";
    const avatarHtml = face?.photo
      ? `<img src="${esc(face.photo)}" class="avatar" alt="Foto" />`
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

function renderBiometricos() {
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

function renderAccesos() {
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

function renderReportes() {
  document.getElementById("tbody-reportes").innerHTML = state.reportes.length
    ? state.reportes.map((r) => `
      <tr>
        <td><strong>#${esc(r.NROREPORTE)}</strong></td>
        <td><code>${esc(r.PERIODO || "-")}</code></td>
        <td><span class="badge ${r.TIPO === "AUTOMATICO" ? "badge-success" : "badge-info"}">${esc(r.TIPO || "MANUAL")}</span></td>
        <td>${esc(r.NOMBREPERSONAACCESO || "Todos")}</td>
        <td>${esc(r.FECHAREPORTE)}</td>
        <td><span class="badge badge-info">${esc(r.TOTALACCESOS)}</span></td>
        <td>${esc(r.OBSERVACIONESREPORTE)}</td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="exportReporteCsv(${r.NROREPORTE})">Exportar CSV</button>
          <button class="btn btn-danger btn-sm" onclick="deleteItem('/api/reportes/${r.NROREPORTE}')">Eliminar</button>
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="8" class="muted">Sin reportes generados aún.</td></tr>`;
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
      ${meta.cols.map((c) => {
        if (key === "usuario_ti" && c === "ACTIVO") {
          const isYes = String(row[c]) === "1" || String(row[c] || "").toUpperCase() === "SI";
          return `<td><span class="badge ${isYes ? "badge-success" : "badge-danger"}">${isYes ? "Sí" : "No"}</span></td>`;
        }
        return `<td>${esc(row[c])}</td>`;
      }).join("")}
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

let searchTimer = null;
document.getElementById("search-personas").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadPersonas(e.target.value), 250);
});

document.getElementById("btn-primary-action").addEventListener("click", () => {
  if (state.view === "personas") openPersonaModal();
  else if (state.view === "biometricos") openBiometricoModal();
  else if (state.view === "accesos") openAccesoModal();
  else if (state.view === "reportes") generarReporteManual();
  else if (state.view === "catalogos") openCatalogModal(state.catalogTab);
});

async function generarReporteManual() {
  try {
    await api("/api/reportes/generar", { method: "POST", body: JSON.stringify({}) });
    toast("Reporte consolidado generado");
    await loadAll();
  } catch (err) {
    toast(err.message, "error");
  }
}

document.getElementById("btn-generar-reporte").addEventListener("click", generarReporteManual);
document.getElementById("btn-add-catalog").addEventListener("click", () => openCatalogModal(state.catalogTab));

window.exportReporteCsv = (nro) => {
  const r = state.reportes.find((x) => x.NROREPORTE === nro);
  if (!r) return;
  const rows = [
    ["REPORTE", `#${r.NROREPORTE}`, "PERIODO", r.PERIODO || "", "TIPO", r.TIPO || "", "FECHA", r.FECHAREPORTE || "", "TOTAL_ACCESOS", r.TOTALACCESOS ?? 0],
    [],
    ["IDDETALLE", "CIPERSONA", "PERSONA", "EQUIPO", "PUNTO_ACCESO", "FECHA"],
    ...state.accesos
      .filter((a) => !r.FECHAREPORTE || !a.FECHA || a.FECHA <= r.FECHAREPORTE)
      .map((a) => [a.IDDETALLE, a.CIPERSONA, `${a.NOMBREPERSONA || ""} ${a.APELLIDOPERSONA || ""}`.trim(), a.IDBIOMETRICO, a.NOMBREPACCESO || a.IDPACCESO, a.FECHA]),
  ];
  const csv = rows.map((cols) => cols.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `reporte_${r.NROREPORTE}_${r.PERIODO || "consolidado"}.csv`;
  link.click();
};

window.deleteItem = async (url) => {
  if (!confirm("¿Seguro que deseas eliminar este registro?")) return;
  try {
    await api(url, { method: "DELETE" });
    toast("Registro eliminado");
    await loadAll();
  } catch (err) {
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
    if (key === "usuario_ti" && col === "ACTIVO") {
      return { name: col, label: "Activo", type: "select", required: true, default: "1", options: [{ value: "1", label: "Sí" }, { value: "0", label: "No" }] };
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
        await api("/api/accesos", {
          method: "POST",
          body: JSON.stringify({
            CIPERSONA: bestCi,
            IDBIOMETRICO: document.getElementById("cam-bio").value || null,
            IDPACCESO: document.getElementById("cam-punto").value || null,
            FECHA: now,
          }),
        });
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

// Actualización automática en tiempo real cada 3 segundos
let liveBusy = false;
setInterval(async () => {
  if (liveBusy || document.visibilityState !== "visible") return;
  if (document.getElementById("app-shell").classList.contains("hidden")) return;
  if (!document.getElementById("modal-backdrop").classList.contains("hidden")) return;
  if (!document.getElementById("cam-backdrop").classList.contains("hidden")) return;
  liveBusy = true;
  try {
    await loadAll(true);
  } catch {
    // ignorar errores transitorios de red en segundo plano
  } finally {
    liveBusy = false;
  }
}, 3000);
