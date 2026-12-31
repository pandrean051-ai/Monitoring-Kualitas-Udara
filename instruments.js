// Instrumen SVG. Setiap fungsi membangun sekali lalu mengembalikan updater.
import { fmt, heatIndex, humidityZone, beaufort, skyCondition, stats, dayKey } from "./utils.js";

const NS = "http://www.w3.org/2000/svg";
function el(p, tag, attrs = {}, text) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (text !== undefined) n.textContent = text;
  p.appendChild(n);
  return n;
}
const txt = (p, x, y, s, cls = "s-label", anchor = "middle") => el(p, "text", { x, y, class: cls, "text-anchor": anchor }, s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const grow = (node, ratio) => { node.style.transform = `scaleY(${clamp(ratio || 0, 0, 1)})`; };
const autoMax = (v, base) => {
  if (v === null || v <= base) return base;
  const e = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * e).find((m) => m >= v);
};

function gradient(svg, id, from, to) {
  const g = el(el(svg, "defs"), "linearGradient", { id, x1: 0, y1: 1, x2: 0, y2: 0 });
  el(g, "stop", { offset: 0, "stop-color": from });
  el(g, "stop", { offset: 1, "stop-color": to });
}

function axis(svg, x, top, h) {
  const g = el(svg, "g");
  let last;
  return (max) => {
    if (max === last) return;
    last = max;
    g.replaceChildren();
    for (let i = 0; i <= 10; i++) {
      const y = top + h - (h * i) / 10;
      el(g, "line", { x1: x, x2: x - (i % 2 ? 4 : 8), y1: y, y2: y, class: "s-tick" });
      if (i % 2 === 0) txt(g, x - 11, y + 4, fmt((max * i) / 10), "s-small", "end");
    }
  };
}

function column(svg, x, top, w, h, fill) {
  el(svg, "rect", { x, y: top, width: w, height: h, rx: 5, class: "s-tube" });
  const bar = el(svg, "rect", { x: x + 2, y: top, width: w - 4, height: h, rx: 3, fill, class: "s-bar" });
  grow(bar, 0);
  return bar;
}

function thermometer(svg) {
  const top = 30, bot = 205, cx = 100;
  const y = (v) => bot - (clamp(v, 0, 45) / 45) * (bot - top);
  gradient(svg, "gTemp", "#f97316", "#fbbf24");
  el(svg, "rect", { x: cx - 10, y: top - 14, width: 20, height: 225, rx: 10, class: "s-tube" });
  el(svg, "circle", { cx, cy: 245, r: 32, class: "s-tube" });
  el(svg, "rect", { x: cx - 6, y: bot, width: 12, height: 30, fill: "#f97316" });
  const liquid = el(svg, "rect", { x: cx - 6, y: top, width: 12, height: bot - top + 1, fill: "url(#gTemp)", class: "s-bar" });
  grow(liquid, 0);
  el(svg, "circle", { cx, cy: 245, r: 27, fill: "#f97316" });
  const value = txt(svg, cx, 250, "--", "s-onfill");
  for (let v = 0; v <= 45; v++) {
    if (v % 5) { el(svg, "line", { x1: cx - 14, x2: cx - 18, y1: y(v), y2: y(v), class: "s-tick" }); continue; }
    el(svg, "line", { x1: cx - 14, x2: cx - 24, y1: y(v), y2: y(v), class: "s-tick" });
    txt(svg, cx - 29, y(v) + 4, v, "s-small", "end");
  }
  const mark = (color) => ({
    line: el(svg, "line", { x1: cx - 10, x2: cx + 24, stroke: color, "stroke-width": 2 }),
    text: txt(svg, cx + 28, 0, "", "s-small", "start"), color
  });
  const hi = mark("#ef4444"), lo = mark("#3b82f6");
  const hiText = txt(svg, cx, 297, "", "s-label");

  return (d) => {
    value.textContent = d.temp === null ? "--" : `${fmt(d.temp)}°`;
    grow(liquid, d.temp === null ? 0 : (bot - y(d.temp)) / (bot - top));
    const { min, max } = d.todayTemp;
    const close = min !== null && y(min) - y(max) < 14;
    const mid = close ? (y(min) + y(max)) / 2 : 0;
    [[hi, max, "Max", -7], [lo, min, "Min", 7]].forEach(([m, v, name, off]) => {
      m.line.style.display = v === null ? "none" : "";
      const yy = v === null ? (name === "Max" ? 40 : 58) : y(v);
      m.line.setAttribute("y1", yy); m.line.setAttribute("y2", yy);
      m.text.setAttribute("y", (close ? mid + off : yy) + 4);
      m.text.style.fill = m.color;
      m.text.textContent = `${name} ${fmt(v)}°`;
    });
    const h = heatIndex(d.temp, d.hum);
    hiText.textContent = `Heat Index ${h === null ? "--" : fmt(h) + " °C"} (Estimasi)`;
  };
}

