/* Node tests: node tests/test_core.js */
'use strict';
const assert = require('assert');
const C = require('../js/core.js');
const I = require('../js/i18n.js');
let n = 0;
function ok(cond, msg) { assert(cond, msg); n++; }
function eq(a, b, msg) { assert.strictEqual(a, b, msg); n++; }

/* i18n parity */
const langs = I.LANGS;
const base = Object.keys(I.DICT['zh-Hant']).sort();
ok(base.length >= 100, 'at least 100 UI strings');
for (const l of langs) {
  eq(JSON.stringify(Object.keys(I.DICT[l]).sort()), JSON.stringify(base), 'parity ' + l);
  for (const k of base) ok(String(I.DICT[l][k]).trim().length > 0, l + ' ' + k + ' non-empty');
}

/* seed + enrolment + capacity */
let s = C.seedDemo(C.emptyState());
eq(s.students.length, 3, 'seed students');
eq(C.classStudents(s, 'cls-demo1').length, 2, 'class students');
eq(C.enrol(s, 'stu-demo1', 'cls-demo1').error, 'already_enrolled', 'dup enrol blocked');
s.classes[0].capacity = 2;
eq(C.enrol(s, 'stu-demo3', 'cls-demo1').error, 'class_full', 'capacity enforced');
s.classes[0].capacity = 8;
ok(C.enrol(s, 'stu-demo3', 'cls-demo1').ok, 'enrol ok');

/* schedule conflicts: tutor + room, touching times OK */
let clash = { id: 'x', name: 'X', tutorId: 'tut-demo1', weekday: 1, start: '17:00', end: '18:30', room: 'A室' };
let conf = C.scheduleConflicts(s, clash);
eq(conf.length, 2, 'tutor+room clash');
ok(conf.some(c => c.type === 'tutor') && conf.some(c => c.type === 'room'), 'clash types');
let touching = { id: 'y', name: 'Y', tutorId: 'tut-demo1', weekday: 1, start: '18:00', end: '19:00', room: 'A室' };
eq(C.scheduleConflicts(s, touching).length, 0, 'back-to-back is fine');
let otherDay = { id: 'z', name: 'Z', tutorId: 'tut-demo1', weekday: 2, start: '17:00', end: '18:00', room: 'A室' };
eq(C.scheduleConflicts(s, otherDay).length, 0, 'different weekday fine');
eq(C.tutorWeek(s, 'tut-demo1').length, 1, 'tutor week');

/* attendance */
C.markAttendance(s, 'cls-demo1', '2026-12-14', { 'stu-demo1': 'present', 'stu-demo2': 'absent', 'stu-demo3': 'leave' });
C.markAttendance(s, 'cls-demo1', '2026-12-21', { 'stu-demo1': 'late', 'stu-demo2': 'present', 'stu-demo3': 'present' });
let rate = C.attendanceRate(s, 'stu-demo1', '2026-12-01', '2026-12-31');
eq(rate.rate, 100, 'present+late = 100%');
eq(C.attendanceRate(s, 'stu-demo2').rate, 50, 'one absent = 50%');
eq(C.attendanceRate(s, 'stu-demo3').total, 1, 'leave excluded from denominator');
eq(C.unnotifiedAbsences(s, '2026-12-14').length, 1, 'absence list');
C.markAttendance(s, 'cls-demo1', '2026-12-14', { 'stu-demo1': 'present' }); // replace sheet
eq(C.unnotifiedAbsences(s, '2026-12-14').length, 0, 'sheet replaced not duplicated');
C.markAttendance(s, 'cls-demo1', '2026-12-28', { 'stu-demo1': 'bogus' });
eq(s.attendance.filter(a => a.date === '2026-12-28').length, 0, 'invalid status dropped');

/* fees: record only */
let period = '2026-12';
let made = C.generateMonthlyFees(s, period);
ok(made.length >= 3, 'monthly fees generated');
eq(C.generateMonthlyFees(s, period).length, 0, 'no duplicate monthly fees');
let f = made[0];
eq(C.feeStatus(f), 'unpaid', 'starts unpaid');
f.paidAmount = f.amount / 2; eq(C.feeStatus(f), 'partial', 'partial');
f.paidAmount = f.amount; eq(C.feeStatus(f), 'paid', 'paid');
let sum = C.feeSummary(s, period);
ok(sum.due > 0 && sum.outstanding === sum.due - sum.paid, 'fee summary maths');
let paidFee = C.addFee(s, { studentId: 'stu-demo1', period, amount: 100, paidAmount: 100, method: 'FPS' });
ok(/^RC-202612-\d{4}$/.test(paidFee.receiptNo), 'receipt number auto');

