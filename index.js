// Interference — wave-source superposition tuned into legible fringe.
// Family: palimpsest / core-samples / second-reading / fold / watershed.

const CS = 2170;
const PAD = Math.round(CS * 0.04);

// Paper: the square piece stays square and is centred on a sheet with the paper's proportions
// (portrait, same width). 'original' is the old 2170 × 2170 square sheet.
const PAPERS = {
    '11x17':  { label: '11×17"',  ratio: 11 / 17 },
    '12x18':  { label: '12×18"',  ratio: 12 / 18 },
    a3:       { label: 'A3',      ratio: 297 / 420 },
    a4:       { label: 'A4',      ratio: 210 / 297 },
    letter:   { label: 'Letter',  ratio: 8.5 / 11 },
    original: { label: 'original (cropped)', ratio: 1 }
};
const PAPER_KEYS = Object.keys(PAPERS);
const PAPER_KEY = 'interference-paper';
let SH = CS;      // sheet height
let OY = 0;       // vertical offset of the square piece on the sheet
let lastPaper = null;

// --- title: plotted in a single-line font as its own pass (ported from the redaction plotter) ---
// Its SVG layer is stroked #aaaaaa so the Plot and Serial Plot pop-ups treat it as the title pass;
// on screen it is drawn #222.
const TITLE_FONTS = [
    { id: 'Consolines', label: 'Consolines' },
    { id: 'ReliefSingleLine', label: 'Relief' },
    { id: 'Apple410', label: 'Apple 410' }
];
const TITLE_COLOR = '#aaaaaa', TITLE_SCREEN_COLOR = '#222222';
const title = { show: true, font: TITLE_FONTS[0].id, sizeMm: 2.5, fromBottom: 2 };
const titleFontCache = {};
let titleFont = null;

async function loadTitleFont(name) {
    name = TITLE_FONTS.some(f => f.id === name) ? name : TITLE_FONTS[0].id;
    try {
        if (!titleFontCache[name]) {
            const resp = await fetch('fonts/' + name + '.svg');
            if (!resp.ok) throw new Error('fonts/' + name + '.svg: HTTP ' + resp.status);
            titleFontCache[name] = parseSVGFont(await resp.text());
        }
        titleFont = titleFontCache[name];
        title.font = name;
        syncTitleControls();
        if (state.paths.length) renderAll();
    } catch (e) {
        console.warn('Title font not loaded:', e.message);
    }
}

// Lets the Plot and Serial Plot pop-ups offer the same font choice.
window.PlotTitleFont = {
    fonts: TITLE_FONTS,
    current: () => title.font,
    set: async (name) => { await loadTitleFont(name); return buildSVG(); }
};

function parseSVGFont(svgText) {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const font = { glyphs: {}, defaultAdv: 378 };
    const fontEl = doc.querySelector('font');
    if (fontEl) font.defaultAdv = parseFloat(fontEl.getAttribute('horiz-adv-x') || 378);
    for (const g of doc.querySelectorAll('glyph')) {
        const u = g.getAttribute('unicode');
        if (!u || u.length !== 1) continue;
        const adv = parseFloat(g.getAttribute('horiz-adv-x') || font.defaultAdv);
        font.glyphs[u] = { adv, strokes: parseGlyphStrokes(g.getAttribute('d') || '') };
    }
    const H = font.glyphs['H'];   // cap height, measured from H
    if (H && H.strokes.length) {
        const ys = H.strokes.flatMap(st => st.map(p => p.y));
        font.capH = Math.max(...ys) - Math.min(...ys);
    } else font.capH = 700;
    return font;
}

