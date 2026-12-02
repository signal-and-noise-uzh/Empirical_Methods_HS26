/* ---------------------------------------------------------------------------
   Signal & Noise - interactive charts (plain JavaScript + SVG, no libraries).
   All numbers come from data.js, which PS4/code/build_website_data.R creates
   from the original replication data.
--------------------------------------------------------------------------- */
(function () {
  "use strict";
  const D = window.SITE_DATA;
  const COL = { 1: "#257de0", 2: "#f47230", 3: "#00b894" };
  const NAME = { 1: "1Su1Si", 2: "1Su3Si", 3: "3Su3Si" };
  const LONG = { 1: "One boss, one hint", 2: "One boss, three hints", 3: "Three bosses, one hint each" };
  const INK = "#111827", BENCH = "#6b7280", AXIS = "#9ca3af";
  const NS = "http://www.w3.org/2000/svg";

  // rational (Bayesian) benchmark, as in Figure 1 of the paper
  const B = D.bayes;
  const bench = n => ({ slope: B.vP / (B.vP + B.vE / n), const: (B.vE / n) * B.mP / (B.vP + B.vE / n) });
  const BENCH_N = { 1: 1, 2: 3, 3: 3 };

  // ---------- small helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fmt = (x, d = 3) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(d);
  const stars = p => (p < 0.01 ? "***" : p < 0.05 ? "**" : p < 0.1 ? "*" : "");
  const pTxt = p => (p < 0.001 ? "< 0.001" : p.toFixed(3));
  function el(tag, attrs = {}, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const lin = (d0, d1, r0, r1) => v => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
  function ticks(min, max, n = 6) {
    const step0 = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) || step0;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  function stat(cls, label, value, note) {
    return `<div class="stat ${cls}"><span class="lbl">${label}</span><span class="val">${value}</span>${note ? `<span class="note">${note}</span>` : ""}</div>`;
  }
  const sw = t => `<i class="swatch" style="background:${COL[t]};margin-right:7px"></i>`;

  // tooltip
  const tip = $("#tooltip");
  function showTip(html, evt) {
    tip.innerHTML = html; tip.classList.add("show");
    const pad = 14, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - pad;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  const hideTip = () => tip.classList.remove("show");

  // chart frame: axes, grid, titles
  function frame(container, o) {
    container.innerHTML = "";
    const W = Math.max(container.clientWidth, 300);
    const H = o.height || Math.round(Math.min(460, Math.max(280, W * 0.55)));
    const m = Object.assign({ t: 14, r: 18, b: 48, l: 54 }, o.margin || {});
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": o.label || "" }, container);
    const x = lin(o.x[0], o.x[1], m.l, W - m.r), y = lin(o.y[0], o.y[1], H - m.b, m.t);
    const grid = el("g", { class: "grid" }, svg);
    (o.yTicks || ticks(o.y[0], o.y[1], 5)).forEach(v => {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, grid);
      el("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = o.yFmt ? o.yFmt(v) : v;
    });
    if (!o.noXGrid) (o.xTicks || ticks(o.x[0], o.x[1], 6)).forEach(v => {
      el("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b }, grid);
      el("text", { x: x(v), y: H - m.b + 18, "text-anchor": "middle" }, svg).textContent = o.xFmt ? o.xFmt(v) : v;
    });
    el("line", { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: AXIS }, svg);
    el("line", { x1: m.l, x2: m.l, y1: m.t, y2: H - m.b, stroke: AXIS }, svg);
    if (o.xTitle) el("text", { x: (m.l + W - m.r) / 2, y: H - 8, "text-anchor": "middle", class: "axis-title" }, svg).textContent = o.xTitle;
    if (o.yTitle) el("text", { x: 14, y: (m.t + H - m.b) / 2, "text-anchor": "middle", class: "axis-title", transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})` }, svg).textContent = o.yTitle;
    const clipId = "clip" + Math.random().toString(36).slice(2);
    const cp = el("clipPath", { id: clipId }, el("defs", {}, svg));
    el("rect", { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b }, cp);
    const plot = el("g", { "clip-path": `url(#${clipId})` }, svg);
    return { svg, plot, x, y, W, H, m };
  }

  // segmented controls and sliders
  const state = { nSignals: "1", bTreat: "1", cModel: "re", cSample: "all", dView: "err" };
  const onSeg = {};
  $$("[data-seg]").forEach(seg => {
    const key = seg.dataset.seg;
    seg.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      $$("button", seg).forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); });
      state[key] = b.dataset.v;
      (onSeg[key] || (() => {}))();
    });
  });
  function slider(id, cb) {
    const s = document.getElementById(id), out = $(`output[for="${id}"]`);
    const upd = () => {
      out.textContent = s.value;
      s.style.setProperty("--pct", ((s.value - s.min) / (s.max - s.min)) * 100 + "%");
    };
    s.addEventListener("input", () => { upd(); cb(); });
    upd();
    return s;
  }
  $$("[data-groups]").forEach(e => (e.textContent = D.groups[e.dataset.groups]));

  // =========================================================================
  // Widget A: signals and noise (simulation)
  // =========================================================================
  const A = (function () {
    const noise = D.noise, total = noise.reduce((a, b) => a + b.n, 0);
    const cum = []; let c = 0; noise.forEach(z => { c += z.n / total; cum.push([c, z.e]); });
    const draw = () => { const u = Math.random(); return cum.find(z => u <= z[0])[1]; };
    const qS = slider("a-q", render), mS = slider("a-draws", resample);
    let eps1 = [], eps3 = [];
    function resample() {
      const M = +mS.value; eps1 = []; eps3 = [];
      for (let i = 0; i < M; i++) { eps1.push(draw()); eps3.push((draw() + draw() + draw()) / 3); }
      render();
    }
    $("#a-resample").addEventListener("click", resample);
    $("#a-both").addEventListener("change", render);
    onSeg.nSignals = render;

    function hist(eps, q) {
      const h = new Map();
      eps.forEach(e => { const k = Math.round(q + e); h.set(k, (h.get(k) || 0) + 1); });
      return h;
    }
    function render() {
      const q = +qS.value, n = +state.nSignals, M = eps1.length;
      const cur = n === 1 ? eps1 : eps3, oth = n === 1 ? eps3 : eps1;
      const hc = hist(cur, q), ho = hist(oth, q);
      const maxShare = Math.max(...[...hc.values(), ...ho.values()].map(v => v / M)) * 100;
      const f = frame($("#a-chart"), {
        x: [-5, 24], y: [0, Math.max(25, Math.ceil((maxShare + 3) / 5) * 5)],
        xTitle: "Signal value the supervisor sees", yTitle: "Share of rounds (%)",
        yFmt: v => v + "%", xTicks: [-5, 0, 5, 10, 15, 20], label: "Histogram of simulated signals"
      });
      const bw = (f.x(1) - f.x(0)) * 0.82;
      const bars = (h, color, op, outline) => [...h.entries()].forEach(([k, v]) => {
        const share = (v / M) * 100;
        const r = el("rect", {
          x: f.x(k) - bw / 2, y: f.y(share), width: bw, height: Math.max(0, f.y(0) - f.y(share)), rx: 2,
          fill: outline ? "none" : color, "fill-opacity": op, stroke: outline ? color : "#fff", "stroke-width": outline ? 1.5 : 1,
          "stroke-dasharray": outline ? "3 2" : null
        }, f.plot);
        if (!outline) {
          r.addEventListener("mousemove", e => showTip(`<b>Signal ≈ ${k}</b><br>${share.toFixed(1)}% of ${M} rounds<br>${n === 1 ? "one signal" : "average of three"}`, e));
          r.addEventListener("mouseleave", hideTip);
        }
      });
      if ($("#a-both").checked) bars(ho, n === 1 ? COL[2] : COL[1], 0.9, true);
      bars(hc, n === 1 ? COL[1] : COL[2], 0.75, false);
      el("line", { x1: f.x(q), x2: f.x(q), y1: f.m.t, y2: f.H - f.m.b, stroke: INK, "stroke-width": 2 }, f.svg);
      el("text", { x: f.x(q) + 6, y: f.m.t + 12, fill: INK, style: "fill:#111827;font-weight:600" }, f.svg).textContent = "true output q = " + q;

      const sd = a => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
      const within1 = a => (a.filter(e => Math.abs(e) <= 1).length / a.length) * 100;
      const w = bench(n).slope;
      $("#a-stats").innerHTML =
        stat("", "True output of the employee (q)", q) +
        stat("", "Typical distance between signal and truth (SD)", fmt(sd(cur), 2), `theory: ${n === 1 ? "3.00" : "1.73"} · other setup: ${fmt(sd(oth), 2)}`) +
        stat("grey", "Signals within ±1 of the truth", within1(cur).toFixed(1) + "%", `other setup: ${within1(oth).toFixed(1)}%`) +
        stat("", "Weight a rational supervisor puts on the signal", fmt(w, 2), n === 1 ? "one noisy signal: trust it only about half" : "average of three: trust it much more");

      const cName = n === 1 ? "One signal" : "Average of three signals", oName = n === 1 ? "Average of three signals" : "One signal";
      $("#a-legend").innerHTML =
        `<span><i class="lg-bar" style="background:${n === 1 ? COL[1] : COL[2]}"></i>${cName}</span>` +
        ($("#a-both").checked ? `<span><i class="lg-bar" style="border:1.5px dashed ${n === 1 ? COL[2] : COL[1]}"></i>${oName} (background)</span>` : "") +
        `<span><i class="lg-line" style="border-color:${INK}"></i>True output</span>`;
    }
    resample();
    return { render };
  })();

  // =========================================================================
  // Widget B: ratings versus signals (original data)
  // =========================================================================
  const Bw = (function () {
    const pts = D.points;
    const fromS = slider("b-from", () => { if (+fromS.value > +toS.value) { toS.value = fromS.value; toS.dispatchEvent(new Event("input")); } render(); });
    const toS = slider("b-to", () => { if (+toS.value < +fromS.value) { fromS.value = toS.value; fromS.dispatchEvent(new Event("input")); } render(); });
    $$(".quick button").forEach(b => b.addEventListener("click", () => {
      const [a, c] = b.dataset.range.split(",");
      fromS.value = a; toS.value = c;
      [fromS, toS].forEach(s => s.dispatchEvent(new Event("input")));
    }));
    ["b-fit", "b-bench", "b-diag"].forEach(id => $("#" + id).addEventListener("change", render));
    onSeg.bTreat = render;

    function ols(d) {
      const n = d.length, mx = d.reduce((s, p) => s + p.s, 0) / n, my = d.reduce((s, p) => s + p.y, 0) / n;
      let sxy = 0, sxx = 0; d.forEach(p => { sxy += (p.s - mx) * (p.y - my); sxx += (p.s - mx) ** 2; });
      const b = sxy / sxx; return { b, a: my - b * mx, n };
    }
    function corr(d) {
      const n = d.length, mx = d.reduce((s, p) => s + p.y, 0) / n, my = d.reduce((s, p) => s + p.q, 0) / n;
      let sxy = 0, sxx = 0, syy = 0; d.forEach(p => { sxy += (p.y - mx) * (p.q - my); sxx += (p.y - mx) ** 2; syy += (p.q - my) ** 2; });
      return sxy / Math.sqrt(sxx * syy);
    }
    function render() {
      const a = +fromS.value, c = +toS.value, sel = state.bTreat;
      const treats = sel === "all" ? [1, 2, 3] : [+sel];
      const d = pts.filter(p => p.r >= a && p.r <= c && treats.includes(p.t));
      const rounds = a === c ? `round ${a}` : `rounds ${a}–${c}`;
      $("#b-title").textContent = sel === "all" ? `All three systems, ${rounds}` : `${NAME[sel]}: ${LONG[sel]}, ${rounds}`;

      const f = frame($("#b-chart"), { x: [-4, 25], y: [0, 31], xTitle: "Signal (average of the signals the supervisor saw)", yTitle: "Rating", xTicks: [0, 5, 10, 15, 20], yTicks: [0, 5, 10, 15, 20, 25, 30], label: "Scatter plot of ratings against signals" });
      // bubbles: one per (treatment, signal, rating)
      const agg = new Map();
      d.forEach(p => { const k = `${p.t}|${p.s}|${p.y}`; agg.set(k, (agg.get(k) || 0) + 1); });
      const order = [...agg.entries()].sort((u, v) => v[1] - u[1]);
      order.forEach(([k, cnt]) => {
        const [t, s, y] = k.split("|").map(Number);
        const r = 4 + 2.4 * Math.sqrt(cnt - 1);
        const ci = el("circle", { cx: f.x(s), cy: f.y(y), r, fill: COL[t], "fill-opacity": sel === "all" ? 0.5 : 0.65, stroke: "#fff", "stroke-width": 1 }, f.plot);
        ci.addEventListener("mousemove", e => showTip(`<div class="tt-row"><i class="tt-sw" style="background:${COL[t]}"></i><b>${NAME[t]}</b></div>Signal ${fmt(s, 2)} → rating ${y}<br>${cnt} rating${cnt > 1 ? "s" : ""} here`, e));
        ci.addEventListener("mouseleave", hideTip);
      });
      const line = (a0, b0, color, dash, width = 2.5) =>
        el("line", { x1: f.x(-4), y1: f.y(a0 + b0 * -4), x2: f.x(25), y2: f.y(a0 + b0 * 25), stroke: color, "stroke-width": width, "stroke-dasharray": dash, "stroke-linecap": "round" }, f.plot);
      if ($("#b-diag").checked) line(0, 1, "#c4c8d0", "2 4", 1.5);
      const fits = {};
      treats.forEach(t => { const dd = d.filter(p => p.t === t); if (dd.length > 5) fits[t] = ols(dd); });
      if ($("#b-bench").checked) {
        const ns = sel === "all" ? [1, 3] : [BENCH_N[sel]];
        ns.forEach(n => { const bb = bench(n); line(bb.const, bb.slope, BENCH, "7 5", 2); });
      }
      if ($("#b-fit").checked) treats.forEach(t => { if (fits[t]) line(fits[t].a, fits[t].b, sel === "all" ? COL[t] : INK, null, 2.5); });

      // stats
      let html = "";
      if (sel === "all") {
        treats.forEach(t => {
          const bb = bench(BENCH_N[t]).slope;
          html += stat("grey", `${sw(t)}${NAME[t]}: fitted slope`, fits[t] ? fmt(fits[t].b) : "–", `rational benchmark ${fmt(bb)} · ${fits[t] ? fits[t].n : 0} ratings`);
        });
      } else {
        const t = +sel, fit = fits[t], bb = bench(BENCH_N[t]).slope, dd = d;
        html += stat("", "Fitted slope in the data", fit ? fmt(fit.b) : "–", "points of rating per point of signal");
        html += stat("", "Rational benchmark slope", fmt(bb), BENCH_N[t] === 1 ? "one signal" : "average of three signals");
        html += stat("", "Correlation of the rating with true output", dd.length > 5 ? fmt(corr(dd), 2) : "–", "higher = more accurate ratings");
        html += stat("grey", "Ratings in this sample", dd.length, `${new Set(dd.map(p => p.r)).size} round(s)`);
      }
      $("#b-stats").innerHTML = html;

      let lg = sel === "all"
        ? treats.map(t => `<span><i class="lg-dot" style="background:${COL[t]}"></i>${NAME[t]}</span>`).join("")
        : `<span><i class="lg-dot" style="background:${COL[sel]}"></i>Ratings (${NAME[sel]})</span>`;
      if ($("#b-fit").checked) lg += sel === "all" ? `<span><i class="lg-line" style="border-color:${INK}"></i>Fitted lines (in series colour)</span>` : `<span><i class="lg-line" style="border-color:${INK}"></i>Fitted line</span>`;
      if ($("#b-bench").checked) lg += `<span><i class="lg-dash" style="border-color:${BENCH}"></i>Rational benchmark${sel === "all" ? " (flatter: one signal, steeper: three)" : ""}</span>`;
      if ($("#b-diag").checked) lg += `<span><i class="lg-dash" style="border-color:#c4c8d0"></i>Rating = signal</span>`;
      $("#b-legend").innerHTML = lg;
    }
    render();
    return { render };
  })();

  // =========================================================================
  // Widget C: regression table, RE vs FE, by sample
  // =========================================================================
  const C = (function () {
    onSeg.cModel = render; onSeg.cSample = render;
    $("#c-bench").addEventListener("change", render);
    const ROWS = [
      ["used_signal", "Signal"], ["tr_1Su3Si", "1Su3Si"], ["used_signalXtr_1Su3Si", "Signal × 1Su3Si"],
      ["tr_3Su3Si", "3Su3Si"], ["used_signalXtr_3Su3Si", "Signal × 3Su3Si"], ["(Intercept)", "Constant"]
    ];
    const COLS = [["c1", "1Su1Si (1)"], ["c2", "1Su3Si (2)"], ["c3", "3Su3Si (3)"], ["c4", "All (4)"]];
    const SAMPLE = { all: "all rounds", early: "rounds 1–5", late: "rounds 6–10" };

    function render() {
      const R = D.regs[state.cSample], mod = state.cModel, other = mod === "re" ? "fe" : "re";
      const MODEL = mod === "re" ? "Random effects" : "Fixed effects";
      $("#c-table-title").textContent = `${MODEL}, ${SAMPLE[state.cSample]}`;

      // table
      let h = "<thead><tr><th>Variable</th>" + COLS.map(c => `<th>${c[1]}</th>`).join("") + "</tr></thead><tbody>";
      ROWS.forEach(([v, lab]) => {
        h += `<tr${v === "used_signal" ? ' class="hl"' : ""}><td>${lab}</td>` + COLS.map(([c]) => {
          const e = R[c][mod][v];
          if (!e) {
            const absorbed = mod === "fe" && (v === "(Intercept)" || (c === "c4" && (v === "tr_1Su3Si" || v === "tr_3Su3Si")));
            return `<td class="num" style="color:#9ca3af">${absorbed ? "absorbed" : ""}</td>`;
          }
          return `<td class="num">${fmt(e.b)}${stars(e.p)}<span class="se">[${e.se.toFixed(3)}]</span></td>`;
        }).join("") + "</tr>";
      });
      h += `<tr class="sep"><td>Observations</td>` + COLS.map(([c]) => `<td class="num">${R[c].n}</td>`).join("") + "</tr>";
      h += `<tr><td>Groups</td>` + COLS.map(([c]) => `<td class="num">${R[c].groups}</td>`).join("") + "</tr>";
      h += `<tr><td>Hausman test, p-value</td>` + COLS.map(([c]) => {
        const p = R[c].hausman.p; return `<td class="num" style="${p < 0.05 ? "color:#b45309;font-weight:700" : ""}">${pTxt(p)}</td>`;
      }).join("") + "</tr></tbody>";
      $("#c-table").innerHTML = h;

      const rej = COLS.filter(([c]) => R[c].hausman.p < 0.05).map(([, l]) => l);
      let note = "*** p < 0.01, ** p < 0.05, * p < 0.1. Hausman test: cluster-robust regression version; a small p-value means random and fixed effects give different slopes. ";
      note += mod === "fe" ? "Fixed effects remove everything that is constant within a group, so the treatment dummies and the constant are absorbed. " : "";
      if (rej.length) note += `<strong>In this sample the Hausman test rejects random effects at the 5% level for ${rej.join(" and ")}.</strong> Each subsample has only half the data, and we look at many tests at once, so treat single rejections with care (see exam question 3).`;
      else note += "The Hausman test does not reject random effects in any column of this sample.";
      $("#c-note").innerHTML = note;

      // stats
      const c4 = R.c4[mod], c4o = R.c4;
      const info = c4.used_signalXtr_1Su3Si, grp = c4.used_signalXtr_3Su3Si;
      const diff = grp.b - info.b, wp = c4o.wald_p[mod];
      $("#c-stats").innerHTML =
        stat("", "Extra information (signal × 1Su3Si)", fmt(info.b) + stars(info.p), `slope in 1Su3Si minus slope in 1Su1Si · p = ${pTxt(info.p)}`) +
        stat("", "Three bosses instead of one (3Su3Si minus 1Su3Si)", fmt(diff), `Wald test of equal slopes: p = ${pTxt(wp)}`) +
        stat(R.c4.hausman.p < 0.05 ? "alert" : "", "Hausman test, column (4)", "p = " + pTxt(R.c4.hausman.p), R.c4.hausman.p < 0.05 ? "rejects random effects at 5%" : "no evidence against random effects");

      const s1 = R.c1[mod].used_signal.b, s2 = R.c2[mod].used_signal.b, s3 = R.c3[mod].used_signal.b;
      $("#c-read").innerHTML = `<b>How to read it:</b> with one hint, a signal that is 1 point higher raises the rating by ${fmt(s1, 2)} points. With three hints the rating moves by ${fmt(s2, 2)} (one boss) and ${fmt(s3, 2)} (three bosses). ` +
        (wp < 0.05 ? "Here the two three-hint systems differ significantly." : "The two three-hint systems are not significantly different from each other.");

      // coefficient chart
      const f = frame($("#c-chart"), {
        x: [0, 1.1], y: [0, 3], height: 230, margin: { l: 132, b: 46, t: 10, r: 22 },
        xTitle: "Signal slope (rating points per signal point)", yTicks: [], xTicks: [0, 0.2, 0.4, 0.6, 0.8, 1.0], label: "Coefficient plot"
      });
      [1, 2, 3].forEach((t, i) => {
        const yy = f.y(2.5 - i), e = R["c" + t][mod].used_signal, eo = R["c" + t][other].used_signal;
        el("text", { x: f.m.l - 12, y: yy + 4, "text-anchor": "end", style: "fill:#374151;font-size:13px" }, f.svg).textContent = NAME[t];
        if ($("#c-bench").checked) {
          const bb = bench(BENCH_N[t]).slope;
          el("path", { d: `M${f.x(bb)} ${yy - 8} l6 8 l-6 8 l-6 -8z`, fill: "#fff", stroke: BENCH, "stroke-width": 1.5 }, f.plot);
        }
        // the other model, faint, for comparison
        el("circle", { cx: f.x(eo.b), cy: yy + 12, r: 4, fill: "#fff", stroke: COL[t], "stroke-width": 1.5 }, f.plot);
        el("line", { x1: f.x(e.b - 1.96 * e.se), x2: f.x(e.b + 1.96 * e.se), y1: yy, y2: yy, stroke: COL[t], "stroke-width": 3, "stroke-linecap": "round" }, f.plot);
        const dot = el("circle", { cx: f.x(e.b), cy: yy, r: 7, fill: COL[t], stroke: "#fff", "stroke-width": 2 }, f.plot);
        const hit = el("rect", { x: f.m.l, y: yy - 16, width: f.W - f.m.l - f.m.r, height: 34, fill: "transparent" }, f.svg);
        const html = `<div class="tt-row"><i class="tt-sw" style="background:${COL[t]}"></i><b>${NAME[t]}</b></div>${MODEL}: ${fmt(e.b)} (95% CI ${fmt(e.b - 1.96 * e.se, 2)} to ${fmt(e.b + 1.96 * e.se, 2)})<br>${mod === "re" ? "Fixed" : "Random"} effects: ${fmt(eo.b)}<br>Rational benchmark: ${fmt(bench(BENCH_N[t]).slope)}`;
        hit.addEventListener("mousemove", ev => { showTip(html, ev); dot.setAttribute("r", 8.5); });
        hit.addEventListener("mouseleave", () => { hideTip(); dot.setAttribute("r", 7); });
      });
      $("#c-legend").innerHTML =
        `<span><i class="lg-dot" style="background:#6b7280"></i>${MODEL} estimate with 95% CI</span>` +
        `<span><i class="lg-dot" style="border:1.5px solid #6b7280;background:#fff"></i>${mod === "re" ? "Fixed" : "Random"} effects (for comparison)</span>` +
        ($("#c-bench").checked ? `<span><i class="lg-dot" style="border:1.5px solid ${BENCH};background:#fff;border-radius:2px;transform:rotate(45deg);width:9px;height:9px"></i>Rational benchmark</span>` : "");
    }
    render();
    return { render };
  })();

  // =========================================================================
  // Widget D: rating error and employee output (descriptive)
  // =========================================================================
  const Dw = (function () {
    onSeg.dView = render;
    $$("#d-checks input").forEach(i => i.addEventListener("change", render));
    $("#d-ci").addEventListener("change", render);
    const shown = () => $$("#d-checks input").filter(i => i.checked).map(i => +i.dataset.t);
    const partMean = (t, part) => {
      const rs = D.perf.filter(p => p.t === t && (part === 1 ? p.r <= 5 : p.r >= 6));
      return rs.reduce((s, p) => s + p.mean, 0) / rs.length;
    };

    function render() {
      const ts = shown(), ci = $("#d-ci").checked;
      const box = $("#d-chart");
      if (state.dView === "err") {
        $("#d-title").textContent = "How far is the rating from the true output?";
        $("#d-sub").textContent = "Average absolute gap |rating − true output|, in rating points. Lower is better.";
        const f = frame(box, {
          x: [0.5, 2.5], y: [0, 3.2], noXGrid: true, margin: { r: 90 },
          yTitle: "Average rating error", yTicks: [0, 0.5, 1, 1.5, 2, 2.5, 3], label: "Rating error by part"
        });
        [[1, "Rounds 1–5", "pay = true output"], [2, "Rounds 6–10", "pay = rating"]].forEach(([k, a, b]) => {
          el("text", { x: f.x(k), y: f.H - f.m.b + 18, "text-anchor": "middle", style: "fill:#374151;font-size:13px" }, f.svg).textContent = a;
          el("text", { x: f.x(k), y: f.H - f.m.b + 34, "text-anchor": "middle" }, f.svg).textContent = b;
        });
        ts.forEach(t => {
          const dx = (t - 2) * 10;
          const e1 = D.err.find(e => e.t === t && e.part === 1), e2 = D.err.find(e => e.t === t && e.part === 2);
          el("line", { x1: f.x(1) + dx, y1: f.y(e1.mean), x2: f.x(2) + dx, y2: f.y(e2.mean), stroke: COL[t], "stroke-width": 2.5 }, f.plot);
          [[1, e1], [2, e2]].forEach(([k, e]) => {
            if (ci) el("line", { x1: f.x(k) + dx, x2: f.x(k) + dx, y1: f.y(e.mean - 1.96 * e.se), y2: f.y(e.mean + 1.96 * e.se), stroke: COL[t], "stroke-width": 1.5, "stroke-opacity": 0.6 }, f.plot);
            const c = el("circle", { cx: f.x(k) + dx, cy: f.y(e.mean), r: 6.5, fill: COL[t], stroke: "#fff", "stroke-width": 2 }, f.svg);
            c.addEventListener("mousemove", ev => showTip(`<div class="tt-row"><i class="tt-sw" style="background:${COL[t]}"></i><b>${NAME[t]}</b></div>${k === 1 ? "Rounds 1–5" : "Rounds 6–10"}<br>Average error: ${fmt(e.mean, 2)} points<br>95% CI: ${fmt(e.mean - 1.96 * e.se, 2)} to ${fmt(e.mean + 1.96 * e.se, 2)}<br>${e.groups} groups`, ev));
            c.addEventListener("mouseleave", hideTip);
          });
          el("text", { x: f.x(2) + dx + 12, y: f.y(e2.mean) + 4, style: `fill:#374151;font-size:12px;font-weight:600` }, f.svg).textContent = NAME[t];
        });
        $("#d-stats").innerHTML = ts.map(t => {
          const e2 = D.err.find(e => e.t === t && e.part === 2);
          return stat("grey", `${sw(t)}${NAME[t]}: error when the rating sets pay`, fmt(e2.mean, 2), LONG[t]);
        }).join("") || stat("grey", "No system selected", "–");
      } else {
        $("#d-title").textContent = "How much did employees produce?";
        $("#d-sub").textContent = "Average number of solved tasks per round. The shaded rounds are the ones in which the rating sets pay.";
        const f = frame(box, {
          x: [0.6, 10.4], y: [4, 12], xTicks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], yTicks: [4, 6, 8, 10, 12],
          xTitle: "Round", yTitle: "Average output", margin: { r: 70 }, label: "Employee output by round"
        });
        el("rect", { x: f.x(5.5), y: f.m.t, width: f.x(10.4) - f.x(5.5), height: f.H - f.m.t - f.m.b, fill: "#4f46e5", "fill-opacity": 0.06 }, f.plot);
        el("text", { x: f.x(8), y: f.m.t + 14, "text-anchor": "middle", style: "fill:#4338ca;font-size:12px" }, f.svg).textContent = "rating sets pay";
        ts.forEach(t => {
          const s = D.perf.filter(p => p.t === t);
          if (ci) {
            const up = s.map(p => `${f.x(p.r)},${f.y(p.mean + 1.96 * p.se)}`), lo = s.slice().reverse().map(p => `${f.x(p.r)},${f.y(p.mean - 1.96 * p.se)}`);
            el("polygon", { points: up.concat(lo).join(" "), fill: COL[t], "fill-opacity": 0.08 }, f.plot);
          }
          el("polyline", { points: s.map(p => `${f.x(p.r)},${f.y(p.mean)}`).join(" "), fill: "none", stroke: COL[t], "stroke-width": 2.5, "stroke-linejoin": "round" }, f.plot);
          s.forEach(p => el("circle", { cx: f.x(p.r), cy: f.y(p.mean), r: 3.5, fill: COL[t], stroke: "#fff", "stroke-width": 1.5 }, f.plot));
          const last = s[s.length - 1];
          el("text", { x: f.x(10) + 10, y: f.y(last.mean) + 4 + (t === 1 ? 6 : t === 3 ? -6 : 0), style: "fill:#374151;font-size:12px;font-weight:600" }, f.svg).textContent = NAME[t];
        });
        // crosshair + tooltip
        const cross = el("line", { y1: f.m.t, y2: f.H - f.m.b, stroke: "#9ca3af", "stroke-dasharray": "3 3", visibility: "hidden" }, f.svg);
        const hit = el("rect", { x: f.m.l, y: f.m.t, width: f.W - f.m.l - f.m.r, height: f.H - f.m.t - f.m.b, fill: "transparent" }, f.svg);
        hit.addEventListener("mousemove", ev => {
          const rect = f.svg.getBoundingClientRect(), px = ((ev.clientX - rect.left) / rect.width) * f.W;
          const r = Math.min(10, Math.max(1, Math.round(1 + ((px - f.x(1)) / (f.x(10) - f.x(1))) * 9)));
          cross.setAttribute("x1", f.x(r)); cross.setAttribute("x2", f.x(r)); cross.setAttribute("visibility", "visible");
          const rows = ts.map(t => { const p = D.perf.find(q => q.t === t && q.r === r); return `<div class="tt-row"><i class="tt-sw" style="background:${COL[t]}"></i>${NAME[t]}: <b>${fmt(p.mean, 2)}</b></div>`; }).join("");
          showTip(`<b>Round ${r}</b>${r >= 6 ? " · rating sets pay" : ""}${rows}`, ev);
        });
        hit.addEventListener("mouseleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); });
        $("#d-stats").innerHTML = ts.map(t => {
          const a = partMean(t, 1), b = partMean(t, 2), d = b - a;
          return stat("grey", `${sw(t)}${NAME[t]}: change in output, rounds 1–5 → 6–10`, (d >= 0 ? "+" : "") + fmt(d, 2), `${fmt(a, 2)} → ${fmt(b, 2)} tasks per round`);
        }).join("") || stat("grey", "No system selected", "–");
      }
      $("#d-legend").innerHTML = ts.map(t => `<span><i class="lg-dot" style="background:${COL[t]}"></i>${NAME[t]}</span>`).join("") +
        (ci ? `<span><i class="lg-bar" style="background:#9ca3af;opacity:.35"></i>95% confidence interval</span>` : "");
    }
    render();
    return { render };
  })();


  // =========================================================================
  // Hero picture: one noisy signal vs. the average of three (normal curves)
  // =========================================================================
  (function hero() {
    const box = $("#hero-chart"); if (!box) return;
    const q = 8, sd1 = Math.sqrt(B.vE), sd3 = Math.sqrt(B.vE / 3);
    const pdf = (x, sd) => Math.exp(-((x - q) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI));
    function draw() {
      const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
      box.innerHTML = "";
      const svg = el("svg", { viewBox: `0 0 ${W} ${H}` }, box);
      const m = { l: 6, r: 6, t: 18, b: 30 };
      const x = lin(-1, 17, m.l, W - m.r), y = lin(0, pdf(q, sd3) * 1.12, H - m.b, m.t);
      const path = sd => { let d = ""; for (let v = -1; v <= 17.001; v += 0.1) d += (d ? "L" : "M") + x(v).toFixed(1) + " " + y(pdf(v, sd)).toFixed(1); return d; };
      const area = sd => path(sd) + `L${x(17)} ${y(0)}L${x(-1)} ${y(0)}Z`;
      el("line", { x1: m.l, x2: W - m.r, y1: y(0), y2: y(0), stroke: "rgba(255,255,255,.35)" }, svg);
      [0, 4, 8, 12, 16].forEach(v => {
        const t = el("text", { x: x(v), y: H - 8, "text-anchor": "middle", style: "fill:rgba(255,255,255,.6);font-size:12px" }, svg); t.textContent = v;
      });
      el("path", { d: area(sd1), fill: "rgba(255,255,255,.12)", stroke: "rgba(255,255,255,.85)", "stroke-width": 2 }, svg);
      el("path", { d: area(sd3), fill: "rgba(230,245,200,.85)", stroke: "#e6f5c8", "stroke-width": 2 }, svg);
      el("line", { x1: x(q), x2: x(q), y1: m.t - 6, y2: y(0), stroke: "#00463c", "stroke-width": 2, "stroke-dasharray": "4 4" }, svg);
      const lbl = (tx, ty, txt, anchor, col, w) => { const t = el("text", { x: tx, y: ty, "text-anchor": anchor, style: `fill:${col};font-size:${W < 420 ? 12 : 13.5}px;font-weight:${w}` }, svg); t.textContent = txt; };
      const small = W < 420;
      lbl(x(q + sd3 * 1.25) + 4, y(pdf(q + sd3 * 1.25, sd3)) - 6, small ? "average of 3" : "average of three signals", "start", "#e6f5c8", 600);
      lbl(x(q - sd1 * 1.55) - 4, y(pdf(q - sd1 * 1.55, sd1)) - 8, "one signal", "end", "rgba(255,255,255,.9)", 600);
      lbl(x(q), m.t - 8 < 10 ? 12 : m.t - 6, "true output", "middle", "rgba(255,255,255,.75)", 500);
    }
    const ro = new ResizeObserver(draw); ro.observe(box);
  })();

  // redraw on resize
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { A.render(); Bw.render(); C.render(); Dw.render(); }, 150); });

  // math typesetting (KaTeX, loaded with defer)
  document.addEventListener("DOMContentLoaded", () => {
    if (window.renderMathInElement) renderMathInElement(document.body, { delimiters: [{ left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }], throwOnError: false });
  });
})();
