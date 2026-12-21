// Tests for the timetable search in js/times.js.
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');

const w = load(['data/courses.js', 'data/schedule-202602.js', 'data/requirements.js', 'js/programs.js', 'js/shared.js', 'js/times.js']);
const T = w.SUTimes;

// A small made up course: each section is a list of hour slots, slot = day * T.ROWS + row.
const course = (code, ...sections) => ({
  code,
  groups: [{ type: '', sections: sections.map((slots, i) => ({ crn: `${code}-${i}`, group: String.fromCharCode(65 + i), slots, meetings: [] })) }],
});
const MON = (row) => row;
const TUE = (row) => T.ROWS + row;

test('finds every clash-free timetable and no other', () => {
  const a = course('A 101', [MON(0)], [MON(1)]);
  const b = course('B 101', [MON(0)], [TUE(0)]);
  const r = T.alternatives([a, b]);
  assert.strictEqual(r.list.length, 3); // A0+B1, A1+B0, A1+B1
  for (const picks of r.list) assert.strictEqual(T.clashes(picks).length, 0);
  assert.strictEqual(r.combinations, 4);
});

test('keeps a section the student picked', () => {
  const a = course('A 101', [MON(0)], [MON(1)]);
  const b = course('B 101', [MON(0)], [TUE(0)]);
  const r = T.alternatives([a, b], new Map([['A 101|', 'A 101-0']]));
  assert.ok(r.list.length > 0);
  for (const picks of r.list) assert.strictEqual(picks.find((p) => p.code === 'A 101').section.crn, 'A 101-0');
});

test('leaves out timetables that use the hours to keep free', () => {
  const a = course('A 101', [MON(0)], [MON(1)]);
  const r = T.alternatives([a], new Map(), { blocked: [MON(0)] });
  assert.strictEqual(r.list.map((p) => p[0].section.crn).join(), 'A 101-1');
});

test('reports the clash when no timetable works', () => {
  const a = course('A 101', [MON(0)]);
  const b = course('B 101', [MON(0)]);
  assert.strictEqual(T.alternatives([a, b]).list.length, 0);
  const { picks } = T.solve([a, b]);
  assert.strictEqual(T.clashes(picks).map((c) => `${c.a}|${c.b}`).join(), 'A 101|B 101');
});

test('real data: a Fall semester of first year courses has a timetable', () => {
  const r = T.checkSemester(['MATH 101', 'NS 101', 'SPS 101', 'TLL 101'], '202601');
  assert.strictEqual(r.missing.length, 0);
  assert.ok(r.alts.list.length > 0);
  assert.strictEqual(T.clashes(r.picks).length, 0);
});