// Full SVG path syntax (absolute and relative M L H V C S Q T Z), so Relief's relative
// commands and shorthand curves load as well.
function parseGlyphStrokes(d) {
    const STEPS = 8;
    const strokes = [];
    const tokens = d.match(/[MmLlHhVvCcSsQqTtZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [];
    let i = 0, cmd = null, x = 0, y = 0, sx = 0, sy = 0, lastCtrl = null, lastCmd = '';
    const num = () => parseFloat(tokens[i++]);
    const isNum = () => i < tokens.length && !/^[a-z]$/i.test(tokens[i]);
    const add = (px, py) => { strokes[strokes.length - 1].push({ x: px, y: py }); };
    const cubic = (x1, y1, x2, y2, x3, y3) => {
        const x0 = x, y0 = y;
        for (let k = 1; k <= STEPS; k++) {
            const t = k / STEPS, a = (1 - t) ** 3, b = 3 * t * (1 - t) ** 2, c = 3 * t * t * (1 - t), e = t ** 3;
            add(a * x0 + b * x1 + c * x2 + e * x3, a * y0 + b * y1 + c * y2 + e * y3);
        }
    };
    while (i < tokens.length) {
        if (/^[a-z]$/i.test(tokens[i])) cmd = tokens[i++];
        else if (cmd === null) { i++; continue; }
        const up = cmd.toUpperCase(), rel = cmd !== up;
        const ox = rel ? x : 0, oy = rel ? y : 0;
        if (up === 'Z') {
            if (strokes.length && strokes[strokes.length - 1].length) add(sx, sy);
            x = sx; y = sy; lastCmd = 'Z'; lastCtrl = null; cmd = null;
            continue;
        }
        if (!isNum()) { cmd = null; continue; }
        if (up === 'M') {
            x = ox + num(); y = oy + num(); sx = x; sy = y;
            strokes.push([{ x, y }]);
            cmd = rel ? 'l' : 'L'; lastCtrl = null; lastCmd = 'M';
            continue;
        }
        if (!strokes.length) strokes.push([{ x, y }]);
        if (up === 'L') { x = ox + num(); y = oy + num(); add(x, y); lastCtrl = null; }
        else if (up === 'H') { x = ox + num(); add(x, y); lastCtrl = null; }
        else if (up === 'V') { y = oy + num(); add(x, y); lastCtrl = null; }
        else if (up === 'C') {
            const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num();
            cubic(x1, y1, x2, y2, x3, y3); lastCtrl = [x2, y2]; x = x3; y = y3;
        } else if (up === 'S') {
            const [x1, y1] = lastCtrl && 'CS'.includes(lastCmd) ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
            const x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num();
            cubic(x1, y1, x2, y2, x3, y3); lastCtrl = [x2, y2]; x = x3; y = y3;
        } else if (up === 'Q' || up === 'T') {
            let qx, qy;
            if (up === 'Q') { qx = ox + num(); qy = oy + num(); }
            else [qx, qy] = lastCtrl && 'QT'.includes(lastCmd) ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
            const x3 = ox + num(), y3 = oy + num();
            cubic(x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), x3 + 2 / 3 * (qx - x3), y3 + 2 / 3 * (qy - y3), x3, y3);
            lastCtrl = [qx, qy]; x = x3; y = y3;
        } else { i++; continue; }   // arcs are not used by the bundled fonts
        lastCmd = up;
    }
    return strokes.filter(st => st.length > 1);
}

function titleText() {
    const d = new Date();
    return `Interference · seed ${state.masterSeed} · ${d.getMonth() + 1}.${d.getDate()}.${String(d.getFullYear()).slice(-2)}`;
}

// Canvas px → mm on paper, as the plot pop-ups fit the sheet: 11×17 with a 15 mm margin,
// whichever way round fits larger (within about 1% of A3).
function titleMmPerPx() {
    const long = 431.8 - 30, short = 279.4 - 30;
    return Math.max(Math.min(long / CS, short / SH), Math.min(short / CS, long / SH));
}

// The title as polylines in sheet coordinates, centred, its baseline fromBottom % up the sheet.
function titleStrokes() {
    if (!title.show || !titleFont) return [];
    const capPx = title.sizeMm / titleMmPerPx();
    const k = capPx / titleFont.capH;
    const baseline = SH * (1 - title.fromBottom / 100);
    const adv = ch => titleFont.glyphs[ch] ? titleFont.glyphs[ch].adv : titleFont.defaultAdv * 0.6;
    const raw = [];
    let penX = 0;
    for (const ch of titleText()) {
        if (ch === '·') {   // middle dot: a small diamond at mid-cap height
            const mid = titleFont.capH / 2, r = titleFont.capH * 0.06, cx = penX + adv(ch) * 0.5;
            raw.push([[cx - r, mid], [cx, mid + r], [cx + r, mid], [cx, mid - r], [cx - r, mid]]
                .map(([px, py]) => ({ x: px * k, y: baseline - py * k })));
            penX += adv(ch);
            continue;
        }
        const g = titleFont.glyphs[ch];
        if (g) for (const st of g.strokes) raw.push(st.map(p => ({ x: (penX + p.x) * k, y: baseline - p.y * k })));
        penX += g ? g.adv : titleFont.defaultAdv;
    }
    const xShift = (CS - penX * k) / 2;
    return raw.map(st => st.map(p => ({ x: p.x + xShift, y: p.y })));
}

function applyPaper() {
    const key = PAPER_KEYS[ui.paper];
    // 'original' is the tight crop: the same PAD margin on all four sides, so there is no room
    // for the title. It turns the title off there, and back to how it was on any other paper.
    if (key !== lastPaper) {
        if (key === 'original') { title.showElsewhere = title.show; title.show = false; }
        else if (lastPaper === 'original') title.show = title.showElsewhere !== undefined ? title.showElsewhere : true;
        lastPaper = key;
        syncTitleControls();
    }
    SH = Math.max(CS, Math.round(CS / PAPERS[key].ratio));
    OY = Math.round((SH - CS) / 2);
    if (typeof width !== 'undefined' && width && height !== SH) resizeCanvas(CS, SH);
    try { localStorage.setItem(PAPER_KEY, PAPER_KEYS[ui.paper]); } catch (e) { /* private mode */ }
}
const PAPER = '#F7E6D4';
const INK = '#1A1613';
const RED = '#A93B2A';
// Density → ink contour level count M.
const LEVELS = [5, 9, 14]; // Sparse / Medium / Dense
// Settle → hill-climb step count.
const SETTLE_STEPS = [0, 30, 80]; // Off / Light / Full

const CONTROL_DEFS = [
    { key: 'paper',   label: 'Paper',   opts: Object.values(PAPERS).map(p => p.label), def: 0, setting: true },
    { key: 'sources', label: 'Sources', opts: ['random', '3', '4', '5', '6'], def: 0 },
    { key: 'mix',     label: 'Mix',     opts: ['Radial', 'Balanced', 'Linear'], def: 1 },
    { key: 'detail',  label: 'Detail',  opts: ['320', '400', '480'],            def: 1 },
    { key: 'density', label: 'Density', opts: ['Sparse', 'Medium', 'Dense'],    def: 1 },
    { key: 'settle',  label: 'Settle',  opts: ['Off', 'Light', 'Full'],         def: 1 },
    { key: 'wobble',  label: 'Wobble',  opts: ['Off', 'On'],                    def: 0 }
];

const ui = {
    paper: (() => { try { const i = PAPER_KEYS.indexOf(localStorage.getItem(PAPER_KEY)); return i >= 0 ? i : 0; } catch (e) { return 0; } })(),
    sources: 0, mix: 1, detail: 1, density: 1, settle: 1, wobble: 0 };

const state = {
    masterSeed: 1,
    sources: [],
    grid: { N: 0, cell: 0 },
    field: null,
    contours: [],
    nodes: []
};

const ctrlButtons = {};

// --- wave superposition pipeline ---

function sourceAt(src, x, y) {
    if (src.kind === 'radial') {
        const r = Math.hypot(x - src.sx, y - src.sy);
        return src.A * Math.sin(src.k * r + src.phase);
    }
    // linear plane wave
    return src.A * Math.sin(src.k * (x * Math.cos(src.theta) + y * Math.sin(src.theta)) + src.phase);
}

function fieldAt(sources, x, y) {
    let z = 0;
    for (const s of sources) z += sourceAt(s, x, y);
    return z;
}

function rollSources() {
    const nOpt = CONTROL_DEFS[0].opts[ui.sources];
    const K = nOpt === 'random' ? Math.floor(random(3, 7)) : parseInt(nOpt, 10);
    // Mix: Radial → mostly radial, Balanced → ~50/50, Linear → mostly linear
    const radialProb = [0.85, 0.5, 0.15][ui.mix];
    const span = CS - 2 * PAD;
    // frequency band: ~8–40 wavelengths across the page → k = 2π·waves/span
    const kFor = () => (Math.PI * 2) * random(8, 40) / span;
    state.sources = [];
    for (let i = 0; i < K; i++) {
        const A = random(0.6, 1.4);
        const k = kFor();
        const phase = random(Math.PI * 2);
        if (random() < radialProb) {
            // source point within (and slightly beyond) the drawable square
            state.sources.push({
                kind: 'radial', A, k, phase,
                sx: PAD + random(-0.15, 1.15) * span,
                sy: PAD + random(-0.15, 1.15) * span
            });
        } else {
            state.sources.push({ kind: 'linear', A, k, phase, theta: random(Math.PI) });
        }
    }
}

const SETTLE_N = 80;        // cheap metric grid resolution
const TARGET_DENSITY = 0.42; // desired fraction of page crossed by fringe

// Coarse fringe-density estimate: on an 80² grid, count cells whose corner span
// exceeds the contour interval (i.e. a level line passes through). Cheap proxy
// for "how much of the page is covered by fringe."
function fringeDensity(sources) {
    const n = SETTLE_N;
    const span = CS - 2 * PAD;
    const step = span / n;
    const g = new Float64Array((n + 1) * (n + 1));
    let lo = Infinity, hi = -Infinity;
    for (let y = 0; y <= n; y++) {
        for (let x = 0; x <= n; x++) {
            const v = fieldAt(sources, PAD + x * step, PAD + y * step);
            g[y * (n + 1) + x] = v;
            if (v < lo) lo = v;
            if (v > hi) hi = v;
        }
    }
    const M = LEVELS[ui.density];
    const interval = (hi - lo) / (M + 1);
    if (interval <= 1e-9) return 0;
    let crossed = 0;
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            const a = g[y * (n + 1) + x], b = g[y * (n + 1) + x + 1];
            const c = g[(y + 1) * (n + 1) + x], d = g[(y + 1) * (n + 1) + x + 1];
            const cmax = Math.max(a, b, c, d), cmin = Math.min(a, b, c, d);
            if (cmax - cmin >= interval) crossed++;
        }
    }
    return crossed / (n * n);
}

