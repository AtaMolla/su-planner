/* Course requests page: the courses a student plans to take next term, filled from the
   4-year plan, and the ones they want but can't take, with a guessed reason.
   The response format is in js/demand-core.js. Nothing is sent anywhere: the student
   copies or downloads the response. */
(() => {
  'use strict';

  const S = window.SUShared;
  const T = window.SUTimes;
  const D = window.SUDemand;
  const { esc } = S;
  const $ = (sel) => document.querySelector(sel);
  const KEY = 'su-planner:requests';
  const CATALOG = S.REQUIREMENTS.catalog || {};

  // Next term after the newest Fall schedule: Fall 202601 -> Spring 202602, Spring -> next Fall.
  const CURRENT = window.COURSE_DATA?.term || '202601';
  const NEXT = CURRENT.endsWith('01')
    ? `${CURRENT.slice(0, 4)}02`
    : `${Number(CURRENT.slice(0, 4)) + 1}01`;
  const SRC = T.sourceFor(NEXT);
  const SEASON = NEXT.endsWith('02') ? 'Spring' : 'Fall';

  // Course names: from the next term's schedule first, then SU's catalog.
  const nameOf = (code) => T.lookup(SRC, code)?.name || CATALOG[code]?.[0] || CATALOG[S.baseCode(code)]?.[0] || '';
  const known = (code) => !!(CATALOG[code] || CATALOG[S.baseCode(code)] || T.lookup(SRC, code));

  const state = { program: '', entry: '', planned: [], blocked: [] };

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (saved && saved.term === NEXT) {
        state.planned = Array.isArray(saved.planned) ? saved.planned.filter((c) => typeof c === 'string') : [];
        state.blocked = Array.isArray(saved.blocked) ? saved.blocked.filter((b) => b && typeof b.code === 'string') : [];
        return true;
      }
    } catch { /* start empty */ }
    return false;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ term: NEXT, planned: state.planned, blocked: state.blocked }));
    } catch { /* not saved */ }
  }

  // ---------- The 4-year plan ----------
  // Fall and Spring semesters of the saved plan with their SU term codes.
  function planSemesters() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(S.KEYS.plan) || 'null'); } catch { saved = null; }
    if (!saved || !Array.isArray(saved.semesters)) return [];
    const start = Number((state.entry || CURRENT).slice(0, 4));
    return S.regularSemesters(saved.semesters).map((codes, k) => ({
      term: `${start + Math.floor(k / 2)}${k % 2 ? '02' : '01'}`,
      codes: codes.filter((c) => typeof c === 'string' && !c.startsWith('~')).map(S.canonicalCode),
    }));
  }

  const planFor = (term) => planSemesters().find((s) => s.term === term)?.codes || [];
  const takenBefore = (term) => planSemesters().filter((s) => s.term < term).flatMap((s) => s.codes);

  // ---------- Why a course can't be taken ----------
  // A first guess the student can change: not on the schedule, a prerequisite missing from
  // the earlier semesters of the plan, a clash with the planned courses, else a full section.
  function guessReason(code) {
    if (!T.lookup(SRC, code)) return 'not-offered';
    const taken = takenBefore(NEXT);
    if (taken.length) {
      const has = (p) => taken.some((c) => S.baseCode(c) === S.baseCode(p));
      const groups = CATALOG[code]?.[5] || CATALOG[S.baseCode(code)]?.[5] || [];
      if (groups.some((g) => !g.some(has))) return 'prereq';
    }
    if (!T.fits(code, state.planned, NEXT)) return 'clash';
    return 'full';
  }

  // ---------- Render ----------
  function response() {
    return D.normalize({
      term: NEXT, program: state.program, entry: state.entry,
      planned: state.planned, blocked: state.blocked.map(({ code, reason }) => ({ code, reason })),
    }).response;
  }

  function render() {
    $('#planned-list').innerHTML = state.planned.map((code) => {
      const warn = T.lookup(SRC, code) || !SRC ? '' : `<span class="warn">not on the ${SEASON} schedule</span>`;
      return `<li><span class="code">${esc(code)}</span><span class="name">${esc(nameOf(code))}</span>${warn}
        <button class="x" type="button" data-remove-planned="${esc(code)}" aria-label="Remove ${esc(code)}">×</button></li>`;
    }).join('');

    $('#blocked-list').innerHTML = state.blocked.map((b) => {
      const options = Object.entries(D.REASONS)
        .map(([k, label]) => `<option value="${k}"${k === b.reason ? ' selected' : ''}>${esc(label)}</option>`).join('');
      return `<li><span class="code">${esc(b.code)}</span><span class="name">${esc(nameOf(b.code))}</span>
        <select data-reason="${esc(b.code)}" aria-label="Why you can't take ${esc(b.code)}">${options}</select>
        ${b.guessed ? '<span class="guess">our guess</span>' : ''}
        <button class="x" type="button" data-remove-blocked="${esc(b.code)}" aria-label="Remove ${esc(b.code)}">×</button></li>`;
    }).join('');

    const planned = planFor(NEXT);
    $('#plan-note').textContent = planned.length
      ? `Your 4-year plan has ${planned.length} courses in ${S.termName(NEXT)}.`
      : `Your 4-year plan has no courses in ${S.termName(NEXT)} yet.`;
    $('#fill-btn').disabled = !planned.length;
    $('#output').textContent = JSON.stringify(response(), null, 2);
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  // ---------- Actions ----------
  function fillFromPlan() {
    const codes = planFor(NEXT);
    state.planned = [...new Set([...state.planned, ...codes])];
    state.blocked = state.blocked.filter((b) => !state.planned.includes(b.code));
    save();
    render();
    return codes.length;
  }

  function add(input, list) {
    const code = D.cleanCode(input.value);
    if (!code) return;
    if (!known(code)) { toast(`${code} is not in SU's course catalog`); return; }
    if (state.planned.includes(code) || state.blocked.some((b) => b.code === code)) { toast(`${code} is already listed`); return; }
    if (list === 'planned') state.planned.push(code);
    else state.blocked.push({ code, reason: guessReason(code), guessed: true });
    input.value = '';
    save();
    render();
  }

  function setPicks(program, entry) {
    const { years, ...picks } = S.resolvePicks(program, entry);
    state.program = picks.program;
    state.entry = picks.entry;
    $('#program').value = state.program;
    $('#entry').innerHTML = years.map((t) => `<option value="${esc(t.term)}">${esc(t.termName)}</option>`).join('');
    $('#entry').value = state.entry;
    render();
  }

  function download() {
    const blob = new Blob([JSON.stringify(response(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `course-requests-${NEXT}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText($('#output').textContent);
      toast('Response copied');
    } catch {
      getSelection().selectAllChildren($('#output'));
      toast('Copying was blocked. The text is selected, press Ctrl+C');
    }
  }

  // ---------- Start ----------
  $('#term-name').textContent = S.termName(NEXT);
  $('#course-codes').innerHTML = [...new Set([...Object.keys(CATALOG), ...(SRC ? SRC.byCode.keys() : [])])]
    .sort().map((c) => `<option value="${esc(c)}">${esc(nameOf(c))}</option>`).join('');
  S.fillProgramOptions($('#program'));

  $('#program').addEventListener('change', (e) => setPicks(e.target.value, state.entry));
  $('#entry').addEventListener('change', (e) => setPicks(state.program, e.target.value));
  $('#fill-btn').addEventListener('click', () => toast(`${fillFromPlan()} courses from your plan`));
  $('#planned-form').addEventListener('submit', (e) => { e.preventDefault(); add($('#planned-input'), 'planned'); });
  $('#blocked-form').addEventListener('submit', (e) => { e.preventDefault(); add($('#blocked-input'), 'blocked'); });
  $('#copy-btn').addEventListener('click', copy);
  $('#download-btn').addEventListener('click', download);
  $('main').addEventListener('click', (e) => {
    const p = e.target.closest('[data-remove-planned]');
    const b = e.target.closest('[data-remove-blocked]');
    if (p) state.planned = state.planned.filter((c) => c !== p.dataset.removePlanned);
    else if (b) state.blocked = state.blocked.filter((x) => x.code !== b.dataset.removeBlocked);
    else return;
    save();
    render();
  });
  $('main').addEventListener('change', (e) => {
    const sel = e.target.closest('[data-reason]');
    if (!sel) return;
    const b = state.blocked.find((x) => x.code === sel.dataset.reason);
    if (b) { b.reason = sel.value; b.guessed = false; }
    save();
    render();
  });

  const hadSaved = load();
  const picks = S.readPicks();
  setPicks(picks.program, picks.entry);
  if (!hadSaved) fillFromPlan(); // first visit: start from the 4-year plan, if there is one
})();