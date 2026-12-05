#!/usr/bin/env node
// Dependency-free stdio MCP server for Zotero's local API (read-only).
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSDT, findText, findTextPage } from './sdt-locate.mjs';
import { zfetch, raiseIfWaiting } from './zotero-launch.mjs';
import { loadZoteroSDTModule } from './zotero-runtime.mjs';
import fs from 'node:fs';
import os from 'node:os';
import { createHash } from 'node:crypto';

const BASE = (process.env.ZOTERO_LOCAL_API || 'http://127.0.0.1:23119/api').replace(/\/$/, '');
const SCOPE = process.env.ZOTERO_SCOPE || 'users/0'; // or groups/<id>
// Only ever talk to Zotero on this computer.
{
  let u; try { u = new URL(BASE); } catch { throw new Error(`ZOTERO_LOCAL_API is not a URL: ${BASE}`); }
  if (u.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) {
    process.stderr.write(`Refusing ZOTERO_LOCAL_API=${BASE}: only http://127.0.0.1, localhost or [::1] are allowed.\n`); process.exit(1);
  }
  if (!/^(users\/\d+|groups\/\d+)$/.test(SCOPE)) { process.stderr.write(`Invalid ZOTERO_SCOPE=${SCOPE}\n`); process.exit(1); }
}
// Read-only mode (userConfig allow_writes=false): write tools are hidden and refused.
const ALLOW_WRITES = !/^(false|0|no|off)$/i.test(String(process.env.CLAUDE_PLUGIN_OPTION_ALLOW_WRITES ?? 'true').trim());
const H = { 'Zotero-API-Version': '3' };

async function z(path, params = {}, raw = false) {
  const url = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  let res;
  res = await zfetch(BASE, url, { headers: H });
  const text = await res.text();
  if (res.status === 403) throw new Error('Zotero local API is disabled. Enable Settings > Advanced > "Allow other applications on this computer to communicate with Zotero".');
  if (!res.ok) throw new Error(`Zotero ${res.status}: ${text.slice(0, 300)}`);
  return raw ? text : JSON.parse(text);
}


// ---------- write support (Zotero 10+) ----------
// Zotero shows its own Allow / Always Allow / Deny dialog for each authorization request.
import { randomBytes } from 'node:crypto';
const APP_NAME = process.env.ZOTERO_APP_NAME || 'Claude (DocMarker plugin)';
let serverId = null;
let writeKey = null;

async function getServerId() {
  if (serverId) return serverId;
  let res;
  res = await zfetch(BASE, BASE + '/', { headers: H, timeoutMs: 10000 });
  if (res.status === 403) throw new Error('Zotero local API is disabled (Settings > Advanced > "Allow other applications...").');
  serverId = res.headers.get('zotero-server-id');
  if (!serverId) throw new Error('This Zotero version does not report Zotero-Server-ID; writes need Zotero 10+.');
  return serverId;
}