function settleScore(sources) {
    return -Math.abs(fringeDensity(sources) - TARGET_DENSITY);
}

function settle() {
    const steps = SETTLE_STEPS[ui.settle];
    if (steps === 0) return;
    const span = CS - 2 * PAD;
    let score = settleScore(state.sources);
    for (let s = 0; s < steps; s++) {
        const rng = seededRng((state.masterSeed + s * 1013) >>> 0);
        // snapshot for revert
        const backup = state.sources.map(src => Object.assign({}, src));
        for (const src of state.sources) {
            src.phase += (rng() - 0.5) * 0.6;
            if (src.kind === 'radial') {
                src.sx += (rng() - 0.5) * 0.06 * span;
                src.sy += (rng() - 0.5) * 0.06 * span;
            } else {
                src.theta += (rng() - 0.5) * 0.2;
            }
        }
        const next = settleScore(state.sources);
        if (next >= score) {
            score = next; // keep
        } else {
            state.sources = backup; // revert
        }
    }
}

function buildGrid() {
    const N = [320, 400, 480][ui.detail];
    const cell = (CS - 2 * PAD) / N;
    const field = new Float64Array(N * N);
    for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
            const px = PAD + (x + 0.5) * cell, py = PAD + (y + 0.5) * cell;
            field[y * N + x] = fieldAt(state.sources, px, py);
        }
    }
    state.grid = { N, cell };
    state.field = field;
}

