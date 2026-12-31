import { firebaseConfig, PATHS, SETTINGS } from "./config.js";
import { parseHistory, parseStatus, fmt, esc, stamp, ago, duration, wifi, heatIndex,
  isAbnormalBoot, downloadCSV, dayKey, clockF, dateF, stats } from "./utils.js";
import { buildInstruments, todayData } from "./instruments.js";
import { createCharts } from "./charts.js";

const SDK = "https://www.gstatic.com/firebasejs/13.5.1";
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const state = {
  history: [], status: [], connected: false, error: "",
  view: "dashboard", res: "raw", range: "24h",
  hPage: 1, sPage: 1
};

const METRICS = [
  { key: "temp", name: "Suhu", unit: "°C", color: "#ef4444", icon: "i-temp", dead: 0.1 },
  { key: "hum", name: "Kelembapan", unit: "%", color: "#10b981", icon: "i-drop", dead: 0.5 },
  { key: "wind", name: "Kecepatan Angin", unit: "m/s", color: "#2563eb", icon: "i-wind", dead: 0.1 },
  { key: "lux", name: "Intensitas Cahaya", unit: "Lux", color: "#f59e0b", icon: "i-sun", dead: 10 },
  { key: "rain", name: "Curah Hujan", unit: "mm", color: "#7c3aed", icon: "i-rain", dead: 0.05 }
];

const icon = (id) => `<svg class="ico"><use href="#${id}"/></svg>`;
const updateInstruments = buildInstruments($("#instruments"));
const updateCharts = createCharts($("#charts"));

/* ---------- Data turunan ---------- */
// Nilai terbaru yang tidak null untuk tiap field.
const latestOf = (list, key) => {
  for (let i = list.length - 1; i >= 0; i--) if (list[i][key] !== null && list[i][key] !== undefined) return list[i][key];
  return null;
};
const lastSeen = () => Math.max(latestOf(state.history, "t") ?? 0, latestOf(state.status, "t") ?? 0) || null;

function deviceState() {
  const t = lastSeen();
  if (t === null) return { label: "--", tone: "muted", t };
  const age = (Date.now() - t) / 1000;
  return age <= SETTINGS.onlineSeconds ? { label: "Online", tone: "ok", t }
    : age <= SETTINGS.staleSeconds ? { label: "Stale", tone: "warn", t }
    : { label: "Offline", tone: "bad", t };
}

function sendInterval() {
  const own = latestOf(state.status, "interval");
  if (own !== null) return `${fmt(own, 0)} detik`;
  const times = state.history.filter((r) => r.t !== null).slice(-21).map((r) => r.t);
  if (times.length < 3) return "--";
  const gaps = times.slice(1).map((t, i) => (t - times[i]) / 1000).sort((a, b) => a - b);
  return `± ${fmt(gaps[Math.floor(gaps.length / 2)], 0)} detik (perkiraan)`;
}

const wifiBars = (w) => `<span class="bars ${w.tone}">${[1, 2, 3, 4].map((i) => `<i class="${i <= w.bars ? "on" : ""}"></i>`).join("")}</span>`;

function bannerText() {
  const dev = deviceState();
  const w = wifi(latestOf(state.status, "rssi"));
  const boot = latestOf(state.status, "boot");
  const head = dev.label === "Online" ? "ESP32 Beroperasi Normal" : dev.label === "Stale" ? "Data ESP32 terlambat"
    : dev.label === "Offline" ? "ESP32 Offline" : "Menunggu data ESP32";
  return `${head}. Sinyal Wi-Fi: ${w.text}. Data terakhir: ${ago(dev.t)}.` +
    (isAbnormalBoot(boot) ? ` Perhatian: boot terakhir non-normal (${boot}).` : "");
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const h = state.history;
  $("#summary").innerHTML = METRICS.map((m) => {
    const values = h.map((r) => r[m.key]).filter((v) => v !== null);
    const now = values.at(-1) ?? null, prev = values.at(-2) ?? null;
    const diff = now === null || prev === null ? null : now - prev;
    const trend = diff === null ? "--" : Math.abs(diff) < m.dead ? "• stabil" : diff > 0 ? "▲ naik" : "▼ turun";
    return `<article class="card metric" style="--c:${m.color}">
      <div class="metric-head">${icon(m.icon)}<span>${m.name}</span></div>
      <p class="metric-value">${fmt(now)} <small>${m.unit}</small></p>
      <span class="chip">${trend}</span></article>`;
  }).join("");

  const data = Object.fromEntries(METRICS.map((m) => [m.key, latestOf(h, m.key)]));
  updateInstruments({ ...data, ...todayData(h) });
  renderDiagnostics();
}

