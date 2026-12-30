import { FIELDS, SETTINGS } from "./config.js";

const WIB = 7 * 3600 * 1000;
export const TZ = "Asia/Jakarta";

export function num(v) {
  if (v === null || v === undefined || typeof v === "boolean") return null;
  if (typeof v === "string") {
    const m = v.trim().replace(",", ".").match(/^[-+]?\d+(\.\d+)?/);
    return m ? Number(m[0]) : null;
  }
  return Number.isFinite(v) ? v : null;
}

export const fmt = (v, d = 1) => v === null || v === undefined || !Number.isFinite(v)
  ? "--" : v.toLocaleString("id-ID", { maximumFractionDigits: d });

export const esc = (s) => String(s ?? "--").replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ---------- Mapping field Firebase ---------- */
const clean = (k) => k.toLowerCase().replace(/[_\s-]/g, "");

export function pick(obj, name) {
  const keys = Object.keys(obj ?? {});
  for (const alias of FIELDS[name]) {
    const key = keys.find((k) => clean(k) === clean(alias));
    if (key !== undefined && obj[key] !== null && obj[key] !== "") return obj[key];
  }
  return null;
}

/* ---------- Waktu ---------- */
const PUSH_CHARS = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";

export function parseTime(v, key) {
  let t = null;
  if (typeof v === "number" || /^\d+(\.\d+)?$/.test(v ?? "")) {
    const n = Number(v);
    if (n > 1e12) t = n;
    else if (n > 1e9) t = n * 1000;      // angka kecil = millis() alat, diabaikan
  } else if (typeof v === "string") {
    let s = v.trim();
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[ ,T]*(.*)$/);
    if (dmy) s = `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}T${(dmy[4] || "00:00").replace(/\./g, ":")}`;
    s = s.replace(" ", "T");
    if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s) && s.includes("T")) s += "+07:00"; // tanpa zona = WIB
    const d = Date.parse(s);
    if (!Number.isNaN(d)) t = d;
  }
  // Cadangan: push key Firebase menyimpan waktu pembuatan.
  if (t === null && /^-[\w-]{19}$/.test(key ?? "")) {
    t = [...key.slice(0, 8)].reduce((a, c) => a * 64 + PUSH_CHARS.indexOf(c), 0);
  }
  return t;
}

export const dayKey = (t) => new Date(t + WIB).toISOString().slice(0, 10);