function samplePt(gx, gy) {
    const { cell } = state.grid;
    return { x: PAD + (gx + 0.5) * cell, y: PAD + (gy + 0.5) * cell };
}

// standard 16-case marching squares on one 2x2 block; emits [x1,y1,x2,y2] grid coords
function marchCell(x, y, v00, v10, v01, v11, lv, segs) {
    let c = 0;
    if (v00 >= lv) c |= 1;
    if (v10 >= lv) c |= 2;
    if (v11 >= lv) c |= 4;
    if (v01 >= lv) c |= 8;
    if (c === 0 || c === 15) return;
    const t = (a, b) => (lv - a) / (b - a);
    const top = () => [x + t(v00, v10), y];
    const bottom = () => [x + t(v01, v11), y + 1];
    const left = () => [x, y + t(v00, v01)];
    const right = () => [x + 1, y + t(v10, v11)];
    const add = (p, q) => segs.push([p[0], p[1], q[0], q[1]]);
    switch (c) {
        case 1: case 14: add(left(), top()); break;
        case 2: case 13: add(top(), right()); break;
        case 3: case 12: add(left(), right()); break;
        case 4: case 11: add(right(), bottom()); break;
        case 6: case 9: add(top(), bottom()); break;
        case 7: case 8: add(left(), bottom()); break;
        case 5: {
            const mid = (v00 + v10 + v01 + v11) / 4 >= lv;
            if (mid) { add(left(), top()); add(right(), bottom()); }
            else { add(left(), bottom()); add(top(), right()); }
            break;
        }
        case 10: {
            const mid = (v00 + v10 + v01 + v11) / 4 >= lv;
            if (mid) { add(top(), right()); add(left(), bottom()); }
            else { add(left(), top()); add(right(), bottom()); }
            break;
        }
    }
}

