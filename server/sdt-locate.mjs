// Locate text in a PDF via Zotero's own Structured Document Text (SDT) cache and
// convert matches to Zotero PDF annotation positions (page + rects in PDF points).
// Conversion logic is ported from zotero/reader: src/common/sdt/pdf-position-mapper.ts
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadZoteroSDTModule, loadZoteroRunDecoder } from './zotero-runtime.mjs';

const isWs = (c) => c === ' ' || c === '\n' || c === '\t';
const cache = new Map(); // path -> { mtimeMs, doc }

export async function loadSDT(cachePath) {
  let st;
  try { st = fs.statSync(cachePath); } catch { return null; }
  const hit = cache.get(cachePath);
  if (hit && hit.mtimeMs === st.mtimeMs) return hit.doc;
  const { openStructuredDocumentTextPack } = loadZoteroSDTModule();
  const reader = await openStructuredDocumentTextPack(fs.readFileSync(cachePath), { inflate: (b) => zlib.inflateRawSync(b) });
  const doc = prepareDoc(await reader.materialize());
  cache.set(cachePath, { mtimeMs: st.mtimeMs, doc });
  return doc;
}

// Takes a materialized SDT structure ({ catalog, content }) and indexes its text nodes.
export function prepareDoc(structure) {
  structure._textNodes = collectTextNodes(structure.content);
  return structure;
}

// Leaf blocks = blocks whose children are all text nodes (same rule as SDT range.js isLeafBlock).
function collectTextNodes(content) {
  const out = []; // { node, ref, blockRef, block }
  const walk = (node, ref) => {
    if (!node || typeof node.text === 'string') return;
    const kids = node.content;
    const leaf = !Array.isArray(kids) || kids.length === 0 || !kids.some((c) => c && typeof c.text !== 'string');
    if (leaf) {
      (kids || []).forEach((c, i) => { if (c && typeof c.text === 'string') out.push({ node: c, ref: [...ref, i], blockRef: ref, block: node }); });
      return;
    }
    kids.forEach((c, i) => walk(c, [...ref, i]));
  };
  content.forEach((b, i) => walk(b, [i]));
  return out;
}

// Turns a text node's textMap into [{ rect, pageIndex, vertical }] per non-whitespace character.
// Loaded from the user's Zotero installation on first use; tests can inject their own.
let runDecoder = null;
export function setRunDecoder(fn) { runDecoder = fn; }
function getRunDecoder() {
  if (!runDecoder) { const { parseTextMap, buildRunData } = loadZoteroRunDecoder(); runDecoder = (tm) => buildRunData(parseTextMap(tm)); }
  return runDecoder;
}

const runCache = new WeakMap();
function runData(node) {
  if (runCache.has(node)) return runCache.get(node);
  const tm = node.anchor?.textMap;
  let d = tm ? getRunDecoder()(tm) : null;
  if (d && !d.length) d = null;
  runCache.set(node, d);
  return d;
}

// ---- normalisation: lowercase, unify quotes/dashes, collapse whitespace; map back to (node, char) ----
const fold = (ch) => {
  if (ch === '‘' || ch === '’') return "'";
  if (ch === '“' || ch === '”') return '"';
  if (ch === '–' || ch === '—' || ch === '−' || ch === '‐' || ch === '‑') return '-';
  if (ch === ' ') return ' ';
  if (ch === 'ﬁ') return 'fi';
  if (ch === 'ﬂ') return 'fl';
  return ch.toLowerCase();
};
function normalizeQuery(q) {
  let out = ''; let sp = false;
  for (const ch of q) { const f = fold(ch); if (/\s/.test(f)) { sp = out.length > 0; continue; } if (sp) { out += ' '; sp = false; } out += f; }
  return out;
}

function buildIndex(doc) {
  if (doc._index) return doc._index;
  let text = ''; const map = []; // map[i] = [textNodeIdx, charIdx]
  let lastBlock = null; let pendingSpace = false;
  doc._textNodes.forEach((tn, ti) => {
    const bk = tn.blockRef.join(',');
    if (lastBlock !== null && bk !== lastBlock) pendingSpace = true;
    lastBlock = bk;
    const s = tn.node.text;
    for (let ci = 0; ci < s.length; ci++) {
      const f = fold(s[ci]);
      if (/\s/.test(f)) { pendingSpace = text.length > 0; continue; }
      if (pendingSpace) { text += ' '; map.push(null); pendingSpace = false; }
      for (const g of f) { text += g; map.push([ti, ci]); }
    }
  });
  doc._index = { text, map };
  return doc._index;
}

// Fallback index: letters and digits only (no spaces/punctuation), so differences in commas,
// quotes, hyphenation or line-break spacing do not prevent a match.
function buildLooseIndex(doc) {
  if (doc._loose) return doc._loose;
  let text = ''; const map = [];
  doc._textNodes.forEach((tn, ti) => {
    const s = tn.node.text;
    for (let ci = 0; ci < s.length; ci++) {
      for (const g of fold(s[ci])) if (/[\p{L}\p{N}]/u.test(g)) { text += g; map.push([ti, ci]); }
    }
  });
  doc._loose = { text, map };
  return doc._loose;
}

// Returns { total, start, hits } where hits are the matches [start, start+limit) with positions.
// total counts every occurrence in the document, so callers can page with start.
export function findTextPage(doc, query, { start = 0, limit = 20 } = {}) {
  const all = findText(doc, query, { maxResults: Infinity, positions: false });
  const s = Math.max(0, start | 0);
  const slice = all.slice(s, s + limit);
  return { total: all.length, start: s, hits: slice.map((h) => h._finish()) };
}