async function authorize() {
  const sid = await getServerId();
  let res;
  try {
  // Brings Zotero to the front only if its approval dialog is actually waiting (not with "Always Allow").
  res = await raiseIfWaiting(zfetch(BASE, BASE + '/local/authorize', {
    method: 'POST', headers: { ...H, 'Content-Type': 'application/json', 'Zotero-Server-ID': sid },
    body: JSON.stringify({ appName: APP_NAME }), timeoutMs: 180000, // waits for the user to click in Zotero
  }));
  } catch (e) {
    if (e?.name === 'TimeoutError' || /aborted due to timeout/i.test(e?.message)) throw new Error('No answer in Zotero\'s approval dialog within 3 minutes, so nothing was changed. Look for the dialog in the Zotero window and try again.');
    throw e;
  }
  if (res.status === 403) throw new Error('Write denied: you clicked Deny in the Zotero dialog. Nothing was changed.');
  if (res.status === 429) throw new Error(`Too many authorization prompts (Zotero allows 5 per minute); retry in ${res.headers.get('retry-after') || 60}s.`);
  if (!res.ok) throw new Error(`Authorization failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  writeKey = j.key;
  return j;
}

async function zw(method, path, body, extra = {}) {
  const sid = await getServerId();
  const go = async () => {
    const headers = { ...H, 'Zotero-Server-ID': sid, 'Zotero-API-Key': writeKey, ...extra };
    const isForm = body instanceof URLSearchParams;
    if (body !== undefined) headers['Content-Type'] = isForm ? 'application/x-www-form-urlencoded' : 'application/json';
    return zfetch(BASE, `${BASE}/${path}`, { method, headers, body: body === undefined ? undefined : (isForm ? body.toString() : JSON.stringify(body)), timeoutMs: 30000 });
  };
  if (!writeKey) await authorize();
  let res = await go();
  if (res.status === 401) { await authorize(); res = await go(); } // single-use or revoked key
  const text = await res.text();
  if (res.status === 401) throw new Error('Zotero refused the write authorization.');
  if (res.status === 412) {
    if (/server/i.test(text)) { serverId = null; throw new Error('Zotero instance changed (412). Retry.'); }
    const e = new Error('Version conflict (412): the item changed since it was read.'); e.conflict = true; throw e;
  }
  if (!res.ok) throw new Error(`Zotero ${res.status} on ${method} ${path}: ${text.slice(0, 400)}`);
  return { status: res.status, version: res.headers.get('last-modified-version'), json: text ? JSON.parse(text) : null };
}

const token = () => randomBytes(16).toString('hex');
function checkWriteResult(r, what) {
  const j = r.json || {};
  if (j.failed && Object.keys(j.failed).length) throw new Error(`${what} failed: ${JSON.stringify(j.failed)}`);
  return j;
}
async function getItemRaw(key) { return z(`${SCOPE}/items/${key}`); }
async function patchItem(key, patch, retried = false) {
  const cur = await getItemRaw(key);
  try {
    const r = await zw('PATCH', `${SCOPE}/items/${key}`, patch, { 'If-Unmodified-Since-Version': String(cur.version) });
    return { key, status: r.status, newVersion: r.version };
  } catch (e) { if (e.conflict && !retried) return patchItem(key, patch, true); throw e; }
}

const normColor = (c) => { const v = (c || '#ffd400').trim().toLowerCase(); if (!/^#[a-f0-9]{6}$/.test(v)) throw new Error(`Invalid color "${c}": use 6-digit hex like #ffd400.`); return v; };
// Several changes in ONE write request (one Zotero approval). Each change is either
// { create: {...} } or { key, patch: {...} }; updates carry the item's current version.
// Updates that hit a version conflict (412) are re-read and retried once in a second request.
async function writeBatch(changes, what) {
  if (changes.length > 50) throw new Error(`${what}: at most 50 changes per call (Zotero limit).`);
  const build = async (list) => Promise.all(list.map(async (c) => {
    if (c.create) return c.create;
    const cur = await getItemRaw(c.key);
    return { key: c.key, version: cur.version, ...(typeof c.patch === 'function' ? c.patch(cur.data) : c.patch) };
  }));
  const results = new Array(changes.length);
  let pending = changes.map((c, i) => ({ c, i }));
  for (let attempt = 0; attempt < 2 && pending.length; attempt++) {
    const r = await zw('POST', `${SCOPE}/items`, await build(pending.map((p) => p.c)), { 'Zotero-Write-Token': token() });
    const j = r.json || {}; const retry = [];
    pending.forEach((p, n) => {
      const ok = j.success?.[n] ?? (j.unchanged?.[n] !== undefined ? j.unchanged[n] : undefined);
      const fail = j.failed?.[n];
      if (ok !== undefined) results[p.i] = { ok: true, key: ok, unchanged: j.unchanged?.[n] !== undefined };
      else if (fail?.code === 412 && attempt === 0 && !p.c.create) retry.push(p);
      else results[p.i] = { ok: false, error: fail ? `${fail.code}: ${fail.message}` : 'no result from Zotero' };
    });
    pending = retry;
  }
  return results;
}

// Two PDF positions cover the same text if they are on the same page and their areas mostly overlap.
function samePlace(posJson, pos) {
  let p; try { p = JSON.parse(posJson || '{}'); } catch { return false; }
  if (p.pageIndex !== pos.pageIndex || !p.rects?.length || !pos.rects?.length) return false;
  const area = (r) => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
  const inter = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  let shared = 0; for (const a of p.rects) for (const b of pos.rects) shared += inter(a, b);
  const smaller = Math.min(p.rects.reduce((t, r) => t + area(r), 0), pos.rects.reduce((t, r) => t + area(r), 0));
  return smaller > 0 && shared / smaller >= 0.7;
}

const asCreators = (cs) => (cs || []).map((c) => typeof c === 'string'
  ? (c.includes(',') ? { creatorType: 'author', lastName: c.split(',')[0].trim(), firstName: c.split(',').slice(1).join(',').trim() } : { creatorType: 'author', name: c })
  : c);

// ---------- locating text in PDFs via Zotero's SDT cache ----------
async function resolvePdf(key) {
  const it = await getItemRaw(key); const d = it.data;
  if (d.itemType === 'attachment') { if (d.contentType !== 'application/pdf') throw new Error('That attachment is not a PDF.'); return it.key; }
  const ch = await z(`${SCOPE}/items/${key}/children`);
  const pdfs = ch.filter((c) => c.data.itemType === 'attachment' && c.data.contentType === 'application/pdf');
  if (!pdfs.length) throw new Error('This item has no PDF attachment.');
  if (pdfs.length > 1) throw new Error(`Item has ${pdfs.length} PDFs; pass one attachment key: ${pdfs.map((c) => `${c.key} (${c.data.filename || c.data.title})`).join(', ')}`);
  return pdfs[0].key;
}
async function loadDocFor(attKey) {
  const url = (await z(`${SCOPE}/items/${attKey}/file/view/url`, {}, true)).trim();
  if (!url.startsWith('file:')) throw new Error('Could not resolve the PDF file on disk.');
  const dir = path.dirname(fileURLToPath(url));
  let cacheFile = path.join(dir, '.zotero-sdt-cache');
  if (path.basename(dir) !== attKey) { // linked file: Zotero keeps its cache in <data dir>/storage/<key>/
    const dataDirs = [process.env.ZOTERO_DATA_DIR, path.join(os.homedir(), 'Zotero')].filter(Boolean);
    cacheFile = dataDirs.map((d) => path.join(d, 'storage', attKey, '.zotero-sdt-cache')).find((f) => fs.existsSync(f)) || cacheFile;
  }
  const doc = await loadSDT(cacheFile);
  if (!doc) throw new Error('Zotero has not generated the reading-mode text (SDT) for this PDF yet. Open the PDF in Zotero\'s reading mode once, then retry.');
  return doc;
}

// Paged list: returns { total, start, returned, nextStart, results }. nextStart is null on the last page.
async function zList(path, params, { start = 0, limit }) {
  start = Number.isInteger(start) && start > 0 ? start : 0;
  const url = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries({ ...params, start: start || undefined, limit })) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  let res;
  res = await zfetch(BASE, url, { headers: H });
  const text = await res.text();
  if (res.status === 403) throw new Error('Zotero local API is disabled. Enable Settings > Advanced > "Allow other applications on this computer to communicate with Zotero".');
  if (!res.ok) throw new Error(`Zotero ${res.status}: ${text.slice(0, 300)}`);
  const items = JSON.parse(text);
  const total = Number(res.headers.get('total-results') ?? items.length);
  return { items, total, start: start || 0 };
}
function page({ items, total, start }, map) {
  const results = items.map(map); const end = start + results.length;
  return { total, start, returned: results.length, nextStart: end < total ? end : null, results };
}
const pageProps = (def, max) => ({ limit: { type: 'integer', description: `Results per page (default ${def}, max ${max})` }, start: { type: 'integer', description: 'Offset to continue from; pass the previous result\'s nextStart' } });
const clamp = (v, def, max) => Math.max(1, Math.min(Number.isInteger(v) ? v : def, max));

// ---------- collections by path ----------
const KEY_CHARS = '23456789ABCDEFGHIJKLMNPQRSTUVWXYZ'; // Zotero's key alphabet
const newKey = () => Array.from(randomBytes(8), (b) => KEY_CHARS[b % KEY_CHARS.length]).join('');

// "Parent/Child/Grandchild" -> { key, path, created: [...] }. Names match case-insensitively.
// With create, missing levels are created in one write (one Zotero approval).
async function resolveCollectionPath(pathStr, { create = false } = {}) {
  const parts = String(pathStr).split('/').map((x) => x.trim()).filter(Boolean);
  if (!parts.length) throw new Error('collectionPath is empty.');
  const all = await z(`${SCOPE}/collections`);
  let parent = false; const trail = [];
  for (let i = 0; i < parts.length; i++) {
    const kids = all.filter((c) => (c.data.parentCollection || false) === parent && c.data.name.toLowerCase() === parts[i].toLowerCase());
    if (kids.length > 1) throw new Error(`"${[...trail, parts[i]].join('/')}" matches ${kids.length} collections (${kids.map((c) => c.key).join(', ')}); pass collection with one key.`);
    if (kids.length === 1) { parent = kids[0].key; trail.push(kids[0].data.name); continue; }
    const missing = parts.slice(i);
    if (!create) {
      const near = all.filter((c) => (c.data.parentCollection || false) === parent).map((c) => c.data.name).slice(0, 30);
      throw new Error(`No collection "${missing[0]}" under "${trail.join('/') || '(top level)'}". Existing: ${near.join(', ') || '(none)'}. Pass createMissing: true to create it.`);
    }
    const toCreate = []; let p = parent;
    for (const name of missing) { const key = newKey(); toCreate.push({ key, version: 0, name, parentCollection: p }); p = key; }
    const r = await zw('POST', `${SCOPE}/collections`, toCreate, { 'Zotero-Write-Token': token() });
    checkWriteResult(r, 'create collections');
    return { key: p, path: [...trail, ...missing].join('/'), created: toCreate.map((c) => ({ key: c.key, name: c.name })) };
  }
  return { key: parent, path: trail.join('/'), created: [] };
}
async function collectionFromArgs(a, { required = true } = {}) {
  if (a.collection) return { key: a.collection, created: [] };
  if (a.collectionPath) return resolveCollectionPath(a.collectionPath, { create: !!a.createMissing });
  if (required) throw new Error('Pass collection (key) or collectionPath ("Parent/Child").');
  return null;
}

// ---------- local files ----------
const IMPORT_TYPES = { pdf: 'application/pdf', epub: 'application/epub+zip', html: 'text/html', htm: 'text/html', txt: 'text/plain', md: 'text/markdown', rtf: 'application/rtf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', djvu: 'image/vnd.djvu' };
// Refuse anything that isn't an ordinary document, so text planted in a PDF can't get Claude to put
// e.g. ~/.ssh keys into a library that syncs to zotero.org.
function checkImportPath(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p)) throw new Error(`Not an absolute path: ${p}`);
  const real = fs.realpathSync(p);
  if (real.split(path.sep).some((seg) => seg.startsWith('.') && seg.length > 1)) throw new Error(`Refusing hidden file or folder: ${p}`);
  const st = fs.statSync(real);
  if (!st.isFile()) throw new Error(`Not a file: ${p}`);
  const ext = path.extname(real).slice(1).toLowerCase();
  const contentType = IMPORT_TYPES[ext];
  if (!contentType) throw new Error(`Unsupported file type .${ext || '(none)'}: ${p}. Allowed: ${Object.keys(IMPORT_TYPES).join(', ')}`);
  return { real, st, contentType, filename: path.basename(real) };
}

