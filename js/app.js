/* TutorCentreHub UI — pure front-end PWA. Student data: localStorage only, zero upload.
   AI keys live in a separate local slot and are excluded from every export. */
(function () {
  'use strict';
  var C = window.TCHCore, I = window.TCHI18n;
  var LS_STATE = 'tutorcentrehub.state.v1';
  var LS_KEYS = 'tutorcentrehub.agentkeys.v1'; // separate slot, never exported
  var state = load();
  var view = 'home';
  var unlocked = !state.settings.pinHash;
  var attDraft = { classId: '', date: C.todayISO(), marks: {} };
  var reportText = '';
  var feePeriod = C.todayISO().slice(0, 7);

  function load() {
    try {
      var raw = localStorage.getItem(LS_STATE);
      if (raw) return C.importState(JSON.parse(raw)), restoreLocal(JSON.parse(raw));
    } catch (e) { /* fall through */ }
    return C.emptyState();
  }
  function restoreLocal(raw) {
    var s = C.importState(raw);
    if (raw.settings) { // PIN hash stays on-device only
      s.settings.pinHash = raw.settings.pinHash || '';
      s.settings.pinSalt = raw.settings.pinSalt || '';
      s.settings.lastBackupAt = raw.settings.lastBackupAt || '';
      s.settings.updateDismissed = raw.settings.updateDismissed || '';
    }
    return s;
  }
  function save() { localStorage.setItem(LS_STATE, JSON.stringify(state)); }
  function keys() {
    try { return JSON.parse(localStorage.getItem(LS_KEYS) || '{}'); } catch (e) { return {}; }
  }
  function saveKey(agentId, key) {
    var k = keys(); if (key) k[agentId] = key; else delete k[agentId];
    localStorage.setItem(LS_KEYS, JSON.stringify(k));
  }
  function lang() { return state.settings.lang || 'zh-Hant'; }
  function t(k) { return I.t(lang(), k); }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function toast(msg) {
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }
  function weekdayName(n) { return t('weekdays').split(',')[+n] || ''; }
  function tutorName(id) {
    var x = state.tutors.find(function (i) { return i.id === id; });
    return x ? x.name : '—';
  }
  function studentName(id) {
    var x = state.students.find(function (i) { return i.id === id; });
    return x ? x.name : '—';
  }
  function className(id) {
    var x = state.classes.find(function (i) { return i.id === id; });
    return x ? x.name : '—';
  }
  function can(area) { return C.can(state.settings.role, area); }

  function applyPrefs() {
    document.documentElement.lang = lang() === 'en' ? 'en' : (lang() === 'zh-Hans' ? 'zh-Hans' : 'zh-Hant-HK');
    document.documentElement.style.setProperty('--font-scale', state.settings.fontScale || 1);
    document.body.className =
      (state.settings.mode === 'advanced' ? 'mode-advanced' : 'mode-general') +
      (state.settings.highContrast ? ' high-contrast' : '') +
      (state.settings.reduceMotion ? ' reduce-motion' : '') +
      (state.settings.lowStim ? ' low-stim' : '');
    $('#skipLink').textContent = t('skipToContent');
  }

  var NAV = [
    ['home', 'nav_home', 'classes'], ['classes', 'nav_classes', 'classes'],
    ['attendance', 'nav_attendance', 'attendance'], ['students', 'nav_students', 'students'],
    ['fees', 'nav_fees', 'fees'], ['trials', 'nav_trials', 'trials'],
    ['reports', 'nav_reports', 'reports'], ['settings', 'nav_settings', 'settings']
  ];

  function render() {
    applyPrefs();
    var app = $('#app');
    if (!unlocked) { app.innerHTML = lockHtml(); bindLock(); return; }
    var nav = NAV.filter(function (n) { return can(n[2]); }).map(function (n) {
      var adv = (n[0] === 'reports') ? ' advanced-only' : '';
      return '<button class="' + adv + '" data-view="' + n[0] + '"' +
        (view === n[0] ? ' aria-current="page"' : '') + '>' + t(n[1]) + '</button>';
    }).join('');
    app.innerHTML =
      '<header class="top"><div class="brand"><img src="icon.svg" alt="">' +
      '<div><h1>' + esc(state.centreName || t('appName')) + '</h1><p>' +
      t('appSub') + ' · v' + C.VERSION + '<br>' + t('tagline') + '</p></div></div>' +
      '<div class="seg" role="group" aria-label="mode">' +
      '<button data-mode="general" aria-pressed="' + (state.settings.mode !== 'advanced') + '">' + t('mode_general') + '</button>' +
      '<button data-mode="advanced" aria-pressed="' + (state.settings.mode === 'advanced') + '">' + t('mode_advanced') + '</button></div>' +
      '<div style="min-width:150px"><label class="small" for="langSel" style="margin:0 0 .2rem">' + t('language') + '</label>' +
      '<select id="langSel">' +
      '<option value="zh-Hant"' + (lang() === 'zh-Hant' ? ' selected' : '') + '>繁體中文</option>' +
      '<option value="zh-Hans"' + (lang() === 'zh-Hans' ? ' selected' : '') + '>简体中文</option>' +
      '<option value="en"' + (lang() === 'en' ? ' selected' : '') + '>English</option></select></div>' +
      '</header>' +
      '<nav class="tabs" aria-label="main">' + nav + '</nav>' +
      '<main id="main" tabindex="-1">' + viewHtml() + '</main>' +
      '<footer><p>' + t('privacyNote') + '</p><p>' + t('noAds') + '</p></footer>';
    bindShell(); bindView();
  }

  function lockHtml() {
    return '<main id="main" class="lock"><div class="card"><img src="icon.svg" alt="" width="72">' +
      '<h1>' + t('appName') + '</h1><label for="pinInput">' + t('enterPin') + '</label>' +
      '<input id="pinInput" type="password" inputmode="numeric" autocomplete="off" maxlength="8">' +
      '<p class="muted" id="pinErr" role="alert"></p>' +
      '<button class="btn" id="unlockBtn" style="width:100%">' + t('unlock') + '</button></div></main>';
  }
  function bindLock() {
    function go() {
      var v = $('#pinInput').value;
      if (C.pinHash(v, state.settings.pinSalt) === state.settings.pinHash) {
        unlocked = true; render();
      } else { $('#pinErr').textContent = t('wrongPin'); }
    }
    $('#unlockBtn').addEventListener('click', go);
    $('#pinInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    $('#pinInput').focus();
  }
  function bindShell() {
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.settings.mode = b.dataset.mode; save(); render();
        toast(b.dataset.mode === 'advanced' ? t('mode_advanced_hint') : t('mode_general_hint'));
      });
    });
    $('#langSel').addEventListener('change', function (e) {
      state.settings.lang = e.target.value; save(); render();
    });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () { view = b.dataset.view; render(); });
    });
  }

  function viewHtml() {
    if (view === 'classes') return classesHtml();
    if (view === 'attendance') return attendanceHtml();
    if (view === 'students') return studentsHtml();
    if (view === 'fees') return feesHtml();
    if (view === 'trials') return trialsHtml();
    if (view === 'reports') return reportsHtml();
    if (view === 'settings') return settingsHtml();
    return homeHtml();
  }

  /* ---------- home ---------- */
  function homeHtml() {
    var d = C.dashboard(state);
    var h = '';
    if (d.backupStale && can('export'))
      h += '<div class="banner"><strong>' + t('backupStale') + '</strong> ' +
        '<button class="btn small-btn" id="backupNowBtn">' + t('backupNow') + '</button></div>';
    h += '<section class="card"><h2>' + t('todayClasses') + ' · ' + C.todayISO() +
      ' (' + weekdayName(new Date().getDay()) + ')</h2>';
    h += d.todayClasses.length ? '<ul class="list">' + d.todayClasses.map(function (c) {
      return '<li><span><strong>' + esc(c.start) + '–' + esc(c.end) + '</strong> ' + esc(c.name) +
        '<br><span class="muted">' + esc(tutorName(c.tutorId)) + ' · ' + esc(c.room || '') + ' · ' +
        C.classStudents(state, c.id).length + ' ' + t('people') + '</span></span>' +
        '<button class="btn small-btn" data-att-class="' + c.id + '">' + t('nav_attendance') + '</button></li>';
    }).join('') + '</ul>' : '<p class="muted">' + t('noClassToday') + '</p>';
    h += '</section><div class="grid">';
    h += statCard(t('activeStudents'), d.activeStudents);
    h += statCard(t('trialsDue'), d.trialsDue.length);
    h += statCard(t('absencesToday'), d.absencesToday.length);
    if (can('fees')) h += statCard(t('feesThisMonth') + ' HK$' + d.feesThisMonth.paid,
      t('outstanding') + ' HK$' + d.feesThisMonth.outstanding);
    h += '</div>';
    if (d.trialsDue.length) {
      h += '<section class="card"><h2>' + t('trialsDue') + '</h2><ul class="list">' +
        d.trialsDue.map(function (tr) {
          return '<li><span><strong>' + esc(tr.studentName) + '</strong> ' + esc(tr.subject || '') +
            ' <span class="badge bad">' + t('overdue') + ' ' + esc(tr.followUpAt) + '</span></span>' +
            '<button class="btn small-btn secondary" data-goto="trials">' + t('nav_trials') + '</button></li>';
        }).join('') + '</ul></section>';
    }
    if (!state.students.length && !state.classes.length)
      h += '<section class="card"><h2>' + t('demoData') + '</h2><p class="muted">' + t('tagline') +
        '</p><button class="btn" id="seedBtn">' + t('demoData') + '</button></section>';
    return h;
  }
  function statCard(label, value) {
    return '<section class="card"><div class="muted">' + esc(label) +
      '</div><div class="stat">' + esc(value) + '</div></section>';
  }

  /* ---------- classes & tutors ---------- */
  function classesHtml() {
    var tutorOpts = state.tutors.map(function (x) {
      return '<option value="' + x.id + '">' + esc(x.name) + '</option>'; }).join('');
    var wdOpts = [0, 1, 2, 3, 4, 5, 6].map(function (n) {
      return '<option value="' + n + '">' + weekdayName(n) + '</option>'; }).join('');
    var h = '<section class="card"><h2>' + t('nav_classes') + '</h2>';
    h += state.classes.length ? '<ul class="list">' + state.classes
      .slice().sort(function (a, b) { return (+a.weekday - +b.weekday) || String(a.start).localeCompare(String(b.start)); })
      .map(function (c) {
        var conflicts = C.scheduleConflicts(state, c, c.id);
        return '<li><span><strong>' + esc(c.name) + '</strong> ' +
          '<span class="badge">' + weekdayName(c.weekday) + ' ' + esc(c.start) + '–' + esc(c.end) + '</span> ' +
          (conflicts.length ? '<span class="badge bad">' +
            conflicts.map(function (x) { return t(x.type === 'tutor' ? 'conflictTutor' : 'conflictRoom'); }).join('、') + '</span>' : '') +
          '<br><span class="muted">' + esc(tutorName(c.tutorId)) + ' · ' + esc(c.room || '') + ' · ' +
          t('enrolledCount') + ' ' + C.classStudents(state, c.id).length + '/' + esc(c.capacity || '∞') +
          ' · HK$' + esc(c.feePerMonth || 0) + '</span></span>' +
          '<span class="row"><button class="btn small-btn secondary" data-att-class="' + c.id + '">' + t('nav_attendance') + '</button>' +
          '<button class="btn small-btn secondary" data-del-class="' + c.id + '">' + t('delete') + '</button></span></li>';
      }).join('') + '</ul>' : '<p class="muted">—</p>';
    h += '</section>';
    h += '<div class="grid2"><section class="card"><h2>' + t('addClass') + '</h2>' +
      '<label>' + t('className') + '*<input id="cName"></label>' +
      '<div class="grid2"><div><label>' + t('subject') + '<input id="cSubject"></label></div>' +
      '<div><label>' + t('level') + '<input id="cLevel" placeholder="P5 / S2"></label></div></div>' +
      '<label>' + t('tutor') + '<select id="cTutor"><option value="">—</option>' + tutorOpts + '</select></label>' +
      '<div class="grid2"><div><label>' + t('weekday') + '<select id="cWeekday">' + wdOpts + '</select></label></div>' +
      '<div><label>' + t('room') + '<input id="cRoom"></label></div></div>' +
      '<div class="grid2"><div><label>' + t('startTime') + '<input id="cStart" type="time" value="16:30"></label></div>' +
      '<div><label>' + t('endTime') + '<input id="cEnd" type="time" value="18:00"></label></div></div>' +
      '<div class="grid2"><div><label>' + t('capacity') + '<input id="cCap" type="number" min="1" value="8"></label></div>' +
      '<div><label>' + t('feePerMonth') + '<input id="cFee" type="number" min="0" value="1200"></label></div></div>' +
      '<p class="muted" id="cConflict" role="alert"></p>' +
      '<button class="btn" id="addClassBtn">' + t('addClass') + '</button></section>';
    h += '<section class="card"><h2>' + t('tutorSchedule') + '</h2>' +
      (state.tutors.length ? state.tutors.map(function (tu) {
        var wk = C.tutorWeek(state, tu.id);
        return '<p><strong>' + esc(tu.name) + '</strong> <span class="muted">' + esc(tu.subjects || '') + '</span><br>' +
          (wk.length ? wk.map(function (c) {
            return '<span class="badge">' + weekdayName(c.weekday) + ' ' + esc(c.start) + ' ' + esc(c.name) + '</span>';
          }).join(' ') : '<span class="muted">—</span>') + '</p>';
      }).join('') : '<p class="muted">—</p>') +
      '<label>' + t('tutor') + '*<input id="tName"></label>' +
      '<label>' + t('tutorSubjects') + '<input id="tSubjects"></label>' +
      '<button class="btn secondary" id="addTutorBtn">' + t('addTutor') + '</button></section></div>';
    return h;
  }

  /* ---------- attendance ---------- */
  function attendanceHtml() {
    if (!attDraft.classId && state.classes.length) attDraft.classId = state.classes[0].id;
    var opts = state.classes.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === attDraft.classId ? ' selected' : '') + '>' +
        esc(c.name) + ' (' + weekdayName(c.weekday) + ' ' + esc(c.start) + ')</option>'; }).join('');
    var students = attDraft.classId ? C.classStudents(state, attDraft.classId) : [];
    var existing = {};
    state.attendance.filter(function (a) {
      return a.classId === attDraft.classId && a.date === attDraft.date;
    }).forEach(function (a) { existing[a.studentId] = a.status; });
    var h = '<section class="card"><h2>' + t('nav_attendance') + '</h2><div class="grid2">' +
      '<div><label>' + t('pickClass') + '<select id="attClass">' + opts + '</select></label></div>' +
      '<div><label>' + t('pickDate') + '<input id="attDate" type="date" value="' + attDraft.date + '"></label></div></div>' +
      '<p class="row"><button class="btn secondary" id="attAllPresent">' + t('markAllPresent') + '</button></p>';
    h += students.length ? '<ul class="list">' + students.map(function (s) {
      var cur = attDraft.marks[s.id] || existing[s.id] || '';
      return '<li><strong>' + esc(s.name) + '</strong><span class="att-group" role="group" aria-label="' + esc(s.name) + '">' +
        C.ATT_STATUSES.map(function (st) {
          return '<button data-att-student="' + s.id + '" data-att-status="' + st +
            '" aria-pressed="' + (cur === st) + '">' + t('att_' + st) + '</button>';
        }).join('') + '</span></li>';
    }).join('') + '</ul>' : '<p class="muted">—</p>';
    h += '<p><button class="btn" id="attSave">' + t('saveAttendance') + '</button></p></section>';
    return h;
  }

  /* ---------- students ---------- */
  function studentsHtml() {
    var classOpts = state.classes.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('');
    var h = '<section class="card"><h2>' + t('nav_students') + ' (' +
      state.students.filter(function (s) { return s.active; }).length + ')</h2>';
    h += state.students.length ? '<ul class="list">' + state.students.map(function (s) {
      var my = state.enrolments.filter(function (e) { return e.studentId === s.id && e.active; })
        .map(function (e) { return className(e.classId); });
      var rate = C.attendanceRate(state, s.id);
      return '<li><span><strong>' + esc(s.name) + '</strong> <span class="badge">' + esc(s.level || '') + '</span> ' +
        '<span class="badge ' + (s.active ? 'ok' : 'bad') + '">' + t(s.active ? 'active' : 'inactive') + '</span><br>' +
        '<span class="muted">' + esc(my.join('、') || '—') + ' · ' + t('reportAttendance') + ' ' +
        (rate.rate === null ? '—' : rate.rate + '%') +
        (s.parentName ? ' · ' + esc(s.parentName) + ' ' + esc(s.parentPhone || '') : '') + '</span></span>' +
        '<span class="row"><select data-enrol-class="' + s.id + '" aria-label="' + t('enrol') + '">' + classOpts + '</select>' +
        '<button class="btn small-btn" data-enrol="' + s.id + '">' + t('enrol') + '</button>' +
        '<button class="btn small-btn secondary" data-toggle-student="' + s.id + '">' +
        t(s.active ? 'inactive' : 'active') + '</button></span></li>';
    }).join('') + '</ul>' : '<p class="muted">—</p>';
    h += '</section><section class="card"><h2>' + t('addStudent') + '</h2>' +
      '<div class="grid2"><div><label>' + t('studentName') + '*<input id="sName"></label></div>' +
      '<div><label>' + t('level') + '<input id="sLevel" placeholder="P5 / S2"></label></div></div>' +
      '<div class="grid2"><div><label>' + t('parentName') + '<input id="sParent"></label></div>' +
      '<div><label>' + t('parentPhone') + '<input id="sPhone" inputmode="tel"></label></div></div>' +
      '<label>' + t('school') + '<input id="sSchool"></label>' +
      '<label>' + t('senNote') + '<input id="sSen"></label>' +
      '<button class="btn" id="addStudentBtn">' + t('addStudent') + '</button></section>';
    return h;
  }

  /* ---------- fees (record only) ---------- */
  function feesHtml() {
    var sum = C.feeSummary(state, feePeriod);
    var rows = state.fees.filter(function (f) { return f.period === feePeriod; });
    var stuOpts = state.students.filter(function (s) { return s.active; }).map(function (s) {
      return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
    var h = '<div class="banner">' + t('feesNote') + '</div>' +
      '<section class="card"><h2>' + t('nav_fees') + '</h2><div class="grid2">' +
      '<div><label>' + t('period') + '<input id="feePeriod" type="month" value="' + feePeriod + '"></label></div>' +
      '<div><p class="stat">HK$' + sum.paid + ' / HK$' + sum.due + '</p><p class="muted">' +
      t('outstanding') + ' HK$' + sum.outstanding + ' · ' + sum.unpaidCount + '</p></div></div>' +
      '<p class="row"><button class="btn" id="genFeesBtn">' + t('generateFees') + '</button></p>';
    h += rows.length ? '<div style="overflow-x:auto"><table><thead><tr><th>' + t('studentName') +
      '</th><th>' + t('nav_classes') + '</th><th>' + t('amount') + '</th><th>' + t('paidAmount') +
      '</th><th>' + t('method') + '</th><th>' + t('receiptNo') + '</th><th></th></tr></thead><tbody>' +
      rows.map(function (f) {
        var st = C.feeStatus(f);
        return '<tr><td><strong>' + esc(studentName(f.studentId)) + '</strong></td><td>' +
          esc(className(f.classId)) + '</td><td>HK$' + esc(f.amount) + '</td><td>HK$' + esc(f.paidAmount) +
          ' <span class="badge ' + (st === 'paid' ? 'ok' : st === 'partial' ? 'mid' : 'bad') + '">' +
          t('fee_' + st) + '</span></td><td>' + esc(f.method || '') + '</td><td>' + esc(f.receiptNo || '') +
          '</td><td>' + (st !== 'paid'
            ? '<button class="btn small-btn" data-pay-fee="' + f.id + '">' + t('recordPayment') + '</button>' : '') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="muted">—</p>';
    h += '</section><section class="card"><h2>' + t('addFee') + '</h2>' +
      '<label>' + t('studentName') + '<select id="fStudent">' + stuOpts + '</select></label>' +
      '<div class="grid2"><div><label>' + t('amount') + '<input id="fAmount" type="number" min="0"></label></div>' +
      '<div><label>' + t('paidAmount') + '<input id="fPaid" type="number" min="0" value="0"></label></div></div>' +
      '<label>' + t('method') + '<input id="fMethod" placeholder="FPS / PayMe / 現金"></label>' +
      '<button class="btn" id="addFeeBtn">' + t('addFee') + '</button></section>';
    return h;
  }

  /* ---------- trials ---------- */
  function trialsHtml() {
    var stats = C.trialStats(state);
    var today = C.todayISO();
    var h = '<section class="card"><h2>' + t('nav_trials') + '</h2><p>' +
      C.TRIAL_STAGES.map(function (s) {
        return '<span class="badge">' + t('stage_' + s) + ' ' + stats[s] + '</span>';
      }).join(' ') + ' <strong>' + t('conversion') + ': ' +
      (stats.conversionRate === null ? '—' : stats.conversionRate + '%') + '</strong></p>';
    h += state.trials.length ? '<ul class="list">' + state.trials
      .slice().sort(function (a, b) { return String(a.followUpAt || '9999').localeCompare(String(b.followUpAt || '9999')); })
      .map(function (tr) {
        var due = ['enquiry', 'trial_booked', 'trial_done'].indexOf(tr.stage) !== -1 &&
          tr.followUpAt && tr.followUpAt <= today;
        return '<li><span><strong>' + esc(tr.studentName) + '</strong> ' + esc(tr.level || '') + ' ' +
          esc(tr.subject || '') + '<br><span class="muted">' + t('enquiryAt') + ' ' + esc(tr.enquiryAt || '—') +
          ' · ' + t('trialAt') + ' ' + esc(tr.trialAt || '—') + ' · ' + t('followUpAt') + ' ' +
          esc(tr.followUpAt || '—') + (tr.parentPhone ? ' · ' + esc(tr.parentPhone) : '') + '</span>' +
          (due ? ' <span class="badge bad">' + t('overdue') + '</span>' : '') + '</span>' +
          '<select data-trial-stage="' + tr.id + '" aria-label="stage">' +
          C.TRIAL_STAGES.map(function (s) {
            return '<option value="' + s + '"' + (s === tr.stage ? ' selected' : '') + '>' +
              t('stage_' + s) + '</option>'; }).join('') + '</select></li>';
      }).join('') + '</ul>' : '<p class="muted">—</p>';
    h += '</section><section class="card"><h2>' + t('addTrial') + '</h2>' +
      '<div class="grid2"><div><label>' + t('trialStudent') + '*<input id="trName"></label></div>' +
      '<div><label>' + t('level') + '<input id="trLevel"></label></div></div>' +
      '<div class="grid2"><div><label>' + t('subject') + '<input id="trSubject"></label></div>' +
      '<div><label>' + t('parentPhone') + '<input id="trPhone" inputmode="tel"></label></div></div>' +
      '<div class="grid2"><div><label>' + t('trialAt') + '<input id="trTrialAt" type="date"></label></div>' +
      '<div><label>' + t('followUpAt') + '<input id="trFollow" type="date" value="' +
      C.addDays(today, 2) + '"></label></div></div>' +
      '<button class="btn" id="addTrialBtn">' + t('addTrial') + '</button></section>';
    return h;
  }

  /* ---------- reports & parent report ---------- */
  function reportsHtml() {
    var stuOpts = state.students.map(function (s) {
      return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
    var h = '<section class="card"><h2>' + t('parentReport') + '</h2>' +
      '<p class="muted">' + t('reportDraftWarn') + '</p><div class="grid2">' +
      '<div><label>' + t('studentName') + '<select id="rStudent">' + stuOpts + '</select></label></div>' +
      '<div><label>' + t('period') + '<input id="rPeriod" type="month" value="' +
      C.todayISO().slice(0, 7) + '"></label></div></div>' +
      '<label>' + t('progressNote') + '<input id="rNote" placeholder="' + esc(t('notePlaceholder')) + '"></label>' +
      '<p class="row"><button class="btn secondary" id="addNoteBtn">' + t('addNote') + '</button>' +
      '<button class="btn" id="genReportBtn">' + t('generateReport') + '</button></p>' +
      (reportText ? '<pre class="report" id="reportPre">' + esc(reportText) + '</pre>' +
        '<p class="row no-print"><button class="btn secondary" id="copyReportBtn">' + t('copyReport') + '</button>' +
        '<button class="btn secondary" id="readReportBtn">' + t('readAloud') + '</button>' +
        '<button class="btn secondary" onclick="window.print()">' + t('printReport') + '</button></p>' : '') +
      '</section>';
    h += '<section class="card advanced-only"><h2>' + t('nav_reports') + ' CSV</h2>' +
      '<label>' + t('period') + '<input id="csvPeriod" type="month" value="' + C.todayISO().slice(0, 7) + '"></label>' +
      '<p class="row">' +
      ['attendance', 'fees', 'students', 'trials'].map(function (k) {
        return '<button class="btn secondary" data-csv="' + k + '">' +
          t('csv' + k[0].toUpperCase() + k.slice(1)) + '</button>';
      }).join('') +
      '<button class="btn secondary" onclick="window.print()">' + t('printPage') + '</button></p></section>';
    return h;
  }

  /* ---------- settings / AI / backup ---------- */
  function settingsHtml() {
    var s = state.settings;
    var h = '<section class="card"><h2>' + t('settings') + '</h2>' +
      '<label>' + t('centreName') + '<input id="setCentre" value="' + esc(state.centreName) + '"></label>' +
      '<label>' + t('role') + '<select id="setRole">' +
      C.ROLES.map(function (r) {
        return '<option value="' + r + '"' + (s.role === r ? ' selected' : '') + '>' + t('role_' + r) + '</option>';
      }).join('') + '</select></label>' +
      '<label>' + t('fontSize') + '<select id="setFont">' +
      [1, 1.15, 1.3].map(function (f) {
        return '<option value="' + f + '"' + (+s.fontScale === f ? ' selected' : '') + '>' +
          Math.round(f * 100) + '%</option>'; }).join('') + '</select></label>' +
      [['highContrast', 'highContrast'], ['reduceMotion', 'reduceMotion'], ['lowStim', 'lowStim']]
        .map(function (p) {
          return '<label style="font-weight:400"><input type="checkbox" id="set_' + p[0] +
            '" style="width:auto;min-height:auto" ' + (s[p[0]] ? 'checked' : '') + '> ' + t(p[1]) + '</label>';
        }).join('') +
      '<p class="muted">' + t('privacyNote') + '<br>' + t('noAds') + '</p></section>';
    h += '<section class="card"><h2>' + t('pin') + '</h2><p class="muted">' + t('pinNote') + '</p>' +
      (s.pinHash
        ? '<button class="btn secondary" id="removePinBtn">' + t('removePin') + '</button>'
        : '<label>' + t('setPin') + '<input id="newPin" type="password" inputmode="numeric" maxlength="8"></label>' +
          '<button class="btn" id="setPinBtn">' + t('setPin') + '</button>') + '</section>';
    if (can('export')) {
      h += '<section class="card"><h2>' + t('exportData') + '</h2><p class="muted">' + t('exportNote') + '</p>' +
        '<p class="row"><button class="btn" id="exportBtn">' + t('exportData') + '</button>' +
        '<label class="btn secondary" style="cursor:pointer">' + t('importData') +
        '<input type="file" id="importFile" accept="application/json" hidden></label></p>' +
        '<p class="row"><button class="btn secondary" id="seedBtn2">' + t('demoData') + '</button>' +
        '<button class="btn danger" id="clearBtn">' + t('clearData') + '</button></p></section>';
    }
    if (can('ai')) h += aiHtml();
    return h;
  }
  function aiHtml() {
    var k = keys();
    var h = '<section class="card advanced-only"><h2>' + t('aiTitle') + '</h2>' +
      '<p class="muted">' + t('aiNote') + '<br>' + t('aiLocalFirst') + '</p>';
    h += state.agents.length ? '<ul class="list">' + state.agents.map(function (a) {
      return '<li><span><strong>' + esc(a.name) + '</strong> <span class="badge">' + esc(a.kind) +
        '</span> <span class="muted">' + esc(a.model || '') + (k[a.id] ? ' · Key ✓' : '') + '</span></span>' +
        '<button class="btn small-btn secondary" data-del-agent="' + a.id + '">' + t('delete') + '</button></li>';
    }).join('') + '</ul>' : '<p class="muted">—</p>';
    h += '<label>Agent<select id="aiCatalog">' + C.AGENT_CATALOG.map(function (a) {
      return '<option value="' + a.id + '">' + esc(a.name) + ' — ' + esc(a.note) + '</option>';
    }).join('') + '</select></label>' +
      '<div class="grid2"><div><label>' + t('aiModel') + '<input id="aiModel"></label></div>' +
      '<div><label>' + t('aiKey') + '<input id="aiKey" type="password" autocomplete="off"></label></div></div>' +
      '<p class="row"><button class="btn" id="addAgentBtn">' + t('aiAdd') + ' (' +
      state.agents.length + '/' + C.MAX_AGENTS + ')</button>' +
      '<button class="btn secondary" id="aiPreviewBtn">' + t('aiPreview') + '</button></p>' +
      '<div id="aiPreviewBox"></div></section>';
    return h;
  }

  /* ---------- downloads ---------- */
  function download(name, content, type) {
    var blob = new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }
  function exportBackup() {
    download('tutorcentrehub-backup-' + C.todayISO() + '.json',
      JSON.stringify(C.exportState(state), null, 2), 'application/json');
    state.settings.lastBackupAt = new Date().toISOString(); save();
  }
  function val(id) { var el = $(id); return el ? el.value.trim() : ''; }

  /* ---------- bindings ---------- */
  function bindView() {
    document.querySelectorAll('[data-goto]').forEach(function (b) {
      b.addEventListener('click', function () { view = b.dataset.goto; render(); }); });
    document.querySelectorAll('[data-att-class]').forEach(function (b) {
      b.addEventListener('click', function () {
        attDraft = { classId: b.dataset.attClass, date: C.todayISO(), marks: {} };
        view = 'attendance'; render(); }); });
    var seed = $('#seedBtn') || $('#seedBtn2');
    if (seed) seed.addEventListener('click', function () {
      C.seedDemo(state); save(); render(); toast(t('saved')); });
    var bk = $('#backupNowBtn');
    if (bk) bk.addEventListener('click', function () { exportBackup(); render(); });

    var addClass = $('#addClassBtn');
    if (addClass) addClass.addEventListener('click', function () {
      if (!val('#cName')) return toast(t('required'));
      var cand = { id: C.uid('cls'), name: val('#cName'), subject: val('#cSubject'),
        level: val('#cLevel'), tutorId: val('#cTutor'), weekday: +val('#cWeekday'),
        start: val('#cStart'), end: val('#cEnd'), room: val('#cRoom'),
        capacity: +val('#cCap') || 8, feePerMonth: +val('#cFee') || 0 };
      var conflicts = C.scheduleConflicts(state, cand);
      if (conflicts.length && !window.confirm(
        conflicts.map(function (x) { return t(x.type === 'tutor' ? 'conflictTutor' : 'conflictRoom') +
          ': ' + x.className; }).join('\n') + '\n' + t('conflictWarn'))) return;
      state.classes.push(cand); save(); render(); toast(t('saved'));
    });
    document.querySelectorAll('[data-del-class]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.classes = state.classes.filter(function (c) { return c.id !== b.dataset.delClass; });
        save(); render(); }); });
    var addTutor = $('#addTutorBtn');
    if (addTutor) addTutor.addEventListener('click', function () {
      if (!val('#tName')) return toast(t('required'));
      state.tutors.push({ id: C.uid('tut'), name: val('#tName'),
        subjects: val('#tSubjects'), phone: '' });
      save(); render(); toast(t('saved'));
    });

    var attClass = $('#attClass');
    if (attClass) {
      attClass.addEventListener('change', function () {
        attDraft.classId = attClass.value; attDraft.marks = {}; render(); });
      $('#attDate').addEventListener('change', function (e) {
        attDraft.date = e.target.value; attDraft.marks = {}; render(); });
      document.querySelectorAll('[data-att-student]').forEach(function (b) {
        b.addEventListener('click', function () {
          attDraft.marks[b.dataset.attStudent] = b.dataset.attStatus; render(); }); });
      $('#attAllPresent').addEventListener('click', function () {
        C.classStudents(state, attDraft.classId).forEach(function (s) {
          attDraft.marks[s.id] = 'present'; }); render(); });
      $('#attSave').addEventListener('click', function () {
        var marks = {};
        state.attendance.filter(function (a) {
          return a.classId === attDraft.classId && a.date === attDraft.date;
        }).forEach(function (a) { marks[a.studentId] = a.status; });
        Object.assign(marks, attDraft.marks);
        C.markAttendance(state, attDraft.classId, attDraft.date, marks);
        attDraft.marks = {}; save(); render(); toast(t('attendanceSaved'));
      });
    }

    var addStudent = $('#addStudentBtn');
    if (addStudent) addStudent.addEventListener('click', function () {
      if (!val('#sName')) return toast(t('required'));
      state.students.push({ id: C.uid('stu'), name: val('#sName'), level: val('#sLevel'),
        parentName: val('#sParent'), parentPhone: val('#sPhone'), school: val('#sSchool'),
        senNote: val('#sSen'), active: true });
      save(); render(); toast(t('saved'));
    });
    document.querySelectorAll('[data-enrol]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sel = document.querySelector('[data-enrol-class="' + b.dataset.enrol + '"]');
        var r = C.enrol(state, b.dataset.enrol, sel && sel.value);
        if (!r.ok) return toast(t(r.error === 'class_full' ? 'classFull' : 'alreadyEnrolled'));
        save(); render(); toast(t('saved')); }); });
    document.querySelectorAll('[data-toggle-student]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = state.students.find(function (x) { return x.id === b.dataset.toggleStudent; });
        if (s) s.active = !s.active; save(); render(); }); });

    var feeP = $('#feePeriod');
    if (feeP) {
      feeP.addEventListener('change', function () { feePeriod = feeP.value; render(); });
      $('#genFeesBtn').addEventListener('click', function () {
        var made = C.generateMonthlyFees(state, feePeriod);
        save(); render(); toast(t('saved') + ' +' + made.length); });
      $('#addFeeBtn').addEventListener('click', function () {
        if (!val('#fStudent') || !val('#fAmount')) return toast(t('required'));
        C.addFee(state, { studentId: val('#fStudent'), period: feePeriod,
          amount: +val('#fAmount'), paidAmount: +val('#fPaid') || 0,
          method: val('#fMethod'), paidAt: +val('#fPaid') > 0 ? C.todayISO() : '' });
        save(); render(); toast(t('saved')); });
      document.querySelectorAll('[data-pay-fee]').forEach(function (b) {
        b.addEventListener('click', function () {
          var f = state.fees.find(function (x) { return x.id === b.dataset.payFee; });
          if (!f) return;
          var amt = window.prompt(t('recordPayment') + ' HK$', String((+f.amount || 0) - (+f.paidAmount || 0)));
          if (amt === null) return;
          f.paidAmount = (+f.paidAmount || 0) + (+amt || 0);
          f.paidAt = C.todayISO();
          if (!f.receiptNo) f.receiptNo = 'RC-' + f.period.replace('-', '') + '-' +
            String(state.fees.indexOf(f) + 1).padStart(4, '0');
          save(); render(); toast(t('saved')); }); });
    }

    var addTrial = $('#addTrialBtn');
    if (addTrial) {
      addTrial.addEventListener('click', function () {
        if (!val('#trName')) return toast(t('required'));
        state.trials.push({ id: C.uid('tri'), studentName: val('#trName'),
          level: val('#trLevel'), subject: val('#trSubject'), parentPhone: val('#trPhone'),
          stage: val('#trTrialAt') ? 'trial_booked' : 'enquiry',
          enquiryAt: C.todayISO(), trialAt: val('#trTrialAt'),
          followUpAt: val('#trFollow'), note: '' });
        save(); render(); toast(t('saved')); });
      document.querySelectorAll('[data-trial-stage]').forEach(function (sel) {
        sel.addEventListener('change', function () {
          var tr = state.trials.find(function (x) { return x.id === sel.dataset.trialStage; });
          if (tr) { tr.stage = sel.value;
            if (sel.value === 'trial_done' && !tr.trialAt) tr.trialAt = C.todayISO();
            if (sel.value === 'trial_done') tr.followUpAt = C.addDays(C.todayISO(), 2); }
          save(); render(); }); });
    }

    var genReport = $('#genReportBtn');
    if (genReport) {
      $('#addNoteBtn').addEventListener('click', function () {
        if (!val('#rStudent') || !val('#rNote')) return toast(t('required'));
        state.progressNotes.push({ id: C.uid('note'), studentId: val('#rStudent'),
          date: C.todayISO(), text: val('#rNote') });
        save(); toast(t('saved')); });
      genReport.addEventListener('click', function () {
        reportText = C.parentReport(state, val('#rStudent'), val('#rPeriod'), {
          title: t('reportTitle'), classes: t('reportClasses'),
          attendance: t('reportAttendance'), progress: t('reportProgress'),
          fees: t('reportFees'), paid: t('reportPaid'),
          noRecord: t('reportNoRecord'), footer: t('reportFooter') }) || '';
        render(); });
      var copyBtn = $('#copyReportBtn');
      if (copyBtn) copyBtn.addEventListener('click', function () {
        if (navigator.clipboard) navigator.clipboard.writeText(reportText);
        toast(t('copied')); });
      var readBtn = $('#readReportBtn');
      if (readBtn) readBtn.addEventListener('click', function () {
        if (!('speechSynthesis' in window)) return;
        if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
        var u = new SpeechSynthesisUtterance(reportText);
        u.lang = lang() === 'en' ? 'en-US' : (lang() === 'zh-Hans' ? 'zh-CN' : 'zh-HK');
        speechSynthesis.speak(u); });
      document.querySelectorAll('[data-csv]').forEach(function (b) {
        b.addEventListener('click', function () {
          download('tutorcentrehub-' + b.dataset.csv + '-' + val('#csvPeriod') + '.csv',
            C.reportCSV(state, b.dataset.csv, val('#csvPeriod')), 'text/csv;charset=utf-8'); }); });
    }

    var setCentre = $('#setCentre');
    if (setCentre) {
      setCentre.addEventListener('change', function () {
        state.centreName = setCentre.value.trim(); save(); render(); });
      $('#setRole').addEventListener('change', function (e) {
        state.settings.role = e.target.value; view = 'home'; save(); render(); });
      $('#setFont').addEventListener('change', function (e) {
        state.settings.fontScale = +e.target.value; save(); render(); });
      ['highContrast', 'reduceMotion', 'lowStim'].forEach(function (k) {
        var el = $('#set_' + k);
        if (el) el.addEventListener('change', function () {
          state.settings[k] = el.checked; save(); render(); }); });
      var setPin = $('#setPinBtn');
      if (setPin) setPin.addEventListener('click', function () {
        var pin = val('#newPin');
        if (!C.validPin(pin)) return toast(t('setPin'));
        state.settings.pinSalt = C.uid('salt');
        state.settings.pinHash = C.pinHash(pin, state.settings.pinSalt);
        save(); render(); toast(t('saved')); });
      var rmPin = $('#removePinBtn');
      if (rmPin) rmPin.addEventListener('click', function () {
        state.settings.pinHash = ''; state.settings.pinSalt = ''; save(); render(); });
      var exp = $('#exportBtn');
      if (exp) exp.addEventListener('click', function () { exportBackup(); render(); });
      var imp = $('#importFile');
      if (imp) imp.addEventListener('change', function () {
        var file = imp.files[0]; if (!file) return;
        file.text().then(function (txt) {
          try {
            var keepPin = { h: state.settings.pinHash, s: state.settings.pinSalt };
            state = C.importState(JSON.parse(txt));
            state.settings.pinHash = keepPin.h; state.settings.pinSalt = keepPin.s;
            save(); view = 'home'; render(); toast(t('saved'));
          } catch (e) { toast('⚠ ' + e.message); }
        }); });
      var clear = $('#clearBtn');
      if (clear) clear.addEventListener('click', function () {
        if (!window.confirm(t('clearConfirm'))) return;
        localStorage.removeItem(LS_STATE); localStorage.removeItem(LS_KEYS);
        state = C.emptyState(); unlocked = true; view = 'home'; render(); });
      var addAgent = $('#addAgentBtn');
      if (addAgent) {
        addAgent.addEventListener('click', function () {
          var cat = C.AGENT_CATALOG.find(function (a) { return a.id === val('#aiCatalog'); });
          var r = C.addAgent(state, { catalogId: cat.id, name: cat.name,
            kind: cat.kind, model: val('#aiModel') });
          if (!r.ok) return toast(t('aiLimit'));
          if (val('#aiKey')) saveKey(r.agent.id, val('#aiKey'));
          save(); render(); toast(t('saved')); });
        document.querySelectorAll('[data-del-agent]').forEach(function (b) {
          b.addEventListener('click', function () {
            state.agents = state.agents.filter(function (a) { return a.id !== b.dataset.delAgent; });
            saveKey(b.dataset.delAgent, ''); save(); render(); }); });
        $('#aiPreviewBtn').addEventListener('click', function () {
          var summary = C.anonymisedSummary(state, C.todayISO().slice(0, 7));
          $('#aiPreviewBox').innerHTML = '<p class="muted">' + t('aiPreviewNote') + '</p>' +
            '<pre class="report">' + esc(JSON.stringify(summary, null, 2)) + '</pre>';
        });
      }
    }
  }

  /* ---------- gentle update check (same-origin version.json only) ---------- */
  function checkUpdate() {
    if (!('fetch' in window) || location.protocol === 'file:') return;
    fetch('version.json', { cache: 'no-store' }).then(function (r) { return r.json(); })
      .then(function (v) {
        if (v && v.version && C.compareVersions(v.version, C.VERSION) > 0 &&
            state.settings.updateDismissed !== v.version) {
          var d = document.createElement('div');
          d.className = 'update-pop'; d.setAttribute('role', 'status');
          d.innerHTML = '<strong>' + t('updateAvailable') + ' v' + esc(v.version) + '</strong>' +
            '<p class="row"><button class="btn small-btn" id="updNow">' + t('updateNow') + '</button>' +
            '<button class="btn small-btn secondary" id="updLater">' + t('updateLater') + '</button></p>';
          document.body.appendChild(d);
          $('#updNow').addEventListener('click', function () { location.reload(); });
          $('#updLater').addEventListener('click', function () {
            state.settings.updateDismissed = v.version; save(); d.remove(); });
        }
      }).catch(function () { /* offline: stay quiet */ });
  }

  render();
  checkUpdate();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* optional */ });
  }
})();