export function findText(doc, query, { maxResults = 20, positions = true } = {}) {
  const q = normalizeQuery(query);
  if (!q) return [];
  let { text, map } = buildIndex(doc);
  let needle = q; let isLoose = false;
  if (text.indexOf(q) < 0) {
    const loose = [...q].filter((g) => /[\p{L}\p{N}]/u.test(g)).join('');
    if (loose.length < 12) return [];
    ({ text, map } = buildLooseIndex(doc));
    needle = loose; isLoose = true;
  }
  const hits = [];
  let from = 0;
  while (hits.length < maxResults) {
    const i = text.indexOf(needle, from);
    if (i < 0) break;
    const end = i + needle.length; // exclusive
    // collect covered chars per node
    const perNode = new Map();
    for (let k = i; k < end; k++) {
      const m = map[k]; if (!m) continue;
      const cur = perNode.get(m[0]);
      if (!cur) perNode.set(m[0], { start: m[1], end: m[1] + 1 }); else { cur.end = m[1] + 1; }
    }
    const spans = [...perNode.entries()].map(([ti, r]) => ({ ...doc._textNodes[ti], start: r.start, end: r.end }));
    hits.push({ spans, ctx: [Math.max(0, i - 70), Math.min(text.length, end + 70)], at: i });
    from = end;
  }
  const ctxText = isLoose ? null : text;
  if (!positions) return hits.map((h) => ({ _finish: () => finishHit(doc, h, ctxText) }));
  return hits.map((h) => finishHit(doc, h, ctxText));
}

function finishHit(doc, h, normText) {
  const matched = h.spans.map((s) => s.node.text.slice(s.start, s.end)).join(' ').replace(/\s+/g, ' ').trim();
  const position = spansToPosition(h.spans);
  const out = { text: matched, context: normText ? normText.slice(h.ctx[0], h.ctx[1]) : undefined, position };
  if (position) {
    out.pageIndex = position.pageIndex;
    out.pageLabel = doc.catalog.pages[position.pageIndex]?.label ?? String(position.pageIndex + 1);
    out.sortIndex = sortIndex(doc, position, h.spans[0]);
  } else out.problem = 'Match spans more than two adjacent pages or has no geometry; cannot be annotated.';
  return out;
}

function spansToPosition(spans) {
  const groups = new Map(); // pageIndex -> Map(groupIdx -> rects[])
  let g = 0; let prevBlock = null;
  const add = (page, gi, rect) => {
    if (!groups.has(page)) groups.set(page, new Map());
    const m = groups.get(page); if (!m.has(gi)) m.set(gi, []); m.get(gi).push(rect);
  };
  for (const s of spans) {
    const bi = s.blockRef[0];
    if (prevBlock !== null && bi > prevBlock + 1) g++;
    prevBlock = bi;
    const rd = runData(s.node);
    if (rd) {
      let ri = 0;
      for (let ci = 0; ci < s.node.text.length && ri < rd.length; ci++) {
        if (isWs(s.node.text[ci])) continue;
        const run = rd[ri++];
        if (ci >= s.start && ci < s.end) add(run.pageIndex, g, run.rect);
      }
    } else {
      const pr = s.node.anchor?.pageRects?.length ? s.node.anchor.pageRects : (s.node.text.trim() ? s.block.anchor?.pageRects || [] : []);
      for (const r of pr) add(r[0], g, r.slice(1, 5));
    }
  }
  if (!groups.size) return null;
  const pages = [...groups.keys()].sort((a, b) => a - b);
  if (pages.length > 2 || (pages.length === 2 && pages[1] !== pages[0] + 1)) return null;
  const rectsFor = (p) => [...groups.get(p).values()].flatMap(mergeLineRects);
  const pos = { pageIndex: pages[0], rects: rectsFor(pages[0]) };
  if (pages.length > 1) pos.nextPageRects = rectsFor(pages[1]);
  return pos;
}

function mergeLineRects(rects) {
  const merged = []; let cur = null;
  for (const r of rects) {
    if (cur && sameLine(cur, r)) { cur[0] = Math.min(cur[0], r[0]); cur[1] = Math.min(cur[1], r[1]); cur[2] = Math.max(cur[2], r[2]); cur[3] = Math.max(cur[3], r[3]); }
    else { cur = [...r]; merged.push(cur); }
  }
  return merged;
}
function sameLine(a, b) {
  const overlap = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  const minH = Math.max(0.001, Math.min(a[3] - a[1], b[3] - b[1]));
  return overlap / minH >= 0.6;
}

// Port of PDFPositionMapper.getSortIndex (offset = count of non-whitespace chars on the page before the range start)
function sortIndex(doc, position, firstSpan) {
  const { pageIndex } = position;
  const page = doc.catalog.pages[pageIndex];
  const top = Math.max(0, (page?.viewRect ? page.viewRect[3] - page.viewRect[1] : 0) - Math.max(...position.rects.map((r) => r[3])));
  let offset = 0;
  const startKey = [...firstSpan.ref, firstSpan.start];
  for (const tn of doc._textNodes) {
    const cmp = cmpRef(tn.ref, firstSpan.ref);
    if (cmp > 0) break;
    const rd = runData(tn.node);
    let ri = 0;
    for (let ci = 0; ci < tn.node.text.length; ci++) {
      if (isWs(tn.node.text[ci])) continue;
      const run = rd?.[ri++];
      if (cmp === 0 && ci >= startKey[startKey.length - 1]) break;
      if (run && run.pageIndex === pageIndex) offset++;
    }
  }
  const pad = (n, w) => String(n).slice(0, w).padStart(w, '0');
  return `${pad(pageIndex, 5)}|${pad(offset, 6)}|${pad(Math.floor(top), 5)}`;
}
function cmpRef(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}