async function uploadFile(key, f) {
  const bytes = fs.readFileSync(f.real);
  const md5 = createHash('md5').update(bytes).digest('hex');
  const form = new URLSearchParams({ md5, filename: f.filename, filesize: String(bytes.length), mtime: String(Math.round(f.st.mtimeMs)) });
  const auth = await zw('POST', `${SCOPE}/items/${key}/file`, form, { 'If-None-Match': '*' });
  if (auth.json?.exists) return;
  const up = await zfetch(BASE, auth.json.url, { method: 'POST', headers: { 'Content-Type': auth.json.contentType || f.contentType }, body: bytes, timeoutMs: 120000 });
  if (up.status !== 201) throw new Error(`upload failed (${up.status}): ${(await up.text()).slice(0, 200)}`);
  await zw('POST', `${SCOPE}/items/${key}/file`, new URLSearchParams({ upload: auth.json.uploadKey }), { 'If-None-Match': '*' });
}

const slim = (i) => {
  const d = i.data || {};
  return {
    key: i.key, itemType: d.itemType, title: d.title || d.note?.replace(/<[^>]+>/g, '').slice(0, 80),
    creators: (d.creators || []).map((c) => c.name || [c.firstName, c.lastName].filter(Boolean).join(' ')),
    date: d.date, publication: d.publicationTitle || d.proceedingsTitle || d.bookTitle || d.publisher,
    doi: d.DOI, url: d.url, tags: (d.tags || []).map((t) => t.tag), collections: d.collections,
    numChildren: i.meta?.numChildren,
  };
};