const dtf = (o) => new Intl.DateTimeFormat("id-ID", { timeZone: TZ, ...o });
const stampF = dtf({ day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const stamp = (t) => (t === null ? "--" : stampF.format(t));
export const clockF = dtf({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const dateF = dtf({ weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function ago(t) {
  if (t === null) return "--";
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

export function duration(sec) {
  if (sec === null) return "--";
  const s = Math.max(0, Math.floor(sec));
  const p = (n) => String(n).padStart(2, "0");
  return `${Math.floor(s / 86400)}d ${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

/* ---------- Turunan sensor ---------- */
const BEAUFORT = ["Tenang", "Teduh", "Angin Sepoi Lemah", "Angin Sepoi Lembut", "Angin Sepoi Sedang",
  "Angin Sepoi Segar", "Angin Kuat", "Angin Ribut Lemah", "Angin Ribut", "Angin Ribut Kuat", "Badai", "Badai Dahsyat", "Topan"];

export function beaufort(ms) {
  if (ms === null || ms < 0) return null;
  const limits = [0.5, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  const scale = limits.filter((l) => ms >= l).length;
  return { scale, label: BEAUFORT[scale] };
}

// Rumus NOAA/NWS (Rothfusz), input °C dan %, keluaran °C.
export function heatIndex(c, rh) {
  if (c === null || rh === null || rh < 0 || rh > 100) return null;
  const f = c * 9 / 5 + 32;
  let hi = 0.5 * (f + 61 + (f - 68) * 1.2 + rh * 0.094);
  if ((hi + f) / 2 >= 80) {
    hi = -42.379 + 2.04901523 * f + 10.14333127 * rh - 0.22475541 * f * rh - 0.00683783 * f * f
      - 0.05481717 * rh * rh + 0.00122874 * f * f * rh + 0.00085282 * f * rh * rh - 0.00000199 * f * f * rh * rh;
    if (rh < 13 && f >= 80 && f <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(f - 95)) / 17);
    if (rh > 85 && f >= 80 && f <= 87) hi += ((rh - 85) / 10) * ((87 - f) / 5);
  }
  return (hi - 32) * 5 / 9;
}

export const humidityZone = (h) => h === null ? "--" : h < 40 ? "Kering" : h <= 70 ? "Ideal" : "Lembap";
export const skyCondition = (l) => l === null ? "--" : l < 50 ? "Gelap" : l < 1000 ? "Redup" : l < 5000 ? "Berawan" : "Terang";

// Satu helper untuk kualitas Wi-Fi, dipakai di semua tempat.
export function wifi(rssi) {
  if (rssi === null || rssi >= 0) return { bars: 0, label: "--", text: "--", tone: "muted" };
  const [bars, label, tone] = rssi >= -60 ? [4, "Kuat", "ok"] : rssi >= -70 ? [3, "Sedang", "ok"]
    : rssi >= -80 ? [2, "Lemah", "warn"] : [1, "Sangat Lemah", "bad"];
  return { bars, label, tone, text: `${fmt(rssi, 0)} dBm (${label})` };
}

export const isAbnormalBoot = (reason) => /WDT|WATCHDOG|PANIC|BROWNOUT|EXCEPTION|UNKNOWN/i.test(reason ?? "");

export function stats(values) {
  let min = null, max = null, sum = 0, n = 0;
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue;
    if (min === null || v < min) min = v;
    if (max === null || v > max) max = v;
    sum += v; n++;
  }
  return { min, max, sum: n ? sum : null, avg: n ? sum / n : null };
}

/* ---------- Normalisasi snapshot Firebase ---------- */
// Mengumpulkan record walau bertingkat (mis. history/2026-12-30/-Nxyz).
function collect(node, key, names, out) {
  if (!node || typeof node !== "object") return out;
  if (names.some((n) => { const v = pick(node, n); return v !== null && typeof v !== "object"; })) {
    out.push([key, node]);
  } else {
    for (const [k, child] of Object.entries(node)) collect(child, k, names, out);
  }
  return out;
}

export function parseHistory(snapshot) {
  const rows = collect(snapshot, "", ["temp", "hum", "wind", "lux", "rain"], []).map(([key, raw]) => ({
    key, raw,
    t: parseTime(pick(raw, "time"), key),
    temp: num(pick(raw, "temp")), hum: num(pick(raw, "hum")), wind: num(pick(raw, "wind")),
    lux: num(pick(raw, "lux")), rain: num(pick(raw, "rain"))
  }));
  rows.sort((a, b) => (a.t ?? 0) - (b.t ?? 0));

  // rainInc = tambahan hujan per record, dasar semua akumulasi.
  let prev = null;
  for (const r of rows) {
    r.rainInc = null;
    if (r.rain === null || r.rain < 0) continue;
    if (SETTINGS.rainMode === "cumulative") {
      r.rainInc = prev === null ? 0 : r.rain >= prev ? r.rain - prev : r.rain; // turun = counter reset
      prev = r.rain;
    } else r.rainInc = r.rain;
  }
  return rows;
}

export function parseStatus(snapshot) {
  const names = ["uptime", "boot", "rssi", "heap", "event", "status"];
  return collect(snapshot, "", names, []).map(([key, raw]) => {
    const uptime = num(pick(raw, "uptime"));
    const heap = num(pick(raw, "heap"));
    const boot = pick(raw, "boot");
    const event = String(pick(raw, "event") ?? "");
    return {
      key, raw, boot,
      t: parseTime(pick(raw, "time"), key),
      type: /boot/i.test(event) ? "BOOT EVENT" : "BERKALA",
      status: pick(raw, "status"),
      uptime: uptime === null ? null : SETTINGS.uptimeUnit === "ms" ? uptime / 1000 : uptime,
      rssi: num(pick(raw, "rssi")),
      heapKB: heap === null ? null : heap > 2000 ? heap / 1024 : heap, // byte -> KB
      bootCount: num(pick(raw, "bootCount")),
      interval: num(pick(raw, "interval")),
      activity: pick(raw, "activity")
    };
  }).sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
}

/* ---------- CSV (memakai nama kolom asli database) ---------- */
export function downloadCSV(rows, name) {
  if (!rows.length) { alert("Tidak ada data untuk diunduh."); return; }
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r.raw)))];
  const cell = (v) => {
    let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+@]|^-(?!\d)/.test(s)) s = `'${s}`;        // cegah formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [["waktu_wib", ...cols].map(cell).join(",")]
    .concat(rows.map((r) => [stamp(r.t), ...cols.map((c) => r.raw[c])].map(cell).join(",")));
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${name}_${dayKey(Date.now())}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
