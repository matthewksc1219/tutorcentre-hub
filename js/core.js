/* TutorCentreHub core logic — pure, testable, zero dependencies.
   Student data never leaves the device: this module has no network code. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TCHCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var VERSION = '1.0.0';
  var MAX_AGENTS = 5;

  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 8);
  }
  function todayISO(d) {
    d = d || new Date();
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function addDays(iso, days) {
    var d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + days);
    return todayISO(d);
  }
  function daysBetween(a, b) { // b - a in whole days
    return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
  }
  function toMin(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }
  function overlaps(aStart, aEnd, bStart, bEnd) {
    var a1 = toMin(aStart), a2 = toMin(aEnd), b1 = toMin(bStart), b2 = toMin(bEnd);
    if (a1 === null || a2 === null || b1 === null || b2 === null) return false;
    return a1 < b2 && b1 < a2; // touching end-to-start is fine
  }

  /* ---------- roles & permissions ---------- */
  var ROLES = ['admin', 'frontdesk', 'tutor'];
  var PERMISSIONS = {
    admin:     ['students', 'classes', 'attendance', 'fees', 'reports', 'trials', 'tutors', 'settings', 'export', 'ai'],
    frontdesk: ['students', 'classes', 'attendance', 'fees', 'reports', 'trials', 'export'],
    tutor:     ['classes', 'attendance', 'reports', 'trials']
  };
  function can(role, area) {
    return (PERMISSIONS[role] || []).indexOf(area) !== -1;
  }

  /* ---------- empty state & demo seed (fictional) ---------- */
  function emptyState() {
    return {
      version: VERSION, centreName: '',
      students: [], tutors: [], classes: [], enrolments: [],
      attendance: [], fees: [], trials: [], progressNotes: [],
      settings: { mode: 'general', lang: 'zh-Hant', fontScale: 1, highContrast: false,
        reduceMotion: false, lowStim: false, role: 'admin', pinHash: '', pinSalt: '',
        lastBackupAt: '', updateDismissed: '' },
      agents: [] // metadata only here; keys live in a separate local slot
    };
  }
  function seedDemo(state) {
    var t1 = { id: 'tut-demo1', name: '陳老師 (示範)', subjects: '數學', phone: '' };
    var t2 = { id: 'tut-demo2', name: '李老師 (示範)', subjects: '英文', phone: '' };
    var s1 = { id: 'stu-demo1', name: '小明 (示範)', level: 'P5', school: '', parentName: '陳太 (示範)', parentPhone: '', senNote: '', active: true };
    var s2 = { id: 'stu-demo2', name: '小花 (示範)', level: 'P5', school: '', parentName: '李太 (示範)', parentPhone: '', senNote: '', active: true };
    var s3 = { id: 'stu-demo3', name: '阿強 (示範)', level: 'S2', school: '', parentName: '', parentPhone: '', senNote: '', active: true };
    var c1 = { id: 'cls-demo1', name: 'P5 數學提升班 (示範)', subject: '數學', level: 'P5', tutorId: t1.id,
      weekday: 1, start: '16:30', end: '18:00', room: 'A室', capacity: 8, feePerMonth: 1200 };
    var c2 = { id: 'cls-demo2', name: 'S2 英文班 (示範)', subject: '英文', level: 'S2', tutorId: t2.id,
      weekday: 3, start: '17:00', end: '18:30', room: 'B室', capacity: 10, feePerMonth: 1400 };
    state.tutors = [t1, t2]; state.students = [s1, s2, s3]; state.classes = [c1, c2];
    state.enrolments = [
      { id: 'enr-demo1', studentId: s1.id, classId: c1.id, joinedAt: todayISO(), active: true },
      { id: 'enr-demo2', studentId: s2.id, classId: c1.id, joinedAt: todayISO(), active: true },
      { id: 'enr-demo3', studentId: s3.id, classId: c2.id, joinedAt: todayISO(), active: true }
    ];
    state.trials = [{ id: 'tri-demo1', studentName: '新同學 (示範)', level: 'P4', subject: '中文',
      parentPhone: '', stage: 'trial_done', enquiryAt: addDays(todayISO(), -5),
      trialAt: addDays(todayISO(), -3), followUpAt: addDays(todayISO(), -1), note: '' }];
    state.centreName = '示範補習中心';
    return state;
  }

  /* ---------- classes / enrolment ---------- */
  function classStudents(state, classId) {
    var ids = state.enrolments.filter(function (e) { return e.classId === classId && e.active; })
      .map(function (e) { return e.studentId; });
    return state.students.filter(function (s) { return ids.indexOf(s.id) !== -1 && s.active; });
  }
  function enrol(state, studentId, classId) {
    var cls = state.classes.find(function (c) { return c.id === classId; });
    if (!cls) return { ok: false, error: 'class_not_found' };
    var dup = state.enrolments.some(function (e) {
      return e.studentId === studentId && e.classId === classId && e.active; });
    if (dup) return { ok: false, error: 'already_enrolled' };
    if (classStudents(state, classId).length >= (cls.capacity || Infinity))
      return { ok: false, error: 'class_full' };
    var enr = { id: uid('enr'), studentId: studentId, classId: classId,
      joinedAt: todayISO(), active: true };
    state.enrolments.push(enr);
    return { ok: true, enrolment: enr };
  }

  /* ---------- tutor / room schedule conflicts ---------- */
  function scheduleConflicts(state, candidate, ignoreId) {
    var out = [];
    state.classes.forEach(function (c) {
      if (c.id === ignoreId || c.id === candidate.id) return;
      if (+c.weekday !== +candidate.weekday) return;
      if (!overlaps(candidate.start, candidate.end, c.start, c.end)) return;
      if (candidate.tutorId && c.tutorId === candidate.tutorId)
        out.push({ type: 'tutor', classId: c.id, className: c.name });
      if (candidate.room && c.room && candidate.room === c.room)
        out.push({ type: 'room', classId: c.id, className: c.name });
    });
    return out;
  }
  function tutorWeek(state, tutorId) {
    return state.classes.filter(function (c) { return c.tutorId === tutorId; })
      .sort(function (a, b) { return (+a.weekday - +b.weekday) || String(a.start).localeCompare(String(b.start)); });
  }

  /* ---------- attendance ---------- */
  var ATT_STATUSES = ['present', 'late', 'leave', 'absent', 'makeup'];
  function markAttendance(state, classId, dateISO, marks) {
    // marks: {studentId: status}; replaces that class+date sheet
    state.attendance = state.attendance.filter(function (a) {
      return !(a.classId === classId && a.date === dateISO); });
    Object.keys(marks).forEach(function (sid) {
      if (ATT_STATUSES.indexOf(marks[sid]) === -1) return;
      state.attendance.push({ id: uid('att'), classId: classId, studentId: sid,
        date: dateISO, status: marks[sid] });
    });
    return state.attendance.filter(function (a) { return a.classId === classId && a.date === dateISO; });
  }
  function attendanceRate(state, studentId, fromISO, toISO) {
    var rows = state.attendance.filter(function (a) {
      return a.studentId === studentId &&
        (!fromISO || a.date >= fromISO) && (!toISO || a.date <= toISO); });
    var counted = rows.filter(function (a) { return a.status !== 'leave'; });
    var attended = counted.filter(function (a) {
      return a.status === 'present' || a.status === 'late' || a.status === 'makeup'; });
    return { total: counted.length, attended: attended.length,
      absent: counted.length - attended.length,
      rate: counted.length ? Math.round(attended.length / counted.length * 100) : null };
  }
  function unnotifiedAbsences(state, dateISO) {
    return state.attendance.filter(function (a) { return a.date === dateISO && a.status === 'absent'; });
  }

  /* ---------- fees: record only, never collect payment ---------- */
  function feeStatus(fee) {
    var paid = +fee.paidAmount || 0, due = +fee.amount || 0;
    if (paid >= due && due > 0) return 'paid';
    if (paid > 0) return 'partial';
    return 'unpaid';
  }
  function addFee(state, input) {
    var fee = { id: uid('fee'), studentId: input.studentId, classId: input.classId || '',
      period: input.period || todayISO().slice(0, 7), amount: +input.amount || 0,
      paidAmount: +input.paidAmount || 0, method: input.method || '',
      paidAt: input.paidAt || '', receiptNo: input.receiptNo || '', note: input.note || '' };
    if (fee.paidAmount > 0 && !fee.receiptNo)
      fee.receiptNo = 'RC-' + fee.period.replace('-', '') + '-' +
        String(state.fees.length + 1).padStart(4, '0');
    state.fees.push(fee);
    return fee;
  }
  function feeSummary(state, period) {
    var rows = state.fees.filter(function (f) { return !period || f.period === period; });
    var due = 0, paid = 0;
    rows.forEach(function (f) { due += +f.amount || 0; paid += +f.paidAmount || 0; });
    return { count: rows.length, due: due, paid: paid, outstanding: Math.max(0, due - paid),
      unpaidCount: rows.filter(function (f) { return feeStatus(f) !== 'paid'; }).length };
  }
  function generateMonthlyFees(state, period) {
    // one fee record per active enrolment, skipping duplicates for the period
    var created = [];
    state.enrolments.filter(function (e) { return e.active; }).forEach(function (e) {
      var cls = state.classes.find(function (c) { return c.id === e.classId; });
      if (!cls || !(+cls.feePerMonth > 0)) return;
      var exists = state.fees.some(function (f) {
        return f.studentId === e.studentId && f.classId === e.classId && f.period === period; });
      if (exists) return;
      created.push(addFee(state, { studentId: e.studentId, classId: e.classId,
        period: period, amount: cls.feePerMonth }));
    });
    return created;
  }

  /* ---------- trial follow-up pipeline ---------- */
  var TRIAL_STAGES = ['enquiry', 'trial_booked', 'trial_done', 'enrolled', 'lost'];
  function trialDue(state, today) {
    today = today || todayISO();
    return state.trials.filter(function (t) {
      return (t.stage === 'trial_done' || t.stage === 'enquiry' || t.stage === 'trial_booked') &&
        t.followUpAt && t.followUpAt <= today;
    }).sort(function (a, b) { return String(a.followUpAt).localeCompare(String(b.followUpAt)); });
  }
  function trialStats(state) {
    var by = {}; TRIAL_STAGES.forEach(function (s) { by[s] = 0; });
    state.trials.forEach(function (t) { if (by[t.stage] !== undefined) by[t.stage]++; });
    var decided = by.enrolled + by.lost;
    by.conversionRate = decided ? Math.round(by.enrolled / decided * 100) : null;
    return by;
  }

  /* ---------- parent report (draft for human review; no grade promises) ---------- */
  function parentReport(state, studentId, period, labels) {
    var L = labels || {};
    var stu = state.students.find(function (s) { return s.id === studentId; });
    if (!stu) return null;
    var from = period ? period + '-01' : '';
    var to = period ? period + '-31' : '';
    var att = attendanceRate(state, studentId, from, to);
    var myClasses = state.enrolments.filter(function (e) {
      return e.studentId === studentId && e.active; })
      .map(function (e) { return state.classes.find(function (c) { return c.id === e.classId; }); })
      .filter(Boolean);
    var notes = state.progressNotes.filter(function (n) {
      return n.studentId === studentId && (!period || String(n.date).slice(0, 7) === period); });
    var fees = state.fees.filter(function (f) {
      return f.studentId === studentId && (!period || f.period === period); });
    var lines = [];
    lines.push((L.title || 'Parent report') + ' — ' + stu.name +
      (stu.level ? ' (' + stu.level + ')' : '') + (period ? ' · ' + period : ''));
    if (state.centreName) lines.push(state.centreName);
    lines.push('');
    lines.push((L.classes || 'Classes') + ': ' +
      (myClasses.map(function (c) { return c.name; }).join('、') || '—'));
    lines.push((L.attendance || 'Attendance') + ': ' +
      (att.rate === null ? (L.noRecord || 'No record yet')
        : att.attended + '/' + att.total + ' (' + att.rate + '%)'));
    if (notes.length) {
      lines.push(''); lines.push((L.progress || 'Progress notes') + ':');
      notes.forEach(function (n) { lines.push('· ' + n.date + ' ' + n.text); });
    }
    if (fees.length) {
      lines.push(''); lines.push((L.fees || 'Fees') + ':');
      fees.forEach(function (f) {
        lines.push('· ' + f.period + ' HK$' + (+f.amount || 0) +
          ' / ' + (L.paid || 'paid') + ' HK$' + (+f.paidAmount || 0) +
          (f.receiptNo ? ' (' + f.receiptNo + ')' : ''));
      });
    }
    lines.push(''); lines.push(L.footer ||
      'Draft prepared for tutor review before sending. No grade outcome is promised.');
    return lines.join('\n');
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = String(v === undefined || v === null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(headers, rows) {
    return '﻿' + [headers].concat(rows).map(function (r) {
      return r.map(csvCell).join(','); }).join('\r\n');
  }
  function nameOf(list, id) {
    var x = list.find(function (i) { return i.id === id; });
    return x ? x.name : '';
  }
  function reportCSV(state, kind, period) {
    if (kind === 'attendance') {
      var rows = state.attendance
        .filter(function (a) { return !period || a.date.slice(0, 7) === period; })
        .sort(function (a, b) { return a.date.localeCompare(b.date); })
        .map(function (a) { return [a.date, nameOf(state.classes, a.classId),
          nameOf(state.students, a.studentId), a.status]; });
      return toCSV(['date', 'class', 'student', 'status'], rows);
    }
    if (kind === 'fees') {
      return toCSV(['period', 'student', 'class', 'amount', 'paid', 'status', 'method', 'receipt'],
        state.fees.filter(function (f) { return !period || f.period === period; })
          .map(function (f) { return [f.period, nameOf(state.students, f.studentId),
            nameOf(state.classes, f.classId), f.amount, f.paidAmount, feeStatus(f),
            f.method, f.receiptNo]; }));
    }
    if (kind === 'students') {
      return toCSV(['name', 'level', 'parent', 'parent_phone', 'active'],
        state.students.map(function (s) {
          return [s.name, s.level, s.parentName, s.parentPhone, s.active ? 'yes' : 'no']; }));
    }
    if (kind === 'trials') {
      return toCSV(['student', 'level', 'subject', 'stage', 'enquiry', 'trial', 'follow_up'],
        state.trials.map(function (t) {
          return [t.studentName, t.level, t.subject, t.stage, t.enquiryAt, t.trialAt, t.followUpAt]; }));
    }
    return toCSV([], []);
  }

  /* ---------- AI agents: max 5, local/free first, keys never exported ---------- */
  var AGENT_CATALOG = [
    { id: 'ollama', name: 'Ollama (本地)', kind: 'local', needsKey: false,
      note: '完全本機運行，學生資料唔上傳；需要電腦硬件同下載模型' },
    { id: 'lmstudio', name: 'LM Studio (本地)', kind: 'local', needsKey: false,
      note: '完全本機運行，唔上傳；需要電腦硬件同下載模型' },
    { id: 'jan', name: 'Jan (本地)', kind: 'local', needsKey: false,
      note: '完全本機運行，唔上傳' },
    { id: 'gpt4all', name: 'GPT4All (本地)', kind: 'local', needsKey: false,
      note: '完全本機運行，唔上傳' },
    { id: 'llamacpp', name: 'llama.cpp (本地)', kind: 'local', needsKey: false,
      note: '完全本機運行，進階用戶適用' },
    { id: 'groq', name: 'Groq (雲端免費額度)', kind: 'cloud-free', needsKey: true,
      note: '免費額度優先、唔綁卡；用完降級本機，唔彈付費升級' },
    { id: 'openrouter', name: 'OpenRouter (雲端免費模型)', kind: 'cloud-free', needsKey: true,
      note: '揀免費模型；費用自付要先確認' },
    { id: 'cloudflare', name: 'Cloudflare Workers AI (免費額度)', kind: 'cloud-free', needsKey: true,
      note: '免費額度；費用自付要先確認' },
    { id: 'openai', name: 'OpenAI (付費，可選)', kind: 'cloud-paid', needsKey: true,
      note: '付費選項，收費明示；唔係必需' },
    { id: 'anthropic', name: 'Anthropic Claude (付費，可選)', kind: 'cloud-paid', needsKey: true,
      note: '付費選項，收費明示；唔係必需' }
  ];
  function addAgent(state, agent) {
    if (state.agents.length >= MAX_AGENTS) return { ok: false, error: 'agent_limit' };
    var meta = { id: uid('agt'), catalogId: agent.catalogId || '', name: agent.name || '',
      kind: agent.kind || 'local', model: agent.model || '', endpoint: agent.endpoint || '' };
    state.agents.push(meta); // key is stored separately by the UI layer, never here
    return { ok: true, agent: meta };
  }
  /* Anonymised aggregate only — no student names/phones ever leave via AI preview. */
  function anonymisedSummary(state, period) {
    var fs = feeSummary(state, period);
    var ts = trialStats(state);
    return {
      period: period || 'all',
      activeStudents: state.students.filter(function (s) { return s.active; }).length,
      classes: state.classes.length, tutors: state.tutors.length,
      feesDue: fs.due, feesPaid: fs.paid, unpaidRecords: fs.unpaidCount,
      trials: { enquiry: ts.enquiry, trial_done: ts.trial_done,
        enrolled: ts.enrolled, lost: ts.lost, conversionRate: ts.conversionRate }
    };
  }

  /* ---------- export / import: strip PIN + any key material ---------- */
  var SECRET_KEYS = ['pinHash', 'pinSalt', 'apiKey', 'key', 'token', 'secret', 'password'];
  function stripSecrets(value) {
    if (Array.isArray(value)) return value.map(stripSecrets);
    if (value && typeof value === 'object') {
      var out = {};
      Object.keys(value).forEach(function (k) {
        if (SECRET_KEYS.indexOf(k) !== -1) return;
        out[k] = stripSecrets(value[k]);
      });
      return out;
    }
    return value;
  }
  function exportState(state) {
    var copy = stripSecrets(JSON.parse(JSON.stringify(state)));
    copy.exportedAt = new Date().toISOString();
    copy.app = 'TutorCentreHub';
    return copy;
  }
  function importState(json) {
    var data = typeof json === 'string' ? JSON.parse(json) : json;
    if (!data || typeof data !== 'object') throw new Error('invalid_backup');
    var base = emptyState();
    ['students', 'tutors', 'classes', 'enrolments', 'attendance', 'fees', 'trials',
     'progressNotes', 'agents'].forEach(function (k) {
      if (Array.isArray(data[k])) base[k] = data[k].slice(0, 5000);
    });
    if (typeof data.centreName === 'string') base.centreName = data.centreName.slice(0, 80);
    if (data.settings && typeof data.settings === 'object') {
      ['mode', 'lang', 'fontScale', 'highContrast', 'reduceMotion', 'lowStim', 'role']
        .forEach(function (k) { if (data.settings[k] !== undefined) base.settings[k] = data.settings[k]; });
    }
    base.agents = base.agents.slice(0, MAX_AGENTS);
    var clean = stripSecrets(base); // imported files can never inject PIN/keys
    clean.settings.pinHash = ''; clean.settings.pinSalt = '';
    clean.settings.lastBackupAt = ''; clean.settings.updateDismissed = '';
    return clean;
  }

  /* ---------- PIN (salted SHA-256 hex via caller-provided hasher, or fallback) ---------- */
  function simpleHash(str) { // non-crypto fallback only when SubtleCrypto unavailable
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  function pinHash(pin, salt) { return simpleHash(salt + '::' + pin); }
  function validPin(pin) { return /^\d{4,8}$/.test(String(pin || '')); }

  /* ---------- dashboard ---------- */
  function dashboard(state, today) {
    today = today || todayISO();
    var weekday = new Date(today + 'T00:00:00').getDay();
    return {
      todayClasses: state.classes.filter(function (c) { return +c.weekday === weekday; })
        .sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); }),
      activeStudents: state.students.filter(function (s) { return s.active; }).length,
      trialsDue: trialDue(state, today),
      absencesToday: unnotifiedAbsences(state, today),
      feesThisMonth: feeSummary(state, today.slice(0, 7)),
      backupStale: !state.settings.lastBackupAt ||
        daysBetween(String(state.settings.lastBackupAt).slice(0, 10), today) > 14
    };
  }
  function compareVersions(a, b) {
    var pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (var i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
    return 0;
  }

  return {
    VERSION: VERSION, MAX_AGENTS: MAX_AGENTS, ROLES: ROLES, PERMISSIONS: PERMISSIONS,
    ATT_STATUSES: ATT_STATUSES, TRIAL_STAGES: TRIAL_STAGES, AGENT_CATALOG: AGENT_CATALOG,
    uid: uid, todayISO: todayISO, addDays: addDays, daysBetween: daysBetween,
    overlaps: overlaps, can: can, emptyState: emptyState, seedDemo: seedDemo,
    classStudents: classStudents, enrol: enrol, scheduleConflicts: scheduleConflicts,
    tutorWeek: tutorWeek, markAttendance: markAttendance, attendanceRate: attendanceRate,
    unnotifiedAbsences: unnotifiedAbsences, feeStatus: feeStatus, addFee: addFee,
    feeSummary: feeSummary, generateMonthlyFees: generateMonthlyFees,
    trialDue: trialDue, trialStats: trialStats, parentReport: parentReport,
    toCSV: toCSV, reportCSV: reportCSV, addAgent: addAgent,
    anonymisedSummary: anonymisedSummary, exportState: exportState, importState: importState,
    stripSecrets: stripSecrets, pinHash: pinHash, validPin: validPin,
    dashboard: dashboard, compareVersions: compareVersions
  };
});