const TOOLS = [
  { name: 'zotero_status', description: 'Setup check. Run this first, and whenever another tool fails to reach Zotero. Checks that Zotero is installed and running (starting it if allowed), that its local API is enabled, the Zotero version (changes need Zotero 10+), access to the library and to the reading-mode text used for highlighting. Each failed check comes with step-by-step fix instructions for this operating system, written for non-technical users.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const os_ = process.platform === 'darwin' ? 'macOS' : process.platform === 'win32' ? 'Windows' : 'Linux';
      const settingsMenu = os_ === 'macOS' ? 'In the menu bar click "Zotero" → "Settings…" (or press ⌘ and comma)' : 'In the Zotero window click "Edit" → "Settings"';
      const checks = []; const add = (check, ok, detail, fix) => checks.push({ check, ok, detail, ...(ok ? {} : { fix }) });
      let res = null; let text = '';
      try { res = await zfetch(BASE, BASE + '/', { headers: H, timeoutMs: 10000 }); text = await res.text(); }
      catch (e) {
        add('Zotero app running', false, e.message, [
          'If Zotero is not installed: download it from https://www.zotero.org/download/ and install it like any other app' + (os_ === 'macOS' ? ' (drag Zotero into the Applications folder).' : os_ === 'Windows' ? ' (run the installer and keep the default folder).' : ' (follow the Linux instructions on that page).'),
          'Open Zotero once yourself and wait until its window appears.',
          'Then ask Claude to check again.']);
        return { ready: false, os: os_, checks };
      }
      add('Zotero app running', true, `Zotero answered on ${new URL(BASE).host}.`);
      const version = res.headers.get('x-zotero-version') || 'unknown';
      if (res.status === 403) {
        add('Local API enabled', false, 'Zotero is running, but "Allow other applications on this computer to communicate with Zotero" is off.', [
          `${settingsMenu}.`, 'Click "Advanced" at the top (or left) of the Settings window.', 'Under "Miscellaneous", tick "Allow other applications on this computer to communicate with Zotero".', 'Close Settings, then ask Claude to check again.']);
        return { ready: false, os: os_, zoteroVersion: version, checks };
      }
      add('Local API enabled', res.ok, res.ok ? 'Enabled.' : `Unexpected answer ${res.status}: ${text.slice(0, 120)}`, ['Restart Zotero and try again. If it keeps failing, update Zotero (Help → Check for Updates).']);
      const major = parseInt(version, 10);
      const canWrite = !!res.headers.get('zotero-server-id');
      add('Zotero version', major >= 7, `Zotero ${version}.`, ['Update Zotero: Help → "Check for Updates…", or download the latest version from https://www.zotero.org/download/.']);
      add('Changes allowed by Zotero', canWrite || !ALLOW_WRITES, canWrite ? 'This Zotero version accepts changes (each one needs your approval in Zotero).' : (ALLOW_WRITES ? 'This Zotero version is read-only for other apps: searching and reading work, but adding notes, tags, highlights or files needs Zotero 10 or later.' : 'Read-only mode is on in DocMarker\'s settings.'),
        ['Update Zotero to version 10 or later (Help → "Check for Updates…") to let Claude add notes, tags, highlights and files.']);
      try {
        const col = await zList(`${SCOPE}/collections`, {}, { limit: 1 });
        const items = await zList(`${SCOPE}/items/top`, {}, { limit: 1 });
        add('Library access', true, `${items.total} items and ${col.total} collections in ${SCOPE === 'users/0' ? 'My Library' : SCOPE}.`);
      } catch (e) { add('Library access', false, e.message, ['Restart Zotero and try again.']); }
      try { loadZoteroSDTModule(); add('Reading-mode text (for highlighting)', true, 'Available. A PDF must have been opened in Zotero once before its text can be highlighted.'); }
      catch (e) { add('Reading-mode text (for highlighting)', false, e.message, ['Update Zotero to the latest version. Everything except highlighting text still works.']); }
      const required = ['Zotero app running', 'Local API enabled', 'Zotero version', 'Library access'];
      return { ready: checks.filter((c) => required.includes(c.check)).every((c) => c.ok), os: os_, zoteroVersion: version, settings: { allow_writes: ALLOW_WRITES, auto_launch: !/^(false|0|no|off)$/i.test(String(process.env.CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH ?? 'true').trim()) }, checks };
    } },
  { name: 'zotero_search', description: 'Search top-level items. q matches title/creator/year; qmode "everything" also searches full text and notes. Paged: if nextStart is not null, call again with start=nextStart to get the rest.',
    inputSchema: { type: 'object', properties: { q: { type: 'string' }, qmode: { enum: ['titleCreatorYear', 'everything'] }, tag: { type: 'string' }, itemType: { type: 'string', description: 'e.g. journalArticle, book' }, sort: { enum: ['dateAdded', 'dateModified', 'title', 'creator', 'date'] }, direction: { enum: ['asc', 'desc'] }, ...pageProps(25, 100) } },
    run: async (a) => page(await zList(`${SCOPE}/items/top`, { q: a.q, qmode: a.qmode, tag: a.tag, itemType: a.itemType, sort: a.sort || 'dateAdded', direction: a.direction || 'desc' }, { start: a.start, limit: clamp(a.limit, 25, 100) }), slim) },
  { name: 'zotero_get_item', description: 'Get full metadata (abstract, all fields) for one item by key.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] },
    run: async (a) => (await z(`${SCOPE}/items/${a.key}`)).data },
  { name: 'zotero_item_children', description: 'List child items: for a regular item its notes and attachments (PDFs); plus the annotations (highlights, underlines, notes, ink) on its PDFs; for a PDF attachment key, the annotations of that PDF. Use itemType to list only one kind. Notes longer than noteChars are cut and marked noteTruncated (get the whole note with zotero_get_item). Paged: if nextStart is not null, call again with start=nextStart.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, itemType: { enum: ['note', 'attachment', 'annotation'], description: 'Only this kind of child' }, noteChars: { type: 'integer', description: 'Max characters of each note (default 1500, max 20000)' }, ...pageProps(100, 500) }, required: ['key'] },
    run: async (a) => {
      // Zotero's /children leaves out annotations unless itemType=annotation is asked for explicitly.
      const path = `${SCOPE}/items/${a.key}/children`;
      let kids;
      if (a.itemType) kids = await z(path, { itemType: a.itemType });
      else {
        const [plain, anns] = await Promise.all([z(path), z(path, { itemType: 'annotation' })]);
        const seen = new Set(plain.map((c) => c.key));
        kids = [...plain, ...anns.filter((c) => !seen.has(c.key))];
      }
      const start = Number.isInteger(a.start) && a.start > 0 ? a.start : 0;
      const limit = clamp(a.limit, 100, 500); const nc = clamp(a.noteChars, 1500, 20000);
      return page({ items: kids.slice(start, start + limit), total: kids.length, start }, (c) => {
        const note = c.data.note?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        return { key: c.key, itemType: c.data.itemType, title: c.data.title || c.data.filename, contentType: c.data.contentType,
          note: note?.slice(0, nc), noteTruncated: note && note.length > nc ? true : undefined,
          annotationType: c.data.annotationType, annotationText: c.data.annotationText, annotationComment: c.data.annotationComment, pageLabel: c.data.annotationPageLabel };
      });
    } },
  { name: 'zotero_list_collections', description: 'List collections (folders) with item counts. Without parent: every collection in the library, including subcollections; top=true for top-level only. parent=<key> lists its direct subcollections. q filters by name (case-insensitive). Paged: if nextStart is not null, call again with start=nextStart.',
    inputSchema: { type: 'object', properties: { parent: { type: 'string' }, top: { type: 'boolean' }, q: { type: 'string', description: 'Name contains (case-insensitive)' }, ...pageProps(200, 500) } },
    run: async (a) => {
      const path = a.parent ? `${SCOPE}/collections/${a.parent}/collections` : a.top ? `${SCOPE}/collections/top` : `${SCOPE}/collections`;
      const map = (c) => ({ key: c.key, name: c.data.name, parent: c.data.parentCollection || null, numItems: c.meta?.numItems, numCollections: c.meta?.numCollections });
      const limit = clamp(a.limit, 200, 500);
      if (a.q) { // filter needs the full list; the local API returns it in one response
        const all = await zList(path, { sort: 'title' }, {});
        const needle = a.q.toLowerCase();
        const hits = all.items.filter((c) => (c.data.name || '').toLowerCase().includes(needle));
        const start = Number.isInteger(a.start) && a.start > 0 ? a.start : 0;
        return page({ items: hits.slice(start, start + limit), total: hits.length, start }, map);
      }
      return page(await zList(path, { sort: 'title' }, { start: a.start, limit }), map);
    } },
  { name: 'zotero_collection_items', description: 'List top-level items in a collection. Paged: if nextStart is not null, call again with start=nextStart.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, ...pageProps(50, 100) }, required: ['key'] },
    run: async (a) => page(await zList(`${SCOPE}/collections/${a.key}/items/top`, {}, { start: a.start, limit: clamp(a.limit, 50, 100) }), slim) },
  { name: 'zotero_list_tags', description: 'List tags in the library, optionally filtered by text q. Paged: if nextStart is not null, call again with start=nextStart.',
    inputSchema: { type: 'object', properties: { q: { type: 'string' }, ...pageProps(100, 500) } },
    run: async (a) => page(await zList(`${SCOPE}/tags`, { q: a.q }, { start: a.start, limit: clamp(a.limit, 100, 500) }), (t) => t.tag) },
  { name: 'zotero_cite', description: 'Format one or more items (comma-separated keys) as a bibliography in a CSL style (apa, chicago-note-bibliography, ieee, ...) or export as bibtex/biblatex/ris/csljson.',
    inputSchema: { type: 'object', properties: { keys: { type: 'string' }, format: { enum: ['bib', 'bibtex', 'biblatex', 'ris', 'csljson'] }, style: { type: 'string', description: 'CSL style id for format=bib; default apa' } }, required: ['keys'] },
    run: async (a) => {
      const f = a.format || 'bib';
      const t = await z(`${SCOPE}/items`, { itemKey: a.keys, format: f, style: f === 'bib' ? a.style || 'apa' : undefined }, true);
      return f === 'bib' ? t.replace(/<[^>]+>/g, '').replace(/\n\s*\n/g, '\n').trim() : t.trim();
    } },
  { name: 'zotero_fulltext', description: 'Get Zotero\'s indexed full text for a PDF attachment item key (use zotero_item_children to find attachment keys).',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, offset: { type: 'integer', description: 'Character offset to continue from; pass the previous nextOffset' }, maxChars: { type: 'integer', description: 'Characters per call (default 20000, max 100000)' } }, required: ['key'] },
    run: async (a) => {
      const r = await z(`${SCOPE}/items/${a.key}/fulltext`);
      const text = r.content || ''; const off = Number.isInteger(a.offset) && a.offset > 0 ? a.offset : 0;
      const n = clamp(a.maxChars, 20000, 100000); const end = Math.min(text.length, off + n);
      const out = { totalChars: text.length, offset: off, nextOffset: end < text.length ? end : null, indexedPages: r.indexedPages, totalPages: r.totalPages, content: text.slice(off, end) };
      if (r.totalPages && r.indexedPages < r.totalPages) out.warning = `Zotero indexed only ${r.indexedPages} of ${r.totalPages} pages (Zotero's full-text indexing limit). zotero_find_in_pdf searches every page.`;
      return out;
    } },

  // ----- write tools (each triggers Zotero's own approval dialog unless "Always Allow" was chosen) -----
  { name: 'zotero_create_item', description: 'WRITE. Create a new item. itemType e.g. journalArticle, book, conferencePaper, webpage; fields are Zotero field names (title, DOI, url, date, publicationTitle, abstractNote...). creators: array of "Last, First" strings or {creatorType,firstName,lastName}. Zotero asks the user to approve the write.',
    inputSchema: { type: 'object', properties: { itemType: { type: 'string' }, fields: { type: 'object' }, creators: { type: 'array' }, tags: { type: 'array', items: { type: 'string' } }, collections: { type: 'array', items: { type: 'string' }, description: 'Collection keys' } }, required: ['itemType', 'fields'] },
    run: async (a) => {
      const item = { itemType: a.itemType, ...a.fields, creators: asCreators(a.creators), tags: (a.tags || []).map((t) => ({ tag: t })), collections: a.collections || [] };
      const r = await zw('POST', `${SCOPE}/items`, [item], { 'Zotero-Write-Token': token() });
      const j = checkWriteResult(r, 'create_item');
      return { created: j.success, library: SCOPE };
    } },
  { name: 'zotero_update_item', description: 'WRITE. Change fields of an existing item (PATCH: only the given fields change). Set a field to "" to clear it.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, fields: { type: 'object' } }, required: ['key', 'fields'] },
    run: async (a) => { const f = { ...a.fields }; if (f.annotationColor) f.annotationColor = normColor(f.annotationColor); return patchItem(a.key, f); } },
  { name: 'zotero_add_tags', description: 'WRITE. Add tags to up to 50 items (existing tags are kept). All items are changed in one write, so Zotero asks for approval once.',
    inputSchema: { type: 'object', properties: { keys: { type: 'array', items: { type: 'string' }, maxItems: 50 }, tags: { type: 'array', items: { type: 'string' } } }, required: ['keys', 'tags'] },
    run: async (a) => {
      const res = await writeBatch(a.keys.map((key) => ({ key, patch: (d) => { const have = new Set((d.tags || []).map((t) => t.tag)); return { tags: [...(d.tags || []), ...a.tags.filter((t) => !have.has(t)).map((tag) => ({ tag }))] }; } })), 'add_tags');
      return { updated: a.keys.filter((_, n) => res[n].ok), failed: a.keys.map((k, n) => res[n].ok ? null : { key: k, error: res[n].error }).filter(Boolean) };
    } },
  { name: 'zotero_add_to_collection', description: 'WRITE. Put up to 50 items into a collection or subcollection (existing memberships are kept). Target: collection key, or collectionPath "Parent/Child" (createMissing creates missing subcollections). removeFrom=<collection key> moves the items out of that collection instead of copying. One write, one Zotero approval (plus one if subcollections are created).',
    inputSchema: { type: 'object', properties: { keys: { type: 'array', items: { type: 'string' }, maxItems: 50 }, collection: { type: 'string', description: 'Collection key' }, collectionPath: { type: 'string' }, createMissing: { type: 'boolean' }, removeFrom: { type: 'string', description: 'Collection key to remove the items from (move)' } }, required: ['keys'] },
    run: async (a) => {
      const target = await collectionFromArgs(a);
      if (a.removeFrom && a.removeFrom === target.key) throw new Error('removeFrom is the target collection.');
      const res = await writeBatch(a.keys.map((key) => ({ key, patch: (d) => ({ collections: [...new Set([...(d.collections || []).filter((c) => c !== a.removeFrom), target.key])] }) })), 'add_to_collection');
      return { collection: target.key, collectionPath: target.path, createdCollections: target.created.length ? target.created : undefined, movedFrom: a.removeFrom,
        updated: a.keys.filter((_, n) => res[n].ok), failed: a.keys.map((k, n) => res[n].ok ? null : { key: k, error: res[n].error }).filter(Boolean) };
    } },
  { name: 'zotero_create_collection', description: 'WRITE. Create a collection, optionally inside a parent collection.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' }, parent: { type: 'string', description: 'Parent collection key' } }, required: ['name'] },
    run: async (a) => { const r = await zw('POST', `${SCOPE}/collections`, [{ name: a.name, parentCollection: a.parent || false }], { 'Zotero-Write-Token': token() }); return { created: checkWriteResult(r, 'create_collection').success }; } },
  { name: 'zotero_add_note', description: 'WRITE. Add a child note (HTML or plain text) to an item.',
    inputSchema: { type: 'object', properties: { parentKey: { type: 'string' }, note: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } }, required: ['parentKey', 'note'] },
    run: async (a) => { const html = /<\w+/.test(a.note) ? a.note : `<p>${a.note.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`; const r = await zw('POST', `${SCOPE}/items`, [{ itemType: 'note', parentItem: a.parentKey, note: html, tags: (a.tags || []).map((t) => ({ tag: t })) }], { 'Zotero-Write-Token': token() }); return { created: checkWriteResult(r, 'add_note').success }; } },
  { name: 'zotero_add_annotation', description: 'WRITE. Add an annotation to a PDF attachment (parentKey = attachment key from zotero_item_children, not the parent article). type "note" = sticky-note comment at a point (x,y in PDF points, origin bottom-left; default near top-left). type "highlight"/"underline" need rects: [[x1,y1,x2,y2],...] in PDF points covering the text on that page; this plugin cannot locate text itself, so only use highlight/underline when the user or a tool gave real coordinates.',
    inputSchema: { type: 'object', properties: { parentKey: { type: 'string', description: 'PDF attachment item key' }, type: { enum: ['note', 'highlight', 'underline'] }, pageIndex: { type: 'integer', description: '0-based page index' }, pageLabel: { type: 'string', description: 'Printed page label; defaults to pageIndex+1' }, text: { type: 'string', description: 'Highlighted text (highlight/underline)' }, comment: { type: 'string' }, color: { type: 'string', description: 'Hex like #ffd400 (default yellow)' }, rects: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, x: { type: 'number' }, y: { type: 'number' }, tags: { type: 'array', items: { type: 'string' } } }, required: ['parentKey', 'type', 'pageIndex'] },
    run: async (a) => {
      const att = await getItemRaw(a.parentKey);
      if (att.data.itemType !== 'attachment' || att.data.contentType !== 'application/pdf') throw new Error('parentKey must be a PDF attachment item (use zotero_item_children to find it).');
      let rects = a.rects;
      if (a.type === 'note') { const x = a.x ?? 40, y = a.y ?? 700; rects = [[x, y, x + 20, y + 20]]; }
      else if (!rects || !rects.length) throw new Error(`${a.type} annotations need rects (PDF-point coordinates).`);
      const pad = (n, w) => String(Math.max(0, Math.round(n))).padStart(w, '0');
      const top = Math.max(...rects.map((r) => r[3]));
      const ann = { itemType: 'annotation', parentItem: a.parentKey, annotationType: a.type, annotationComment: a.comment || '', annotationColor: normColor(a.color),
        annotationPageLabel: a.pageLabel || String(a.pageIndex + 1), annotationSortIndex: `${pad(a.pageIndex, 5)}|${pad(0, 6)}|${pad(top, 5)}`,
        annotationPosition: JSON.stringify({ pageIndex: a.pageIndex, rects }), tags: (a.tags || []).map((t) => ({ tag: t })) };
      if (a.type !== 'note') ann.annotationText = a.text || '';
      const r = await zw('POST', `${SCOPE}/items`, [ann], { 'Zotero-Write-Token': token() });
      return { created: checkWriteResult(r, 'add_annotation').success };
    } },
  { name: 'zotero_convert_annotation', description: 'WRITE. Change an annotation\'s type. highlight<->underline is changed in place. Any other change (e.g. note->highlight, highlight->note) creates a new annotation with the same page/color/comment/tags and moves the old one to the trash (Zotero forbids changing those types in place). Converting to highlight/underline needs rects (and text) unless the source already has them.',
    inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'Annotation item key' }, newType: { enum: ['note', 'highlight', 'underline'] }, rects: { type: 'array', items: { type: 'array', items: { type: 'number' } } }, text: { type: 'string' } }, required: ['key', 'newType'] },
    run: async (a) => {
      const old = await getItemRaw(a.key); const d = old.data;
      if (d.itemType !== 'annotation') throw new Error('key is not an annotation.');
      if (d.annotationType === a.newType) return { unchanged: true, type: d.annotationType };
      const hu = ['highlight', 'underline'];
      if (hu.includes(d.annotationType) && hu.includes(a.newType)) { const r = await patchItem(a.key, { annotationType: a.newType }); return { mode: 'in-place', ...r }; }
      if (!['note', 'highlight', 'underline'].includes(d.annotationType)) throw new Error(`Cannot convert ${d.annotationType} annotations.`);
      const pos = JSON.parse(d.annotationPosition || '{}');
      let rects = a.rects;
      if (!rects) { if (hu.includes(a.newType) && d.annotationType !== 'note') rects = pos.rects; }
      if (hu.includes(a.newType) && (!rects || !rects.length || d.annotationType === 'note' && !a.rects)) throw new Error(`Converting to ${a.newType} needs rects (PDF-point coordinates of the text).`);
      if (a.newType === 'note') { const r0 = (pos.rects || [[40, 700, 60, 720]])[0]; rects = [[r0[0], r0[3] - 20, r0[0] + 20, r0[3]]]; }
      const top = Math.max(...rects.map((r) => r[3])); const pad = (n, w) => String(Math.max(0, Math.round(n))).padStart(w, '0');
      const comment = d.annotationComment || (a.newType === 'note' ? d.annotationText || '' : '');
      const ann = { itemType: 'annotation', parentItem: d.parentItem, annotationType: a.newType, annotationComment: comment, annotationColor: d.annotationColor,
        annotationPageLabel: d.annotationPageLabel, annotationSortIndex: `${pad(pos.pageIndex || 0, 5)}|${pad(0, 6)}|${pad(top, 5)}`, annotationPosition: JSON.stringify({ pageIndex: pos.pageIndex || 0, rects }), tags: d.tags || [] };
      if (hu.includes(a.newType)) ann.annotationText = a.text ?? d.annotationText ?? '';
      // New annotation and trashing the old one go in one write (one Zotero approval).
      const [made, trashed] = await writeBatch([{ create: ann }, { key: a.key, patch: { deleted: 1 } }], 'convert_annotation');
      if (!made.ok) throw new Error(`Could not create the new annotation: ${made.error}. Nothing was trashed.`);
      return { mode: 'replace', newKey: made.key, oldKeyTrashed: trashed.ok ? a.key : null, warning: trashed.ok ? undefined : `New annotation created, but the old one could not be trashed: ${trashed.error}` };
    } },
  { name: 'zotero_find_in_pdf', description: 'Find text in a PDF using Zotero\'s own reading-mode text (SDT cache) and return page, matched text, context and PDF-point rects. Read-only. key = PDF attachment key, or the parent item key if it has exactly one PDF. Matching ignores case, line breaks, quote/dash styles, and falls back to ignoring punctuation. Needs the PDF to have been opened/processed by Zotero (text layer required).',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, query: { type: 'string' }, limit: { type: 'integer', description: 'Matches per page (default 10, max 100)' }, start: { type: 'integer', description: 'Offset to continue from; pass the previous nextStart' }, includeRects: { type: 'boolean', description: 'Include PDF coordinates (default false)' } }, required: ['key', 'query'] },
    run: async (a) => {
      const att = await resolvePdf(a.key); const doc = await loadDocFor(att);
      const r = findTextPage(doc, a.query, { start: a.start, limit: clamp(a.limit, 10, 100) });
      const end = r.start + r.hits.length;
      return { attachmentKey: att, total: r.total, start: r.start, returned: r.hits.length, nextStart: end < r.total ? end : null,
        results: r.hits.map((h, i) => ({ occurrence: r.start + i + 1, pageIndex: h.pageIndex, pageLabel: h.pageLabel, text: h.text, context: h.context, rects: a.includeRects ? h.position?.rects : undefined, problem: h.problem })) };
    } },
  { name: 'zotero_highlight_text', description: 'WRITE. Highlight (or underline) passages of text in a PDF, like selecting them in Zotero\'s reader. Give several passages in one call: they are created in ONE write, so Zotero shows a single approval dialog. A passage with several matches needs occurrence (1-based, see zotero_find_in_pdf) or page (pageIndex) to disambiguate; unresolved passages are reported, not guessed. Already-highlighted identical text is skipped.',
    inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'PDF attachment key (or parent item with one PDF)' }, highlights: { type: 'array', maxItems: 50, items: { type: 'object', properties: { query: { type: 'string' }, occurrence: { type: 'integer' }, pageIndex: { type: 'integer' }, comment: { type: 'string' }, type: { enum: ['highlight', 'underline'] }, color: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } }, required: ['query'] } } }, required: ['key', 'highlights'] },
    run: async (a) => {
      const att = await resolvePdf(a.key); const doc = await loadDocFor(att);
      const existing = await z(`${SCOPE}/items/${att}/children`, { itemType: 'annotation' }); // /children omits annotations unless asked
      const toCreate = []; const created = []; const skipped = []; const unresolved = [];
      for (const h of a.highlights) {
        let hits = findText(doc, h.query, { maxResults: Infinity }).filter((x) => x.position);
        if (h.pageIndex !== undefined) hits = hits.filter((x) => x.pageIndex === h.pageIndex);
        if (!hits.length) { unresolved.push({ query: h.query, reason: 'no match (text not found, scanned PDF, or split by a page header/figure)' }); continue; }
        if (hits.length > 1 && !h.occurrence) { unresolved.push({ query: h.query, reason: `${hits.length} matches; pass occurrence or pageIndex`, totalMatches: hits.length, candidates: hits.slice(0, 8).map((x, i) => ({ occurrence: i + 1, pageIndex: x.pageIndex, context: x.context })), more: hits.length > 8 ? 'See every match with zotero_find_in_pdf (use start to page).' : undefined }); continue; }
        const hit = hits[(h.occurrence || 1) - 1];
        if (!hit) { unresolved.push({ query: h.query, reason: `occurrence ${h.occurrence} out of range (${hits.length} matches)` }); continue; }
        const dup = existing.find((c) => !c.data.deleted && ['highlight', 'underline'].includes(c.data.annotationType) && samePlace(c.data.annotationPosition, hit.position));
        if (dup) { skipped.push({ query: h.query, existingKey: dup.key, reason: 'already highlighted' }); continue; }
        toCreate.push({ h, hit, ann: { itemType: 'annotation', parentItem: att, annotationType: h.type || 'highlight', annotationText: hit.text, annotationComment: h.comment || '', annotationColor: normColor(h.color), annotationPageLabel: hit.pageLabel, annotationSortIndex: hit.sortIndex, annotationPosition: JSON.stringify(hit.position), tags: (h.tags || []).map((t) => ({ tag: t })) } });
      }
      if (toCreate.length) {
        const r = await zw('POST', `${SCOPE}/items`, toCreate.map((x) => x.ann), { 'Zotero-Write-Token': token() });
        const j = r.json || {};
        toCreate.forEach((x, i) => { const k = j.success?.[i]; if (k) created.push({ key: k, pageIndex: x.hit.pageIndex, text: x.hit.text.slice(0, 120) }); else unresolved.push({ query: x.h.query, reason: `Zotero rejected: ${JSON.stringify(j.failed?.[i] || j.failed)}` }); });
      }
      return { attachmentKey: att, created, skipped, unresolved };
    } },
  { name: 'zotero_resolve_collection', description: 'Find a collection by its path of names, e.g. "Design of Learning Environments/Week 3" (case-insensitive). Returns its key. Read-only; to create missing subcollections use zotero_create_collection, or createMissing on zotero_add_to_collection / zotero_import_files.',
    inputSchema: { type: 'object', properties: { collectionPath: { type: 'string' } }, required: ['collectionPath'] },
    run: async (a) => resolveCollectionPath(a.collectionPath, { create: false }) },
  { name: 'zotero_import_files', description: 'WRITE. Add files from this computer (PDF, EPUB, Word, etc.; up to 50) to Zotero as standalone attachments inside a collection or subcollection. mode "copy" (default) stores a copy in Zotero storage (syncs; each file needs 2 extra Zotero approvals unless the user chose Always Allow). mode "link" links the file where it is (one approval for all files; not synced; breaks if the file moves). Target: collection key, or collectionPath "Parent/Child" with createMissing to create missing subcollections. Hidden files and unsupported types are refused.',
    inputSchema: { type: 'object', properties: { paths: { type: 'array', items: { type: 'string' }, maxItems: 50, description: 'Absolute file paths' }, collection: { type: 'string' }, collectionPath: { type: 'string' }, createMissing: { type: 'boolean' }, mode: { enum: ['copy', 'link'] }, tags: { type: 'array', items: { type: 'string' } } }, required: ['paths'] },
    run: async (a) => {
      const mode = a.mode || 'copy';
      const files = []; const failed = [];
      for (const p of a.paths) { try { files.push({ input: p, ...checkImportPath(p) }); } catch (e) { failed.push({ path: p, error: e.message }); } }
      if (!files.length) return { imported: [], failed };
      const target = await collectionFromArgs(a);
      const tags = (a.tags || []).map((t) => ({ tag: t }));
      const items = files.map((f) => ({ key: newKey(), version: 0, itemType: 'attachment', title: f.filename, contentType: f.contentType, collections: [target.key], tags,
        ...(mode === 'link' ? { linkMode: 'linked_file', path: f.real } : { linkMode: 'imported_file', filename: f.filename }) }));
      const r = await zw('POST', `${SCOPE}/items`, items, { 'Zotero-Write-Token': token() });
      const j = r.json || {}; const imported = [];
      for (let n = 0; n < files.length; n++) {
        const key = j.success?.[n];
        if (!key) { failed.push({ path: files[n].input, error: JSON.stringify(j.failed?.[n] || 'not created') }); continue; }
        if (mode === 'copy') {
          try { await uploadFile(key, files[n]); }
          catch (e) { failed.push({ path: files[n].input, key, error: `attachment created but file not stored: ${e.message}` }); continue; }
        }
        imported.push({ key, file: files[n].filename });
      }
      return { mode, collection: target.key, collectionPath: target.path, createdCollections: target.created.length ? target.created : undefined, imported, failed,
        note: imported.length ? 'To highlight text in a newly imported PDF, open it in Zotero once so Zotero prepares its reading-mode text.' : undefined };
    } },
  { name: 'zotero_trash_item', description: 'WRITE. Move items to the Zotero trash (recoverable; this plugin never permanently deletes). Pass key for one item or keys for up to 50; all go in one write (one Zotero approval).',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, keys: { type: 'array', items: { type: 'string' }, maxItems: 50 } } },
    run: async (a) => {
      const keys = a.keys || (a.key ? [a.key] : []);
      if (!keys.length) throw new Error('Pass key or keys.');
      const res = await writeBatch(keys.map((key) => ({ key, patch: { deleted: 1 } })), 'trash_item');
      return { trashed: keys.filter((_, n) => res[n].ok), failed: keys.map((k, n) => res[n].ok ? null : { key: k, error: res[n].error }).filter(Boolean) };
    } },
];

