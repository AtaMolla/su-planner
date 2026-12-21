/* Course requests: the courses a student plans to take next term and the ones they want but
   can't take, with the reason. A response holds no name and no student ID.
   The same file is meant for su-planner-admin, so both sites read and count one format:
     { v: 1, term: '202702', program: 'cs', entry: '202401',
       planned: ['CS 301', 'MATH 306'],
       blocked: [{ code: 'CS 412', reason: 'clash' }] } */
(function (root) {
  'use strict';

  const VERSION = 1;
  const REASONS = {
    clash: 'Time clash',
    full: 'Section full',
    'not-offered': 'Not offered that term',
    prereq: 'Missing prerequisite',
    other: 'Other reason',
  };
  const CODE = /^[A-Z]{2,5} \d{3,5}[A-Z]?$/;

  // "cs201", "Cs  201" and "CS 201" all become "CS 201".
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/\s+/g, '').replace(/^([A-Z]+)(\d)/, '$1 $2');

  // Checks one response and keeps only the fields of the format, so nothing else is stored.
  // Returns { response, errors }; response is null when the term is not an SU term code.
  function normalize(raw) {
    const errors = [];
    if (!raw || typeof raw !== 'object') return { response: null, errors: ['a response must be an object'] };
    const term = String(raw.term || '');
    if (!/^\d{4}0[123]$/.test(term)) return { response: null, errors: [`"${term}" is not an SU term code`] };
    const planned = [];
    for (const c of Array.isArray(raw.planned) ? raw.planned : []) {
      const code = cleanCode(c);
      if (!CODE.test(code)) errors.push(`"${c}" is not a course code`);
      else if (!planned.includes(code)) planned.push(code);
    }
    const blocked = [];
    for (const b of Array.isArray(raw.blocked) ? raw.blocked : []) {
      const code = cleanCode(b && b.code);
      if (!CODE.test(code)) { errors.push(`"${b && b.code}" is not a course code`); continue; }
      if (planned.includes(code) || blocked.some((x) => x.code === code)) continue;
      blocked.push({ code, reason: REASONS[b.reason] ? b.reason : 'other' });
    }
    const response = {
      v: VERSION, term, program: String(raw.program || ''), entry: String(raw.entry || ''), planned, blocked,
    };
    return { response, errors };
  }

  // Splits CSV text into rows of cells. Cells in quotes may hold commas, new lines and "".
  function csvRows(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Reads responses from JSON, one object or a list, or from a CSV export of a form,
  // where one column holds the response as JSON. Returns { responses, errors }.
  function parse(text) {
    const src = String(text || '').trim();
    const raws = [];
    const errors = [];
    if (src.startsWith('{') || src.startsWith('[')) {
      try {
        const data = JSON.parse(src);
        raws.push(...(Array.isArray(data) ? data : [data]));
      } catch (e) {
        return { responses: [], errors: [`not valid JSON: ${e.message}`] };
      }
    } else {
      csvRows(src).forEach((row, i) => {
        const cell = row.find((c) => c.trim().startsWith('{'));
        if (!cell) return; // the header row, or a row with no response
        try { raws.push(JSON.parse(cell)); } catch { errors.push(`row ${i + 1}: the response is not valid JSON`); }
      });
    }
    const responses = [];
    raws.forEach((raw, i) => {
      const { response, errors: errs } = normalize(raw);
      errors.push(...errs.map((e) => `response ${i + 1}: ${e}`));
      if (response) responses.push(response);
    });
    return { responses, errors };
  }

  // Demand per course: how many students plan it, how many could not take it and why.
  function count(responses) {
    const byCode = new Map();
    const get = (code) => {
      if (!byCode.has(code)) byCode.set(code, { code, planned: 0, blocked: 0, reasons: {} });
      return byCode.get(code);
    };
    for (const r of responses) {
      for (const code of r.planned) get(code).planned++;
      for (const b of r.blocked) {
        const c = get(b.code);
        c.blocked++;
        c.reasons[b.reason] = (c.reasons[b.reason] || 0) + 1;
      }
    }
    return [...byCode.values()].sort((a, b) => b.planned + b.blocked - a.planned - a.blocked || a.code.localeCompare(b.code));
  }

  // Course pairs the same student wants in the same term, planned or blocked, most common first.
  function pairs(responses) {
    const n = new Map();
    for (const r of responses) {
      const codes = [...new Set([...r.planned, ...r.blocked.map((b) => b.code)])].sort();
      for (let i = 0; i < codes.length; i++) {
        for (let j = i + 1; j < codes.length; j++) {
          const key = `${codes[i]}|${codes[j]}`;
          n.set(key, (n.get(key) || 0) + 1);
        }
      }
    }
    return [...n].map(([key, students]) => {
      const [a, b] = key.split('|');
      return { a, b, students };
    }).sort((x, y) => y.students - x.students || x.a.localeCompare(y.a) || x.b.localeCompare(y.b));
  }

  const api = { VERSION, REASONS, cleanCode, normalize, parse, count, pairs };
  root.SUDemand = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);