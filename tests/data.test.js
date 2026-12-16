// Checks on the data files that every page reads.
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./load');

const w = load(['data/courses.js', 'data/schedule-202602.js', 'data/requirements.js', 'js/programs.js']);
const terms = [w.COURSE_DATA, ...Object.values(w.SU_SCHEDULES)];

test('course codes look like SU codes, five digit ones included', () => {
  // SU also uses codes such as CS 48012 and EE 4801, so the number can have 3 to 5 digits.
  for (const d of terms) {
    for (const c of d.courses) assert.match(c.code, /^[A-Z]{2,5} \d{3,5}[A-Z]?$/, `${d.term}: ${c.code}`);
  }
});

test('every meeting has a weekday and an hour, or is TBA', () => {
  for (const d of terms) {
    for (const c of d.courses) for (const cl of c.classes) for (const s of cl.sections) for (const m of s.schedule) {
      const where = `${d.term} ${c.code} ${s.crn}`;
      if (m.start < 0) continue; // TBA
      assert.ok(m.day >= 0 && m.day <= 6, `${where}: day ${m.day}`);
      assert.ok(m.duration >= 1, `${where}: duration ${m.duration}`);
      assert.ok(m.start + m.duration <= 13, `${where}: ends after 20:30`);
    }
  }
});

test('CRNs are unique within a term', () => {
  for (const d of terms) {
    const seen = new Set();
    for (const c of d.courses) for (const cl of c.classes) for (const s of cl.sections) {
      assert.ok(!seen.has(s.crn), `${d.term}: CRN ${s.crn} twice`);
      seen.add(s.crn);
    }
  }
});

test('every program in the menu has degree requirements', () => {
  const R = w.SU_REQUIREMENTS;
  for (const f of w.SU_PROGRAMS.faculties) {
    for (const p of f.programs) {
      const terms = R.programs[p.id]?.terms || {};
      assert.ok(Object.keys(terms).length, `${p.id} has no requirements`);
      for (const cats of Object.values(terms)) {
        for (const cat of cats) assert.ok(Array.isArray(R.pools[cat.pool]), `${p.id}: pool ${cat.pool} is missing`);
      }
    }
  }
});