// --- minimal MCP over stdio (newline-delimited JSON-RPC) ---
const READ_TOOLS = new Set(['zotero_status', 'zotero_search', 'zotero_get_item', 'zotero_item_children', 'zotero_list_collections', 'zotero_collection_items', 'zotero_list_tags', 'zotero_cite', 'zotero_fulltext', 'zotero_find_in_pdf', 'zotero_resolve_collection']);
const isWriteTool = (n) => !READ_TOOLS.has(n);
const TITLES = { zotero_status: 'Check Zotero setup', zotero_search: 'Search Zotero library', zotero_get_item: 'Get Zotero item', zotero_item_children: 'List notes, attachments and annotations', zotero_list_collections: 'List Zotero collections', zotero_collection_items: 'List items in a collection', zotero_list_tags: 'List Zotero tags', zotero_cite: 'Format citations', zotero_fulltext: 'Get PDF full text', zotero_find_in_pdf: 'Find text in a PDF', zotero_resolve_collection: 'Find collection by path', zotero_import_files: 'Import files into a collection',
  zotero_create_item: 'Create Zotero item', zotero_update_item: 'Edit Zotero item fields', zotero_add_tags: 'Add tags', zotero_add_to_collection: 'Add items to collection', zotero_create_collection: 'Create collection', zotero_add_note: 'Add note', zotero_add_annotation: 'Add PDF annotation', zotero_convert_annotation: 'Change annotation type', zotero_highlight_text: 'Highlight text in a PDF', zotero_trash_item: 'Move item to Zotero trash' };
