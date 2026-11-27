// Paging test against a fake Zotero local API on 127.0.0.1 (no Zotero needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../server/index.mjs', import.meta.url));
const COLLECTIONS = Array.from({ length: 117 }, (_, i) => ({
  key: `C${String(i).padStart(7, '0')}`,
  data: { name: i === 42 ? 'Epistemic emotion detection' : `Collection ${i}`, parentCollection: i % 3 ? false : 'C0000000' },
  meta: { numItems: i, numCollections: 0 },
}));

function fakeZotero() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      if (u.pathname !== '/api/users/0/collections') { res.writeHead(404); return res.end('no'); }
      const start = Number(u.searchParams.get('start') || 0);
      const limit = Number(u.searchParams.get('limit') || COLLECTIONS.length);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Total-Results': String(COLLECTIONS.length) });
      res.end(JSON.stringify(COLLECTIONS.slice(start, start + limit)));
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function call(port, calls) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [SERVER], { env: { ...process.env, ZOTERO_LOCAL_API: `http://127.0.0.1:${port}/api` } });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('error', reject);
    p.on('close', () => {
      const byId = {};
      for (const line of out.split('\n').filter(Boolean)) { const r = JSON.parse(line); byId[r.id] = r; }
      resolve(byId);
    });
    const msgs = [{ id: 0, method: 'initialize', params: {} },
      ...calls.map((args, i) => ({ id: i + 1, method: 'tools/call', params: { name: 'zotero_list_collections', arguments: args } }))];
    p.stdin.end(msgs.map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\n');
  });
}
const body = (r) => JSON.parse(r.result.content[0].text);

test('list_collections returns more than 100 and pages with nextStart', async () => {
  const srv = await fakeZotero();
  try {
    const r = await call(srv.address().port, [{}, { limit: 50 }, { limit: 50, start: 100 }, { q: 'EMOTION' }]);
    const all = body(r[1]);
    assert.equal(all.total, 117);
    assert.equal(all.returned, 117);
    assert.equal(all.nextStart, null);

    const first = body(r[2]);
    assert.deepEqual([first.returned, first.nextStart], [50, 50]);

    const last = body(r[3]);
    assert.deepEqual([last.start, last.returned, last.nextStart], [100, 17, null]);

    const found = body(r[4]);
    assert.equal(found.total, 1);
    assert.equal(found.results[0].name, 'Epistemic emotion detection');
  } finally { srv.close(); }
});