function renderDiagnostics() {
  const s = state.status, dev = deviceState();
  const w = wifi(latestOf(s, "rssi"));
  const heap = latestOf(s, "heapKB"), count = latestOf(s, "bootCount"), boot = latestOf(s, "boot");
  const pct = heap === null ? 0 : Math.min(100, (heap / SETTINGS.heapTotalKB) * 100);
  const tile = (label, value, extra = "", cls = "") =>
    `<div class="tile ${cls}"><span>${label}</span><b>${value}</b>${extra}</div>`;
  $("#diagnostics").innerHTML = [
    tile("Status ESP32", `<em class="dot ${dev.tone}"></em>${dev.label}`),
    tile("Durasi Aktif / Uptime", duration(latestOf(s, "uptime"))),
    tile("Alasan Boot Terakhir", esc(boot), "", isAbnormalBoot(boot) ? "alert" : ""),
    tile("Sinyal Wi-Fi / RSSI", w.text, wifiBars(w)),
    tile("Aktivitas Alat", esc(latestOf(s, "activity") ?? latestOf(s, "status"))),
    tile("Pembaruan Data", ago(dev.t), `<small>${stamp(dev.t)}</small>`),
    tile("Sisa Memori RAM Heap", heap === null ? "--" : `${fmt(heap, 0)} KB`,
      `<div class="meter"><i style="width:${pct}%"></i></div><small>${heap === null ? "" : `${fmt(pct, 0)}% dari ${SETTINGS.heapTotalKB} KB`}</small>`),
    tile("Siklus Boot RTC", count === null ? "--" : `#${fmt(count, 0)}`),
    tile("Interval Pengiriman", sendInterval()),
    tile("Koneksi Database", state.connected ? "Terhubung" : "Terputus"),
    tile("Lokasi Node", `/${PATHS.history} &amp; /${PATHS.status}`)
  ].join("");
}

/* ---------- Tabel ---------- */
function paginate(rows, pageKey, size, target) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  state[pageKey] = Math.min(Math.max(1, state[pageKey]), pages);
  const start = (state[pageKey] - 1) * size;
  $(target).innerHTML = `<span>${rows.length ? `${start + 1}–${Math.min(start + size, rows.length)}` : 0} dari ${fmt(rows.length, 0)} rekaman</span>
    <div><button data-page="${pageKey}" data-step="-1" ${state[pageKey] === 1 ? "disabled" : ""}>‹ Sebelumnya</button>
    <b>${state[pageKey]} / ${pages}</b>
    <button data-page="${pageKey}" data-step="1" ${state[pageKey] === pages ? "disabled" : ""}>Berikutnya ›</button></div>`;
  return rows.slice(start, start + size).map((r, i) => [r, start + i + 1]);
}

const inDates = (r, from, to) => (!from && !to) || (r.t !== null && (!from || dayKey(r.t) >= from) && (!to || dayKey(r.t) <= to));

function filteredHistory() {
  const q = $("#h-search").value.trim().toLowerCase();
  const from = $("#h-from").value, to = $("#h-to").value;
  return state.history.filter((r) => inDates(r, from, to) &&
    (!q || [stamp(r.t), r.temp, r.hum, r.wind, r.lux, r.rain].join(" ").toLowerCase().includes(q))).reverse();
}