// chain undirected segments into polylines, float-tolerant via keyFn
function chainSegments(segs, keyFn) {
    const key = keyFn || ((x, y) => x + ',' + y);
    const adj = new Map();
    const addAdj = (k, si) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push(si); };
    segs.forEach((s, si) => { addAdj(key(s[0], s[1]), si); addAdj(key(s[2], s[3]), si); });
    const used = new Uint8Array(segs.length);
    const chains = [];
    for (let si = 0; si < segs.length; si++) {
        if (used[si]) continue;
        used[si] = 1;
        const chain = [[segs[si][0], segs[si][1]], [segs[si][2], segs[si][3]]];
        for (const end of [1, 0]) {
            while (true) {
                const tip = end ? chain[chain.length - 1] : chain[0];
                const cands = (adj.get(key(tip[0], tip[1])) || []).filter(j => !used[j]);
                if (!cands.length) break;
                const j = cands[0];
                used[j] = 1;
                const s = segs[j];
                const other = (Math.abs(s[0] - tip[0]) < 1e-9 && Math.abs(s[1] - tip[1]) < 1e-9)
                    ? [s[2], s[3]] : [s[0], s[1]];
                if (end) chain.push(other); else chain.unshift(other);
            }
        }
        chains.push(chain);
    }
    return chains;
}

// corner-cutting smoothing, endpoints preserved
function chaikin(pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        out.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    out.push(pts[pts.length - 1]);
    return out;
}

function marchLevel(lv) {
    const { N } = state.grid;
    const f = state.field;
    const segs = [];
    for (let y = 0; y < N - 1; y++) {
        for (let x = 0; x < N - 1; x++) {
            marchCell(x, y,
                f[y * N + x], f[y * N + x + 1],
                f[(y + 1) * N + x], f[(y + 1) * N + x + 1], lv, segs);
        }
    }
    const fkey = (x, y) => x.toFixed(6) + ',' + y.toFixed(6);
    return chainSegments(segs, fkey).map(ch => chaikin(chaikin(ch.map(gp => samplePt(gp[0], gp[1])))));
}

function buildContours() {
    state.contours = [];
    state.nodes = [];
    const { N } = state.grid;
    const f = state.field;
    if (!N) return;
    const sorted = Float64Array.from(f).sort();
    const p05 = sorted[Math.floor(0.05 * sorted.length)];
    const p95 = sorted[Math.floor(0.95 * sorted.length)];
    const M = LEVELS[ui.density];
    const range = p95 - p05;
    const eps = range > 0 ? range * 0.02 : 1e-6; // keep ink levels off 0
    for (let li = 0; li < M; li++) {
        let lv = p05 + ((li + 1) / (M + 1)) * range;
        if (Math.abs(lv) < eps) lv += (lv >= 0 ? eps : -eps); // nudge off the nodal level
        for (const pl of marchLevel(lv)) state.contours.push(pl);
    }
    // red nodal set: level exactly 0
    for (const pl of marchLevel(0)) state.nodes.push(pl);
}

function regenerate(newSeed) {
    if (newSeed) state.masterSeed = Math.floor(Math.random() * 1e9);
    applyPaper();
    updateSeedDisplay();
    randomSeed(state.masterSeed);
    rollSources();
    settle();
    buildGrid();
    buildContours();
    renderAll();
}