/* trials pipeline */
s.trials.push({ id: 't2', studentName: 'B', stage: 'enrolled', followUpAt: '2020-01-01' });
s.trials.push({ id: 't3', studentName: 'C', stage: 'lost', followUpAt: '2020-01-01' });
let due = C.trialDue(s, C.todayISO());
ok(due.length >= 1 && due.every(t => t.stage !== 'enrolled' && t.stage !== 'lost'), 'due excludes decided');
let ts = C.trialStats(s);
eq(ts.conversionRate, 50, 'conversion 1/2');

/* parent report: contains facts, no promises, no other students */
s.progressNotes.push({ id: 'n1', studentId: 'stu-demo1', date: '2026-12-10', text: '分數加減全對' });
let rep = C.parentReport(s, 'stu-demo1', '2026-12', { title: '家長報告', footer: '唔保證成績' });
ok(rep.includes('小明') && rep.includes('分數加減全對'), 'report content');
ok(!rep.includes('小花'), 'report never names classmates');
eq(C.parentReport(s, 'nobody', '2026-12'), null, 'unknown student null');

/* CSV */
let csv = C.reportCSV(s, 'fees', period);
ok(csv.charCodeAt(0) === 0xFEFF, 'CSV BOM for Excel');
ok(csv.includes('receipt'), 'CSV header');
ok(C.toCSV(['a'], [['x,"y"']]).includes('"x,""y"""'), 'CSV escaping');
for (const k of ['attendance', 'students', 'trials']) ok(C.reportCSV(s, k, period).length > 10, 'csv ' + k);

/* roles */
ok(C.can('admin', 'ai') && C.can('admin', 'settings'), 'admin all');
ok(!C.can('frontdesk', 'ai') && !C.can('frontdesk', 'settings') && C.can('frontdesk', 'fees'), 'frontdesk limits');
ok(C.can('tutor', 'attendance') && !C.can('tutor', 'fees') && !C.can('tutor', 'students'), 'tutor limits');
ok(!C.can('nobody', 'classes'), 'unknown role nothing');

/* AI agents: max 5, local/free first in catalog, anonymised summary has no names */
eq(C.AGENT_CATALOG[0].kind, 'local', 'local agent first');
ok(C.AGENT_CATALOG.findIndex(a => a.kind === 'cloud-paid') >
   C.AGENT_CATALOG.findIndex(a => a.kind === 'cloud-free'), 'free before paid');
let s2 = C.emptyState();
for (let i = 0; i < 5; i++) ok(C.addAgent(s2, { name: 'A' + i }).ok, 'agent ' + i);
eq(C.addAgent(s2, { name: 'sixth' }).error, 'agent_limit', '6th agent blocked');
let anon = JSON.stringify(C.anonymisedSummary(s, period));
ok(!anon.includes('小明') && !anon.includes('陳太'), 'anonymised summary: no names');

/* export strips PIN + keys; import cannot inject them */
s.settings.pinHash = 'HASHVALUE'; s.settings.pinSalt = 'SALTVALUE';
s.agents.push({ id: 'a1', name: 'X', apiKey: 'SECRETKEYVALUE' });
let exported = JSON.stringify(C.exportState(s));
ok(!exported.includes('HASHVALUE') && !exported.includes('SALTVALUE') &&
   !exported.includes('SECRETKEYVALUE'), 'export strips secrets');
let imported = C.importState({ students: [{ id: 'q', name: 'Q' }],
  settings: { pinHash: 'INJECTED', role: 'tutor' }, agents: new Array(9).fill({ name: 'x' }) });
eq(imported.settings.pinHash, '', 'import cannot inject PIN');
eq(imported.settings.role, 'tutor', 'import keeps safe settings');
eq(imported.agents.length, 5, 'import caps agents at 5');
assert.throws(() => C.importState('42'), /invalid_backup/); n++;

/* PIN */
ok(C.validPin('1234') && C.validPin('12345678') && !C.validPin('123') && !C.validPin('abcd'), 'pin format');
ok(C.pinHash('1234', 'saltA') !== C.pinHash('1234', 'saltB'), 'salt matters');
eq(C.pinHash('1234', 'saltA'), C.pinHash('1234', 'saltA'), 'pin hash stable');

/* dashboard + versions */
let d = C.dashboard(s, '2026-12-14'); // a Monday
ok(Array.isArray(d.todayClasses), 'dashboard classes');
eq(d.backupStale, true, 'never backed up = stale');
s.settings.lastBackupAt = '2026-12-14T00:00:00Z';
eq(C.dashboard(s, '2026-12-14').backupStale, false, 'fresh backup not stale');
ok(C.compareVersions('1.1.0', '1.0.0') > 0 && C.compareVersions('1.0.0', '1.0.0') === 0 &&
   C.compareVersions('0.9.9', '1.0.0') < 0, 'version compare');
eq(C.VERSION, '1.0.0', 'version constant');

console.log('PASS ' + n + ' assertions');