function renderHistory() {
  const rows = paginate(filteredHistory(), "hPage", Number($("#h-size").value), "#h-pager");
  $("#h-body").innerHTML = rows.map(([r, no]) => `<tr><td>${no}</td><td>${stamp(r.t)}</td><td>${fmt(r.temp, 2)}</td>
    <td>${fmt(r.hum, 2)}</td><td>${fmt(r.wind, 2)}</td><td>${fmt(r.lux, 2)}</td><td>${fmt(r.rain, 2)}</td></tr>`).join("")
    || `<tr><td colspan="7" class="none">Tidak ada data.</td></tr>`;
}

function filteredStatus() {
  const q = $("#s-search").value.trim().toLowerCase();
  const type = $("#s-type").value, date = $("#s-date").value;
  return state.status.filter((r) => (!type || r.type === type) && inDates(r, date, date) &&
    (!q || [stamp(r.t), r.type, r.status, r.boot, r.rssi].join(" ").toLowerCase().includes(q))).reverse();
}

function renderStatus() {
  const s = state.status, dev = deviceState();
  const w = wifi(latestOf(s, "rssi"));
  const count = latestOf(s, "bootCount"), heap = latestOf(s, "heapKB"), boot = latestOf(s, "boot");
  const kpi = (title, ic, value, sub, tone) =>
    `<article class="card kpi ${tone}">${icon(ic)}<span>${title}</span><b>${value}</b><small>${sub}</small></article>`;
  $("#kpis").innerHTML = [
    kpi("STATUS OPERASIONAL", "i-chip", dev.label.toUpperCase(), `Terakhir aktif ${stamp(dev.t)}`, dev.tone),
    kpi("DURASI AKTIF (UPTIME)", "i-clock", duration(latestOf(s, "uptime")), "Sejak boot terakhir", "info"),
    kpi("SINYAL WI-FI (RSSI)", "i-wifi", latestOf(s, "rssi") === null ? "--" : `${fmt(latestOf(s, "rssi"), 0)} dBm`,
      `<span class="badge ${w.tone}">${w.label}</span> ${wifiBars(w)}`, w.tone),
    kpi("TIPE BOOTING AWAL", "i-power", esc(boot), `Boot ke-#${count ?? "--"} | RAM: ${fmt(heap, 0)} KB`,
      isAbnormalBoot(boot) ? "bad" : "info")
  ].join("");

  const rows = paginate(filteredStatus(), "sPage", 25, "#s-pager");
  $("#s-body").innerHTML = rows.map(([r, no]) => {
    const bad = isAbnormalBoot(r.boot);
    return `<tr class="${bad ? "abnormal" : ""}"><td>${no}</td><td>${stamp(r.t)}</td>
      <td><span class="badge ${r.type === "BERKALA" ? "info" : "warn"}">${r.type}</span></td><td>${esc(r.status)}</td>
      <td>${duration(r.uptime)}</td><td>${bad ? `<span class="badge bad">⚠ ${esc(r.boot)}</span>` : esc(r.boot)}</td>
      <td>${wifi(r.rssi).text}</td><td>${r.heapKB === null ? "--" : fmt(r.heapKB, 0) + " KB"}</td></tr>`;
  }).join("") || `<tr><td colspan="8" class="none">Tidak ada data.</td></tr>`;
}

/* ---------- Render ---------- */
function renderChrome() {
  const dev = deviceState();
  const pill = $("#device-pill");
  pill.className = `pill ${dev.tone}`;
  pill.textContent = `● ESP32: ${dev.label}`;
  const conn = $("#db-status");
  conn.className = `db ${state.connected && !state.error ? "ok" : "bad"}`;
  conn.textContent = state.error || (state.connected ? "● Terhubung — Firebase Realtime Database" : "● Terputus");
  $("#last-update").textContent = dev.t === null ? "Belum ada data" : `${dev.label === "Online" ? "Aktif" : "Terakhir aktif"} ${ago(dev.t)}`;
  $$(".banner").forEach((b) => { b.textContent = bannerText(); });
}

function render() {
  renderChrome();
  if (state.view === "dashboard") renderDashboard();
  if (state.view === "grafik") updateCharts(state.history, state.res, state.range);
  if (state.view === "histori") renderHistory();
  if (state.view === "status") renderStatus();
}

let queued = false;
const schedule = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
};

