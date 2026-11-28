// Protocol and guardrail tests for the MCP server. These do not need Zotero to be running.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SERVER = fileURLToPath(new URL('../server/index.mjs', import.meta.url));

function rpc(messages, env = {}) {
  const input = messages.map((m, i) => JSON.stringify({ jsonrpc: '2.0', id: i, ...m })).join('\n') + '\n';
  const p = spawnSync(process.execPath, [SERVER], { input, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 20000 });
  const out = {};
  for (const line of p.stdout.split('\n').filter(Boolean)) { const r = JSON.parse(line); out[r.id] = r; }
  return { out, stderr: p.stderr, status: p.status };
}
const init = { method: 'initialize', params: {} };

test('lists all tools with MCP annotations', () => {
  const { out } = rpc([init, { method: 'tools/list' }]);
  const tools = out[1].result.tools;
  assert.equal(tools.length, 22);
  for (const t of tools) {
    assert.ok(t.name.length <= 64);
    assert.equal(typeof t.annotations.title, 'string');
    assert.equal(typeof t.annotations.readOnlyHint, 'boolean');
    assert.equal(typeof t.annotations.destructiveHint, 'boolean');
  }
  const byName = Object.fromEntries(tools.map((t) => [t.name, t.annotations]));
  assert.equal(byName.zotero_search.readOnlyHint, true);
  assert.equal(byName.zotero_trash_item.destructiveHint, true);
  assert.equal(byName.zotero_add_note.readOnlyHint, false);
});

test('read-only mode hides and refuses write tools', () => {
  const { out } = rpc([init, { method: 'tools/list' },
    { method: 'tools/call', params: { name: 'zotero_add_tags', arguments: { keys: ['ABCD1234'], tags: ['x'] } } }],
  { CLAUDE_PLUGIN_OPTION_ALLOW_WRITES: 'false' });
  assert.ok(out[1].result.tools.every((t) => t.annotations.readOnlyHint));
  assert.equal(out[2].result.isError, true);
  assert.match(out[2].result.content[0].text, /read-only/);
});

test('rejects malformed item keys before contacting Zotero', () => {
  const { out } = rpc([init, { method: 'tools/call', params: { name: 'zotero_get_item', arguments: { key: '../../etc' } } }]);
  assert.equal(out[1].result.isError, true);
  assert.match(out[1].result.content[0].text, /8-character/);
});

test('refuses a non-loopback Zotero address', () => {
  const { stderr, status } = rpc([init], { ZOTERO_LOCAL_API: 'http://example.com/api' });
  assert.notEqual(status, 0);
  assert.match(stderr, /Refusing/);
});

test('unknown tool is a JSON-RPC error', () => {
  const { out } = rpc([init, { method: 'tools/call', params: { name: 'nope', arguments: {} } }]);
  assert.equal(out[1].error.code, -32602);
});

test('auto-launch off: clear message when Zotero is not reachable', () => {
  // port 9 (discard) on loopback is closed on normal machines
  const { out } = rpc([init, { method: 'tools/call', params: { name: 'zotero_status', arguments: {} } }],
    { ZOTERO_LOCAL_API: 'http://127.0.0.1:9/api', CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH: 'false' });
  const r = JSON.parse(out[1].result.content[0].text); // the setup check reports instead of failing
  assert.equal(r.ready, false);
  assert.match(r.checks[0].detail, /automatic start is turned off/);
  assert.ok(r.checks[0].fix.some((f) => /zotero\.org\/download/.test(f)));
});

test('import refuses hidden, relative and unsupported files before writing anything', () => {
  const { out } = rpc([init, { method: 'tools/call', params: { name: 'zotero_import_files', arguments: {
    paths: [`${process.env.HOME}/.ssh/config`, 'relative.pdf', '/etc/hosts'], collection: 'ABCD2345' } } }],
  { ZOTERO_LOCAL_API: 'http://127.0.0.1:9/api', CLAUDE_PLUGIN_OPTION_AUTO_LAUNCH: 'false' });
  const r = JSON.parse(out[1].result.content[0].text);
  assert.deepEqual(r.imported, []);
  assert.equal(r.failed.length, 3);
});
