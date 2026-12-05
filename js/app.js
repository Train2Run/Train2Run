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
    prefs: { runs: 4, option: 'A', ppg: 1, maxH: '5', maxM: '0', days: [true, true, true, true, true, true, true], ppgMode: '' },
    plan: null, planKey: null, tab: 'plan', errors: []
  };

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
    return s;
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
    return JSON.stringify({ r: r, p: state.profile, f: state.prefs });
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
    var r = Calc.success({ raceKey: state.race.distance, targetSec: ts, dplus: state.race.dplus,
      vdot: b.used.vdot, weeks: info.weeks, runs: state.prefs.runs, level: state.profile.level, refKey: b.used.key });
    var color = r.tier <= 1 ? 'green' : r.tier <= 3 ? 'orange' : 'red';
    el.className = 'card prob t-' + color;
    el.innerHTML = head +
      '<div class="prob-main"><div class="prob-pct">' + r.pct + '%</div><div class="prob-label">' + esc(t('tier' + r.tier)) + '</div></div>' +
      '<div class="prob-steps"><span>' + esc(t('probToday')) + ' <b>' + Calc.fmtTime(r.today) + '</b></span><span class="arrow">→</span>' +
      '<span>' + esc(t('probAfter', { n: info.weeks })) + ' <b>' + Calc.fmtTime(r.projected) + '</b></span><span class="arrow">→</span>' +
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
  function makePlan() {
    var info = prepInfo();
    var plan = Plan.build({
      raceDate: state.race.date, startDate: info.startDate, raceKey: state.race.distance, targetSec: targetSec(),
      runs: state.prefs.runs, option: state.prefs.option, ppg: state.prefs.ppg, maxWeekly: maxWeekly(),
      avail: state.prefs.days, vdot: best().used.vdot, ppgDouble: state.prefs.ppgMode === 'double'
    });
    if (!plan.error) plan.issues = Plan.check(plan, { maxWeekly: maxWeekly() });
    return plan;
  }
  // A plan saved with older calculation rules is rebuilt silently when its inputs
  // are unchanged, so paces always follow the current PRD rules.
  function refreshStalePlan() {
    if (!state.plan || state.plan.model === Plan.MODEL || state.planKey !== inputsKey()) return;
    try {
      if (validate().length || (ppgShortage() && state.prefs.ppgMode !== 'double')) return;
      var plan = makePlan();
      if (plan.error) return;
      state.plan = plan;
      save();
    } catch (e) { /* keep the old plan; the outdated banner explains it */ }
  }

  /* ---------- right panel ---------- */
  function renderResult() {
    var el = $('#result');
    if (!state.plan) {
      el.innerHTML = '<div class="empty"><h2>' + esc(t('emptyTitle')) + '</h2><p>' + esc(t('emptyText')) +
        '</p><button type="button" class="btn-primary" data-action="build">' + esc(t('build')) + '</button></div>';
      return;
    }
    var html = '<div class="tabs"><button type="button" data-tab="plan" class="' + (state.tab === 'plan' ? 'on' : '') + '">' + esc(t('tabPlan')) +
      '</button><button type="button" data-tab="paces" class="' + (state.tab === 'paces' ? 'on' : '') + '">' + esc(t('tabPaces')) + '</button></div>';
    html += '<div id="outdated"></div>';
    html += state.tab === 'paces' ? pacesHtml() : planHtml(state.plan);
    el.innerHTML = html;
    renderOutdated();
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

    var warns = [];
    if (plan.moved) warns.push(t('w_moved'));
    plan.warnings.forEach(function (w) {
      if (w.code === 'daysRules') warns.push(t('w_daysRules', { rules: w.rules.map(function (r) { return t('rule_' + r); }).join(', ') }));
      else if (w.code === 'maxBelowTemplate') warns.push(t('w_maxBelowTemplate', { min: Calc.fmtMinutes(w.min) }));
      else warns.push(t('w_' + w.code, { n: w.week }));
    });
    if (plan.weeks.some(function (w) { return w.ppgShort; })) warns.push(t('w_ppgShort'));
    var issues = (plan.issues || []).filter(function (i) { return i.code !== 'overMax'; });
    if (issues.length) warns.push(t('qualityWarn', { list: issues.map(function (i) { return t('q_' + i.code, { n: i.week }); }).join(', ') }));
    warns.forEach(function (w) { h += '<div class="box warn">' + esc(w) + '</div>'; });
    h += loadHtml(plan);

    plan.weeks.forEach(function (w) { h += weekHtml(w); });
    return h;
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
        h += '<details class="sess"><summary><span class="day">' + day + '</span><span><span class="tag tag-' + s.type + '">' +
          esc(t('n_' + s.type)) + '</span></span><span class="what">' + esc(shortText(s)) +
          (s.adapted ? ' <span class="adapted" title="' + esc(t('adaptedNote')) + '">↓ ' + esc(t('adaptedShort')) + '</span>' : '') +
          '</span><span class="dur">' +
          esc(Calc.fmtMinutes(s.dur)) + '</span></summary><div class="detail">' + detailHtml(s) + '</div></details>';
      });
    }
    return h + '</div>';
  }

  function shortText(s) {
    switch (s.type) {
      case 'E': case 'L': return P(s.pace.fast) + '–' + P(s.pace.slow) + ' /km';
      case 'T': return s.reps + ' × ' + fmtLen(s.repSec) + ' · ' + P(s.pace.fast) + '–' + P(s.pace.slow) + ' /km';
      case 'X': return t('mainX', { reps: s.reps, len: fmtLen(s.repSec) });
      case 'RP': return s.reps + ' × ' + fmtDist(s.repDist) + ' · ' + P(s.pace.mid) + ' /km';
      case 'SPR': return '6 × 15″';
      case 'RACE': return t('d' + state.plan.raceKey) + ' · ' + Calc.fmtTime(state.plan.targetSec);
      case 'PPG': return t('mainPPG').split(':')[0] + (s.afterRun ? ' · ' + t('afterRunShort') : '');
    }
    return '';
  }

  function detailHtml(s) {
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
    rows.push(['f_dur', dur]);
    rows.push(['f_effort', s.effort + '/10']);
    rows.push(['f_load', num(s.load)]);
    return '<dl>' + rows.map(function (r) { return '<dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
  }

  function badge(estimated) { return estimated ? '<span class="est">' + esc(t('estimated')) + '</span>' : '<span class="meas">' + esc(t('measured')) + '</span>'; }

  function pacesHtml() {
    var b = best();
    if (!b) return '<div class="box warn">' + esc(t('errResult')) + '</div>';
    var pc = Calc.paces(b.used.vdot), hr = Calc.heartRates(state.profile);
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
    h += '<p class="muted">' + esc(t('basedOn', { r: t('r' + used.key), t: usedTxt, v: num(used.vdot, 1) }));
    var others = b.all.filter(function (x) { return x !== used; });
    if (others.length) h += ' · ' + esc(t('otherResults')) + ': ' + others.map(function (x) { return esc(t('r' + x.key)) + ' → ' + num(x.vdot, 1); }).join(', ');
    h += '</p>';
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
  }
  function bind() {
    $all('input[data-bind]').forEach(function (el) {
      el.addEventListener('input', function () { set(el.getAttribute('data-bind'), el.value); changed(); });
    });
    $all('.seg[data-bind]').forEach(function (seg) {
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-value]');
        if (!b) return;
        var v = b.getAttribute('data-value');
        set(seg.getAttribute('data-bind'), seg.hasAttribute('data-num') ? +v : v);
        changed();
      });
    });
    $('#days').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-day]');
      if (!b) return;
      var i = +b.getAttribute('data-day');
      state.prefs.days[i] = !state.prefs.days[i];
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
      if (e.target.closest('[data-action="build"]')) build();
    });
  }

  function renderAll() {
    applyI18n();
    fillInputs();
    renderControls();
    renderProb();
    renderErrors();
    renderResult();
  }

  bind();
  refreshStalePlan();
  renderAll();
})();
