/* Train2Run — user interface, state and saving. */
(function () {
  'use strict';

  var KEY = 'train2run-v1';
  var DEFAULT = {
    lang: 'fr',
    race: { name: '', date: '', distance: '10k', th: '', tm: '', ts: '', dplus: '', startDate: '', weeks: '', prepMode: '' },
    profile: { height: '', weight: '', age: '', vo2: '', t5k: '', t10k: '', thalf: '', tmarathon: '',
      d5k: '', d10k: '', dhalf: '', dmarathon: '',
      halfCooper: '', cooper: '', hrMax: '', hrLT1: '', hrLT2: '', level: 'intermediate' },
    prefs: { runs: 4, option: 'A', ppg: 1, maxH: '5', maxM: '0', days: [false, false, false, false, false, false, false], ppgMode: '', doubles: 0, rotation: 0 },
    plan: null, planKey: null, tab: 'plan', errors: [],
    feedback: {},      // F13: RPE feedback of the current plan, by Track.sid
    saved: [],         // F17: saved plans
    currentId: null,   // saved plan the workspace was opened from / saved to
    calMonth: '',      // F11: month shown in the calendar (YYYY-MM)
    // V3: what happened during the plan. Answers to the level-up checks (F20, by check id), "one more run"
    // changes with the week setup used before them, re-tests (F23) and accepted advice (F21).
    journal: { checks: {}, levelUps: [], retests: [], adjust: [] }
  };
  var FILE_APP = 'Train2Run', FILE_VERSION = 1; // F24 backup file

  /* ---------- helpers ---------- */
  function $(sel) { return document.querySelector(sel); }
  function $all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function merge(a, b) {
    Object.keys(b || {}).forEach(function (k) {
      if (isObj(a[k]) && isObj(b[k])) merge(a[k], b[k]); else a[k] = b[k];
    });
    return a;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function locale() { return LANG === 'fr' ? 'fr-FR' : 'en-GB'; }
  function num(x, d) { return Number(x).toLocaleString(locale(), { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  function fmtDate(s, opts) { return Plan.toDate(s).toLocaleDateString(locale(), opts || { day: 'numeric', month: 'short', year: 'numeric' }); }
  function fmtShort(s) { return fmtDate(s, { day: 'numeric', month: 'short' }); }
  function fmtLen(sec) { return sec < 60 ? Math.round(sec) + '″' : Math.round(sec / 60 * 10) / 10 + '′'; }
  function fmtDist(m) { return m >= 1000 ? num(m / 1000, m % 1000 ? 1 : 0) + ' km' : m + ' m'; }
  function fmtRec(sec) { return sec < 60 ? sec + '″' : (sec % 60 ? Math.floor(sec / 60) + '′' + Calc.pad(sec % 60) : sec / 60 + '′'); }
  var P = Calc.fmtPace;

  /* ---------- state ---------- */
  function load() {
    var s = clone(DEFAULT);
    s.lang = (navigator.language || '').toLowerCase().indexOf('fr') === 0 ? 'fr' : 'en';
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) merge(s, JSON.parse(raw));
    } catch (e) { /* storage unavailable: start fresh */ }
    upgrade(s);
    return s;
  }
  /** Settings added in a later version get their default value in old saves too,
   *  so an old plan is not reported as "inputs changed" when nothing changed. */
  function withDefaults(r, p, f) {
    return { r: merge(clone(DEFAULT.race), r || {}), p: merge(clone(DEFAULT.profile), p || {}), f: merge(clone(DEFAULT.prefs), f || {}) };
  }
  function normKey(key) {
    try {
      var k = JSON.parse(key), d = withDefaults(k.r, k.p, k.f);
      delete d.r.name;
      if (k.j) d.j = k.j;
      return JSON.stringify(d);
    } catch (e) { return key; }
  }
  function withJournal(j) {
    var d = merge(clone(DEFAULT.journal), isObj(j) ? j : {});
    ['levelUps', 'retests', 'adjust'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    if (!isObj(d.checks)) d.checks = {};
    return d;
  }
  /** Journal parts that change the plan (F20, F21, F23); null when there are none, so older plans keep their key. */
  function journalKey(j) {
    return j.levelUps.length || j.retests.length || j.adjust.length ? { l: j.levelUps, r: j.retests, a: j.adjust } : null;
  }
  function entryKey(race, profile, prefs, plan, journal) {
    // Check-in answers are kept in step like the RPE feedback, so they are not part of the key.
    return JSON.stringify({ r: race, p: profile, f: prefs, b: plan ? plan.builtAt || 0 : 0, j: journalKey(journal) });
  }
  function upgrade(s) {
    if (s.planKey) s.planKey = normKey(s.planKey);
    s.journal = withJournal(s.journal);
    (s.saved || []).forEach(function (e) {
      var d = withDefaults(e.race, e.profile, e.prefs);
      e.race = d.r; e.profile = d.p; e.prefs = d.f;
      e.journal = withJournal(e.journal);
      if (e.planKey) e.planKey = normKey(e.planKey);
      e.key = entryKey(e.race, e.profile, e.prefs, e.plan, e.journal);
    });
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  var state = load();
  LANG = state.lang;

  function get(path) { return path.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, state); }
  function set(path, v) {
    var p = path.split('.'), o = state;
    for (var i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = v;
  }

  /* ---------- derived values ---------- */
  function prepInfo() {
    var r = state.race;
    return Plan.prep(r.date, r.prepMode === 'start' ? r.startDate : '', r.prepMode === 'weeks' ? r.weeks : '');
  }
  function targetSec() {
    var s = ((parseFloat(state.race.th) || 0) * 60 + (parseFloat(state.race.tm) || 0)) * 60 + (parseFloat(state.race.ts) || 0);
    return s > 0 ? s : null;
  }
  /** Today's predicted race time when the target is unrealistic (over twice as slow or as fast), else null. */
  function unrealistic() {
    var ts = targetSec(), b = best();
    if (!ts || !b) return null;
    var dist = Calc.DIST[state.race.distance];
    var today = Calc.predictSec(dist, b.used.vdot) * Calc.hillFactor(state.race.dplus, dist);
    var ratio = ts / today;
    return ratio > 2 || ratio < 0.5 ? today : null;
  }
  function best() { return Calc.bestResult(state.profile, state.race.distance); }
  /** F23: the latest re-test of the current plan, or null. */
  function lastRetest() {
    var r = state.journal.retests.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return r[r.length - 1] || null;
  }
  function todayIso() { return Plan.iso(new Date()); }
  function maxWeekly() {
    var v = (parseFloat(state.prefs.maxH) || 0) * 60 + (parseFloat(state.prefs.maxM) || 0);
    return v > 0 ? v : null;
  }
  /** How many PPG sessions don't fit on free training days (0 if all fit). */
  function ppgShortage() {
    var free = state.prefs.days.filter(Boolean).length - state.prefs.runs;
    return Math.max(0, state.prefs.ppg - Math.max(0, free));
  }
  function inputsKey() {
    var r = clone(state.race); delete r.name;
    var o = { r: r, p: state.profile, f: state.prefs }, j = journalKey(state.journal);
    if (j) o.j = j;
    return JSON.stringify(o);
  }

  /* ---------- i18n ---------- */
  function applyI18n() {
    document.documentElement.lang = LANG;
    $all('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $all('[data-i18n-ph]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
    $all('#langSwitch button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lang') === LANG); });
  }

  /* ---------- left panel ---------- */
  function fillInputs() {
    $all('input[data-bind]').forEach(function (el) {
      var v = get(el.getAttribute('data-bind'));
      el.value = v === undefined || v === null ? '' : v;
    });
  }
  function renderControls() {
    $all('.seg[data-bind]').forEach(function (seg) {
      var v = String(get(seg.getAttribute('data-bind')));
      $all('[data-bind="' + seg.getAttribute('data-bind') + '"] button').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-value') === v);
      });
    });
    $all('#days button').forEach(function (b) { b.classList.toggle('on', !!state.prefs.days[+b.getAttribute('data-day')]); });
    $('#optionField').style.display = state.prefs.runs >= 6 ? '' : 'none';
    $('#hillyHint').textContent = Plan.isHilly(state.race.dplus, state.race.distance) ? t('hillyHint') : ''; // F22
    $('#doublesField').style.display = state.profile.level === 'advanced' ? '' : 'none';
    renderPPGNote();
    renderPrep();
  }
  function renderPPGNote() {
    var short = ppgShortage(), el = $('#ppgNote');
    if (!short) state.daysAsk = false;
    $('#daysField').classList.toggle('attention', !!state.daysAsk);
    if (state.daysAsk) {
      el.innerHTML = '<span class="ask">' + esc(t('pickMoreDays', { n: short })) + '</span>';
    } else if (short && state.prefs.ppgMode === 'double') {
      el.innerHTML = esc(t('ppgDoubleNote')) + ' <button type="button" class="link" data-action="resetPPG">' + esc(t('change')) + '</button>';
    } else {
      el.innerHTML = '';
    }
  }

  /* ---------- question: not enough free days for PPG ---------- */
  function askPPG() {
    var short = ppgShortage();
    closeModal();
    var m = document.createElement('div');
    m.className = 'modal-back';
    m.id = 'modal';
    m.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' +
      '<h3 id="modalTitle">' + esc(t('askTitle')) + '</h3>' +
      '<p>' + esc(t('askText', { p: state.prefs.ppg, r: state.prefs.runs, d: state.prefs.days.filter(Boolean).length, s: short })) + '</p>' +
      '<div class="modal-actions">' +
      '<button type="button" class="btn-primary" data-ask="double">' + esc(t('askDouble')) + '</button>' +
      '<button type="button" class="btn-outline" data-ask="days">' + esc(t('askDays')) + '</button>' +
      '<button type="button" class="link" data-ask="cancel">' + esc(t('cancel')) + '</button></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ask]');
      if (!b && e.target !== m) return;
      var choice = b ? b.getAttribute('data-ask') : 'cancel';
      closeModal();
      if (choice === 'double') {
        state.prefs.ppgMode = 'double';
        state.daysAsk = false;
        save();
        renderControls();
        build();
      } else if (choice === 'days') {
        state.daysAsk = true;
        renderControls();
        $('#daysField').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    m.querySelector('[data-ask="double"]').focus();
  }
  function closeModal() { var m = $('#modal'); if (m) m.parentNode.removeChild(m); }
  function renderPrep() {
    var sd = $('#startDate'), wk = $('#weeks'), mode = state.race.prepMode, info = prepInfo();
    sd.disabled = mode === 'weeks';
    wk.disabled = mode === 'start';
    $('#startCalc').textContent = '';
    $('#weeksCalc').textContent = '';
    if (mode === 'start') {
      if (document.activeElement !== sd) sd.value = state.race.startDate;
      wk.value = info && info.weeks ? info.weeks : '';
      if (info && info.weeks) $('#weeksCalc').textContent = t('fromStart');
    } else if (mode === 'weeks') {
      if (document.activeElement !== wk) wk.value = state.race.weeks;
      sd.value = info && info.startDate ? info.startDate : '';
      if (info && info.startDate) $('#startCalc').textContent = t('fromWeeks');
    } else {
      sd.value = ''; wk.value = '';
    }
  }
  function renderProb() {
    var el = $('#probCard'), info = prepInfo(), ts = targetSec(), b = best();
    var head = '<h3>' + esc(t('probTitle')) + '</h3>';
    if (!state.race.date || !ts || !info || info.error || !b) {
      el.className = 'card prob';
      el.innerHTML = head + '<p class="muted">' + esc(t('probFill')) + '</p>';
      return;
    }
    var bad = unrealistic();
    if (bad) {
      el.className = 'card prob t-orange';
      el.innerHTML = head + '<p>' + esc(t('errUnrealistic', { t: Calc.fmtTime(ts), p: Calc.fmtTime(bad) })) + '</p>';
      return;
    }
    // F23: after a re-test, start from it; only the rest of the expected gain is still to come.
    var rt = lastRetest(), done = 0;
    if (rt && rt.date >= info.startDate && rt.date < state.race.date) done = Plan.daysBetween(Plan.toDate(info.startDate), Plan.toDate(rt.date)) / 7;
    else rt = null;
    var r = Calc.success({ raceKey: state.race.distance, targetSec: ts, dplus: state.race.dplus,
      vdot: rt ? rt.vdot : b.used.vdot, weeks: info.weeks, weeksDone: done, runs: state.prefs.runs, level: state.profile.level,
      refKey: rt ? rt.key : b.used.key });
    var left = Math.max(0, Math.round(info.weeks - done));
    var color = r.tier <= 1 ? 'green' : r.tier <= 3 ? 'orange' : 'red';
    el.className = 'card prob t-' + color;
    el.innerHTML = head +
      '<div class="prob-main"><div class="prob-pct">' + r.pct + '%</div><div class="prob-label">' + esc(t('tier' + r.tier)) + '</div></div>' +
      '<div class="prob-steps"><span>' + esc(rt ? t('probRetest', { d: fmtShort(rt.date) }) : t('probToday')) + ' <b>' + Calc.fmtTime(r.today) + '</b></span><span class="arrow">→</span>' +
      '<span>' + esc(t('probAfter', { n: left })) + ' <b>' + Calc.fmtTime(r.projected) + '</b></span><span class="arrow">→</span>' +
      '<span>' + esc(t('probGoal')) + ' <b>' + Calc.fmtTime(ts) + '</b></span></div>' +
      '<div class="prob-targets"><span>' + esc(t('probSafe')) + ' <b>' + Calc.fmtTime(r.safe) + '</b></span>' +
      '<span>' + esc(t('probDream')) + ' <b>' + Calc.fmtTime(r.dream) + '</b></span></div>' +
      '<p class="note">' + esc(t('probGain', { g: num(r.gain, 1) })) + ' · ' +
      esc(t('probSpread', { s: num(r.sd * 100, 1) })) +
      (r.bias ? ' · ' + esc(t('probMarBias', { b: num(r.bias * 100) })) : '') +
      ' · ' + esc(t('probNote')) + '</p>';
  }
  function renderErrors() {
    var el = $('#errors');
    if (!state.errors || !state.errors.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="box alert"><ul>' + state.errors.map(function (e) {
      return '<li>' + esc(t(e[0], e[1])) + '</li>';
    }).join('') + '</ul></div>';
  }

  /* ---------- build ---------- */
  function validate() {
    var errs = [], info = prepInfo();
    if (!state.race.date) errs.push(['errRaceDate']);
    if (!targetSec()) errs.push(['errTarget']);
    var bad = unrealistic();
    if (bad) errs.push(['errUnrealistic', { t: Calc.fmtTime(targetSec()), p: Calc.fmtTime(bad) }]);
    if (!info) errs.push(['errPrep']);
    else if (info.error) errs.push(['errStartAfterRace']);
    if (!best()) errs.push(['errResult']);
    var nd = state.prefs.days.filter(Boolean).length;
    if (nd < state.prefs.runs) errs.push(['errDays', { n: state.prefs.runs }]);
    return errs;
  }
  function build() {
    state.errors = validate();
    if (!state.errors.length && ppgShortage() && state.prefs.ppgMode !== 'double') {
      renderErrors();
      askPPG();
      return;
    }
    if (!state.errors.length) {
      var plan = makePlan();
      if (plan.error === 'notEnoughDays') state.errors.push(['errDays', { n: plan.need }]);
      else if (plan.error) state.errors.push(['errStartAfterRace']);
      else {
        state.plan = plan;
        state.planKey = inputsKey();
        state.tab = 'plan';
      }
    }
    save();
    renderErrors();
    renderResult();
    if (!state.errors.length && window.innerWidth <= 960) $('#result').scrollIntoView({ behavior: 'smooth' });
  }
  /** Rebuild after a change made in the result panel (V3 actions): stay on the same tab. */
  function rebuild() {
    var keep = state.tab, y = $('#result').scrollTop;
    build();
    renderProb();
    if (state.plan && !state.errors.length) { state.tab = keep; save(); renderResult(); $('#result').scrollTop = y; }
  }
  function makePlan() {
    var info = prepInfo();
    var plan = Plan.build({
      raceDate: state.race.date, startDate: info.startDate, raceKey: state.race.distance, targetSec: targetSec(),
      runs: state.prefs.runs, option: state.prefs.option, ppg: state.prefs.ppg, maxWeekly: maxWeekly(),
      avail: state.prefs.days, vdot: best().used.vdot, ppgDouble: state.prefs.ppgMode === 'double',
      doubles: state.profile.level === 'advanced' ? +state.prefs.doubles || 0 : 0,
      rotation: +state.prefs.rotation || 0,
      dplus: state.race.dplus,
      levelUps: state.journal.levelUps.map(function (u) {
        return { from: u.from, prev: { runs: u.prev.runs, option: u.prev.option, avail: u.prev.days, rotation: u.prev.rotation } };
      }),
      retests: state.journal.retests.map(function (r) { return { date: r.date, vdot: r.vdot }; }),
      adjust: state.journal.adjust.map(function (a) { return { sid: a.sid, tip: a.tip, n: a.info && a.info.n }; })
    });
    if (!plan.error) {
      plan.issues = Plan.check(plan, { maxWeekly: maxWeekly() });
      plan.builtAt = Date.now();
    }
    return plan;
  }
  // A plan saved with older calculation rules is rebuilt silently when its inputs
  // are unchanged, so paces always follow the current PRD rules.
  function refreshStalePlan() {
    if (!state.plan || state.plan.model === Plan.MODEL || state.planKey !== inputsKey()) return;
    try {
      if (validate().length || (ppgShortage() && state.prefs.ppgMode !== 'double')) return;
      var wasSaved = isSaved();
      var plan = makePlan();
      if (plan.error) return;
      state.plan = plan;
      if (wasSaved) storeEntry(currentEntry()); // same plan, current rules: keep the saved copy in step
      save();
    } catch (e) { /* keep the old plan; the outdated banner explains it */ }
  }

  /* ---------- F17: saved plans per goal ---------- */
  function goalOf(race) { return (race.name || '').trim().toLowerCase() + '|' + race.date + '|' + race.distance; }
  function snapshotKey() { return entryKey(state.race, state.profile, state.prefs, state.plan, state.journal); }
  function currentEntry() {
    return state.saved.filter(function (e) { return e.id === state.currentId; })[0] || null;
  }
  function isSaved() { var e = currentEntry(); return !!(e && e.key === snapshotKey()); }
  function entryName(e) {
    var r = e.race;
    return r.name ? r.name : t('planName', { dist: t('d' + r.distance), date: r.date ? fmtDate(r.date) : '—' });
  }
  function storeEntry(e) {
    e.race = clone(state.race); e.profile = clone(state.profile); e.prefs = clone(state.prefs);
    e.plan = clone(state.plan); e.planKey = state.planKey; e.feedback = clone(state.feedback || {});
    e.journal = clone(state.journal);
    e.savedAt = Date.now(); e.key = snapshotKey();
  }
  function savePlan() {
    if (!state.plan) return;
    var e = currentEntry();
    if (!e || goalOf(e.race) !== goalOf(state.race)) {
      e = { id: 'p' + Date.now().toString(36) };
      state.saved.unshift(e);
    }
    storeEntry(e);
    state.currentId = e.id;
    save();
    renderSaved();
    renderResult();
  }
  function openPlan(id) {
    var e = state.saved.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    function go() {
      state.race = clone(e.race); state.profile = clone(e.profile); state.prefs = clone(e.prefs);
      state.plan = clone(e.plan); state.planKey = e.planKey; state.feedback = clone(e.feedback || {});
      state.journal = withJournal(clone(e.journal));
      state.currentId = e.id; state.errors = []; state.tab = 'plan'; state.calMonth = '';
      refreshStalePlan();
      save();
      renderAll();
    }
    if (state.plan && !isSaved() && state.currentId !== id) {
      confirmBox(t('confirmOpenTitle'), t('confirmOpenText', { n: entryName(e) }), t('openAnyway'), go);
    } else go();
  }
  function deletePlan(id) {
    var e = state.saved.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    confirmBox(t('confirmDelTitle'), t('confirmDelText', { n: entryName(e) }), t('deletePlan'), function () {
      state.saved = state.saved.filter(function (x) { return x.id !== id; });
      if (state.currentId === id) state.currentId = null;
      save();
      renderSaved();
      renderResult();
    }, true);
  }
  function renderSaved() {
    var el = $('#myPlans');
    if (!state.saved.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    el.innerHTML = '<h3>' + esc(t('myPlans')) + '</h3><ul class="plans">' + state.saved.map(function (e) {
      var r = e.race, ts = ((parseFloat(r.th) || 0) * 60 + (parseFloat(r.tm) || 0)) * 60 + (parseFloat(r.ts) || 0);
      var cur = e.id === state.currentId;
      return '<li class="' + (cur ? 'cur' : '') + '"><div class="p-main"><b>' + esc(entryName(e)) + '</b>' + (cur ? ' <span class="pill">' + esc(t('currentPlan')) + '</span>' : '') +
        '<span class="muted">' + esc(t('d' + r.distance)) + (ts ? ' · ' + Calc.fmtTime(ts) : '') + (r.date ? ' · ' + esc(fmtDate(r.date)) : '') +
        ' · ' + esc(t('savedOn', { d: fmtDate(Plan.iso(new Date(e.savedAt))) })) + '</span></div>' +
        '<div class="p-act">' + (cur ? '' : '<button type="button" class="link" data-open-plan="' + esc(e.id) + '">' + esc(t('openPlan')) + '</button>') +
        '<button type="button" class="link danger" data-del-plan="' + esc(e.id) + '">' + esc(t('deletePlan')) + '</button></div></li>';
    }).join('') + '</ul>';
  }

  /* ---------- F18: clear values ---------- */
  function clearAll() {
    confirmBox(t('confirmClearTitle'), t('confirmClearText'), t('clearOk'), function () {
      var fresh = clone(DEFAULT);
      fresh.lang = state.lang; fresh.saved = state.saved;
      Object.keys(state).forEach(function (k) { delete state[k]; });
      merge(state, fresh);
      save();
      renderAll();
    }, true);
  }

  /* ---------- dialogs ---------- */
  function showModal(inner, onClick) {
    closeModal();
    var m = document.createElement('div');
    m.className = 'modal-back';
    m.id = 'modal';
    m.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">' + inner + '</div>';
    document.body.appendChild(m);
    m.addEventListener('click', function (e) {
      if (e.target === m || e.target.closest('[data-close]')) { closeModal(); return; }
      if (onClick) onClick(e);
    });
    return m;
  }
  function confirmBox(title, text, okLabel, onOk, danger) {
    var m = showModal('<h3 id="modalTitle">' + esc(title) + '</h3><p>' + esc(text) + '</p><div class="modal-actions">' +
      '<button type="button" class="' + (danger ? 'btn-danger' : 'btn-primary') + '" data-ok>' + esc(okLabel) + '</button>' +
      '<button type="button" class="link" data-close>' + esc(t('cancel')) + '</button></div>', function (e) {
      if (e.target.closest('[data-ok]')) { closeModal(); onOk(); }
    });
    m.querySelector('[data-ok]').focus();
  }

  /* ---------- right panel ---------- */
  function renderResult() {
    var el = $('#result');
    if (!state.plan) {
      el.innerHTML = '<div class="empty"><h2>' + esc(t('emptyTitle')) + '</h2><p>' + esc(t('emptyText')) +
        '</p><button type="button" class="btn-primary" data-action="build">' + esc(t('build')) + '</button>' +
        '<p><button type="button" class="link" data-action="import">' + esc(t('importEmpty')) + '</button></p>' +
        '<p class="muted small" id="toolNote"></p></div>';
      return;
    }
    // Keep open session cards and the scroll position across re-renders (feedback edits).
    var open = $all('#result details[open]').map(function (d) { return d.getAttribute('data-sid'); });
    var scroll = el.scrollTop;
    var tabs = [['plan', 'tabPlan'], ['cal', 'tabCal'], ['paces', 'tabPaces'], ['track', 'tabTrack']];
    if (!tabs.some(function (x) { return x[0] === state.tab; })) state.tab = 'plan';
    var html = '<div class="tabs">' + tabs.map(function (x) {
      return '<button type="button" data-tab="' + x[0] + '" class="' + (state.tab === x[0] ? 'on' : '') + '">' + esc(t(x[1])) + '</button>';
    }).join('') + '</div>';
    var saved = isSaved();
    html += '<div class="toolbar"><button type="button" class="' + (saved ? 'btn-saved' : 'btn-outline') + ' small" data-action="save">' +
      esc(t(saved ? 'savedPlan' : 'savePlan')) + '</button>' +
      '<button type="button" class="btn-outline small" data-action="ics">' + esc(t('exportIcs')) + '</button>' +
      '<button type="button" class="btn-outline small" data-action="print">' + esc(t('print')) + '</button>' +
      '<button type="button" class="btn-outline small" data-action="export">' + esc(t('exportFile')) + '</button>' +
      '<button type="button" class="btn-outline small" data-action="import">' + esc(t('importFile')) + '</button>' +
      '<span class="muted small" id="toolNote"></span></div>';
    html += '<div id="outdated"></div>';
    if (state.tab !== 'paces') html += checkHtml(state.plan, true) + adviceHtml(state.plan);
    html += state.tab === 'paces' ? pacesHtml() : state.tab === 'cal' ? calHtml(state.plan) : state.tab === 'track' ? trackHtml(state.plan) : planHtml(state.plan);
    el.innerHTML = html;
    open.forEach(function (id) { var d = el.querySelector('details[data-sid="' + id + '"]'); if (d) d.open = true; });
    el.scrollTop = scroll;
    renderOutdated();
    if (state.tab === 'paces') retestForm();
  }

  /* ---------- session names (calendar, .ics, advice) ---------- */
  function sessName(s) {
    var n = t('n_' + s.type), half = s.pm ? ' (' + t('pm') + ')' : s.am ? ' (' + t('am') + ')' : '';
    switch (s.type) {
      case 'E': case 'L': return n + ' ' + Math.round(s.dur) + '′';
      case 'T': return n + half + ' ' + s.reps + ' × ' + fmtLen(s.repSec);
      case 'X': return n + ' ' + s.reps + ' × ' + fmtLen(s.repSec);
      case 'RP': return t('n_X') + ' ' + s.reps + ' × ' + fmtDist(s.repDist); // race pace = the X-session close to the race
      case 'SPR': return n + ' 6 × 15″';
      case 'RACE': return n + ' ' + t('d' + state.plan.raceKey);
    }
    return n;
  }
  /** Calendar colour: race-pace work is shown as the X-session it replaces. */
  function calType(s) { return s.type === 'RP' ? 'X' : s.type; }
  /** Compact label for narrow calendars (phones): "Tempo ☀ 3×10′", "Sess. X 12×1′", "SL 80′". */
  function sessShort(s) {
    var n = t('s_' + s.type), x = function (a, b) { return a + '×' + b; };
    switch (s.type) {
      case 'E': case 'L': return n + ' ' + Math.round(s.dur) + '′';
      case 'T': return n + (s.pm ? ' ☾' : s.am ? ' ☀' : '') + ' ' + x(s.reps, fmtLen(s.repSec));
      case 'X': return n + ' ' + x(s.reps, fmtLen(s.repSec));
      case 'RP': return t('s_X') + ' ' + x(s.reps, fmtDist(s.repDist).replace(' ', ''));
    }
    return n;
  }
  function longDay(ds) { return fmtDate(ds, { weekday: 'long', day: 'numeric', month: 'long' }); }

  /* ---------- F14: advice ---------- */
  function adviceHtml(plan) {
    var a = Track.advice(plan, state.feedback);
    if (!a) return '';
    var fromId = Track.sid(a.from);
    var done = state.journal.adjust.filter(function (x) { return x.from === fromId; })[0];
    if (done) {
      // F21: this advice is already applied to the plan.
      return '<div class="box ok advice"><strong>' + esc(t('adjTitle')) + '</strong><p>' + esc(adjText(done)) + '</p>' +
        (done.tip === 'T' ? '' : '<p class="muted small">' + esc(t('adjNext')) + '</p>') + '<button type="button" class="link" data-undo-adjust="' + esc(fromId) + '">' + esc(t('adjUndo')) + '</button></div>';
    }
    var f = state.feedback[fromId];
    var why = a.reason === 'much' ? t('advMuch', { s: sessName(a.from), d: longDay(a.from.date), r: f.rpe, e: a.from.effort }) : t('advTwice');
    var s = a.session, tip;
    if (a.tip === 'X') tip = t('adv_X', { d: longDay(s.date), n: Math.round(s.reps * 2 / 3), m: s.reps });
    else if (a.tip === 'T') tip = t('adv_T', { d: longDay(s.date), s: s.reps + ' × ' + fmtLen(s.repSec), p: P(s.pace.slow) });
    else if (a.tip === 'RP') tip = t('adv_RP', { d: longDay(s.date), n: Math.max(1, s.reps - 1), dist: fmtDist(s.repDist), m: s.reps });
    else if (a.tip === 'monday') tip = t('adv_monday', { d: fmtShort(s.date) });
    else tip = t('adv_rest');
    var act = adviceAction(a);
    return '<div class="box advice"><strong>' + esc(t('advTitle')) + '</strong><p>' + esc(why) + '</p><p><b>→ ' + esc(tip) + '</b></p>' +
      (act ? '<div class="adv-act"><button type="button" class="btn-primary small" data-action="adjust">' + esc(t('adjApply')) + '</button>' +
        '<span class="muted small">' + esc(t('adjHint')) + '</span></div>' : '') + '</div>';
  }
  /** F21: the plan change that applies the advice ({ from, sid, tip, info }), or null when there is nothing to change. */
  function adviceAction(a) {
    var s = a.session, from = Track.sid(a.from);
    if (a.tip === 'X') return { from: from, sid: Track.sid(s), tip: 'X', info: { d: s.date, n: Math.max(1, Math.round(s.reps * 2 / 3)), m: s.reps } };
    if (a.tip === 'T') return { from: from, sid: Track.sid(s), tip: 'T', info: { d: s.date, s: s.reps + ' × ' + fmtLen(s.repSec), p: s.pace.slow } };
    if (a.tip === 'RP') return { from: from, sid: Track.sid(s), tip: 'RP', info: { d: s.date, n: Math.max(1, s.reps - 1), m: s.reps, dist: s.repDist } };
    var e = s;
    if (!e) { // extra rest day: the next easy run not done yet
      var all = Track.sessions(state.plan);
      e = all.slice(all.indexOf(a.from) + 1).filter(function (x) { return x.type === 'E' && !Track.isDone(state.feedback, x); })[0];
    }
    return e ? { from: from, sid: Track.sid(e), tip: 'drop', info: { d: e.date } } : null;
  }
  function adjText(x) {
    var i = x.info || {};
    if (x.tip === 'X') return t('adj_X', { d: longDay(i.d), n: i.n, m: i.m });
    if (x.tip === 'T') {
      var s = Track.find(state.plan, x.sid); // paces may have changed since (re-test)
      return t('adj_T', { d: longDay(i.d), s: i.s, p: P(s ? s.pace.slow : i.p) });
    }
    if (x.tip === 'RP') return t('adj_RP', { d: longDay(i.d), n: i.n, m: i.m, dist: fmtDist(i.dist) });
    return t('adj_drop', { d: longDay(i.d) });
  }
  function applyAdvice() {
    var a = Track.advice(state.plan, state.feedback), x = a && adviceAction(a);
    if (!x) return;
    state.journal.adjust = state.journal.adjust.filter(function (y) { return y.from !== x.from; }).concat([x]);
    rebuild();
  }
  function undoAdjust(from) {
    state.journal.adjust = state.journal.adjust.filter(function (y) { return y.from !== from; });
    rebuild();
  }

  /* ---------- F20: level-up check every 3 weeks ---------- */
  /** compact: the card shown above the plan (only the check due now, until it's closed). */
  function checkHtml(plan, compact) {
    var c = Track.dueCheck(plan, todayIso());
    if (!c) return '';
    var a = state.journal.checks[c.id] || {};
    if (compact && a.closed) return '';
    return '<div class="box check" data-check="' + esc(c.id) + '">' + checkBody(plan, c, a) + '</div>';
  }
  function checkBody(plan, c, a) {
    var res = Track.checkResult(a), runs = state.prefs.runs;
    var h = '<strong>' + esc(t('chkTitle', { n: c.week })) + '</strong><p class="muted small">' + esc(t('chkIntro')) + '</p><ul class="chk-q">';
    Track.CHECK_QUESTIONS.forEach(function (q) {
      h += '<li><span>' + esc(t('chk_' + q)) + '</span><span class="seg seg-small">' +
        ['y', 'n'].map(function (v) {
          return '<button type="button" class="' + (a[q] === v ? 'on' : '') + '" data-chk="' + q + '" data-v="' + v + '"' + (a.closed ? ' disabled' : '') + '>' + esc(t(v === 'y' ? 'yes' : 'no')) + '</button>';
        }).join('') + '</span></li>';
    });
    h += '</ul>';
    if (res === 'open') return h;
    var lu = state.journal.levelUps.filter(function (u) { return u.check === c.id; })[0];
    if (lu) return h + '<p><b>' + esc(t('chkDone', { n: lu.runs, d: fmtDate(lu.from) })) + '</b></p>' +
      (a.closed ? '' : '<button type="button" class="link" data-chk-close>' + esc(t('ok')) + '</button>') +
      (state.journal.levelUps.some(function (u) { return u.from > lu.from; }) ? '' :
        ' <button type="button" class="link" data-undo-levelup="' + esc(c.id) + '">' + esc(t('chkUndo')) + '</button>');
    var from = res === 'up' && runs < 7 ? Track.levelUpFrom(plan, todayIso(), c) : null;
    if (res === 'up' && from) {
      h += '<p><b>' + esc(t('chkUp', { n: runs + 1, d: fmtDate(from) })) + '</b></p><p class="muted small">' + esc(t('chkUpHint')) + '</p>';
      if (!a.closed) h += '<div class="adv-act"><button type="button" class="btn-primary small" data-levelup="' + esc(from) + '">' + esc(t('chkUpBtn', { n: runs + 1 })) + '</button>' +
        '<button type="button" class="link" data-chk-close>' + esc(t('notNow')) + '</button></div>';
      return h;
    }
    h += '<p><b>' + esc(t(res === 'hold' ? 'chkHold' : runs >= 7 ? 'chkMax' : 'chkLate')) + '</b></p>';
    if (!a.closed) h += '<button type="button" class="link" data-chk-close>' + esc(t('ok')) + '</button>';
    return h;
  }
  function answerCheck(id, q, v) {
    var a = state.journal.checks[id] || {};
    a[q] = v;
    state.journal.checks[id] = a;
    syncEntry();
    save();
    renderResult();
  }
  function closeCheck(id) {
    var a = state.journal.checks[id] || {};
    a.closed = true;
    state.journal.checks[id] = a;
    syncEntry();
    save();
    renderResult();
  }
  /** One more run per week from `from` (F20). The weeks before keep their setup; picks a new day if none is free. */
  function levelUp(id, from) {
    var p = state.prefs, free = [];
    for (var d = 0; d < 7; d++) if (!p.days[d]) free.push(d);
    function go(addDay) {
      var prev = { runs: p.runs, option: p.option, days: p.days.slice(), rotation: +p.rotation || 0 };
      if (addDay !== undefined) p.days[addDay] = true;
      state.journal.levelUps.push({ check: id, from: from, runs: p.runs + 1, prev: prev });
      p.runs += 1;
      p.rotation = 0;
      fillInputs();
      renderControls();
      rebuild();
    }
    if (p.days.filter(Boolean).length > p.runs) { go(); return; }
    var m = showModal('<h3 id="modalTitle">' + esc(t('chkDayTitle')) + '</h3><p>' + esc(t('chkDayText', { n: p.runs + 1 })) + '</p>' +
      '<div class="seg days">' + free.map(function (d) { return '<button type="button" data-add-day="' + d + '">' + esc(t('wd' + d)) + '</button>'; }).join('') + '</div>' +
      '<div class="modal-actions"><button type="button" class="link" data-close>' + esc(t('cancel')) + '</button></div>', function (e) {
      var b = e.target.closest('[data-add-day]');
      if (b) { closeModal(); go(+b.getAttribute('data-add-day')); }
    });
    var first = m.querySelector('[data-add-day]');
    if (first) first.focus();
  }
  function undoLevelUp(id) {
    var lu = state.journal.levelUps.filter(function (u) { return u.check === id; })[0];
    if (!lu) return;
    // Only the latest change can be undone safely: it restores the week setup used before it.
    var later = state.journal.levelUps.filter(function (u) { return u.from > lu.from; });
    if (later.length) return;
    state.prefs.runs = lu.prev.runs; state.prefs.option = lu.prev.option; state.prefs.days = lu.prev.days.slice(); state.prefs.rotation = lu.prev.rotation;
    state.journal.levelUps = state.journal.levelUps.filter(function (u) { return u !== lu; });
    fillInputs();
    renderControls();
    rebuild();
  }

  /* ---------- F13: feedback ---------- */
  function feedbackHtml(s) {
    var id = Track.sid(s), f = state.feedback[id] || {}, a = Track.actualLoad(state.feedback, s);
    var opts = '<option value="">–</option>';
    for (var i = 1; i <= 10; i++) opts += '<option value="' + i + '"' + (String(f.rpe) === String(i) ? ' selected' : '') + '>' + i + '</option>';
    return '<div class="fb" data-sid="' + esc(id) + '"><div class="fb-title">' + esc(t('fbTitle')) + '</div><div class="fb-row">' +
      '<label class="chk"><input type="checkbox" data-fb="done"' + (f.done ? ' checked' : '') + '> ' + esc(t('fbDone')) + '</label>' +
      '<label class="fb-f"><span>' + esc(t('fbRpe')) + '</span><select data-fb="rpe">' + opts + '</select></label>' +
      '<span class="muted small">' + esc(t('fbPlanned', { e: s.effort })) + '</span>' +
      '<label class="fb-f"><span>' + esc(t('fbDur')) + '</span><input type="number" min="0" class="w-s" data-fb="dur" value="' + esc(f.dur || '') +
      '" placeholder="' + Math.round(s.dur) + '"></label></div>' +
      '<input type="text" class="fb-note" data-fb="note" value="' + esc(f.note || '') + '" placeholder="' + esc(t('fbNote')) + '">' +
      '<div class="fb-load">' + esc(a !== null ? t('fbLoad', { n: num(a) }) : t('fbNoLoad')) + '</div></div>';
  }
  /** Feedback and check-in answers of an opened plan are saved with it. */
  function syncEntry() {
    var e = currentEntry();
    if (!e || goalOf(e.race) !== goalOf(state.race)) return;
    e.feedback = clone(state.feedback);
    e.journal = withJournal(e.journal);
    e.journal.checks = clone(state.journal.checks);
  }
  function setFeedback(id, field, el) {
    var f = state.feedback[id] || {};
    if (field === 'done') f.done = el.checked;
    else if (field === 'rpe') { f.rpe = el.value; if (el.value) f.done = true; }
    else f[field] = el.value;
    if (!f.done && !f.rpe && !f.dur && !f.note) delete state.feedback[id]; else state.feedback[id] = f;
    syncEntry();
    save();
    renderResult();
    var m = $('#modal');
    if (m && m.getAttribute('data-sid') === id) openSession(id);
  }
  function openSession(id) {
    var s = Track.find(state.plan, id);
    if (!s) return;
    var m = showModal('<div class="modal-head"><h3 id="modalTitle"><span class="tag tag-' + calType(s) + '">' + esc(sessName(s)) + '</span></h3>' +
      '<button type="button" class="link" data-close>' + esc(t('close')) + '</button></div>' +
      '<p class="muted">' + esc(longDay(s.date)) + ' · ' + esc(Calc.fmtMinutes(s.dur)) + '</p>' +
      '<div class="detail in-modal">' + detailHtml(s) + '</div>');
    m.setAttribute('data-sid', id);
    m.querySelector('.modal').classList.add('wide');
  }

  /* ---------- F11: calendar ---------- */
  function monthKey(d) { return d.getFullYear() + '-' + Calc.pad(d.getMonth() + 1); }
  function planMonths(plan) {
    var out = [], d = Plan.toDate(plan.startDate), end = Plan.toDate(plan.raceDate);
    d = new Date(d.getFullYear(), d.getMonth(), 1, 12);
    while (d <= end) { out.push(monthKey(d)); d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12); }
    return out;
  }
  function calHtml(plan) {
    var months = planMonths(plan), today = Plan.iso(new Date());
    var cur = months.indexOf(state.calMonth) >= 0 ? state.calMonth : months.indexOf(today.slice(0, 7)) >= 0 ? today.slice(0, 7) : months[0];
    state.calMonth = cur;
    var i = months.indexOf(cur), y = +cur.slice(0, 4), m = +cur.slice(5, 7);
    var first = new Date(y, m - 1, 1, 12), last = new Date(y, m, 0, 12);
    var start = Plan.addDays(first, -Plan.weekday(first)), end = Plan.addDays(last, 6 - Plan.weekday(last));
    var byDate = {};
    Track.sessions(plan).forEach(function (s) { (byDate[s.date] = byDate[s.date] || []).push(s); });
    var title = first.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    var h = '<div class="cal-head"><button type="button" class="btn-outline small" data-cal="-1" aria-label="' + esc(t('calPrev')) + '"' + (i <= 0 ? ' disabled' : '') + '>‹</button>' +
      '<h3>' + esc(title) + '</h3><button type="button" class="btn-outline small" data-cal="1" aria-label="' + esc(t('calNext')) + '"' + (i >= months.length - 1 ? ' disabled' : '') + '>›</button></div>' +
      '<p class="muted small">' + esc(t('calHint')) + '</p><div class="cal">';
    for (var w = 0; w < 7; w++) h += '<div class="cal-wd">' + esc(t('wd' + w)) + '</div>';
    for (var d = start; d <= end; d = Plan.addDays(d, 1)) {
      var ds = Plan.iso(d), inPlan = ds >= plan.startDate && ds <= plan.raceDate;
      var cls = 'cal-day' + (d.getMonth() !== m - 1 ? ' out' : '') + (inPlan ? '' : ' off') + (ds === today ? ' today' : '');
      h += '<div class="' + cls + '"><span class="cal-n">' + d.getDate() + '</span>';
      (byDate[ds] || []).forEach(function (s) {
        var done = Track.isDone(state.feedback, s);
        h += '<button type="button" class="chip tag-' + calType(s) + (done ? ' done' : '') + '" data-open="' + esc(Track.sid(s)) + '" title="' + esc(sessName(s) + ' · ' + Calc.fmtMinutes(s.dur)) + '">' +
          (done ? '✓ ' : '') + '<span class="full">' + esc(sessName(s)) + '</span><span class="short">' + esc(sessShort(s)) + '</span></button>';
      });
      h += '</div>';
    }
    return h + '</div>';
  }

  /* ---------- F15: tracking (planned vs actual load) ---------- */
  var C_PLAN = '#e07b00', C_ACT = '#2e8656';
  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function topRounded(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) +
      'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
  }
  function chartFrame(max, W, H, L, B, T, n, label) {
    var g = '', ticks = 4, ih = H - T - B;
    for (var k = 0; k <= ticks; k++) {
      var v = max * k / ticks, y = T + ih - ih * k / ticks;
      g += '<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" class="grid' + (k ? '' : ' base') + '"/>' +
        '<text x="' + (L - 6) + '" y="' + (y + 4) + '" class="ax" text-anchor="end">' + esc(num(v)) + '</text>';
    }
    var gw = (W - L) / n, every = Math.ceil(n / 12);
    for (var i = 0; i < n; i++) {
      if (i % every && i !== n - 1) continue;
      g += '<text x="' + (L + gw * (i + 0.5)) + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + esc(label(i)) + '</text>';
    }
    return g;
  }
  function legendHtml() {
    return '<div class="legend"><span><i style="background:' + C_PLAN + '"></i>' + esc(t('trPlanned')) + '</span><span><i style="background:' + C_ACT + '"></i>' + esc(t('trActual')) + '</span></div>';
  }
  function trackHtml(plan) {
    var S = Track.series(plan, state.feedback), n = S.length;
    // Drawn at the panel's real width so text stays at its true size.
    var W = Math.max(300, Math.min(900, ($('#result').clientWidth || 680) - 42)), H = 210, L = 48, B = 26, T = 10, ih = H - T - B, gw = (W - L) / n;
    var weekLbl = function (i) { return (LANG === 'fr' ? 'S' : 'W') + S[i].index; };
    var anyRated = S.some(function (x) { return x.rated; });
    var lastRated = -1;
    S.forEach(function (x, i) { if (x.rated) lastRated = i; });
    var tip = function (x) {
      return t('week', { n: x.index }) + ' · ' + t('trPlanned') + ' ' + num(x.planned) + ' · ' + t('trActual') + ' ' + (x.rated ? num(x.actual) : '–') +
        ' · ' + t('trDone') + ' ' + x.done + '/' + x.count;
    };

    // Weekly bars: planned and actual side by side, 2px gap.
    var max = niceMax(Math.max.apply(null, S.map(function (x) { return Math.max(x.planned, x.actual); })));
    var bw = Math.max(3, Math.min(16, (gw - 8) / 2 - 1));
    var bars = chartFrame(max, W, H, L, B, T, n, weekLbl);
    S.forEach(function (x, i) {
      var cx = L + gw * (i + 0.5), hp = ih * x.planned / max, ha = ih * x.actual / max;
      bars += '<path d="' + topRounded(cx - bw - 1, T + ih - hp, bw, hp, 4) + '" fill="' + C_PLAN + '"/>';
      if (x.rated) bars += '<path d="' + topRounded(cx + 1, T + ih - ha, bw, ha, 4) + '" fill="' + C_ACT + '"/>';
      bars += '<rect class="hit" x="' + (L + gw * i) + '" y="' + T + '" width="' + gw + '" height="' + ih + '"><title>' + esc(tip(x)) + '</title></rect>';
    });

    // Cumulative lines (same unit, one axis). Actual stops at the last rated week.
    var cmax = niceMax(S[n - 1].cumPlanned);
    var lines = chartFrame(cmax, W, H, L, B, T, n, weekLbl);
    function pts(key, upto) {
      var p = [];
      for (var i = 0; i <= upto; i++) p.push((L + gw * (i + 0.5)).toFixed(1) + ',' + (T + ih - ih * S[i][key] / cmax).toFixed(1));
      return p;
    }
    var pp = pts('cumPlanned', n - 1);
    lines += '<polyline points="' + pp.join(' ') + '" fill="none" stroke="' + C_PLAN + '" stroke-width="2" stroke-linejoin="round"/>';
    var lastP = pp[n - 1].split(',');
    lines += '<text x="' + (+lastP[0] - 6) + '" y="' + (+lastP[1] - 8) + '" class="dlbl" text-anchor="end">' + esc(t('trPlanned')) + '</text>';
    if (lastRated >= 0) {
      var pa = pts('cumActual', lastRated);
      lines += '<polyline points="' + pa.join(' ') + '" fill="none" stroke="' + C_ACT + '" stroke-width="2" stroke-linejoin="round"/>';
      pa.forEach(function (p) { var c = p.split(','); lines += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="4" fill="' + C_ACT + '" stroke="#fff" stroke-width="2"/>'; });
      var la = pa[pa.length - 1].split(',');
      lines += '<text x="' + (+la[0] + 8) + '" y="' + (+la[1] + 14) + '" class="dlbl">' + esc(t('trActual')) + '</text>';
    }
    S.forEach(function (x, i) {
      lines += '<rect class="hit" x="' + (L + gw * i) + '" y="' + T + '" width="' + gw + '" height="' + ih + '"><title>' +
        esc(t('week', { n: x.index }) + ' · ' + t('trPlanned') + ' ' + num(x.cumPlanned) + (i <= lastRated ? ' · ' + t('trActual') + ' ' + num(x.cumActual) : '')) + '</title></rect>';
    });

    var tot = S[n - 1], doneN = S.reduce(function (a, x) { return a + x.done; }, 0), cnt = S.reduce(function (a, x) { return a + x.count; }, 0);
    var h = anyRated ? '<p>' + esc(t('trSummary', { a: num(tot.cumActual), p: num(tot.cumPlanned), pct: Math.round(tot.cumActual / tot.cumPlanned * 100), d: doneN, n: cnt })) + '</p>'
      : '<div class="box ok">' + esc(t('trEmpty')) + '</div>';
    h += '<h3 class="sec">' + esc(t('trWeek')) + '</h3>' + legendHtml() +
      '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('trWeek')) + '">' + bars + '</svg>';
    h += '<h3 class="sec">' + esc(t('trCum')) + '</h3>' + legendHtml() +
      '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('trCum')) + '">' + lines + '</svg>';
    h += '<div class="scroll-x"><table class="t"><tr><th>' + esc(t('trWeekCol')) + '</th><th>' + esc(t('trPlanned')) + '</th><th>' + esc(t('trActual')) +
      '</th><th>' + esc(t('trDone')) + '</th><th>' + esc(t('trCum')) + '</th></tr>';
    S.forEach(function (x, i) {
      h += '<tr><td>' + esc(t('week', { n: x.index })) + ' <span class="muted">' + esc(fmtShort(x.start)) + '</span></td><td>' + num(x.planned) + '</td><td>' +
        (x.rated ? '<b>' + num(x.actual) + '</b>' : '–') + '</td><td>' + x.done + '/' + x.count + '</td><td class="muted">' + num(x.cumPlanned) +
        (i <= lastRated ? ' / <b>' + num(x.cumActual) + '</b>' : '') + '</td></tr>';
    });
    return h + '</table></div>' + checksListHtml(plan);
  }
  /** F20: every level-up check of the plan, with its status. */
  function checksListHtml(plan) {
    var list = Track.checkIns(plan), today = todayIso();
    if (!list.length) return '';
    var h = '<h3 class="sec">' + esc(t('chkList')) + '</h3><p class="muted small">' + esc(t('chkIntro')) + '</p><div class="scroll-x"><table class="t">';
    var lus = state.journal.levelUps, last = lus.reduce(function (m, u) { return !m || u.from > m.from ? u : m; }, null);
    list.forEach(function (c) {
      var a = state.journal.checks[c.id] || {}, res = Track.checkResult(a);
      var lu = lus.filter(function (u) { return u.check === c.id; })[0];
      var st = c.due > today ? t('chkSoon') : lu ? t('chkDone', { n: lu.runs, d: fmtShort(lu.from) }) :
        res === 'up' ? t('chkAllYes') : res === 'hold' ? t('chkHoldShort') : t('chkToDo');
      h += '<tr><td>' + esc(t('week', { n: c.week })) + ' <span class="muted">' + esc(fmtShort(c.due)) + '</span></td><td>' + esc(st) +
        (lu && lu === last ? ' <button type="button" class="link small" data-undo-levelup="' + esc(c.id) + '">' + esc(t('chkUndo')) + '</button>' : '') + '</td></tr>';
    });
    return h + '</table></div>';
  }

  /* ---------- F12: .ics export ---------- */
  function exportIcs() {
    var plan = state.plan;
    var events = Track.sessions(plan).map(function (s) {
      var title = sessName(s) + (s.type === 'E' || s.type === 'L' ? '' : s.type === 'RACE' ? ' · ' + Calc.fmtTime(plan.targetSec) : ' · ' + Math.round(s.dur) + '′');
      var desc = detailRows(s).map(function (r) { return t(r[0]) + ' : ' + r[1]; }).join('\n') + '\n\nTrain2Run';
      return { uid: Track.sid(s).replace(/\|/g, '-') + '-' + (plan.builtAt || 0) + '@train2run', date: s.date, title: title, description: desc };
    });
    var name = state.race.name || t('d' + plan.raceKey);
    download(Track.ics(events, 'Train2Run · ' + name), 'text/calendar;charset=utf-8', fileName('.ics'));
    var note = $('#toolNote');
    if (note) note.textContent = t('icsDone');
  }
  function renderOutdated() {
    var el = $('#outdated');
    if (!el) return;
    var msg = !state.plan ? '' : state.planKey !== inputsKey() ? t('outdated') : state.plan.model !== Plan.MODEL ? t('outdatedModel') : '';
    el.innerHTML = msg
      ? '<div class="box warn">' + esc(msg) + ' <button type="button" class="btn-ghost" data-action="build">' + esc(t('rebuild')) + '</button></div>'
      : '';
  }

  function planHtml(plan) {
    var total = plan.weeks.reduce(function (a, w) { return a + w.total; }, 0);
    var title = state.race.name ? esc(state.race.name) : esc(t('d' + plan.raceKey));
    var h = '<div class="summary"><h2>' + title + '</h2><span class="muted">' +
      esc(t('planSummary', { weeks: plan.weeks.length, start: fmtDate(plan.startDate), race: fmtDate(plan.raceDate) })) +
      '</span><span class="muted">' + esc(t('totalTime', { t: Calc.fmtMinutes(total) })) + '</span></div>';

    h += rotationHtml(plan);
    var warns = [];
    if (plan.moved && !(plan.rotation && plan.rotation.index)) warns.push(t('w_moved'));
    plan.warnings.forEach(function (w) {
      if (w.code === 'daysRules') warns.push(t('w_daysRules', { rules: w.rules.map(function (r) { return t('rule_' + r); }).join(', ') }));
      else if (w.code === 'maxBelowTemplate') warns.push(t('w_maxBelowTemplate', { min: Calc.fmtMinutes(w.min) }));
      else warns.push(t('w_' + w.code, { n: w.week }));
    });
    if (plan.weeks.some(function (w) { return w.ppgShort; })) warns.push(t('w_ppgShort'));
    var issues = (plan.issues || []).filter(function (i) { return i.code !== 'overMax'; });
    if (issues.length) warns.push(t('qualityWarn', { list: issues.map(function (i) { return t('q_' + i.code, { n: i.week }); }).join(', ') }));
    warns.forEach(function (w) { h += '<div class="box warn">' + esc(w) + '</div>'; });
    if (plan.hilly && Track.sessions(plan).some(function (s) { return s.type === 'X'; })) h += '<div class="box ok">' + esc(t('hillyPlan')) + '</div>';
    h += loadHtml(plan);

    plan.weeks.forEach(function (w) { h += weekHtml(w); });
    return h;
  }

  /** Week pattern of the general phase + "Another rotation" (all offered weeks respect the method's spacing rules). */
  function rotationHtml(plan) {
    if (!plan.map || !plan.rotation) return '';
    var r = plan.rotation, cells = '';
    // PPG as placed in a full week of the general phase (it moves with the rotation: free days first, away from hard days).
    var full = plan.weeks.filter(function (w) { return w.phase !== 'race' && w.firstDay === w.start; });
    var ref = full.filter(function (w) { return w.phase === 'general'; })[0] || full[0], ppg = {};
    if (ref) ref.sessions.forEach(function (s) { if (s.type === 'PPG') ppg[s.wd] = s; });
    for (var d = 0; d < 7; d++) {
      var x = plan.map[d], f = x && x[1] ? Plan.FORMATS[Plan.hillFormat(x[1], plan.hilly)] : null, p = ppg[d];
      var main = x || p ? (x ? x[0] : 'PPG') : 'rest';
      cells += '<div class="wk-d"><span class="wk-n">' + esc(t('wd' + d)) + '</span><span class="tag tag-' + main + '">' +
        esc(t(main === 'rest' ? 'n_rest' : 'n_' + main)) + '</span>' + (f ? '<small>' + esc(f.reps + ' × ' + fmtLen(f.dur)) + '</small>' : '') +
        (x && p ? '<span class="tag tag-PPG" title="' + esc(t('afterRun')) + '">+ ' + esc(t('n_PPG')) + '</span>' : '') + '</div>';
    }
    var nav = r.count > 1
      ? '<div class="rot-nav"><button type="button" class="btn-outline small" data-rotate="prev" aria-label="' + esc(t('rotPrev')) + '">‹</button>' +
        '<button type="button" class="btn-primary small" data-rotate="next">' + esc(t('rotNext')) + ' ›</button>' +
        '<span class="muted small">' + esc(t(r.index ? 'rotCount' : 'rotAdvised', { i: r.index + 1, n: r.count })) + '</span>' +
        (r.index ? '<button type="button" class="link small" data-rotate="first">' + esc(t('rotBack')) + '</button>' : '') + '</div>'
      : '<p class="muted small">' + esc(t('rotNone')) + '</p>';
    return '<div class="rot"><div class="rot-head"><strong>' + esc(t('rotTitle')) + '</strong></div><div class="wk">' + cells + '</div>' + nav +
      '<p class="muted small rot-hint">' + esc(t('rotHint')) + (Object.keys(ppg).length ? ' ' + esc(t('rotPpg')) : '') + '</p></div>';
  }

  function dec(s) { return LANG === 'fr' ? s.replace('.', ',') : s; }
  function pct(x) { var n = Math.round(x * 100); return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n) + ' %'; }

  /** "Load under control" summary: the plan was built within these limits. */
  function loadHtml(plan) {
    var st = plan.loadStats;
    if (!st) return '';
    var bad = (plan.issues || []).some(function (i) { return ['loadSpike', 'acwr', 'qualityShare', 'taper'].indexOf(i.code) >= 0; });
    var items = [
      t('loadStep', { v: pct(st.maxStep), max: Math.round(Plan.LOAD.step * 100) }),
      t('loadAcwr', { v: st.maxAcwr ? dec(st.maxAcwr.toFixed(2)) : '–', max: dec(String(Plan.LOAD.acwrMax)) }),
      t('loadShare', { v: Math.round(st.maxShare * 100), g: Math.round(Plan.LOAD.shareGeneral * 100), s: Math.round(Plan.LOAD.shareSpecific * 100) })
    ];
    if (st.taper !== null) items.push(t('loadTaper', { v: Math.round(st.taper * 100), max: Math.round(Plan.LOAD.taperMax * 100) }));
    var adapted = plan.weeks.reduce(function (a, w) { return a + w.sessions.filter(function (s) { return s.adapted; }).length; }, 0);
    if (adapted) items.push(t('loadAdapted', { n: adapted }));
    return '<div class="box ' + (bad ? 'warn' : 'ok') + '"><strong>' + esc(t(bad ? 'loadTitleBad' : 'loadTitle')) + '</strong>' +
      '<ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
  }

  function weekHtml(w) {
    var change = typeof w.loadChange === 'number' ? ' (' + pct(w.loadChange) + ')' : '';
    var h = '<div class="week"><div class="week-head"><div><span class="title">' + esc(t('week', { n: w.index })) + '</span>' +
      '<span class="dates">' + esc(fmtShort(w.firstDay)) + ' – ' + esc(fmtShort(w.end)) + '</span></div>' +
      '<span class="phase phase-' + w.phase + '">' + esc(t('phase_' + w.phase)) + '</span>' +
      (w.levelUp ? '<span class="pill pill-up">' + esc(t('wkLevelUp', { n: w.levelUp })) + '</span>' : '') +
      (w.newPaces ? '<span class="pill pill-up">' + esc(t('wkNewPaces')) + '</span>' : '') +
      '<span class="stats">' + esc(Calc.fmtMinutes(w.total)) + ' · ' + esc(t('load', { n: num(w.load) })) + esc(change) + '</span></div>';
    var start = Plan.toDate(w.start), first = Plan.toDate(w.firstDay);
    for (var o = 0; o < 7; o++) {
      var d = Plan.addDays(start, o);
      if (d < first) continue;
      var ds = Plan.iso(d);
      var day = esc(t('wd' + Plan.weekday(d)) + ' ' + d.getDate());
      var list = w.sessions.filter(function (s) { return s.date === ds; });
      if (!list.length) {
        h += '<div class="sess rest"><div class="line"><span class="day">' + day + '</span><span><span class="tag tag-rest">' +
          esc(t('n_rest')) + '</span></span><span class="what"></span><span></span></div></div>';
      }
      list.forEach(function (s) {
        var done = Track.isDone(state.feedback, s);
        h += '<details class="sess' + (done ? ' is-done' : '') + '" data-sid="' + esc(Track.sid(s)) + '"><summary><span class="day">' + day + '</span><span><span class="tag tag-' + calType(s) + '">' +
          (done ? '✓ ' : '') + esc(t('n_' + s.type)) + '</span></span><span class="what">' + esc(shortText(s)) +
          (s.adapted ? ' <span class="adapted" title="' + esc(t('adaptedNote')) + '">↓ ' + esc(t('adaptedShort')) + '</span>' : '') +
          (s.adjusted ? ' <span class="adapted adj" title="' + esc(t('adjustedNote')) + '">✎ ' + esc(t('adjustedShort')) + '</span>' : '') +
          '</span><span class="dur">' +
          esc(Calc.fmtMinutes(s.dur)) + '</span></summary><div class="detail">' + detailHtml(s) + '</div></details>';
      });
    }
    return h + '</div>';
  }

  function shortText(s) {
    switch (s.type) {
      case 'E': case 'L': return P(s.pace.fast) + '–' + P(s.pace.slow) + ' /km';
      case 'T': return (s.pm ? t('pm') + ' · ' : s.am ? t('am') + ' · ' : '') + s.reps + ' × ' + fmtLen(s.repSec) + ' · ' + P(s.pace.fast) + '–' + P(s.pace.slow) + ' /km';
      case 'X': return t('mainX', { reps: s.reps, len: fmtLen(s.repSec) });
      case 'RP': return s.reps + ' × ' + fmtDist(s.repDist) + ' · ' + t('rpPace', { p: P(s.pace.mid) });
      case 'SPR': return '6 × 15″';
      case 'RACE': return t('d' + state.plan.raceKey) + ' · ' + Calc.fmtTime(state.plan.targetSec);
      case 'PPG': return t('mainPPG').split(':')[0] + (s.afterRun ? ' · ' + t('afterRunShort') : '');
    }
    return '';
  }

  function detailHtml(s) {
    return '<dl>' + detailRows(s).map(function (r) { return '<dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' + feedbackHtml(s);
  }
  function detailRows(s) {
    var hr = Calc.heartRates(state.profile), rows = [];
    var hrNone = t('hrNone');
    function hrRange(z) { return hr ? t('hrEasy', { a: hr.zones[z][0], b: hr.zones[z][1] }) : hrNone; }
    var dur = Calc.fmtMinutes(s.dur);
    var raceName = t('d' + state.plan.raceKey);
    switch (s.type) {
      case 'E':
      case 'L':
        rows.push(['f_main', t(s.type === 'E' ? 'mainE' : 'mainL', { d: dur })]);
        rows.push(['f_pace', t('paceEasy', { a: P(s.pace.fast), b: P(s.pace.slow) })]);
        rows.push(['f_hr', hrRange('easy')]);
        break;
      case 'T':
        rows.push(['f_warmup', t('warmupText')]);
        rows.push(['f_main', t('mainT', { reps: s.reps, len: fmtLen(s.repSec) })]);
        rows.push(['f_pace', t('paceRep', { a: P(s.pace.fast), b: P(s.pace.slow), m: P(s.pace.mid) })]);
        rows.push(['f_hr', hr ? t('hrSub', { a: hr.zones.sub[0], b: hr.zones.sub[1] }) : hrNone]);
        rows.push(['f_rec', t('recText', { r: fmtRec(s.rec) })]);
        rows.push(['f_cd', t('cdText', { m: s.cooldown })]);
        break;
      case 'X':
        rows.push(['f_warmup', t('warmupText')]);
        rows.push(['f_main', t('mainX', { reps: s.reps, len: fmtLen(s.repSec) })]);
        rows.push(['f_pace', t('paceX', { p: P(s.pace.ref) })]);
        rows.push(['f_hr', hr ? t('hrX', { a: hr.lt2 }) : hrNone]);
        rows.push(['f_rec', t('recHill', { r: fmtRec(s.rec) })]);
        rows.push(['f_cd', t('cdText', { m: s.cooldown })]);
        if (s.repSec >= 120) rows.push(['f_note', t('hillyNote', { d: num(state.race.dplus) })]); // F22: long climbs for a hilly race
        break;
      case 'RP':
        rows.push(['f_warmup', t('warmupText')]);
        rows.push(['f_main', t('mainRP', { reps: s.reps, dist: fmtDist(s.repDist), race: raceName })]);
        rows.push(['f_pace', t('paceRace', { p: P(s.pace.mid) }) + ' · ' + s.reps + ' × ' + Calc.fmtTime(s.repSec)]);
        rows.push(['f_rec', t('recText', { r: fmtRec(s.rec) })]);
        rows.push(['f_cd', t('cdText', { m: s.cooldown })]);
        break;
      case 'SPR':
        rows.push(['f_main', t('mainSPR')]);
        rows.push(['f_hr', hrRange('easy')]);
        break;
      case 'RACE':
        rows.push(['f_main', t('mainRACE', { dist: raceName, time: Calc.fmtTime(state.plan.targetSec) })]);
        rows.push(['f_pace', t('paceRace', { p: P(s.pace.mid) })]);
        break;
      case 'PPG':
        rows.push(['f_main', (s.afterRun ? t('afterRun') + ' ' : '') + t('mainPPG')]);
        break;
    }
    if (s.adapted) rows.push(['f_note', t('adaptedNote')]);
    if (s.adjusted) rows.push(['f_note', t(s.slowEnd ? 'adjustedSlow' : 'adjustedNote')]);
    rows.push(['f_dur', dur]);
    rows.push(['f_effort', s.effort + '/10 — ' + t(s.type === 'L' ? 'effL' + Math.min(5, Math.max(4, s.effort)) : 'eff' + Math.min(10, Math.max(2, s.effort)))]);
    rows.push(['f_load', num(s.load)]);
    return rows;
  }

  function badge(estimated) { return estimated ? '<span class="est">' + esc(t('estimated')) + '</span>' : '<span class="meas">' + esc(t('measured')) + '</span>'; }

  /* ---------- F23: re-test during the plan ---------- */
  var TEST_KEYS = ['5k', '10k', 'half', 'marathon', 'halfCooper', 'cooper'];
  function isCooper(k) { return k === 'halfCooper' || k === 'cooper'; }
  function retestText(r) {
    if (isCooper(r.key)) return num(r.value) + ' m';
    var s = Calc.parseTime(r.value, r.key);
    return (s ? Calc.fmtTime(s) : r.value) + (parseFloat(r.dplus) > 0 ? ', D+ ' + num(r.dplus) + ' m' : '');
  }
  /** Last day a re-test can be dated: today, or the day before the race. */
  function retestMax(plan) {
    var dayBefore = Plan.iso(Plan.addDays(Plan.toDate(plan.raceDate), -1)), today = todayIso();
    return today < dayBefore ? today : dayBefore;
  }
  function retestHtml(b) {
    var plan = state.plan, max = retestMax(plan), list = state.journal.retests.slice().sort(function (x, y) { return x.date < y.date ? -1 : 1; });
    var h = '<div class="retest"><h3 class="sec">' + esc(t('rtTitle')) + '</h3><p class="muted small">' + esc(t('rtIntro')) + '</p>';
    if (list.length) {
      var prev = b.used.vdot;
      h += '<ul class="rt-list">' + list.map(function (r) {
        var dv = r.vdot - prev; prev = r.vdot;
        return '<li><span><b>' + esc(fmtDate(r.date)) + '</b> · ' + esc(t('r' + r.key)) + ' ' + esc(retestText(r)) + '</span>' +
          '<span class="muted">VDOT ' + num(r.vdot, 1) + ' (' + (dv >= 0 ? '+' : '−') + num(Math.abs(dv), 1) + ') · ' +
          esc(t('rtFrom', { d: fmtShort(Plan.weekAfter(r.date)) })) + '</span>' +
          '<button type="button" class="link danger" data-del-retest="' + esc(r.id) + '">' + esc(t('deletePlan')) + '</button></li>';
      }).join('') + '</ul>';
    }
    if (plan.startDate > max) return h + '<p class="muted small">' + esc(t('rtLater', { d: fmtDate(plan.startDate) })) + '</p></div>';
    h += '<div class="row rt-form">' +
      '<label class="field"><span>' + esc(t('rtDate')) + '</span><input type="date" id="rtDate" min="' + esc(plan.startDate) + '" max="' + esc(max) + '" value="' + esc(max) + '"></label>' +
      '<label class="field"><span>' + esc(t('rtTest')) + '</span><select id="rtKey">' + TEST_KEYS.map(function (k) {
        return '<option value="' + k + '"' + (k === state.race.distance ? ' selected' : '') + '>' + esc(t('r' + k)) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field"><span id="rtValLbl">' + esc(t('rtTime')) + '</span><input type="text" class="w-m" id="rtVal"></label>' +
      '<label class="field" id="rtDplusF"><span>' + esc(t('dplus')) + '</span><input type="number" min="0" class="w-m" id="rtDplus" placeholder="0"></label>' +
      '<button type="button" class="btn-primary small" data-action="retest">' + esc(t('rtAdd')) + '</button></div>' +
      '<p class="small" id="rtMsg"></p></div>';
    return h;
  }
  function retestForm() {
    var k = $('#rtKey');
    if (!k) return;
    var coop = isCooper(k.value);
    $('#rtDplusF').style.display = coop ? 'none' : '';
    $('#rtValLbl').textContent = t(coop ? 'rtDist' : 'rtTime');
    $('#rtVal').placeholder = { '5k': '22:30', '10k': '47:00', half: '1:45:00', marathon: '3:45:00', halfCooper: '1500', cooper: '2800' }[k.value];
  }
  function addRetest() {
    var plan = state.plan, max = retestMax(plan), msg = $('#rtMsg');
    var date = $('#rtDate').value, key = $('#rtKey').value, val = $('#rtVal').value.trim(), dp = isCooper(key) ? '' : $('#rtDplus').value;
    msg.className = 'small err';
    if (!date || date < plan.startDate || date > max) { msg.textContent = t('rtErrDate', { a: fmtDate(plan.startDate), b: fmtDate(max) }); return; }
    var r = Calc.testResult(key, val, dp);
    if (!r) { msg.textContent = t(isCooper(key) ? 'rtErrDist' : 'rtErrTime'); return; }
    state.journal.retests.push({ id: 'r' + Date.now().toString(36), date: date, key: key, value: val, dplus: dp, vdot: Math.round(r.vdot * 100) / 100 });
    rebuild();
  }
  function deleteRetest(id) {
    var r = state.journal.retests.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    confirmBox(t('rtDelTitle'), t('rtDelText', { d: fmtDate(r.date) }), t('deletePlan'), function () {
      state.journal.retests = state.journal.retests.filter(function (x) { return x.id !== id; });
      rebuild();
    }, true);
  }

  /* ---------- F24: backup file and print ---------- */
  function fileName(ext) {
    var name = state.race.name || t('d' + (state.plan ? state.plan.raceKey : state.race.distance));
    var slug = (name.toLowerCase().normalize ? name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : name.toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return 'train2run-' + (slug || 'plan') + ext;
  }
  function download(text, type, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.parentNode.removeChild(a); }, 1000);
  }
  function exportFile() {
    var data = { app: FILE_APP, version: FILE_VERSION, exportedAt: new Date().toISOString(),
      race: state.race, profile: state.profile, prefs: state.prefs, plan: state.plan, planKey: state.planKey,
      feedback: state.feedback, journal: state.journal };
    download(JSON.stringify(data, null, 1), 'application/json', fileName('.json'));
    var note = $('#toolNote');
    if (note) note.textContent = t('exportDone');
  }
  /** Checks a backup file and returns its content, or null. */
  function readBackup(text) {
    var d;
    try { d = JSON.parse(text); } catch (e) { return null; }
    if (!isObj(d) || d.app !== FILE_APP || !isObj(d.plan) || !Array.isArray(d.plan.weeks) || !d.plan.raceDate) return null;
    var w = withDefaults(d.race, d.profile, d.prefs);
    if (!Array.isArray(w.f.days) || w.f.days.length !== 7) w.f.days = clone(DEFAULT.prefs.days);
    return { race: w.r, profile: w.p, prefs: w.f, plan: d.plan, planKey: typeof d.planKey === 'string' ? normKey(d.planKey) : null,
      feedback: isObj(d.feedback) ? d.feedback : {}, journal: withJournal(d.journal) };
  }
  function importFile() {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d = readBackup(String(rd.result));
        var note = $('#toolNote');
        if (!d) { if (note) note.textContent = t('importBad'); else alert(t('importBad')); return; }
        function go() {
          state.race = d.race; state.profile = d.profile; state.prefs = d.prefs; state.plan = d.plan; state.planKey = d.planKey;
          state.feedback = d.feedback; state.journal = d.journal;
          state.currentId = null; state.errors = []; state.tab = 'plan'; state.calMonth = '';
          refreshStalePlan();
          save();
          renderAll();
          var n = $('#toolNote');
          if (n) n.textContent = t('importDone');
        }
        if (state.plan && !isSaved()) confirmBox(t('importTitle'), t('importText'), t('importOk'), go);
        else go();
      };
      rd.readAsText(f);
    });
    inp.click();
  }
  function printPlan() {
    var plan = state.plan, el = $('#printArea');
    if (!el) { el = document.createElement('div'); el.id = 'printArea'; document.body.appendChild(el); }
    var ts = targetSec(), pc = plan.paces;
    var h = '<h1>' + esc(state.race.name || t('d' + plan.raceKey)) + '</h1><p>' +
      esc(t('d' + plan.raceKey) + (ts ? ' · ' + Calc.fmtTime(ts) : '') + ' · ' + fmtDate(plan.raceDate)) + '<br>' +
      esc(t('planSummary', { weeks: plan.weeks.length, start: fmtDate(plan.startDate), race: fmtDate(plan.raceDate) })) + '</p>' +
      '<p>' + esc(t('lt2')) + ' <b>' + P(pc.lt2) + '</b> /km · ' + esc(t('easyPace')) + ' <b>' + P(pc.easyFast) + '–' + P(pc.easySlow) + '</b> /km</p>';
    plan.weeks.forEach(function (w) {
      h += '<table class="pw"><caption>' + esc(t('week', { n: w.index })) + ' · ' + esc(fmtShort(w.firstDay)) + ' – ' + esc(fmtShort(w.end)) + ' · ' +
        esc(t('phase_' + w.phase)) + ' · ' + esc(Calc.fmtMinutes(w.total)) + '</caption>';
      w.sessions.forEach(function (s) {
        var d = Plan.toDate(s.date), done = Track.isDone(state.feedback, s);
        h += '<tr><td class="pd">' + esc(t('wd' + Plan.weekday(d)) + ' ' + d.getDate()) + '</td><td class="pt"><b>' + esc(sessName(s)) + '</b></td><td>' + esc(shortText(s)) +
          '</td><td class="pn">' + esc(Calc.fmtMinutes(s.dur)) + '</td><td class="pn">' + s.effort + '/10</td><td class="pc">' + (done ? '✓' : '☐') + '</td></tr>';
      });
      h += '</table>';
    });
    el.innerHTML = h + '<p class="pf">Train2Run</p>';
    window.print();
  }

  function pacesHtml() {
    var b = best();
    if (!b) return '<div class="box warn">' + esc(t('errResult')) + '</div>';
    var rt = lastRetest();
    var pc = Calc.paces(rt ? rt.vdot : b.used.vdot), hr = Calc.heartRates(state.profile);
    function stat(k, pace, sub, hrVal, hrEst, paceEst) {
      return '<div class="stat"><div class="k">' + esc(k) + (paceEst ? badge(true) : '') + '</div>' +
        '<div class="v">' + pace + '<small>/km</small></div>' +
        (hrVal !== undefined ? '<div class="hr">' + (hr ? hrVal + ' bpm' + badge(hrEst) : esc(t('hrNone'))) + '</div>' : '') +
        '<div class="sub">' + esc(sub) + '</div></div>';
    }
    var used = b.used;
    var h = '<h3 class="sec">' + esc(t('sumT')) + '</h3><div class="big-grid">' +
      stat(t('lt1'), P(pc.lt1), t('lt1Sub'), hr && hr.lt1, hr && hr.lt1Est, true) +
      stat(t('lt2'), P(pc.lt2), t('lt2Sub'), hr && hr.lt2, hr && hr.lt2Est, false) +
      stat(t('easyPace'), P(pc.easyFast) + '–' + P(pc.easySlow), t('z_easy') + (hr ? ' · ' + hr.zones.easy[0] + '–' + hr.zones.easy[1] + ' bpm' : '')) +
      '</div>';
    var usedTxt = used.key.indexOf('ooper') > 0 ? used.dist + ' m' : Calc.fmtTime(used.sec) + (used.dplus ? ', D+ ' + num(used.dplus) + ' m' +
      (Math.round(used.flatSec) !== Math.round(used.sec) ? ' ≈ ' + Calc.fmtTime(used.flatSec) + ' ' + t('flatEq') : '') : '');
    if (rt) h += '<p class="muted"><b>' + esc(t('basedOnRetest', { d: fmtDate(rt.date), r: t('r' + rt.key), t: retestText(rt), v: num(rt.vdot, 1) })) + '</b></p>';
    h += '<p class="muted">' + esc(t(rt ? 'basedOnBefore' : 'basedOn', { r: t('r' + used.key), t: usedTxt, v: num(used.vdot, 1) }));
    var others = b.all.filter(function (x) { return x !== used; });
    if (others.length) h += ' · ' + esc(t('otherResults')) + ': ' + others.map(function (x) { return esc(t('r' + x.key)) + ' → ' + num(x.vdot, 1); }).join(', ');
    h += '</p>';
    h += retestHtml(b);
    if (parseFloat(state.profile.vo2) > 0) h += '<p class="muted">' + esc(t('vo2Note', { v: state.profile.vo2 })) + '</p>';
    if (hr && hr.warning) h += '<div class="box warn">' + esc(t('hrWarning')) + '</div>';
    if (hr) h += '<p class="muted">' + esc(t('maxHr')) + ': <b>' + hr.max + ' bpm</b>' + badge(hr.maxEst) + '</p>';

    h += '<h3 class="sec">' + esc(t('repPaces')) + '</h3><div class="scroll-x"><table class="t"><tr><th>' + esc(t('repLen')) +
      '</th><th>/km</th><th></th><th>' + esc(t('vsLT2')) + '</th></tr>';
    pc.tempo.forEach(function (r) {
      var pct = Math.round(r.pct * 10) / 10;
      h += '<tr><td>' + esc(fmtLen(r.sec)) + '</td><td><b>' + P(r.fast) + '–' + P(r.slow) + '</b></td><td class="muted">' + P(r.mid) +
        '</td><td class="muted">' + (pct > 0 ? '+' : pct < 0 ? '−' : '') + esc(num(Math.abs(pct), 1)) + ' %</td></tr>';
    });
    h += '</table></div>';

    h += '<h3 class="sec">' + esc(t('predicted')) + '</h3><div class="scroll-x"><table class="t"><tr>';
    Calc.RESULT_KEYS.forEach(function (k) { h += '<th>' + esc(t('d' + k)) + '</th>'; });
    h += '</tr><tr>';
    Calc.RESULT_KEYS.forEach(function (k) {
      h += '<td><b>' + Calc.fmtTime(pc.predicted[k]) + '</b><br><span class="muted">' + P(pc.predicted[k] / (Calc.DIST[k] / 1000)) + ' /km</span></td>';
    });
    h += '</tr></table></div>';

    if (hr) {
      h += '<h3 class="sec">' + esc(t('hrZones')) + '</h3><div class="scroll-x"><table class="t">';
      [['z_easy', 'easy'], ['z_steady', 'steady'], ['z_sub', 'sub'], ['z_x', 'x']].forEach(function (z) {
        h += '<tr><td>' + esc(t(z[0])) + '</td><td><b>' + hr.zones[z[1]][0] + '–' + hr.zones[z[1]][1] + '</b> bpm</td></tr>';
      });
      h += '</table></div>';
    }
    return h;
  }

  /* ---------- events ---------- */
  function changed() {
    save();
    renderControls();
    renderProb();
    renderOutdated();
    var b = $('#result [data-action="save"]');
    if (b) { var ok = isSaved(); b.className = (ok ? 'btn-saved' : 'btn-outline') + ' small'; b.textContent = t(ok ? 'savedPlan' : 'savePlan'); }
  }
  function bind() {
    $all('input[data-bind]').forEach(function (el) {
      el.addEventListener('input', function () { set(el.getAttribute('data-bind'), el.value); changed(); });
    });
    $all('.seg[data-bind]').forEach(function (seg) {
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-value]');
        if (!b) return;
        var v = b.getAttribute('data-value'), path = seg.getAttribute('data-bind');
        if ((path === 'prefs.runs' || path === 'prefs.option') && String(get(path)) !== v) state.prefs.rotation = 0; // new week template: advised rotation
        set(path, seg.hasAttribute('data-num') ? +v : v);
        changed();
      });
    });
    $('#days').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-day]');
      if (!b) return;
      var i = +b.getAttribute('data-day');
      state.prefs.days[i] = !state.prefs.days[i];
      state.prefs.rotation = 0; // other days: back to the advised rotation
      changed();
    });
    $('#startDate').addEventListener('input', function () {
      var v = this.value;
      state.race.startDate = v;
      state.race.prepMode = v ? 'start' : '';
      state.race.weeks = '';
      changed();
    });
    $('#weeks').addEventListener('input', function () {
      var v = this.value;
      state.race.weeks = v;
      state.race.prepMode = v ? 'weeks' : '';
      state.race.startDate = '';
      changed();
    });
    $('#langSwitch').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lang]');
      if (!b) return;
      state.lang = LANG = b.getAttribute('data-lang');
      save();
      renderAll();
    });
    $('#buildBtn').addEventListener('click', build);
    $('#ppgNote').addEventListener('click', function (e) {
      if (!e.target.closest('[data-action="resetPPG"]')) return;
      state.prefs.ppgMode = '';
      changed();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    $('#result').addEventListener('click', function (e) {
      var tab = e.target.closest('[data-tab]');
      if (tab) { state.tab = tab.getAttribute('data-tab'); save(); renderResult(); return; }
      if (e.target.closest('[data-action="build"]')) { build(); return; }
      if (e.target.closest('[data-action="save"]')) { savePlan(); return; }
      var rot = e.target.closest('[data-rotate]');
      if (rot && state.plan && state.plan.rotation) {
        var r = state.plan.rotation, to = rot.getAttribute('data-rotate');
        state.prefs.rotation = to === 'next' ? (r.index + 1) % r.count : to === 'prev' ? (r.index - 1 + r.count) % r.count : 0;
        var keepTab = state.tab;
        build();
        if (state.tab !== keepTab) { state.tab = keepTab; save(); renderResult(); }
        return;
      }
      if (e.target.closest('[data-action="ics"]')) { exportIcs(); return; }
      if (e.target.closest('[data-action="export"]')) { exportFile(); return; }
      if (e.target.closest('[data-action="import"]')) { importFile(); return; }
      if (e.target.closest('[data-action="print"]')) { printPlan(); return; }
      if (e.target.closest('[data-action="adjust"]')) { applyAdvice(); return; }
      if (e.target.closest('[data-action="retest"]')) { addRetest(); return; }
      var v3 = e.target.closest('[data-undo-adjust],[data-del-retest],[data-chk],[data-chk-close],[data-levelup],[data-undo-levelup]');
      if (v3) {
        var chk = v3.closest('[data-check]'), cid = chk && chk.getAttribute('data-check');
        if (v3.hasAttribute('data-undo-adjust')) undoAdjust(v3.getAttribute('data-undo-adjust'));
        else if (v3.hasAttribute('data-del-retest')) deleteRetest(v3.getAttribute('data-del-retest'));
        else if (v3.hasAttribute('data-chk')) answerCheck(cid, v3.getAttribute('data-chk'), v3.getAttribute('data-v'));
        else if (v3.hasAttribute('data-chk-close')) closeCheck(cid);
        else if (v3.hasAttribute('data-levelup')) levelUp(cid, v3.getAttribute('data-levelup'));
        else undoLevelUp(v3.getAttribute('data-undo-levelup'));
        return;
      }
      var cal = e.target.closest('[data-cal]');
      if (cal) {
        var ms = planMonths(state.plan), i = ms.indexOf(state.calMonth) + +cal.getAttribute('data-cal');
        if (i >= 0 && i < ms.length) { state.calMonth = ms[i]; save(); renderResult(); }
        return;
      }
      var op = e.target.closest('[data-open]');
      if (op) openSession(op.getAttribute('data-open'));
    });
    // F13: feedback fields, in the plan list or in a session opened from the calendar
    document.addEventListener('change', function (e) {
      if (e.target.id === 'rtKey') { retestForm(); return; }
      var el = e.target.closest('[data-fb]'), box = el && el.closest('[data-sid]');
      if (box && box.classList.contains('fb')) setFeedback(box.getAttribute('data-sid'), el.getAttribute('data-fb'), el);
    });
    $('#clearBtn').addEventListener('click', clearAll);
    var rs;
    window.addEventListener('resize', function () {
      clearTimeout(rs);
      rs = setTimeout(function () { if (state.plan && state.tab === 'track') renderResult(); }, 200);
    });
    $('#myPlans').addEventListener('click', function (e) {
      var o = e.target.closest('[data-open-plan]'), d = e.target.closest('[data-del-plan]');
      if (o) openPlan(o.getAttribute('data-open-plan'));
      else if (d) deletePlan(d.getAttribute('data-del-plan'));
    });
  }

  function renderAll() {
    applyI18n();
    fillInputs();
    renderControls();
    renderProb();
    renderErrors();
    renderSaved();
    renderResult();
  }

  bind();
  refreshStalePlan();
  renderAll();
})();
