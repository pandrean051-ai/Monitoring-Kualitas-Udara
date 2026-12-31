import { stats, fmt, dayKey, TZ } from "./utils.js";

const SERIES = [
  { key: "temp", title: "Suhu (°C)", color: "#ef4444" },
  { key: "hum", title: "Kelembapan (%)", color: "#10b981" },
  { key: "lux", title: "Intensitas Cahaya (Lux)", color: "#f59e0b" },
  { key: "wind", title: "Kecepatan Angin (m/s)", color: "#2563eb" },
  { key: "rainInc", title: "Curah Hujan (mm)", color: "#7c3aed", bar: true, wide: true }
];
const RANGES = { "1h": 3600e3, "24h": 86400e3, "7d": 7 * 86400e3, "30d": 30 * 86400e3, all: Infinity };

const f = (o) => new Intl.DateTimeFormat("id-ID", { timeZone: TZ, ...o });
const LABEL = {
  raw: f({ day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }),
  hour: f({ day: "2-digit", month: "short", hour: "2-digit" }),
  day: f({ day: "2-digit", month: "short", year: "numeric" })
};

function aggregate(rows, mode) {
  if (mode === "raw") return rows;
  const groups = new Map();
  for (const r of rows) {
    const id = mode === "day" ? dayKey(r.t) : Math.floor(r.t / 3600e3);
    (groups.get(id) ?? groups.set(id, []).get(id)).push(r);
  }
  return [...groups.values()].map((g) => {
    const out = { t: g[0].t };
    for (const s of SERIES) {
      const st = stats(g.map((r) => r[s.key]));
      out[s.key] = s.bar ? st.sum : st.avg;       // hujan dijumlah, lainnya dirata-rata
    }
    return out;
  });
}

export function createCharts(root) {
  const items = SERIES.map((s) => {
    const card = document.createElement("article");
    card.className = `card chart-card${s.wide ? " wide" : ""}`;
    card.innerHTML = `<header><h3 style="--c:${s.color}">${s.title}</h3><p class="chart-stats"></p></header>
      <div class="chart-box"><canvas aria-label="Grafik ${s.title}"></canvas><p class="empty" hidden></p></div>`;
    root.appendChild(card);
    return { ...s, card, chart: null };
  });

  return function update(rows, mode, range) {
    const from = Date.now() - RANGES[range];
    const inRange = rows.filter((r) => r.t !== null && (range === "all" || r.t >= from));
    const data = aggregate(inRange, mode);
    const labels = data.map((r) => LABEL[mode].format(r.t));
    const css = getComputedStyle(document.body);
    const grid = css.getPropertyValue("--border").trim();
    const tick = css.getPropertyValue("--muted").trim();

    for (const it of items) {
      const values = data.map((r) => r[it.key]);
      const st = stats(values);
      it.card.querySelector(".chart-stats").innerHTML =
        `<span>Min <b>${fmt(st.min)}</b></span><span>Max <b>${fmt(st.max)}</b></span>` +
        `<span>Rata-rata <b>${fmt(st.avg, 2)}</b></span>` + (it.bar ? `<span>Total <b>${fmt(st.sum)}</b></span>` : "");
      const empty = it.card.querySelector(".empty");
      empty.hidden = st.min !== null && !!window.Chart;
      empty.textContent = window.Chart ? "Tidak ada data pada rentang ini." : "Library grafik gagal dimuat (cek internet).";
      if (!window.Chart) continue;

      it.chart ??= new window.Chart(it.card.querySelector("canvas"), {
        type: it.bar ? "bar" : "line",
        data: { labels: [], datasets: [{
          label: it.title, data: [], borderColor: it.color, borderWidth: it.bar ? 0 : 2,
          backgroundColor: it.color + (it.bar ? "cc" : "22"), fill: !it.bar, tension: 0.25,
          pointHitRadius: 10, maxBarThickness: 26
        }] },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          interaction: { mode: "index", intersect: false },
          plugins: { legend: { display: false }, tooltip: { backgroundColor: "#0f172a", padding: 10, displayColors: false } },
          scales: {
            x: { ticks: { autoSkip: true, maxTicksLimit: 6, maxRotation: 0 }, grid: { display: false } },
            y: { beginAtZero: !!it.bar, ticks: {} }
          }
        }
      });
      const c = it.chart;
      c.data.labels = labels;
      c.data.datasets[0].data = values;
      c.data.datasets[0].pointRadius = data.length < 40 ? 3 : 0;
      c.options.scales.x.ticks.maxTicksLimit = window.innerWidth < 600 ? 3 : it.wide ? 10 : 5;
      for (const a of ["x", "y"]) c.options.scales[a].ticks.color = tick;
      c.options.scales.y.grid = { color: grid };
      c.update();
    }
  };
}