// Small deterministic PRNG (mulberry32) for settle steps — independent of p5's RNG.
function seededRng(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function wobblePts(pts) {
    if (!ui.wobble) return pts;
    randomSeed(pts[0].x * 0.01 + 50);
    return pts.map(p => ({ x: p.x + random(-1.2, 1.2), y: p.y + random(-1.2, 1.2) }));
}

function drawPoly(pts) {
    const w = wobblePts(pts);
    beginShape();
    for (const p of w) vertex(p.x, p.y);
    endShape();
}

function signatureText() {
    const d = new Date();
    const p2 = n => String(n).padStart(2, '0');
    const M = LEVELS[ui.density];
    return `Interference · seed ${state.masterSeed} · ${state.sources.length} sources · ${M} levels  ` +
        `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

function renderAll() {
    background(PAPER);
    push();
    translate(0, OY);   // the square piece sits centred on the paper-shaped sheet
    noFill();
    // ink contours
    stroke(INK);
    strokeWeight(1.2);
    for (const pl of state.contours) drawPoly(pl);
    // red nodal set
    stroke(RED);
    strokeWeight(2.4);
    for (const pl of state.nodes) drawPoly(pl);
    // border
    stroke(INK);
    strokeWeight(2.2);
    rect(PAD, PAD, CS - 2 * PAD, CS - 2 * PAD);
    pop();
    // title (sheet coordinates)
    stroke(TITLE_SCREEN_COLOR);
    strokeWeight(1.2);
    noFill();
    for (const st of titleStrokes()) {
        beginShape();
        for (const p of st) vertex(p.x, p.y);
        endShape();
    }
}

function syncControlButtons() {
    for (const def of CONTROL_DEFS) {
        if (ctrlButtons[def.key]) ctrlButtons[def.key].value = String(ui[def.key]);
    }
}

function randomizeAll() {
    for (const def of CONTROL_DEFS) {
        if (def.key === 'detail' || def.key === 'wobble' || def.setting) continue;   // paper is a setting, not part of the piece
        ui[def.key] = Math.floor(Math.random() * def.opts.length);
    }
    syncControlButtons();
    regenerate(true);
}

function setupControls() {
    const panel = document.getElementById('controls');
    for (const def of CONTROL_DEFS) {
        const row = document.createElement('div');
        row.className = 'ctrl';
        const lab = document.createElement('span');
        lab.className = 'ctrl-name';
        lab.textContent = def.label;
        const btn = document.createElement('select');   // a dropdown of the setting's options
        btn.className = 'ctrl-val ctrl-select';
        btn.setAttribute('aria-label', def.label);
        def.opts.forEach((o, i) => btn.add(new Option(o, String(i))));
        btn.value = String(ui[def.key]);
        btn.addEventListener('change', () => {
            ui[def.key] = +btn.value;
            regenerate(false);
        });
        ctrlButtons[def.key] = btn;
        row.appendChild(lab);
        row.appendChild(btn);
        panel.appendChild(row);
    }
    document.getElementById('btn-random').addEventListener('click', randomizeAll);
    document.getElementById('btn-refresh').addEventListener('click', () => regenerate(true));
    document.getElementById('btn-svg').addEventListener('click', () => exportSVG());
    document.getElementById('btn-png').addEventListener('click', () => exportPNG(1));
    document.getElementById('btn-png4').addEventListener('click', () => exportPNG(4));
    setupPresets();
    setupTitleControls();
}

// Title section of the sidebar: show, font, cap height (mm on paper), distance from the bottom.
// These only re-draw; they never re-run the simulation.
const titleCtrl = {};
function setupTitleControls() {
    const panel = document.getElementById('controls');
    const head = document.createElement('div');
    head.className = 'title-head';
    head.textContent = 'Title (second pass)';
    panel.appendChild(head);
    const row = (label, el) => {
        const r = document.createElement('div');
        r.className = 'ctrl';
        const lab = document.createElement('span');
        lab.className = 'ctrl-name';
        lab.textContent = label;
        r.appendChild(lab); r.appendChild(el);
        panel.appendChild(r);
        return r;
    };
    const showBtn = document.createElement('select');
    showBtn.className = 'ctrl-val ctrl-select';
    showBtn.setAttribute('aria-label', 'Show title');
    showBtn.add(new Option('On', 'on')); showBtn.add(new Option('Off', 'off'));
    showBtn.addEventListener('change', () => { title.show = showBtn.value === 'on'; syncTitleControls(); renderAll(); });
    row('Show', showBtn);
    const fontBtn = document.createElement('select');
    fontBtn.className = 'ctrl-val ctrl-select';
    fontBtn.setAttribute('aria-label', 'Title font');
    TITLE_FONTS.forEach(f => fontBtn.add(new Option(f.label, f.id)));
    fontBtn.addEventListener('change', () => loadTitleFont(fontBtn.value));
    row('Font', fontBtn);
    const slider = (label, key, min, max, step, unit) => {
        const wrap = document.createElement('span');
        wrap.className = 'title-range';
        const input = document.createElement('input');
        Object.assign(input, { type: 'range', min, max, step });
        const val = document.createElement('span');
        val.className = 'ctrl-val';
        input.addEventListener('input', () => { title[key] = +input.value; syncTitleControls(); renderAll(); });
        wrap.appendChild(input); wrap.appendChild(val);
        row(label, wrap);
        return { input, val, unit };
    };
    Object.assign(titleCtrl, {
        showBtn, fontBtn,
        size: slider('Cap height', 'sizeMm', 1.5, 6, 0.1, ' mm'),
        bottom: slider('From bottom', 'fromBottom', 0.5, 30, 0.5, '%')
    });
    syncTitleControls();
}

function syncTitleControls() {
    if (!titleCtrl.showBtn) return;
    titleCtrl.showBtn.value = title.show ? 'on' : 'off';
    titleCtrl.fontBtn.value = title.font;
    for (const [c, key] of [[titleCtrl.size, 'sizeMm'], [titleCtrl.bottom, 'fromBottom']]) {
        c.input.value = title[key];
        c.val.textContent = title[key] + c.unit;
    }
}

// --- presets: seed + settings, saved by name (same scheme as Drift, Attrition, Gather and the redaction plotter) ---
// Stored in localStorage under PRESETS_KEY as { name: preset }. Settings are kept by their option
// labels (e.g. "Broad"), not indexes, so a preset still loads if an option list is reordered.
const PRESETS_KEY = 'interferencePresets';

function readPresets() {
    try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function writePresets(p) {
    try { localStorage.setItem(PRESETS_KEY, JSON.stringify(p)); } catch (e) { alert('Could not save presets: ' + e.message); }
}

function getPreset() {
    const settings = {};
    for (const def of CONTROL_DEFS) if (def.key !== 'paper') settings[def.key] = def.opts[ui[def.key]];
    const { showElsewhere, ...t } = title;
    return { seed: state.masterSeed, paper: PAPER_KEYS[ui.paper], settings, title: t };
}

function applyPreset(p) {
    if (!p || typeof p !== 'object') return false;
    if (p.paper && PAPERS[p.paper]) ui.paper = PAPER_KEYS.indexOf(p.paper);
    if (p.title) { lastPaper = PAPER_KEYS[ui.paper]; title.showElsewhere = undefined; }   // the preset's own title settings win
    for (const def of CONTROL_DEFS) {
        const v = p.settings && p.settings[def.key];
        const i = def.opts.indexOf(v);
        if (i >= 0) ui[def.key] = i;
    }
    syncControlButtons();
    if (p.title && typeof p.title === 'object') {
        if (typeof p.title.show === 'boolean') title.show = p.title.show;
        if (Number.isFinite(+p.title.sizeMm)) title.sizeMm = +p.title.sizeMm;
        if (Number.isFinite(+p.title.fromBottom)) title.fromBottom = +p.title.fromBottom;
        if (p.title.font && p.title.font !== title.font) loadTitleFont(p.title.font);
        syncTitleControls();
    }
    if (Number.isFinite(+p.seed)) state.masterSeed = +p.seed;
    regenerate(false);   // keeps the preset's seed
    return true;
}

function updatePresetDropdown(selected) {
    const sel = document.getElementById('savedPresets');
    sel.innerHTML = '<option value="">load preset…</option>';
    for (const name of Object.keys(readPresets())) {
        const o = document.createElement('option');
        o.value = name; o.textContent = name;
        sel.appendChild(o);
    }
    sel.value = selected || '';
}

// Default preset name: the piece's title and seed plus the time saved,
// e.g. "Interference · seed 535456057 · 2026-12-13 20:26".
function presetName() {
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    return `Interference · seed ${state.masterSeed} · ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

function updateSeedDisplay() {
    const el = document.getElementById('seedDisplay');
    if (el) el.textContent = state.masterSeed;
}

function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function setupPresets() {
    const sel = document.getElementById('savedPresets');
    document.getElementById('btn-preset-save').addEventListener('click', () => {
        const name = prompt('Name for this preset:', presetName());
        if (!name) return;
        const all = readPresets();
        if (all[name] && !confirm(`Replace the preset "${name}"?`)) return;
        all[name] = getPreset();
        writePresets(all);
        updatePresetDropdown(name);
    });
    sel.addEventListener('change', () => {
        const p = readPresets()[sel.value];
        if (p) applyPreset(p);
    });
    document.getElementById('btn-preset-delete').addEventListener('click', () => {
        const name = sel.value;
        if (!name) { alert('Select a preset to delete first.'); return; }
        if (!confirm(`Delete the preset "${name}"?`)) return;
        const all = readPresets();
        delete all[name];
        writePresets(all);
        updatePresetDropdown();
    });
    document.getElementById('btn-preset-export').addEventListener('click', () => {
        const all = readPresets();
        if (!Object.keys(all).length) { alert('No presets to export yet. Save one first.'); return; }
        downloadBlob(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }), `Interference_presets_${Date.now()}.json`);
    });
    const file = document.getElementById('presetFile');
    document.getElementById('btn-preset-import').addEventListener('click', () => file.click());
    file.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const imported = JSON.parse(reader.result);
                if (!imported || typeof imported !== 'object' || Array.isArray(imported)) throw new Error('not a presets file');
                const all = readPresets();
                let count = 0;
                for (const name of Object.keys(imported)) {
                    const p = imported[name];
                    if (!p || typeof p !== 'object' || !('seed' in p)) continue;
                    let finalName = name;
                    while (all[finalName]) finalName += ' (imported)';
                    all[finalName] = p;
                    count++;
                }
                writePresets(all);
                updatePresetDropdown();
                alert(`Imported ${count} preset(s).`);
            } catch (err) {
                alert('Could not import: the file is not an Interference presets file.');
            }
        };
        reader.readAsText(f);
        e.target.value = '';   // so the same file can be imported again
    });
    updatePresetDropdown();
}