function dial(svg) {
  const cx = 100, cy = 135, r = 92;
  const ang = (v) => -135 + (clamp(v, 0, 100) / 100) * 270;
  const pt = (v, rr) => [cx + rr * Math.sin(ang(v) * Math.PI / 180), cy - rr * Math.cos(ang(v) * Math.PI / 180)];
  el(svg, "circle", { cx, cy, r, class: "s-face" });
  for (const [a, b, color] of [[0, 40, "#f59e0b"], [40, 70, "#10b981"], [70, 100, "#0284c7"]]) {
    const [x1, y1] = pt(a, r - 6), [x2, y2] = pt(b, r - 6);
    el(svg, "path", { d: `M${x1} ${y1} A${r - 6} ${r - 6} 0 ${b - a > 66 ? 1 : 0} 1 ${x2} ${y2}`, fill: "none", stroke: color, "stroke-width": 7 });
  }
  for (let v = 0; v <= 100; v += 5) {
    const [x1, y1] = pt(v, r - 11), [x2, y2] = pt(v, r - (v % 10 ? 16 : 20));
    el(svg, "line", { x1, y1, x2, y2, class: "s-tick" });
    if (v % 10 === 0) { const [x, y] = pt(v, r - 31); txt(svg, x, y + 4, v, "s-small"); }
  }
  const needle = el(svg, "path", { d: `M${cx} ${cy - r + 24} L${cx + 5} ${cy + 10} H${cx - 5} Z`, class: "s-needle s-rot" });
  needle.style.transformOrigin = `${cx}px ${cy}px`;
  el(svg, "circle", { cx, cy, r: 9, class: "s-needle" });
  const value = txt(svg, cx, 258, "--", "s-value");
  const zone = txt(svg, cx, 280, "--");
  return (d) => {
    needle.style.display = d.hum === null ? "none" : "";
    if (d.hum !== null) needle.style.transform = `rotate(${ang(d.hum)}deg)`;
    value.textContent = d.hum === null ? "--" : `${fmt(d.hum)}%`;
    zone.textContent = `Zona: ${humidityZone(d.hum)}`;
  };
}

function barGauge(svg, { fill, grad, base, unit, info }) {
  const top = 20, h = 190;
  if (grad) gradient(svg, grad[0], grad[1], grad[2]);
  const bar = column(svg, 88, top, 56, h, fill);
  const scale = axis(svg, 84, top, h);
  const value = txt(svg, 100, 240, "--", "s-value");
  const lines = [262, 279, 296].map((y) => txt(svg, 100, y, "", y === 262 ? "s-label" : "s-small"));
  return (d) => {
    const { v, max: peak, text } = info(d);
    const max = autoMax(Math.max(v ?? 0, peak ?? 0), base);
    scale(max);
    grow(bar, v === null ? 0 : v / max);
    value.textContent = v === null ? "--" : `${fmt(v)} ${unit}`;
    lines.forEach((l, i) => { l.textContent = text[i] ?? ""; });
  };
}

function rainGauge(svg) {
  const top = 34, h = 180;
  const cols = [["Harian", "day", 34], ["Bulanan", "month", 101], ["Tahun ini", "year", 168]].map(([name, key, x]) => {
    txt(svg, x, 20, name);
    const bar = column(svg, x - 6, top, 24, h, "#7c3aed");
    return { key, bar, scale: axis(svg, x - 9, top, h), value: txt(svg, x + 4, 240, "--", "s-label") };
  });
  txt(svg, 100, 262, "satuan: mm", "s-small");
  const since = txt(svg, 100, 280, "", "s-small");
  return (d) => {
    for (const c of cols) {
      const v = d.rainTotals[c.key];
      const max = autoMax(v, 5);
      c.scale(max);
      grow(c.bar, v === null ? 0 : v / max);
      c.value.textContent = fmt(v);
    }
    since.textContent = d.firstTime ? `Data tersedia sejak ${dayKey(d.firstTime).split("-").reverse().join("/")}` : "Belum ada data";
  };
}

export function buildInstruments(root) {
  const make = (title, builder) => {
    const card = document.createElement("article");
    card.className = "card instrument";
    card.innerHTML = `<h3>${title}</h3>`;
    const svg = el(card, "svg", { viewBox: "0 0 200 305", role: "img", "aria-label": title });
    root.appendChild(card);
    return builder(svg);
  };
  const updaters = [
    make("Temperature", thermometer),
    make("Humidity", dial),
    make("Wind Speed", (s) => barGauge(s, {
      fill: "#2563eb", base: 30, unit: "m/s",
      info: (d) => {
        const b = beaufort(d.wind);
        return { v: d.wind, max: d.todayWind.max, text: [
          `Beaufort Scale: ${b ? b.scale : "--"}`, b ? b.label : "",
          `${d.wind === null ? "--" : fmt(d.wind * 3.6)} km/h · Max hari ini ${fmt(d.todayWind.max)} m/s`] };
      }
    })),
    make("Light Intensity", (s) => barGauge(s, {
      fill: "url(#gLux)", grad: ["gLux", "#f59e0b", "#fde047"], base: 10000, unit: "lx",
      info: (d) => ({ v: d.lux, max: null, text: [`Kondisi: ${skyCondition(d.lux)}`] })
    })),
    make("Rainfall", rainGauge)
  ];
  return (data) => updaters.forEach((u) => u(data));
}

export function todayData(rows) {
  const now = Date.now(), today = dayKey(now);
  const within = (n) => rows.filter((r) => r.t !== null && dayKey(r.t).slice(0, n) === today.slice(0, n));
  const day = within(10);
  const total = (list) => stats(list.map((r) => r.rainInc)).sum;
  return {
    todayTemp: stats(day.map((r) => r.temp)),
    todayWind: stats(day.map((r) => r.wind)),
    rainTotals: { day: total(day), month: total(within(7)), year: total(within(4)) },
    firstTime: rows.find((r) => r.t !== null)?.t ?? null
  };
}
