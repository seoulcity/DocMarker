// Starts the Zotero desktop app when it is not running, then waits until its local server answers.
// Uses execFile/spawn with fixed arguments (no shell). Disable with CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH=false.
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const AUTO_LAUNCH = !/^(false|0|no|off)$/i.test(String(process.env.CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH ?? 'true').trim());
const WAIT_MS = 90_000;

function isConnectionError(e) {
  const code = e?.cause?.code || e?.code;
  return ['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENOTFOUND', 'UND_ERR_SOCKET'].includes(code)
    || (e?.name === 'TypeError' && /fetch failed/i.test(e.message));
}

function appDirFromEnv() {
  return process.env.ZOTERO_APP_DIR || null;
}

// Returns { cmd, args } to start Zotero in the background, or null if it can't be found.
function launchCommand() {
  const envDir = appDirFromEnv();
  if (process.platform === 'darwin') {
    const candidates = [envDir && envDir.endsWith('.app') ? envDir : null, '/Applications/Zotero.app', path.join(os.homedir(), 'Applications/Zotero.app')].filter(Boolean);
    const app = candidates.find((p) => fs.existsSync(p));
    return app ? { cmd: '/usr/bin/open', args: ['-g', '-a', app] } : null; // -g: don't steal focus
  }
  if (process.platform === 'win32') {
    const bases = [envDir, process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Zotero'), process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Zotero'), process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Zotero')].filter(Boolean);
    const exe = bases.map((b) => path.join(b, 'zotero.exe')).find((p) => fs.existsSync(p));
    return exe ? { cmd: exe, args: [] } : null;
  }
  const bins = [envDir && path.join(envDir, 'zotero'), '/usr/bin/zotero', '/usr/local/bin/zotero', '/opt/zotero/zotero', '/usr/lib/zotero/zotero', path.join(os.homedir(), 'Zotero_linux-x86_64/zotero')].filter(Boolean);
  const bin = bins.find((p) => fs.existsSync(p));
  return bin ? { cmd: bin, args: [] } : null;
}

function startZotero() {
  const lc = launchCommand();
  if (!lc) throw new Error('Zotero is not running and its app could not be found. Start Zotero, or set ZOTERO_APP_DIR to its install folder.');
  if (process.platform === 'darwin') {
    return new Promise((resolve, reject) => execFile(lc.cmd, lc.args, (err) => (err ? reject(new Error(`Could not start Zotero: ${err.message}`)) : resolve())));
  }
  const child = spawn(lc.cmd, lc.args, { detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
  return Promise.resolve();
}

async function waitForZotero(base) {
  const origin = new URL(base).origin;
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${origin}/connector/ping`, { signal: AbortSignal.timeout(3000) });
      if (r.ok) {
        // the connector answers slightly before the local API is registered
        const a = await fetch(`${base}/`, { headers: { 'Zotero-API-Version': '3' }, signal: AbortSignal.timeout(3000) }).catch(() => null);
        if (a && a.status !== 404) return;
      }
    } catch { /* still starting */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Started Zotero, but it did not answer within ${WAIT_MS / 1000}s. Check that Zotero opened (it may be waiting for a dialog), then retry.`);
}

// Bring Zotero to the front so its approval dialog is visible (it may have been started in the
// background). macOS only; elsewhere the dialog normally raises itself.
export function bringZoteroToFront() {
  if (process.platform !== 'darwin') return Promise.resolve();
  const lc = launchCommand();
  if (!lc) return Promise.resolve();
  return new Promise((resolve) => execFile('/usr/bin/open', ['-a', lc.args[lc.args.length - 1]], () => resolve()));
}

// Zotero answers an authorization request at once when the user chose "Always Allow", and only
// shows its dialog otherwise. So raise Zotero only when the request is still waiting after a short
// delay — i.e. a dialog is on screen — instead of stealing focus for every change.
export const DIALOG_WAIT_MS = 1500;
export async function raiseIfWaiting(request, { waitMs = DIALOG_WAIT_MS, raise = bringZoteroToFront } = {}) {
  let done = false;
  const timer = setTimeout(() => { if (!done) Promise.resolve(raise()).catch(() => {}); }, waitMs);
  try { return await request; } finally { done = true; clearTimeout(timer); }
}

let launching = null;
export let launchedByUs = false;

// fetch() for Zotero: on "connection refused", start Zotero once (shared by concurrent calls) and retry.
// init.timeoutMs sets the per-attempt timeout (default 15s).
export async function zfetch(base, url, init = {}) {
  const { timeoutMs = 15000, ...rest } = init;
  const attempt = () => fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  try {
    return await attempt();
  } catch (e) {
    if (!isConnectionError(e)) throw e;
    if (!AUTO_LAUNCH) throw new Error(`Cannot reach Zotero at ${base}. Start the Zotero desktop app (automatic start is turned off).`);
    if (!launching) {
      launching = (async () => { await startZotero(); await waitForZotero(base); launchedByUs = true; })()
        .finally(() => { launching = null; });
    }
    await launching;
    return attempt();
  }
}
