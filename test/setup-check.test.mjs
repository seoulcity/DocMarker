// zotero_status against a fake Zotero whose local API is switched off (no Zotero needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../server/index.mjs', import.meta.url));

test('status explains how to turn on the local API', async () => {
  const srv = http.createServer((req, res) => { res.writeHead(403, { 'Content-Type': 'text/plain', 'X-Zotero-Version': '10.0.9' }); res.end('Local API is not enabled'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const out = await new Promise((resolve) => {
      const p = spawn(process.execPath, [SERVER], { env: { ...process.env, ZOTERO_LOCAL_API: `http://127.0.0.1:${srv.address().port}/api`, CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH: 'false' } });
      let buf = ''; p.stdout.on('data', (d) => { buf += d; }); p.on('close', () => resolve(buf));
      p.stdin.end([{ jsonrpc: '2.0', id: 0, method: 'initialize', params: {} }, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'zotero_status', arguments: {} } }].map((m) => JSON.stringify(m)).join('\n') + '\n');
    });
    const r = JSON.parse(JSON.parse(out.trim().split('\n').pop()).result.content[0].text);
    assert.equal(r.ready, false);
    const local = r.checks.find((c) => c.check === 'Local API enabled');
    assert.equal(local.ok, false);
    assert.ok(local.fix.some((f) => /Allow other applications/.test(f)));
  } finally { srv.close(); }
});