function polyToPath(pts) {
    const w = wobblePts(pts);
    let d = `M ${w[0].x.toFixed(2)} ${(w[0].y + OY).toFixed(2)}`;
    for (let i = 1; i < w.length; i++) d += ` L ${w[i].x.toFixed(2)} ${(w[i].y + OY).toFixed(2)}`;
    return d;
}

function svgPass(label, color, weight, paths) {
    if (!paths.length) return '';
    let s = `  <g id="${label}" inkscape:groupmode="layer" inkscape:label="${label}" ` +
        `stroke="${color}" stroke-width="${weight}" fill="none" ` +
        `stroke-linecap="round" stroke-linejoin="round">\n`;
    for (const d of paths) s += `    <path d="${d}"/>\n`;
    s += '  </g>\n';
    return s;
}

function buildSVG() {
    const contourPaths = state.contours.map(polyToPath);
    const nodePaths = state.nodes.map(polyToPath);
    const t = PAD + OY, b = CS - PAD + OY;
    const borderPath = `M ${PAD} ${t} L ${CS - PAD} ${t} L ${CS - PAD} ${b} ` +
        `L ${PAD} ${b} L ${PAD} ${t}`;
    let s = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        `<svg xmlns="http://www.w3.org/2000/svg" ` +
        `xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ` +
        `width="${CS}" height="${SH}" viewBox="0 0 ${CS} ${SH}">\n`;
    s += `  <rect width="${CS}" height="${SH}" fill="${PAPER}"/>\n`;
    s += svgPass('Border', INK, 0.9, [borderPath]);
    s += svgPass('Contours', INK, 0.5, contourPaths);
    s += svgPass('Nodes', RED, 1.0, nodePaths);
    const titlePaths = titleStrokes().map(st =>
        'M ' + st.map(p => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L '));
    s += svgPass('Title', TITLE_COLOR, 0.5, titlePaths);
    s += '</svg>\n';
    return s;
}

function exportSVG() {
    const blob = new Blob([buildSVG()], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `interference-seed${state.masterSeed}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
}

function exportPNG(scale) {
    pixelDensity(scale);
    renderAll();
    saveCanvas(`interference-seed${state.masterSeed}-${scale}x`, 'png');
    pixelDensity(1);
    renderAll();
}

function setup() {
    applyPaper();
    const c = createCanvas(CS, SH);
    c.parent('canvas-container');
    pixelDensity(1);
    noLoop();
    setupControls();
    regenerate(true);
    loadTitleFont(title.font);
}

function draw() {}

function mousePressed() {
    if (mouseX >= 0 && mouseX <= CS && mouseY >= 0 && mouseY <= SH) regenerate(true);
}
