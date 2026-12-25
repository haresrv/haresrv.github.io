/* Pure helpers for the bus91 page: geometry, direction classification, labels.
   Loaded by index.html in the browser and required by tests/core.test.js in node. */
(function (root) {
  "use strict";

  function hav(a, b, c, d) {
    const R = 6371000, r = Math.PI / 180;
    const s = Math.sin((c - a) * r / 2), t = Math.sin((d - b) * r / 2);
    return 2 * R * Math.asin(Math.sqrt(s * s + Math.cos(a * r) * Math.cos(c * r) * t * t));
  }

  function nearestIdx(pt, stops) {
    let bi = -1, bd = Infinity;
    for (let i = 0; i < stops.length; i++) {
      const d = hav(pt.lat, pt.lon, stops[i].lat, stops[i].lon);
      if (d < bd) { bd = d; bi = i; }
    }
    return bi;
  }

  // metres from the bus to the stop, following the direction's own stop order
  function alongTo(busIdx, stops, stopIdx) {
    let total = 0;
    for (let i = busIdx; i < stopIdx; i++) {
      total += hav(stops[i].lat, stops[i].lon, stops[i + 1].lat, stops[i + 1].lon);
    }
    return total;
  }

  function stopIdxIn(dir, stopId, stopLat, stopLon) {
    if (stopId) {
      const i = dir.stops.findIndex(s => s.id === stopId);
      if (i >= 0) return i;
    }
    const bi = nearestIdx({ lat: stopLat, lon: stopLon }, dir.stops);
    const bd = bi < 0 ? Infinity : hav(stopLat, stopLon, dir.stops[bi].lat, dir.stops[bi].lon);
    return bd < 800 ? bi : -1;
  }

  /* Which direction is this bus travelling in?
     A bus can only be arriving at a stop in a direction it has not passed the stop in,
     and the ride left in that direction should look like the arrival it was given.
     Returns {dir, score} or null. */
  function classify(bus, dirs, stopId, stopLat, stopLon) {
    const cands = [];
    for (const dir of dirs) {
      const si = stopIdxIn(dir, stopId, stopLat, stopLon);
      if (si < 0) continue;
      const bi = nearestIdx(bus, dir.stops);
      if (bi < 0 || bi > si) continue;
      const m = alongTo(bi, dir.stops, si);
      const expect = Math.max(0, Number(bus.in_min) || 0) * 320; // ~19 km/h, door to door
      cands.push({ dir: dir, score: Math.abs(m - expect), metres: Math.round(m) });
    }
    if (!cands.length) return null;
    cands.sort((a, b) => a.score - b.score);
    return cands[0];
  }

  /* Split live rows into the directions on show. Nothing is ever dropped:
     a row whose direction is unclear, or whose direction is not on show, comes
     back in `other` so the page can still put it in front of you. */
  function groupRows(rows, dirs, stopId, stopLat, stopLon, maxDirs) {
    const groups = dirs.map(d => ({ dir: d, rows: [] }));
    const other = [];
    for (const b of rows) {
      const hit = classify(b, dirs, stopId, stopLat, stopLon);
      const g = hit ? groups.find(x => x.dir === hit.dir) : null;
      if (g) g.rows.push(b);
      else other.push({ row: b, dir: null });
    }
    // a direction that actually has buses on it beats a busier one that has none
    groups.sort((a, b) => (b.rows.length ? 1 : 0) - (a.rows.length ? 1 : 0) || (b.dir.trips || 0) - (a.dir.trips || 0));
    const keep = maxDirs || 2;
    groups.slice(keep).forEach(g => g.rows.forEach(r => other.push({ row: r, dir: g.dir })));
    return { groups: groups.slice(0, keep), other: other };
  }

  function prettyDir(name) {
    const raw = String(name || "").trim();
    const map = { "KCBT - KILAMBAKKAM": "Kilambakkam", "KCBT": "Kilambakkam" };
    if (map[raw.toUpperCase()]) return map[raw.toUpperCase()];
    return raw.toLowerCase()
      .replace(/\b(b\.?t\.?|bus terminus|terminus)\b/g, "")
      .replace(/\s+/g, " ").trim()
      .replace(/(^|[\s\-\/])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  }

  function minLabel(n) {
    if (n == null || isNaN(n)) return "-";
    if (n <= 0) return "now";
    return String(Math.round(n));
  }

  function delayLabel(d) {
    if (d == null || isNaN(d)) return null;
    const n = Math.round(d);
    if (n === 0) return { txt: "on time", cls: "ontime" };
    if (n > 0) return { txt: n + " min late", cls: "late" };
    return { txt: Math.abs(n) + " min early", cls: "early" };
  }

  const core = { hav, nearestIdx, alongTo, stopIdxIn, classify, groupRows, prettyDir, minLabel, delayLabel };
  if (typeof module !== "undefined" && module.exports) module.exports = core;
  else root.BusCore = core;
})(typeof window !== "undefined" ? window : globalThis);
