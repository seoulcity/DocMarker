// Unit tests with a synthetic SDT structure (no Zotero or real PDFs needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareDoc, findText, setRunDecoder } from '../server/sdt-locate.mjs';

// The real decoder is loaded from the user's Zotero installation. These tests use synthetic runs
// in a simple layout of our own: [header, pageIndex, minX, minY, maxX, maxY, ...charWidths],
// horizontal text, one width per non-whitespace character.
setRunDecoder((textMap) => {
  const out = [];
  for (const [, page, x0, y0, , y1, ...widths] of JSON.parse(textMap)) {
    let x = x0;
    for (const w of widths) { out.push({ rect: [x, y0, x + w, y1], pageIndex: page, vertical: false }); x += w; }
  }
  return out;
});

// One run per word: [header, pageIndex, minX, minY, maxX, maxY, ...charWidths], 10pt per char.
const run = (page, x, y, word) => [0, page, x, y, x + 10 * word.length, y + 12, ...[...word].map(() => 10)];
function textNode(page, y, words) {
  let x = 100; const runs = [];
  for (const w of words) { runs.push(run(page, x, y, w)); x += 10 * w.length + 5; }
  return { text: words.join(' '), anchor: { textMap: JSON.stringify(runs) } };
}
const para = (node) => ({ type: 'paragraph', content: [node] });

function makeDoc() {
  return prepareDoc({
    catalog: { pages: [
      { viewRect: [0, 0, 600, 800], contentRange: [[0], [3]], label: '11' },
      { viewRect: [0, 0, 600, 800], contentRange: [[3], [4]], label: '12' },
    ] },
    content: [
      para(textNode(0, 700, ['Hello', 'world', 'example'])),
      para(textNode(0, 680, ['psychology,', 'we', 'concluded,', 'was', 'condemned'])),
      para(textNode(0, 40, ['the', 'world', 'ends'])),
      para(textNode(1, 760, ['here', 'today'])),
    ],
  });
}

test('exact match returns page, text and line rects', () => {
  const [hit, ...rest] = findText(makeDoc(), 'world example');
  assert.equal(rest.length, 0);
  assert.equal(hit.pageIndex, 0);
  assert.equal(hit.pageLabel, '11');
  assert.equal(hit.text, 'world example');
  // "world" spans x 155-205, "example" 210-280 on the same line, merged into one rect
  assert.deepEqual(hit.position.rects, [[155, 700, 280, 712]]);
});

test('matching ignores case and extra whitespace', () => {
  assert.equal(findText(makeDoc(), '  HELLO\n   world ').length, 1);
});

test('short ambiguous query returns every occurrence', () => {
  const hits = findText(makeDoc(), 'world');
  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((h) => h.pageIndex), [0, 0]);
});

test('falls back to ignoring punctuation for long queries', () => {
  const [hit] = findText(makeDoc(), 'psychology we concluded was condemned');
  assert.ok(hit, 'expected a loose match');
  assert.match(hit.text, /psychology, we concluded, was condemned/);
});

test('no loose fallback for short queries', () => {
  assert.equal(findText(makeDoc(), 'we-was').length, 0);
});

test('match across two adjacent pages sets nextPageRects', () => {
  const [hit] = findText(makeDoc(), 'world ends here');
  assert.equal(hit.pageIndex, 0);
  assert.ok(hit.position.nextPageRects?.length, 'expected nextPageRects');
});

test('sortIndex has Zotero format page|offset|top', () => {
  const [hit] = findText(makeDoc(), 'world example');
  assert.match(hit.sortIndex, /^00000\|\d{6}\|\d{5}$/);
  assert.equal(hit.sortIndex, '00000|000005|00088'); // 5 chars before; top = 800 - 712
});

test('no match returns an empty list', () => {
  assert.deepEqual(findText(makeDoc(), 'not in the document at all'), []);
});

test('findTextPage reports the true total and pages through matches', async () => {
  const { findTextPage } = await import('../server/sdt-locate.mjs');
  const doc = makeDoc();
  const first = findTextPage(doc, 'world', { start: 0, limit: 1 });
  assert.equal(first.total, 2);
  assert.equal(first.hits.length, 1);
  const second = findTextPage(doc, 'world', { start: 1, limit: 1 });
  assert.equal(second.hits.length, 1);
  assert.notDeepEqual(second.hits[0].position.rects, first.hits[0].position.rects);
});
