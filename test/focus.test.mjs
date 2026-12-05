// Zotero is raised only while an approval dialog is waiting, not for every change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { raiseIfWaiting } from '../server/zotero-launch.mjs';

const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

test('a quick answer ("Always Allow") does not bring Zotero to the front', async () => {
  let raised = 0;
  const v = await raiseIfWaiting(later(20, 'ok'), { waitMs: 200, raise: () => { raised++; } });
  assert.equal(v, 'ok');
  await later(300);
  assert.equal(raised, 0);
});

test('a waiting dialog brings Zotero to the front once', async () => {
  let raised = 0;
  const v = await raiseIfWaiting(later(300, 'ok'), { waitMs: 50, raise: () => { raised++; } });
  assert.equal(v, 'ok');
  assert.equal(raised, 1);
});

test('a failed request is passed through and does not raise afterwards', async () => {
  let raised = 0;
  await assert.rejects(raiseIfWaiting(Promise.reject(new Error('denied')), { waitMs: 50, raise: () => { raised++; } }), /denied/);
  await later(100);
  assert.equal(raised, 0);
});
