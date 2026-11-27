// Loads Zotero's own Structured Document Text (SDT) reader from the user's installed Zotero app
// at runtime, so this plugin does not redistribute that code. The module lives inside Zotero's
// app/omni.ja (a standard zip) at resource/document-worker/structured-document-text.js.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const ENTRY = 'resource/document-worker/structured-document-text.js';

function candidateOmniJars() {
  const env = process.env.ZOTERO_APP_DIR; // folder that contains Zotero's app/omni.ja
  const list = [];
  if (env) list.push(path.join(env, 'app', 'omni.ja'), path.join(env, 'omni.ja'));
  if (process.platform === 'darwin') {
    list.push('/Applications/Zotero.app/Contents/Resources/app/omni.ja',
      path.join(os.homedir(), 'Applications/Zotero.app/Contents/Resources/app/omni.ja'));
  } else if (process.platform === 'win32') {
    for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]) {
      if (base) list.push(path.join(base, 'Zotero', 'app', 'omni.ja'));
    }
  } else {
    list.push('/usr/lib/zotero/app/omni.ja', '/opt/zotero/app/omni.ja', '/usr/lib64/zotero/app/omni.ja',
      path.join(os.homedir(), 'Zotero_linux-x86_64/app/omni.ja'), '/var/lib/flatpak/app/org.zotero.Zotero/current/active/files/lib/zotero/app/omni.ja');
  }
  return list;
}

// Minimal zip reader: central directory lookup + raw inflate. Reads only the one entry it needs.
function readZipEntry(file, name) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const tailLen = Math.min(size, 65557);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    if (eocd < 0) throw new Error('not a zip file');
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOff = tail.readUInt32LE(eocd + 16);
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOff);
    for (let p = 0; p + 46 <= cd.length;) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break;
      const method = cd.readUInt16LE(p + 10);
      const csize = cd.readUInt32LE(p + 20);
      const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32);
      const lho = cd.readUInt32LE(p + 42);
      const ename = cd.toString('utf8', p + 46, p + 46 + nlen);
      if (ename === name) {
        const lh = Buffer.alloc(30);
        fs.readSync(fd, lh, 0, 30, lho);
        const start = lho + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
        const data = Buffer.alloc(csize);
        fs.readSync(fd, data, 0, csize, start);
        if (method === 0) return data;
        if (method === 8) return zlib.inflateRawSync(data);
        throw new Error(`unsupported zip method ${method}`);
      }
      p += 46 + nlen + xlen + clen;
    }
    return null;
  } finally { fs.closeSync(fd); }
}

let loaded = null; // { jar, mtimeMs, mod }

export function loadZoteroSDTModule() {
  const tried = [];
  for (const jar of candidateOmniJars()) {
    let st; try { st = fs.statSync(jar); } catch { tried.push(jar); continue; }
    if (loaded && loaded.jar === jar && loaded.mtimeMs === st.mtimeMs) return loaded.mod;
    const src = readZipEntry(jar, ENTRY);
    if (!src) throw new Error(`This Zotero version (${jar}) has no reading-mode (SDT) module; update Zotero.`);
    const module = { exports: {} };
    // CommonJS bundle shipped with Zotero (no require() calls). Evaluated in-process, like Zotero does.
    new Function('module', 'exports', src.toString('utf8'))(module, module.exports);
    if (typeof module.exports.openStructuredDocumentTextPack !== 'function') throw new Error('Zotero SDT module has an unexpected shape; update this plugin.');
    loaded = { jar, mtimeMs: st.mtimeMs, mod: module.exports };
    return loaded.mod;
  }
  throw new Error(`Could not find the Zotero app (looked for omni.ja in: ${tried.join(', ')}). Set ZOTERO_APP_DIR to the Zotero install folder.`);
}

// Zotero's reader bundle (resource/reader/reader.js) includes the SDT text-run decoder
// (structured-document-text/src/pdf/constants.js + decode.js), which turns a text node's textMap
// into per-character rectangles. We take that section from the user's own Zotero installation
// instead of shipping a copy. The bundle marks each source module with a ";// ./path" comment.
const READER_ENTRY = 'resource/reader/reader.js';
const DECODE_START = ';// ./structured-document-text/src/pdf/constants.js';
const DECODE_END = ';// ./structured-document-text/src/pdf/utils.js';
let decoder = null; // { jar, mtimeMs, fns }

export function loadZoteroRunDecoder() {
  const tried = [];
  for (const jar of candidateOmniJars()) {
    let st; try { st = fs.statSync(jar); } catch { tried.push(jar); continue; }
    if (decoder && decoder.jar === jar && decoder.mtimeMs === st.mtimeMs) return decoder.fns;
    const bundle = readZipEntry(jar, READER_ENTRY);
    if (!bundle) throw new Error(`This Zotero version (${jar}) has no PDF reader bundle; update Zotero.`);
    const src = bundle.toString('utf8');
    const a = src.indexOf(DECODE_START); const b = a < 0 ? -1 : src.indexOf(DECODE_END, a);
    if (a < 0 || b < 0) throw new Error('Could not find the text-position decoder in this Zotero version; update this plugin.');
    const section = src.slice(a, b);
    if (!/function buildRunData\(/.test(section) || !/function parseTextMap\(/.test(section)) throw new Error('Zotero text-position decoder has an unexpected shape; update this plugin.');
    // Plain functions and constants, no imports or globals.
    const fns = new Function(`${section}\nreturn { parseTextMap, buildRunData };`)();
    decoder = { jar, mtimeMs: st.mtimeMs, fns };
    return fns;
  }
  throw new Error(`Could not find the Zotero app (looked for omni.ja in: ${tried.join(', ')}). Set ZOTERO_APP_DIR to the Zotero install folder.`);
}