// destructiveHint: may overwrite or remove existing data. Additive writes are not destructive.
const DESTRUCTIVE = new Set(['zotero_update_item', 'zotero_convert_annotation', 'zotero_trash_item', 'zotero_add_to_collection']); // add_to_collection can remove membership (removeFrom)
const IDEMPOTENT = new Set(['zotero_update_item', 'zotero_add_tags', 'zotero_add_to_collection', 'zotero_trash_item', 'zotero_highlight_text']);
const annotationsFor = (n) => ({ title: TITLES[n] || n, readOnlyHint: !isWriteTool(n), destructiveHint: isWriteTool(n) && DESTRUCTIVE.has(n), idempotentHint: !isWriteTool(n) || IDEMPOTENT.has(n), openWorldHint: false });

const KEY_RE = /^[A-Z0-9]{8}$/;
function validateArgs(a) {
  const bad = (v) => typeof v !== 'string' || !KEY_RE.test(v);
  for (const f of ['key', 'parentKey', 'collection', 'parent', 'removeFrom']) if (a[f] !== undefined && bad(a[f])) throw new Error(`${f} must be an 8-character Zotero key (A-Z, 0-9).`);
  if (a.keys !== undefined) {
    const list = Array.isArray(a.keys) ? a.keys : String(a.keys).split(',').map((k) => k.trim());
    if (!list.length || list.some(bad)) throw new Error('keys must be 8-character Zotero keys.');
    if (list.length > 50) throw new Error('At most 50 keys per call.');
  }
}