/* ---------- Navigasi & kontrol ---------- */
function route() {
  const id = location.hash.slice(1);
  state.view = ["dashboard", "grafik", "histori", "status"].includes(id) ? id : "dashboard";
  $$(".view").forEach((v) => { v.hidden = v.id !== `view-${state.view}`; });
  $$(".nav a").forEach((a) => a.hash === `#${state.view}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  drawer(false);
  window.scrollTo(0, 0);
  render();
}

function drawer(open) {
  document.body.classList.toggle("drawer-open", open);
  $("#menu").setAttribute("aria-expanded", String(open));
}

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* opsional */ } }
};

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("#theme").textContent = theme === "dark" ? "☀ Terang" : "☾ Gelap";
  store.set("theme", theme);
  schedule();
}

async function toggleKiosk() {
  const on = !document.body.classList.contains("kiosk");
  document.body.classList.toggle("kiosk", on);
  try {
    if (on) await document.documentElement.requestFullscreen?.();
    else if (document.fullscreenElement) await document.exitFullscreen();
  } catch { /* iPhone tidak mendukung layar penuh; mode kiosk tetap jalan */ }
}

$("#menu").addEventListener("click", () => drawer(!document.body.classList.contains("drawer-open")));
$("#scrim").addEventListener("click", () => drawer(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { drawer(false); document.body.classList.remove("kiosk"); } });
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) document.body.classList.remove("kiosk"); });
$("#kiosk").addEventListener("click", toggleKiosk);
$("#theme").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
window.addEventListener("hashchange", route);

for (const [group, key] of [["#res", "res"], ["#range", "range"]]) {
  $(group).addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    state[key] = b.dataset.v;
    $$(`${group} button`).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  });
}
for (const id of ["#h-search", "#h-from", "#h-to", "#h-size"]) $(id).addEventListener("input", () => { state.hPage = 1; renderHistory(); });
for (const id of ["#s-search", "#s-type", "#s-date"]) $(id).addEventListener("input", () => { state.sPage = 1; renderStatus(); });
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-page]");
  if (!b) return;
  state[b.dataset.page] += Number(b.dataset.step);
  b.dataset.page === "hPage" ? renderHistory() : renderStatus();
});
// Ekspor memakai data sesuai filter yang sedang aktif.
$("#h-csv").addEventListener("click", () => downloadCSV(filteredHistory(), "histori_sensor"));
$("#s-csv").addEventListener("click", () => downloadCSV(filteredStatus(), "log_status_esp32"));

function tick() {
  const now = Date.now();
  $("#date").textContent = dateF.format(now);
  $("#clock").textContent = `${clockF.format(now).replace(/:/g, ".")} WIB`;
  renderChrome();
}

/* ---------- Firebase: listener real-time (hanya membaca) ---------- */
async function connect() {
  try {
    const [{ initializeApp }, { getDatabase, ref, onValue }] = await Promise.all([
      import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-database.js`)
    ]);
    const db = getDatabase(initializeApp(firebaseConfig));
    const fail = (err) => { console.warn(err); state.error = "● Gagal membaca database"; schedule(); };
    onValue(ref(db, ".info/connected"), (s) => { state.connected = s.val() === true; schedule(); });
    // MAPPING: /history -> parseHistory, /device_status -> parseStatus (lihat config.js)
    onValue(ref(db, PATHS.history), (s) => { state.error = ""; state.history = parseHistory(s.val()); schedule(); }, fail);
    onValue(ref(db, PATHS.status), (s) => { state.status = parseStatus(s.val()); schedule(); }, fail);
  } catch (err) {
    console.warn(err);
    state.error = "● Firebase gagal dimuat — cek config.js";
    schedule();
  }
}

const logo = new Image();
logo.onload = () => $$(".logo").forEach((i) => { i.src = SETTINGS.logoPath; i.hidden = false; });
logo.src = SETTINGS.logoPath;

setTheme(store.get("theme") === "dark" ? "dark" : "light");
route();
tick();
setInterval(tick, 1000);
// Segarkan hitungan "hari ini" walau tidak ada data baru.
setInterval(() => { if (state.view === "dashboard") schedule(); }, 30000);
connect();
