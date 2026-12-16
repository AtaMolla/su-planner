// Tests for the course request format in js/demand-core.js.
const test = require('node:test');
const assert = require('node:assert');
const D = require('../js/demand-core.js');

const same = (actual, expected) => assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected));

test('keeps only the fields of the format, so no name or ID is stored', () => {
  const { response } = D.normalize({ term: '202702', name: 'Ali', studentId: '12345', planned: ['CS 301'], blocked: [] });
  same(Object.keys(response), ['v', 'term', 'program', 'entry', 'planned', 'blocked']);
});

test('fixes the spacing of course codes and drops repeats', () => {
  const { response } = D.normalize({ term: '202702', planned: ['cs301', 'CS  301', 'math 306'], blocked: [{ code: 'cs301', reason: 'full' }] });
  same(response.planned, ['CS 301', 'MATH 306']);
  same(response.blocked, []); // a planned course can't also be blocked
});

test('an unknown reason becomes other, a bad code is reported', () => {
  const { response, errors } = D.normalize({ term: '202702', planned: ['hello'], blocked: [{ code: 'CS 412', reason: 'weather' }] });
  same(response.blocked, [{ code: 'CS 412', reason: 'other' }]);
  assert.strictEqual(errors.length, 1);
});

test('a response without an SU term code is rejected', () => {
  assert.strictEqual(D.normalize({ term: 'spring', planned: ['CS 301'] }).response, null);
});

test('reads JSON and a CSV export of a form', () => {
  same(D.parse('{"term":"202702","planned":["CS 301"]}').responses.length, 1);
  const json = JSON.stringify({ term: '202702', planned: ['CS 301', 'IE 311'], blocked: [{ code: 'CS 412', reason: 'clash' }] });
  const csv = `Timestamp,Your response\n2026/12/16 10:00,"${json.replace(/"/g, '""')}"\n`;
  const { responses, errors } = D.parse(csv);
  same(errors, []);
  same(responses[0].planned, ['CS 301', 'IE 311']);
});

test('counts demand per course and the pairs wanted together', () => {
  const { responses } = D.parse(JSON.stringify([
    { term: '202702', planned: ['CS 301', 'IE 311'], blocked: [{ code: 'CS 412', reason: 'clash' }] },
    { term: '202702', planned: ['CS 301'], blocked: [{ code: 'CS 412', reason: 'full' }] },
  ]));
  same(D.count(responses)[0], { code: 'CS 301', planned: 2, blocked: 0, reasons: {} });
  same(D.count(responses).find((c) => c.code === 'CS 412').reasons, { clash: 1, full: 1 });
  same(D.pairs(responses)[0], { a: 'CS 301', b: 'CS 412', students: 2 });
});