let writeChain = Promise.resolve(); // writes run one at a time (version preconditions + single-use keys)
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const { id, method, params } = msg;
  if (id === undefined) return; // notification
  try {
    if (method === 'initialize') send({ id, result: { protocolVersion: params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'docmarker', version: '0.5.9' } } });
    else if (method === 'ping') send({ id, result: {} });
    else if (method === 'tools/list') send({ id, result: { tools: TOOLS.filter((t) => ALLOW_WRITES || !isWriteTool(t.name)).map(({ run, ...t }) => ({ ...t, annotations: annotationsFor(t.name) })) } });
    else if (method === 'tools/call') {
      const t = TOOLS.find((x) => x.name === params.name);
      if (!t) return send({ id, error: { code: -32602, message: `Unknown tool ${params.name}` } });
      try {
        const isWrite = isWriteTool(t.name);
        if (isWrite && !ALLOW_WRITES) throw new Error('DocMarker is in read-only mode (allow_writes is off), so nothing was changed.');
        validateArgs(params.arguments || {});
        const out = isWrite ? await (writeChain = writeChain.catch(() => {}).then(() => t.run(params.arguments || {}))) : await t.run(params.arguments || {});
        send({ id, result: { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out) }] } });
      } catch (e) { send({ id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }); }
    } else send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) { send({ id, error: { code: -32603, message: e.message } }); }
});
