/* Map rasteriser.
   Draws the political map in square tiles. The same code runs in a background worker (normal case) or, where a
   browser has no worker canvas, on the page itself. It knows nothing about the game: index.html sends it the map
   geometry once and a small "scene" (who owns what, colours, mode) whenever something visible changes.
   Every style, width and drawing order here is the look of the game; change it here and nowhere else. */
(function (root) {
  'use strict';
  const MARGIN = 14; // CSS pixels a stroke or an inner band can reach beyond the province it belongs to

  // which kind of line an arc is, given the scene: 0 none, 1 coast, 2 national border, 3 border inside a bloc
  const land = (S, p) => p >= 0 && S.waste[p] !== 2;
  const polKey = (S, p) => p < 0 || S.waste[p] === 2 ? -9 : S.waste[p] === 1 ? -3 : S.own[p];
  function arcKind(S, a, b) {
    const la = land(S, a), lb = land(S, b);
    if (la !== lb) return a !== -2 && b !== -2 ? 1 : 0;
    if (!la) return 0;
    const ka = polKey(S, a), kb = polKey(S, b);
    if (ka === kb) return 0;
    return ka >= 0 && kb >= 0 && S.bloc[ka] === S.bloc[kb] ? 3 : 2;
  }
  const orgAt = (S, p) => { const k = polKey(S, p); return k >= 0 ? S.org[k] : -1 };

  function create(newCanvas) {
    let M = null, S = null, fog = null, lod = [], lodS = 0, lodQ = [], ov = null;
    const images = new Map();

    function setMap(m) {
      M = m; S = fog = ov = null; lod = []; lodS = 0; images.clear();
      const n = M.off.length - 1, b = M.abb = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (let k = M.off[i]; k < M.off[i + 1]; k += 2) { const x = M.pts[k], y = M.pts[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
        b[4 * i] = x0; b[4 * i + 1] = y0; b[4 * i + 2] = x1; b[4 * i + 3] = y1;
      }
      const seen = new Set(); M.pairs = [];
      for (let i = 0; i < M.A.length; i++) { const a = M.A[i], c = M.B[i]; if (a < 0 || c < 0 || a === c) continue; const k = Math.min(a, c) * 65536 + Math.max(a, c); if (!seen.has(k)) { seen.add(k); M.pairs.push(Math.min(a, c), Math.max(a, c)) } }
      for (const L of [M.sea, M.rivers]) if (L) {
        const c = L.off.length - 1, q = L.bb = new Float32Array(c * 4);
        for (let i = 0; i < c; i++) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let k = L.off[i]; k < L.off[i + 1]; k += 2) { const x = L.pts[k], y = L.pts[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } q[4 * i] = x0; q[4 * i + 1] = y0; q[4 * i + 2] = x1; q[4 * i + 3] = y1 }
      }
      M.grainC = put(M.grain); M.depthC = put(M.depth);
    }
    function put(im) { const c = newCanvas(im.width, im.height); c.getContext('2d', { willReadFrequently: true }).putImageData(im, 0, 0); return c }

    // Points closer than a quarter of a device pixel to the previous one cannot be seen. They are skipped per arc, so the
    // two provinces (or countries) that share an arc always use exactly the same points and no gap can open between them.
    function arc(i) {
      let t = lod[i]; if (t) return t;
      const p = M.pts, a = M.off[i], z = M.off[i + 1], d2 = (.25 / lodS) ** 2;
      if (z - a <= 4) return lod[i] = p.subarray(a, z);
      let n = 2, lx = p[a], ly = p[a + 1]; if (lodQ.length < z - a) lodQ = new Float32Array((z - a) * 2);
      lodQ[0] = lx; lodQ[1] = ly;
      for (let k = a + 2; k < z - 2; k += 2) { const x = p[k], y = p[k + 1], dx = x - lx, dy = y - ly; if (dx * dx + dy * dy < d2) continue; lodQ[n++] = lx = x; lodQ[n++] = ly = y }
      lodQ[n++] = p[z - 2]; lodQ[n++] = p[z - 1];
      return lod[i] = lodQ.slice(0, n);
    }
    function line(c, i) { const t = arc(i); c.moveTo(t[0], t[1]); for (let k = 2; k < t.length; k += 2) c.lineTo(t[k], t[k + 1]) }
    function province(c, p) {
      for (let r = M.pr[p]; r < M.pr[p + 1]; r++) {
        let first = true;
        for (let j = M.ro[r]; j < M.ro[r + 1]; j++) {
          const v = M.ra[j], t = arc(v < 0 ? ~v : v), n = t.length;
          if (v >= 0) for (let k = first ? 0 : 2; k < n; k += 2) first ? (c.moveTo(t[0], t[1]), first = false) : c.lineTo(t[k], t[k + 1]);
          else for (let k = n - (first ? 2 : 4); k >= 0; k -= 2) first ? (c.moveTo(t[k], t[k + 1]), first = false) : c.lineTo(t[k], t[k + 1]);
        }
        c.closePath();
      }
    }
    function fill(c, list, style) { if (!list.length) return; c.beginPath(); for (const p of list) province(c, p); c.fillStyle = style; c.fill('evenodd') }
    function strokes(c, list, style, width) { if (!list.length) return; c.beginPath(); for (const i of list) line(c, i); c.strokeStyle = style; c.lineWidth = width; c.stroke() }
    function polyline(c, L, i) { const z = L.off[i + 1]; let k = L.off[i]; c.moveTo(L.pts[k], L.pts[k + 1]); for (k += 2; k < z; k += 2) c.lineTo(L.pts[k], L.pts[k + 1]) }

    function stripes(c, col, s, dense) {
      const key = col + dense; let t = images.get(key);
      if (!t) { t = newCanvas(10, 10); const x = t.getContext('2d', { willReadFrequently: true }); x.strokeStyle = col; x.globalAlpha = col.startsWith('#') ? .7 : 1; x.lineWidth = dense ? 1.2 : 2.2; for (const o of [-10, 0, 10]) { x.beginPath(); x.moveTo(o, 10); x.lineTo(o + 10, 0); x.stroke() } images.set(key, t) }
      const pat = c.createPattern(t, 'repeat'); pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0])); return pat;
    }
    // Protectorate: stripes three times as thick as a tributary's (6.6 against 2.2 pixels) and as far apart (30 against 10),
    // so the share of the land they cover is the same but the pattern reads as a different one at any zoom.
    function bold(c, col, s) {
      const key = 'bold' + col; let t = images.get(key);
      if (!t) { t = newCanvas(30, 30); const x = t.getContext('2d', { willReadFrequently: true }); x.strokeStyle = col; x.globalAlpha = col.startsWith('#') ? .8 : 1; x.lineWidth = 6.6; for (const o of [-30, 0, 30]) { x.beginPath(); x.moveTo(o, 30); x.lineTo(o + 30, 0); x.stroke() } images.set(key, t) }
      const pat = c.createPattern(t, 'repeat'); pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0])); return pat;
    }
    // a nation in several spheres: stripes leaning the other way from tributary stripes, one band for each further sphere
    function cross(c, cols, s) {
      const key = 'cross' + cols.join(); let t = images.get(key);
      if (!t) { const n = cols.length, w = 12 * n; t = newCanvas(w, w); const x = t.getContext('2d', { willReadFrequently: true }); x.lineWidth = 4.4; cols.forEach((col, i) => { x.strokeStyle = col; x.beginPath(); for (const o of [-w, 0, w]) { x.moveTo(o + i * 12, 0); x.lineTo(o + i * 12 + w, w) } x.stroke() }); images.set(key, t) }
      const pat = c.createPattern(t, 'repeat'); pat.setTransform(new DOMMatrix([1 / s, 0, 0, 1 / s, 0, 0])); return pat;
    }
    function dots(c, col, s, z) {
      const key = 'dots' + col; let t = images.get(key);
      if (!t) { t = newCanvas(12, 24); const x = t.getContext('2d', { willReadFrequently: true }); x.fillStyle = col; for (const [a, b] of [[3, 6], [9, 18]]) { x.beginPath(); x.arc(a, b, 2, 0, Math.PI * 2); x.fill() } images.set(key, t) }
      const k = Math.min(.57, Math.max(.43, .42 + .025 * z)) / s, pat = c.createPattern(t, 'repeat'); pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); return pat;
    }

    const hit = (b, i, x0, y0, x1, y1) => b[4 * i] <= x1 && b[4 * i + 2] >= x0 && b[4 * i + 1] <= y1 && b[4 * i + 3] >= y0;

    // r: {x,y,w,h} device pixels from the map origin, s CSS pixels per map unit, dpr, z zoom relative to "whole map"
    function paint(r) {
      const { s, dpr, z } = r, k = s * dpr, cv = newCanvas(r.w, r.h), c = cv.getContext('2d', { willReadFrequently: true });
      if (lodS !== k) { lod = new Array(M.off.length - 1); lodS = k }
      const g = MARGIN / s, x0 = r.x / k - g, y0 = r.y / k - g, x1 = (r.x + r.w) / k + g, y1 = (r.y + r.h) / k + g;
      const world = () => c.setTransform(k, 0, 0, k, -r.x, -r.y);
      const provs = [], arcs = [];
      for (let p = 0; p < M.P; p++) if (hit(M.bb, p, x0, y0, x1, y1)) provs.push(p);
      if (r.kind === 'fog') {
        const out = [], mid = []; for (const p of provs) if (fog[p] === 0) out.push(p); else if (fog[p] === 1) mid.push(p);
        if (!out.length && !mid.length) return null;
        world(); fill(c, out, 'rgba(8,14,22,.42)'); fill(c, mid, 'rgba(8,14,22,.17)'); return cv;
      }
      for (let i = 0; i < M.A.length; i++) if (hit(M.abb, i, x0, y0, x1, y1)) arcs.push(i);
      const coast = [], border = [], inner = new Map(), provB = [];
      for (const i of arcs) {
        const a = M.A[i], b = M.B[i], t = arcKind(S, a, b);
        if (a >= 0 && b >= 0) provB.push(i);
        if (t === 1) coast.push(i); else if (t === 2) border.push(i);
        else if (t === 3) { const o = S.bloc[polKey(S, a)]; inner.has(o) ? inner.get(o).push(i) : inner.set(o, [i]) }
      }
      // sea
      c.fillStyle = '#0f2738'; c.fillRect(0, 0, r.w, r.h); world(); c.lineJoin = c.lineCap = 'round';
      if (r.mini) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#173246'; c.fillRect(0, 0, r.w, r.h); world() }
      else {
        c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(M.depthC, 0, 0, M.W, M.H);
        if (M.sea && S.game) {
          if (S.seaImg) { c.imageSmoothingEnabled = false; c.drawImage(S.seaImg, 0, 0, M.W, M.H); c.imageSmoothingEnabled = true }
          c.globalAlpha = Math.min(1, .35 + (z - 1) * .25); c.strokeStyle = 'rgba(205,228,242,.42)'; c.lineWidth = .8 / s;
          c.beginPath(); for (let i = 0; i < M.sea.off.length - 1; i++) if (hit(M.sea.bb, i, x0, y0, x1, y1)) polyline(c, M.sea, i); c.stroke(); c.globalAlpha = 1;
        }
        strokes(c, coast, 'rgba(150,205,215,.13)', 7 / s); strokes(c, coast, 'rgba(170,220,225,.16)', 3 / s);
      }
      // land
      const waste = [], flood = [], dry = []; for (const p of provs) (S.waste[p] === 1 ? waste : S.waste[p] === 2 ? flood : dry).push(p);
      if (S.base === 'land' && !r.mini) fill(c, provs, '#c9bf9c');
      else if (S.base === 'pcol' && !r.mini) { const pal = ['#d8c79a', '#b9c99a', '#c5b0a0', '#a9bdb8', '#d4b98a', '#b8b3cc', '#cdbfa7', '#a8c3a2'], by = pal.map(() => []); for (const p of provs) by[M.pcol[p]].push(p); by.forEach((l, i) => fill(c, l, pal[i])) }
      else {
        const by = new Map(); for (const p of dry) { const o = S.own[p]; by.has(o) ? by.get(o).push(p) : by.set(o, [p]) }
        for (const [o, l] of by) fill(c, l, o < 0 ? '#cec4a8' : S.fill[o]);
        if (!r.mini) for (const [o, l] of by) if (o >= 0) { if (S.trib[o]) fill(c, l, stripes(c, S.trib[o], s, false)); else if (S.prot && S.prot[o]) fill(c, l, bold(c, S.prot[o], s)) }
        if (!r.mini && S.over) for (const [o, l] of by) if (o >= 0 && S.over[o]) fill(c, l, cross(c, S.over[o], s))
      }
      if (r.mini) {
        fill(c, waste, '#a29d91'); fill(c, flood, '#2a5a70');
        if (r.mark >= 0) { const l = dry.filter(p => S.own[p] === r.mark); if (l.length) { c.beginPath(); for (const p of l) province(c, p); c.lineCap = 'butt'; c.lineJoin = 'miter'; c.lineWidth = 2 / s; c.strokeStyle = '#fff'; c.stroke() } }
        return cv;
      }
      if (S.base !== 'land') { fill(c, waste, '#a29d91'); fill(c, waste, stripes(c, 'rgba(70,64,56,.55)', s, true)) } else fill(c, waste, '#b7ad8f');
      fill(c, flood, '#2a5a70');
      if (S.occ) { const by = new Map(); for (const p of provs) { const o = S.occ[p]; if (o >= 0) by.has(o) ? by.get(o).push(p) : by.set(o, [p]) } for (const [o, l] of by) if (S.hex[o]) fill(c, l, stripes(c, S.hex[o], s, false)) }
      if (S.prov) for (const p of provs) if (S.prov[p]) fill(c, [p], S.prov[p]);
      if (S.tint >= 0) fill(c, dry.filter(p => S.own[p] === S.tint), 'rgba(255,248,225,.18)');
      // paper grain, multiplied in device pixels
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); const gp = c.createPattern(M.grainC, 'repeat'), gw = M.grainC.width; gp.setTransform(new DOMMatrix([1, 0, 0, 1, -(((r.x % gw) + gw) % gw), -(((r.y % gw) + gw) % gw)]));
      c.globalCompositeOperation = 'multiply'; c.globalAlpha = .55; c.fillStyle = gp; c.fillRect(0, 0, r.w, r.h); c.restore(); world();
      if (S.orgs) bands(c, provs, arcs, s, z);
      // rivers and railways
      if (S.rivers) for (let i = 0; i < M.rivers.rank.length; i++) { const rk = M.rivers.rank[i]; if (rk > 3 + z * 1.6 || !hit(M.rivers.bb, i, x0, y0, x1, y1)) continue; c.beginPath(); polyline(c, M.rivers, i); c.strokeStyle = 'rgba(70,128,150,.75)'; c.lineWidth = (rk <= 2 ? 1.3 : rk <= 5 ? .9 : .6) / s; c.stroke() }
      if (S.rail && z > 1.4) {
        const { lx, ly, pairs } = M; let any = false; c.beginPath();
        for (let i = 0; i < pairs.length; i += 2) { const p = pairs[i], q = pairs[i + 1]; if (!S.rail[p] || !S.rail[q]) continue; if (Math.max(lx[p], lx[q]) < x0 || Math.min(lx[p], lx[q]) > x1 || Math.max(ly[p], ly[q]) < y0 || Math.min(ly[p], ly[q]) > y1) continue; any = true; c.moveTo(lx[p], ly[p]); c.lineTo(lx[q], ly[q]) }
        if (any) { c.strokeStyle = 'rgba(60,40,25,.38)'; c.lineWidth = 1 / s; c.setLineDash([3 / s, 2.5 / s]); c.stroke(); c.setLineDash([]) }
      }
      // province lines fade in with zoom, then national borders, then the coast
      const pm = S.mode === 'provinces', pa = pm ? .55 : Math.min(.42, Math.max(0, (z - 1.2) / 3)) + .08;
      strokes(c, provB, `rgba(45,36,26,${pa})`, (pm ? .8 : .55) / s);
      if (S.mode !== 'physical') {
        strokes(c, border, 'rgba(40,30,22,.28)', 3.2 / s); strokes(c, border, 'rgba(42,32,24,.9)', 1.15 / s);
        c.setLineDash([4 / s, 3 / s]); for (const [o, l] of inner) strokes(c, l, S.edge[o] || '#2a2018', 1.3 / s); c.setLineDash([]);
      }
      strokes(c, coast, 'rgba(22,40,52,.9)', .9 / s);
      // My Sphere: the player's own outline, so it stands out whatever the colours around it
      if (S.me >= 0 && S.me !== S.sel) { const e = arcs.filter(i => { const a = M.A[i], b = M.B[i]; return (a >= 0 && S.own[a] === S.me) !== (b >= 0 && S.own[b] === S.me) }); strokes(c, e, 'rgba(24,30,40,.5)', 3.4 / s); strokes(c, e, 'rgba(255,246,220,.92)', 1.5 / s) }
      // several spheres: every nation at the centre of one is outlined the same way
      if (S.heads) for (const h of S.heads) if (h !== S.sel) { const e = arcs.filter(i => { const a = M.A[i], b = M.B[i]; return (a >= 0 && S.own[a] === h) !== (b >= 0 && S.own[b] === h) }); strokes(c, e, 'rgba(24,30,40,.5)', 3.4 / s); strokes(c, e, 'rgba(255,246,220,.92)', 1.5 / s) }
      if (S.sel >= 0) strokes(c, arcs.filter(i => { const a = M.A[i], b = M.B[i]; return (a >= 0 && S.own[a] === S.sel) !== (b >= 0 && S.own[b] === S.sel) }), 'rgba(255,246,220,.95)', 2.2 / s);
      return cv;
    }
    // Organisations: a solid inner band in the leader's colour, and dots over the federal members the leader does not own.
    // One pass sorts the provinces and the arcs by organisation, so the cost does not grow with the number of organisations.
    function bands(c, provs, arcs, s, z) {
      const mask = new Map(), edge = new Map(), add = (m, k, v) => { const l = m.get(k); l ? l.push(v) : m.set(k, [v]) };
      for (const p of provs) if (S.waste[p] === 0) { const n = orgAt(S, p); if (n >= 0) add(mask, n, p) }
      if (!mask.size) return;
      for (const i of arcs) { const a = orgAt(S, M.A[i]), b = orgAt(S, M.B[i]); if (a === b) continue; if (a >= 0) add(edge, a, i); if (b >= 0) add(edge, b, i) }
      const width = Math.min(10, Math.max(3.6, 4.5 * Math.sqrt(z)));
      for (const n of [...mask.keys()].sort((x, y) => x - y)) {
        const o = S.orgs[n], list = mask.get(n);
        if (o.fed) fill(c, list.filter(p => S.own[p] !== o.lead), dots(c, o.col, s, z));
        const e = edge.get(n); if (!e) continue;
        c.save(); c.beginPath(); for (const p of list) province(c, p); c.clip('evenodd'); strokes(c, e, o.col, 2 * width / s); c.restore();
      }
    }

    // The fog over the whole map, small, kept between calls: after the first time only the patches around provinces whose
    // fog changed are painted again. Drawn with its own outline cache so the tiles' cache is left alone.
    function fogOverview(r) {
      const { w, h, s } = r, N = 8, cw = Math.ceil(w / N), ch = Math.ceil(h / N);
      let list = r.list;
      if (!ov || ov.w !== w || ov.h !== h || ov.s !== s) { ov = { cv: newCanvas(w, h), w, h, s, lod: new Array(M.off.length - 1) }; ov.c = ov.cv.getContext('2d', { willReadFrequently: true }); list = null }
      const c = ov.c, L0 = lod, S0 = lodS; lod = ov.lod; lodS = s;
      const paintRect = (x, y, rw, rh) => {
        const x0 = x / s, y0 = y / s, x1 = (x + rw) / s, y1 = (y + rh) / s, out = [], mid = [];
        for (let p = 0; p < M.P; p++) if (fog[p] !== 2 && hit(M.bb, p, x0, y0, x1, y1)) (fog[p] === 0 ? out : mid).push(p);
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.beginPath(); c.rect(x, y, rw, rh); c.clip(); c.clearRect(x, y, rw, rh);
        c.setTransform(s, 0, 0, s, 0, 0); fill(c, out, 'rgba(8,14,22,.42)'); fill(c, mid, 'rgba(8,14,22,.17)'); c.restore();
      };
      let rx0 = w, ry0 = h, rx1 = 0, ry1 = 0; const mark = (x, y, rw, rh) => { paintRect(x, y, rw, rh); rx0 = Math.min(rx0, x); ry0 = Math.min(ry0, y); rx1 = Math.max(rx1, Math.min(w, x + rw)); ry1 = Math.max(ry1, Math.min(h, y + rh)) };
      try {
        if (!list) mark(0, 0, w, h);
        else {
          const cells = new Uint8Array(N * N), b = M.bb, e = 2 / s;
          for (const p of list) {
            const i0 = Math.max(0, Math.floor((b[4 * p] - e) * s / cw)), i1 = Math.min(N - 1, Math.floor((b[4 * p + 2] + e) * s / cw));
            const j0 = Math.max(0, Math.floor((b[4 * p + 1] - e) * s / ch)), j1 = Math.min(N - 1, Math.floor((b[4 * p + 3] + e) * s / ch));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * N + i] = 1;
          }
          for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (cells[j * N + i]) mark(i * cw, j * ch, cw, ch);
        }
      } finally { lod = L0; lodS = S0 }
      // only the part painted again is handed over; the page keeps the rest
      return { cv: ov.cv, rect: rx1 > rx0 && ry1 > ry0 ? { x: rx0, y: ry0, w: rx1 - rx0, h: ry1 - ry0 } : { x: 0, y: 0, w: 0, h: 0 } };
    }

    return {
      handle(m) {
        if (m.t === 'map') setMap(m.map);
        else if (m.t === 'scene') { S = m.scene; if (S.seaImg) S.seaImg = put(S.seaImg) }
        else if (m.t === 'fog') fog = m.fog;
        else if (m.t === 'paint') return { id: m.id, cv: paint(m.r) };
        else if (m.t === 'fogov') return { id: m.id, ...fogOverview(m) };
      }
    };
  }

  const api = { create, arcKind, orgAt, MARGIN };
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    const R = create((w, h) => new OffscreenCanvas(w, h));
    root.onmessage = e => {
      const m = e.data;
      // pixels rather than a bitmap: the page writes them into canvases it keeps (see putPic in index.html)
      try {
        const a = R.handle(m); if (!a) return; if (!a.cv) return root.postMessage({ id: a.id });
        const W = a.cv.width, H = a.cv.height, r = a.rect || { x: 0, y: 0, w: W, h: H };
        if (!r.w || !r.h) return root.postMessage({ id: a.id, x: 0, y: 0, w: 0, h: 0, W, H });
        const d = a.cv.getContext('2d').getImageData(r.x, r.y, r.w, r.h).data.buffer; root.postMessage({ id: a.id, px: d, x: r.x, y: r.y, w: r.w, h: r.h, W, H }, [d]);
      }
      catch (err) { root.postMessage({ id: m.id, error: String(err && err.stack || err) }) }
    };
  } else root.MapRaster = api;
})(typeof self !== 'undefined' ? self : globalThis);
