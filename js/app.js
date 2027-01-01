/* Train2Run — user interface, state and saving. */
(function () {
  'use strict';

  var KEY = 'train2run-v1';
  var DEFAULT = {
    lang: 'fr',
    race: { name: '', date: '', distance: '10k', th: '', tm: '', ts: '', dplus: '', startDate: '', weeks: '', prepMode: '' },
    profile: { height: '', weight: '', age: '', vo2: '', t5k: '', t10k: '', thalf: '', tmarathon: '',
      d5k: '', d10k: '', dhalf: '', dmarathon: '',
      halfCooper: '', cooper: '', hrMax: '', hrLT1: '', hrLT2: '', level: 'intermediate', // level: plans made before F33
      lrH: '', lrM: '', // longest run of the last 4 weeks: sets the first long run and the load tier (F33)
      // F33 load tier: sex (age-grading), years of regular running (1–5), km a week now (4-week average),
      // injury that stopped the runner ≥ 2 weeks in the last 12 months ('yes' / 'no'), tier picked ('' = the computed one)
      sex: '', years: '', weekKm: '', injury: '', tierPick: '',
      // F34: races already finished on each distance ('' not answered, '0', '1' = 1–2, '3' = 3 or more)
      n5k: '', n10k: '', nhalf: '', nmarathon: '',
      // F35 room to progress (optional): runs a week now ('' = as many as the plan, 2–7), structured plan before ('' = yes, 'yes', 'no')
      runsNow: '', structured: '',
      // Month of each race ('' = not said: counts as recent, 'YYYY-MM', 'old' = older than the list): the chance's spread
      m5k: '', m10k: '', mhalf: '', mmarathon: '',
      e3: '', e12: '' }, // F31: 3′ + 12′ endurance test, metres in each (optional)
    prefs: { runs: 4, option: 'A', ppg: 1, maxH: '5', maxM: '0', days: [false, false, false, false, false, false, false], ppgMode: '', doubles: 0, rotation: 0 },
    plan: null, planKey: null, tab: 'plan', errors: [],
    feedback: {},      // F13: RPE feedback of the current plan, by Track.sid
    saved: [],         // F17: saved plans
    currentId: null,   // saved plan the workspace was opened from / saved to
    calMonth: '',      // F11: month shown in the calendar (YYYY-MM)
    planView: 'month', // Plan tab: 'month' (calendar, the default) or 'list' (weeks)
    // V3: what happened during the plan. Answers to the level-up checks (F20, by check id), "one more run"
    // changes with the week setup used before them, re-tests (F23) and accepted advice (F21).
    // etests: new 3′ + 12′ tests during the plan (F31).
    journal: { checks: {}, levelUps: [], retests: [], adjust: [], rotChanges: [], moves: {}, times: {}, etests: [], recap: '', result: null },
    carry: null, // F52: what the next plan's form was filled with, from the plan just finished (until it is built)
    // V4 (next run): usual start time, outfit city (never the device location) and "I feel the cold".
    // Per session, the journal keeps its own time (times, by Track.sid) and its moved day (moves, by Track.sid).
    // here: "my location" was the last choice (a flag only), so the card locates again when the browser allows it.
    next: { time: '07:00', city: null, cold: false, here: false },
    noStats: false // F48: the runner asked not to be counted (Privacy)
  };
  var FILE_APP = 'Train2Run', FILE_VERSION = 1; // F24 backup file
  // F37: release of the code files. Change it with every upload, here AND in the ?v= of index.html / tests.html (same
  // value), so browsers (Safari above all) load the new files instead of old ones from their cache.
  var APP_RELEASE = '2027-01-01c';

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
    ['levelUps', 'retests', 'adjust', 'rotChanges', 'etests'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = []; });
    ['checks', 'moves', 'times'].forEach(function (k) { if (!isObj(d[k])) d[k] = {}; });
    if (typeof d.recap !== 'string') d.recap = ''; // F51: last week's recap closed (its end date)
    if (!isObj(d.result) || !(d.result.sec > 0 || d.result.none)) d.result = null; // F52: { sec } or { none: true }
    return d;
  }
  /** Journal parts that change the plan (F20, F21, F23); null when there are none, so older plans keep their key. */
  function journalKey(j) {
    var rc = j.rotChanges && j.rotChanges.length, et = j.etests && j.etests.length;
    if (!(j.levelUps.length || j.retests.length || j.adjust.length || rc || et)) return null;
    var k = { l: j.levelUps, r: j.retests, a: j.adjust };
    if (rc) k.rc = j.rotChanges; // only when present, so older plans keep their key
    if (et) k.e = j.etests;
    return k;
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
  function save() {
    autoStore(false); // the plan followed is always in "My plans"
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  var state = load();
  LANG = state.lang;

  function get(path) { return path.split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, state); }
  function set(path, v) {
    var p = path.split('.'), o = state;
    for (var i = 0; i < p.length - 1; i++) o = o[p[i]];
    o[p[p.length - 1]] = v;
  }

  /* ---------- derived values ---------- */
  /** Preparation: start date or duration typed by the runner; otherwise it starts next Monday (today if Monday). */
  function prepInfo() {
    var r = state.race;
    return Plan.prep(r.date, r.prepMode === 'start' ? r.startDate : r.prepMode === 'weeks' ? '' : defaultStart(), r.prepMode === 'weeks' ? r.weeks : '');
  }
  function defaultStart() {
    var d = new Date(), wd = Plan.weekday(d);
    return Plan.iso(Plan.addDays(d, wd ? 7 - wd : 0));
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
    var today = Calc.predictSec(dist, b.near.vdot) * Calc.hillFactor(state.race.dplus, dist);
    var ratio = ts / today;
    return ratio > 2 || ratio < 0.5 ? today : null;
  }
  function best() { return Calc.bestResult(state.profile, state.race.distance, todayIso()); }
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
  /** Longest run of the last 4 weeks typed by the runner (minutes), or null. */
  function recentLong() {
    var v = (parseFloat(state.profile.lrH) || 0) * 60 + (parseFloat(state.profile.lrM) || 0);
    return v > 0 ? v : null;
  }
  /* ---------- F33: load tier ---------- */
  function filled(v) { return String(v === undefined || v === null ? '' : v).trim() !== ''; }
  function kmNum(v) { return parseFloat(String(v).replace(',', '.')); }
  /** Current weekly running time (min): the weekly km at the runner's easy pace; null without km or result. */
  function weekMin() {
    var km = kmNum(state.profile.weekKm), b = best();
    return filled(state.profile.weekKm) && km >= 0 && b ? Calc.weekMinOf(km, b.used.vdot) : null;
  }
  /** Tier inputs still missing (keys of the miss_* texts). */
  function levelMissing() {
    var p = state.profile, miss = [];
    if (p.sex !== 'F' && p.sex !== 'M') miss.push('sex');
    if (!(+p.years >= 1 && +p.years <= 5)) miss.push('years');
    if (!(filled(p.weekKm) && kmNum(p.weekKm) >= 0)) miss.push('weekKm');
    if (!filled(p.lrH) && !filled(p.lrM)) miss.push('longest');
    if (p.injury !== 'yes' && p.injury !== 'no') miss.push('injury');
    return miss;
  }
  /** The computed tier and its notes (Calc.loadTier), with eff = the tier the plan uses; null while inputs are missing. */
  function tierInfo() {
    var b = best(), p = state.profile;
    if (!b || levelMissing().length) return null;
    var ag = Calc.ageGrade(b.used.vdot, p.age, p.sex), wm = weekMin();
    var r = Calc.loadTier({ weekMin: wm, longMin: recentLong() || 0, years: +p.years, ag: ag, injury: p.injury === 'yes' });
    r.ag = ag; r.weekMin = wm; r.eff = Calc.pickTier(r.tier, p.tierPick);
    return r;
  }
  /** The tier the plan uses: the computed one (or the runner's pick), else the level of a plan made before F33. */
  function effTier() { var ti = tierInfo(); return ti ? ti.eff : Plan.tierOf(state.profile.level); }
  /** Double threshold offered: tier 5, ≥ 6 h a week now, ≥ 6 runs, no recent injury (before F33: advanced). */
  function doublesAllowed() {
    var ti = tierInfo();
    return ti ? Calc.doublesOk(ti.eff, ti.weekMin, state.prefs.runs, ti.injured) : !levelMissing().length ? false : state.profile.level === 'advanced';
  }
  /** Age-graded % of the reference result (form), or null without a result or a sex. */
  function refAg() { var b = best(); return b ? Calc.ageGrade(b.used.vdot, state.profile.age, state.profile.sex) : null; }
  /** Profile for the estimated HR thresholds: the row of the age-graded % (F35), else the old 3-level scale of the tier. */
  function hrProfile() {
    var ag = refAg();
    return merge(clone(state.profile), { level: ag ? Calc.hrLevel(ag) : Calc.tierLevel(effTier()) });
  }
  /** F35: room to progress from the reference result (age-graded %, else its VDOT), years of running, structured plan
   *  before and runs a week now; null without a result or years (a plan made before F33 keeps its level's row). */
  function roomInfo() {
    var b = best(), p = state.profile;
    if (!b) return null;
    var ag = refAg(), r = Calc.gainRoom({ ag: ag, vdot: b.used.vdot, years: p.years, structured: p.structured,
      runs: state.prefs.runs, runsNow: p.runsNow });
    if (r) { r.ag = ag; r.vdot = b.used.vdot; }
    return r;
  }

  /** How many PPG sessions don't fit on free training days (0 if all fit). */
  function ppgShortage() {
    var free = state.prefs.days.filter(Boolean).length - state.prefs.runs;
    return Math.max(0, state.prefs.ppg - Math.max(0, free));
  }
  function inputsKey() { return inputsKeyOf(state.race, state.profile, state.prefs, state.journal); }
  function inputsKeyOf(race, profile, prefs, journal) {
    var r = clone(race); delete r.name;
    var o = { r: r, p: profile, f: prefs }, j = journalKey(journal);
    if (j) o.j = j;
    return JSON.stringify(o);
  }

  /* ---------- i18n ---------- */
  /** F39: each fixed help line of the form folds behind a "?" next to its question (a tap shows it, another hides it).
   *  Help lines filled by the code (≈ time a week, PPG, D+…) stay in view. Run once, before the first applyI18n. */
  function setupHints() {
    // F43: a help line filled by the code but marked data-q (≈ time a week) joins its question's "?"
    $all('#setupForm .field > small.hint[data-i18n], #setupForm .field > small.hint[data-q]').forEach(function (hint, i) {
      var field = hint.parentNode, lbl = field.querySelector(':scope > .lbl, :scope > span');
      if (!lbl) return;
      var had = lbl.querySelector('.qhint');
      hint.id = hint.id || 'qh' + i;
      hint.classList.add('q-off');
      if (had) { had.setAttribute('aria-controls', had.getAttribute('aria-controls') + ' ' + hint.id); return; }
      if (lbl.hasAttribute('data-i18n')) { // keep the button when the label's text changes language
        var inner = document.createElement('span');
        inner.setAttribute('data-i18n', lbl.getAttribute('data-i18n'));
        lbl.removeAttribute('data-i18n');
        lbl.textContent = '';
        lbl.appendChild(inner);
      }
      hint.id = hint.id || 'qh' + i;
      hint.classList.add('q-off');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qhint';
      b.textContent = '?';
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-controls', hint.id);
      lbl.appendChild(b);
    });
  }
  function hintLabels() {
    $all('#setupForm .qhint').forEach(function (b) {
      // F44: a question's own "?" goes, the "?" button follows it
      var sp = b.parentNode.querySelector('[data-i18n]');
      if (sp) sp.textContent = sp.textContent.replace(/\s*\?\s*$/, '');
      var q = b.parentNode.textContent.replace(/\?$/, '').trim();
      b.setAttribute('aria-label', t('hintBtn', { q: q }));
    });
  }
  function applyI18n() {
    document.documentElement.lang = LANG;
    $all('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $all('[data-i18n-ph]').forEach(function (el) { el.placeholder = t(el.getAttribute('data-i18n-ph')); });
    hintLabels();
    renderLegalLinks();
    $all('#langSwitch button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lang') === LANG); });
    versionLine();
  }
  /** F37: the release and rules version under the form, to compare two devices; a warning when the page asked for
   *  other files than the ones this code comes from (old files from the browser's cache). */
  function versionLine() {
    var el = document.getElementById('appVersion');
    if (!el) return;
    var tag = document.querySelector('script[src*="js/app.js"]'), m = tag ? /[?&]v=([^&]+)/.exec(tag.getAttribute('src')) : null;
    var stale = !!(m && decodeURIComponent(m[1]) !== APP_RELEASE);
    el.textContent = t('appVersion', { v: APP_RELEASE, m: Plan.MODEL }) + (stale ? ' · ' + t('appVersionOld') : '');
    el.classList.toggle('stale', stale);
  }

  /* ---------- left panel ---------- */
  /** Month of each race: "not said", this month and the 12 before, "older"; a saved month outside the list is kept. */
  var monthsKey = '';
  function fillMonths() {
    var now = todayIso(), key = state.lang + now.slice(0, 7);
    var y = +now.slice(0, 4), m = +now.slice(5, 7), list = [];
    for (var i = 0; i <= 12; i++) {
      var mm = m - i, yy = y; while (mm < 1) { mm += 12; yy--; }
      list.push(yy + '-' + (mm < 10 ? '0' : '') + mm);
    }
    function lbl(v) { return new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, 15).toLocaleDateString(state.lang === 'fr' ? 'fr-FR' : 'en-GB', { month: 'short', year: 'numeric' }); }
    $all('select.month-sel').forEach(function (sel) {
      var v = String(get(sel.getAttribute('data-bind')) || ''), extra = v && v !== 'old' && list.indexOf(v) < 0 ? [v] : [];
      if (monthsKey !== key || extra.length || sel.options.length === 0) {
        sel.innerHTML = '<option value="">' + esc(t('monthNone')) + '</option>' +
          list.concat(extra).map(function (x) { return '<option value="' + x + '">' + esc(lbl(x)) + '</option>'; }).join('') +
          '<option value="old">' + esc(t('monthOld')) + '</option>';
      }
      sel.value = v;
    });
    monthsKey = key;
  }
  function fillInputs() {
    fillMonths();
    $all('input[data-bind]').forEach(function (el) {
      var v = get(el.getAttribute('data-bind'));
      el.value = v === undefined || v === null ? '' : v;
    });
  }
  function renderControls() {
    fillMonths(); // race months: labels follow the language
    // F34: "How many marathons have you finished?" — one answer per distance, asked for the race distance
    $('#prior').setAttribute('data-bind', 'profile.n' + state.race.distance);
    $('#priorLbl').textContent = t('priorQ_' + state.race.distance).replace(/\s*\?\s*$/, ''); // F44: its "?" button follows
    $('.g-sel').value = state.race.distance;
    $all('.seg[data-bind]').forEach(function (seg) {
      var v = String(get(seg.getAttribute('data-bind')));
      $all('[data-bind="' + seg.getAttribute('data-bind') + '"] button').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-value') === v);
      });
    });
    $all('#days button').forEach(function (b) { b.classList.toggle('on', !!state.prefs.days[+b.getAttribute('data-day')]); });
    // F31: 5k and 10k have no option A / B, the endurance index sets the specific phase
    $('#optionField').style.display = state.prefs.runs >= 6 && !Plan.isShort(state.race.distance) ? '' : 'none';
    $('#hillyHint').textContent = Plan.isHilly(state.race.dplus, state.race.distance) ? t('hillyHint') : ''; // F22
    $('#doublesField').style.display = doublesAllowed() ? '' : 'none';
    renderTier();
    renderPPGNote();
    renderPrep();
    renderRaces();
    renderFolds();
    renderEndurance();
    renderRotPreview();
    renderRefine();
    hintLabels();
  }
  /* ---------- F33: load tier in the form (step 2) ---------- */
  /** "Tier 4 · Advanced", its score and notes, the ceiling / injury notes, the runner's pick, what the tier gives. */
  function renderTier() {
    var box = $('#tierBox'), wm = weekMin(), kmEl = $('#weekKmMin');
    if (kmEl) kmEl.textContent = wm !== null ? t('weekKmMin', { t: Calc.fmtMinutes(Math.round(wm / 5) * 5) }) : '';
    if (!box) return;
    var ti = tierInfo(), miss = levelMissing(), pickF = $('#tierPickField');
    if (!ti) {
      box.innerHTML = '<span class="muted">' + esc(miss.length ? t('tierFill', { list: miss.map(function (k) { return t('miss_' + k); }).join(', ') }) : t('tierNeedResult')) + '</span>';
      pickF.hidden = true;
      return;
    }
    var n = ti.notes, rk = state.race.distance, tier = ti.eff;
    var tStart = Plan.TSTART[tier];
    if (ti.weekMin !== null) tStart = Math.min(tStart, Math.max(5, Plan.TEMPO_START_SHARE * ti.weekMin));
    var h = '<b>' + esc(t('tierLine', { n: tier, name: t('tierName' + tier) })) + '</b>' +
      '<br><span class="muted">' + esc(t('tierScore', { s: num(ti.score, 1), v: num(n.vol, 1), l: num(n.long, 1), y: n.years,
        a: num(n.ag, 1), ag: Math.round(ti.ag) })) + '</span>';
    if (ti.capped) h += '<br>' + esc(t('tierCapped'));
    if (ti.injured) h += '<br>' + esc(t('tierInjured'));
    if (tier > ti.tier) h += '<br><span class="warn-ink">' + esc(t('tierUp', { n: ti.tier })) + '</span>';
    else if (tier < ti.tier) h += '<br>' + esc(t('tierDown', { n: ti.tier }));
    h += '<br><span class="muted">' + esc(t('tierDoes', { a: Math.round(tStart), b: Plan.TPEAK[tier][rk] || Plan.TPEAK[tier]['10k'], dist: t('d' + rk).toLowerCase() })) + '</span>';
    box.innerHTML = h;
    pickF.hidden = false;
    $all('#tierPick button').forEach(function (b) {
      var v = +b.getAttribute('data-value');
      b.classList.toggle('on', v === tier);
      b.classList.toggle('auto', v === ti.tier);
      b.disabled = v > ti.tier + 1;
      b.title = t('tierName' + v) + (v === ti.tier ? ' · ' + t('tierAuto') : '');
    });
  }

  /* ---------- F31: endurance index in the form (step 2) ---------- */
  /** "Endurance index 91 · enduring profile (3′ + 12′ test)", what went wrong with the test, or how to get an index. */
  /** Where the index comes from: the test, the races, or races with some D+ (approximate). */
  function eSrcKey(src) { return src === 'test' ? 'eSrcTest' : src === 'racesApprox' ? 'eSrcRacesApprox' : 'eSrcRaces'; }
  function renderEndurance() {
    var el = $('#eResult'), e = endur(), short = Plan.isShort(state.race.distance);
    if (!el) return;
    var h = '';
    if (e.index !== null) {
      h = '<b>' + esc(t('eLine', { i: e.index, p: t('eProf_' + Calc.eProfile(e.index)) })) + '</b> <span class="muted">(' +
        esc(t(eSrcKey(e.source))) + ')</span>' +
        '<br><span class="muted">' + esc(short ? t('eDoes_' + Calc.eProfile(e.index)) : t('eNoEffect')) + '</span>';
    } else {
      // F43: no index yet says nothing here ("Your plan at a glance" has the line); only a problem shows
      if (e.races && e.races.error === 'incoherent') h = '<span class="err">' + esc(t('eErrRaces')) + '</span><br>' + h;
      if (e.races && e.races.error === 'hilly') h = '<span class="err">' + esc(t('eErrHilly', { r: e.races.hilly.map(function (x) {
        return t('d' + x.key) + ' (D+ ' + Math.round(x.dplus) + ' m)'; }).join(', ') })) + '</span><br>' + h;
    }
    // A test filled in but not usable: say why (the races, if any, give the index meanwhile)
    var te = e.index === null ? e.test : e.source !== 'test' ? Calc.testIndex(state.profile.e3, state.profile.e12) : null;
    if (te && te.error) h = '<span class="err">' + esc(t('eErr_' + te.error)) + '</span><br>' + h;
    el.innerHTML = h.replace(/<br>$/, '');
    el.hidden = !h;
    var ef = $('#eFoldVal');
    var bad = (te && te.error) || (e.races && e.races.error);
    if (ef) ef.textContent = e.index !== null ? t('eShort', { i: e.index }) : bad ? t('eCheck') : t('optional');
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
  /** F49: start date and duration, both always shown and editable. The last one typed counts (prepMode), the other is
   *  calculated; nothing typed: next Monday. The field being typed in is never rewritten (its blur renders it again). */
  function renderPrep() {
    var sd = $('#startDate'), wk = $('#weeks'), mode = state.race.prepMode, info = prepInfo();
    function put(el, v) { if (document.activeElement !== el) el.value = v || ''; }
    put(sd, mode === 'start' ? state.race.startDate : mode === 'weeks' ? info && info.startDate : defaultStart());
    put(wk, mode === 'weeks' ? state.race.weeks : info && info.weeks);
    var c = state.carry, rest = c && c.rest && mode === 'start' && state.race.startDate === c.start; // F52
    $('#prepNote').textContent = (rest ? t(c.rest > 1 ? 'cyRestN' : 'cyRest1', { n: c.rest }) + ' ' : '') + (!state.race.date ? t('prepNoDate') :
      !mode && info && info.error ? t('prepAutoLate', { d: fmtDate(defaultStart(), { weekday: 'short', day: 'numeric', month: 'short' }) }) : t('prepHint'));
    renderCarry();
  }
  /** F52: step 1 of a plan made after a race: what is already filled in, and the way back to the plan just finished. */
  function renderCarry() {
    var el = $('#carryCard'), c = state.carry, p = state.profile;
    el.hidden = !c || !!state.plan;
    if (el.hidden) { el.innerHTML = ''; return; }
    function row(k, v) { return v ? '<div class="brief-row b-static"><span class="b-k">' + esc(t(k)) + '</span><span class="b-v">' + esc(v) + '</span></div>' : ''; }
    var races = RACES.filter(raceFilled).map(function (k) {
      var s = Calc.parseTime(p['t' + k], k), m = String(p['m' + k] || '');
      return !s ? '' : t('cyRaceVal', { d: t('d' + k), t: Calc.fmtTime(s) }) + (/^\d{4}-\d\d$/.test(m) ? ' (' + fmtDate(m + '-15', { month: 'long', year: 'numeric' }) + (c.kept === k ? ', ' + t('cyKept') : '') + ')' : c.kept === k ? ' (' + t('cyKept') + ')' : '');
    }).filter(Boolean);
    var days = state.prefs.days.map(function (on, d) { return on ? t('wd' + d) : ''; }).filter(Boolean), long = recentLong();
    el.innerHTML = '<h3>' + esc(t('cyTitle')) + '</h3>' + row(races.length > 1 ? 'cyRaces' : 'cyRace', races.join(' · ')) +
      row('briefKm', filled(p.weekKm) ? p.weekKm + (c.km !== '' && p.weekKm === c.km ? ', ' + t('cyRecent') : '') : '') +
      row('cyLong', long ? Calc.fmtMinutes(long) : '') +
      row('runs', state.prefs.runs + (days.length ? ' · ' + days.join(', ') : '')) +
      (state.saved.some(function (e) { return e.id === c.from; }) ? '<button type="button" class="link small" data-carry-back>' + esc(t('cyBack')) + '</button>' : '');
  }

  /* ---------- Step 2: recent races (only those filled, "+ 10 km" to add one) and the folded blocks ---------- */
  // Before the first plan: one race, 5 km by default, with a distance switch (racePick). Once the plan is
  // built, updated or opened: only the races filled in, the others "+ 10 km" below (raceShown: added since).
  var RACES = ['5k', '10k', 'half', 'marathon'], raceShown = {}, racePick = '5k', raceMore = false, raceAddOpen = false;
  function raceFilled(k) {
    var p = state.profile, a = k === 'cooper' ? [p.halfCooper, p.cooper] : [p['t' + k], p['d' + k]];
    return a.some(function (v) { return String(v === undefined || v === null ? '' : v).trim() !== ''; });
  }
  function racePickMode() { return !state.plan && !raceMore && RACES.filter(raceFilled).length <= 1; }
  function renderRaces() {
    var any = false, add = [], pick = racePickMode();
    if (pick) racePick = RACES.filter(raceFilled)[0] || racePick;
    RACES.concat('cooper').forEach(function (k) {
      if (raceFilled(k)) raceShown[k] = true;
      var show = pick && k !== 'cooper' ? k === racePick : !!raceShown[k];
      $('[data-race="' + k + '"]').hidden = !show;
      if (show) any = true;
      else if (k !== 'cooper') add.push(k);
    });
    $('#racePick').hidden = !pick;
    $('#racePick').innerHTML = RACES.map(function (k) {
      return '<button type="button" data-pick-race="' + k + '" class="' + (k === racePick ? 'on' : '') + '">' + esc(t('d' + k)) + '</button>';
    }).join('');
    // Pick mode: "Another race" only once the first one is filled
    var chips = pick && !raceFilled(racePick) ? [] : add;
    var h = chips.length ? '<div class="race-chips"><span class="muted small">' + esc(t(any ? 'raceAddMore' : 'raceAddFirst')) + '</span>' +
      chips.map(function (k) { return '<button type="button" class="race-chip" data-add-race="' + k + '">+ ' + esc(t('d' + k)) + '</button>'; }).join('') + '</div>' : '';
    if (!raceShown.cooper) h += '<button type="button" class="link small" data-add-race="cooper">' + esc(t('raceAddCooper')) + '</button>';
    // F43: once a race is in view, the other races and the Cooper test fold behind one link
    if (any && h && !raceAddOpen) h = '<button type="button" class="link small" data-race-more>' +
      esc(t(chips.length && !raceShown.cooper ? 'raceAddAll' : chips.length ? 'raceAddRace' : 'raceAddCooperOnly')) + '</button>';
    $('#raceAdd').innerHTML = h;
    $('#timeHint').hidden = !any;
  }
  function addRace(k) {
    if (k !== 'cooper' && racePickMode()) { raceMore = true; raceShown[racePick] = true; }
    raceShown[k] = true;
    renderRaces();
    var inp = $('[data-race="' + k + '"] input');
    if (inp) inp.focus();
  }
  /** Pick mode: the distance actually run. A time already typed moves with it. */
  function pickRace(k) {
    if (k === racePick) return;
    var p = state.profile, old = racePick;
    if (raceFilled(old)) {
      p['t' + k] = p['t' + old]; p['d' + k] = p['d' + old]; p['m' + k] = p['m' + old];
      p['t' + old] = ''; p['d' + old] = ''; p['m' + old] = '';
    }
    delete raceShown[old];
    racePick = k;
    fillInputs();
    changed();
    var inp = $('[data-race="' + k + '"] input');
    if (inp) inp.focus();
  }
  /** Plan built, updated or opened: only the races filled in stay shown. */
  function resetRaces() { raceShown = {}; raceMore = false; raceAddOpen = false; }
  function renderFolds() {
    var p = state.profile, n = ['weight', 'hrMax', 'hrLT1', 'hrLT2'].filter(function (k) { return String(p[k] || '').trim() !== ''; }).length;
    if ($('#hrFoldCount')) $('#hrFoldCount').textContent = n ? t('foldFilled', { n: n }) : t('optional');
    var m = maxWeekly();
    if ($('#maxFoldVal')) $('#maxFoldVal').textContent = m ? Calc.fmtMinutes(m) : t('optional');
  }

  /* ---------- Creating a plan on a phone: one step per screen ---------- */
  var wizStep = 1;
  var STEP_ERR = { errRaceDate: 1, errTarget: 1, errPrep: 1, errStartAfterRace: 1, errMinWeeks: 1, errMinWeeks5k: 1, errResult: 2, errUnrealistic: 2, errLevelData: 2, errDays: 3 };
  var narrow = window.matchMedia ? window.matchMedia('(max-width: 960px)') : { matches: false };
  function wizardOn() { return !state.plan && narrow.matches; }
  function renderWizard() {
    var on = wizardOn(), f = $('#setupForm');
    f.classList.toggle('wizard', on);
    f.setAttribute('data-at', on ? wizStep : '');
    $('.app').classList.toggle('wiz-later', on && wizStep > 1); // steps 2–3: no empty result panel below
    $all('.step-block').forEach(function (b) { b.classList.toggle('cur', +b.getAttribute('data-step') === wizStep); });
    $('#wizNav').hidden = !on;
    $('#wizProgress').hidden = !on;
    if (!on) return;
    $('#wizBack').hidden = wizStep === 1;
    $('#wizNext').hidden = wizStep === 3;
    $('#wizProgress').innerHTML = '<div class="wiz-bars">' + [1, 2, 3].map(function (i) { return '<span class="' + (i <= wizStep ? 'on' : '') + '"></span>'; }).join('') +
      '</div><span class="muted small">' + esc(t('stepOf', { i: wizStep, n: 3 })) + '</span>';
  }
  function wizGo(step) {
    wizStep = Math.max(1, Math.min(3, step));
    if (wizardOn() && wizStep > 1) countUse('etape-' + wizStep);
    renderWizard();
    window.scrollTo(0, 0);
  }
  /** "Next": the step's own errors only (the others come later). */
  function wizNext() {
    state.errors = validate().filter(function (e) { return STEP_ERR[e[0]] === wizStep; });
    renderErrors();
    if (state.errors.length) { $('#errors').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    wizGo(wizStep + 1);
  }
  /* ---------- F34: the chance card ---------- */
  /** Races already finished on the race distance (0 / 1 = 1–2 / 3 = 3 or more): the runner's answer, else 1–2 when
   *  a time on that distance is entered, else 0 (the careful default). */
  function priorRaces() {
    var k = state.race.distance, v = String(state.profile['n' + k]);
    if (v === '0' || v === '1' || v === '3') return +v;
    return filled(state.profile['t' + k]) ? 1 : 0;
  }
  var preview = { key: '', plan: null };
  /** The plan the card describes: the plan followed, else the plan the form would build (built in the background,
   *  on the reference days while too few days are picked; null when it can't be built). */
  function cardPlan() {
    if (following()) return state.plan;
    try {
      var inp = planInput();
      if (inp.avail.filter(Boolean).length < inp.runs) inp.avail = [true, true, true, true, true, true, true];
      var key = JSON.stringify(inp);
      if (key !== preview.key) { var p = Plan.build(inp); preview = { key: key, plan: p && !p.error ? p : null }; }
      return preview.plan;
    } catch (e) { return null; }
  }
  /** Weekly km of a plan: full weeks before race week (min, max), mean of W-10…W-3 (marathon bias), longest long run. */
  function planKmInfo(plan) {
    if (!plan || !plan.weeks) return null;
    var full = plan.weeks.filter(function (w) { return w.phase !== 'race' && w.firstDay === w.start && w.km > 0; });
    if (!full.length) return null;
    var kms = full.map(function (w) { return w.km; }), mid = full.filter(function (w) { return w.k >= 3 && w.k <= 10; });
    if (!mid.length) mid = full;
    var longKm = 0;
    plan.weeks.forEach(function (w) { w.sessions.forEach(function (s) { if (s.type === 'L' && s.km > longKm) longKm = s.km; }); });
    return { min: Math.min.apply(null, kms), max: Math.max.apply(null, kms), longKm: longKm,
      mean: mid.reduce(function (a, w) { return a + w.km; }, 0) / mid.length };
  }
  /** The tier the card shows: computed (or picked), or the level of a plan made before F33; null while inputs are missing. */
  function cardTier() { return tierInfo() ? effTier() : state.plan && levelMissing().length ? effTier() : null; }
  /** Endurance index: the latest 3′ + 12′ test done during the plan, else the form's. */
  function cardIndex() {
    var last = state.journal.etests.filter(function (x) { return x.date <= todayIso(); })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
    return last ? last.index : endur().index;
  }
  /** F35: what the expected gain rests on, e.g. "(room: 60 % age-graded, 1–2 years of running, 3 → 4 runs a week)". */
  function roomText(room) {
    var bits = [room.src === 'ag' ? t('roomAg', { ag: Math.round(room.ag) }) : t('roomVdot', { v: num(room.vdot, 1) }),
      t('roomY' + Math.round(+state.profile.years))];
    if (state.profile.structured === 'no') bits.push(t('roomNew'));
    if (room.runsNow !== state.prefs.runs) bits.push(t('roomRuns', { a: room.runsNow, b: state.prefs.runs }));
    return t('roomWrap', { list: bits.join(', ') });
  }
  var probMoreOpen = false; // "See the details" in the form card stays as the runner left it
  /** F10 / F34 success chance, in parts: shown in the form (#probCard) and in the summary when following the plan.
   *  { color, main (chance + label), body (goal vs potential, tier and km, endurance index, alerts),
   *    more (today, safe and dream targets, range, gain, spread, assumptions), foot, msg (when it can't be computed) } */
  function probView() {
    var info = prepInfo(), ts = targetSec(), b = best();
    if (!state.race.date || !ts || !info || info.error || !b) return { color: '', msg: '<p class="muted">' + esc(t('probFill')) + '</p>' };
    var bad = unrealistic();
    if (bad) return { color: 'orange', msg: '<p>' + esc(t('errUnrealistic', { t: Calc.fmtTime(ts), p: Calc.fmtTime(bad) })) + '</p>' };
    // F23: after a re-test, start from it; only the rest of the expected gain is still to come.
    var rt = lastRetest(), done = 0;
    if (rt && rt.date >= info.startDate && rt.date < state.race.date) done = Plan.daysBetween(Plan.toDate(info.startDate), Plan.toDate(rt.date)) / 7;
    else rt = null;
    // The chance starts from the races (the closest one, or the line through two or more with the runner's own
    // slope, their months widening the spread: Calc.chanceRef); the paces from the best VDOT. A re-test replaces them.
    var p = state.profile, rk = state.race.distance, cr = rt ? null : Calc.chanceRef(b.all, rk, todayIso());
    var vd = rt ? rt.vdot : cr.vdot, refDist = rt ? b.near.dist : cr.refDist;
    if (rt) { var tr = Calc.testResult(rt.key, rt.value, rt.dplus); refDist = tr ? tr.dist : refDist; }
    var km = planKmInfo(cardPlan()), races = priorRaces();
    var planKm = km ? km.mean : filled(p.weekKm) && kmNum(p.weekKm) >= 0 ? kmNum(p.weekKm) : null;
    var room = roomInfo();
    var r = Calc.success({ raceKey: rk, targetSec: ts, dplus: state.race.dplus, vdot: vd, weeks: info.weeks, weeksDone: done,
      runs: state.prefs.runs, room: room, level: Calc.tierLevel(effTier()), refDist: refDist, races: races,
      ag: Calc.ageGrade(vd, p.age, p.sex), planKm: planKm, longKm: km ? km.longKm : 0,
      projSd: cr ? cr.parts.proj : undefined, refSd: cr ? cr.parts.ref : 0, mixSd: cr ? cr.parts.mix : 0 });
    var F = Calc.fmtTime, left = Math.max(0, Math.round(info.weeks - done));
    var of = r.pct <= Calc.CHANCE.min ? 'probChanceLow' : r.pct >= Calc.CHANCE.max ? 'probChanceHigh' : 'probChance';
    var goal = '<p class="prob-line">' + esc(t('probGoal')) + ' <b>' + F(ts) + '</b> · ' + esc(t('probAfter', { n: left })) + ' <b>' + F(r.projected) + '</b></p>';
    // F40: tier, km a week and endurance index (the follow card's details only: the summary card has a line for each)
    var ctx = '', alerts = '', tier = cardTier();
    if (tier) ctx += '<p class="prob-line">' + esc(t('tierLine', { n: tier, name: t('tierName' + tier) })) +
      (km ? ' · ' + esc(t('probKm', { a: Math.round(km.min), b: Math.round(km.max) })) : '') + '</p>';
    var e = cardIndex();
    if (e !== null && e !== undefined) ctx += '<p class="prob-line">' + esc(t('eLine', { i: e, p: t('eProf_' + Calc.eProfile(e)) })) + '</p>';
    else if (Plan.isShort(rk)) ctx += '<p class="prob-line muted">' + esc(t('probNoIndex')) + '</p>';
    // Alerts: a goal beyond the estimated margin; a marathon on little weekly volume (Rasmussen 2013)
    if (r.pct <= 10) alerts += '<div class="box warn small prob-alert">' + esc(t('probLowAlert', { m: F(r.projected) })) +
      (following() ? '' : ' <button type="button" class="link" data-action="aim" data-sec="' + Math.round(r.projected) + '">' + esc(t('probAim', { m: F(r.projected) })) + '</button>') + '</div>';
    if (rk === 'marathon' && filled(p.weekKm) && kmNum(p.weekKm) < 30) alerts += '<div class="box warn small prob-alert">' + esc(t('probMarLow')) + '</div>';
    // Races that disagree (own slope over 6 % from the typical one); races all over 6 months old
    if (cr && cr.alert) alerts += '<div class="box warn small prob-alert">' + esc(t('probClash', { g: num(Math.round(Math.abs(cr.gap) * 100)) })) + '</div>';
    if (cr && cr.old) alerts += '<div class="box warn small prob-alert">' + esc(t('probOld')) + '</div>';
    var body = goal + ctx + alerts;
    var bias = '';
    if (r.bias && rk === 'marathon') bias = t(races > 0 ? 'probBiasMar' : 'probBiasMarFirst', { b: num(r.bias * 100), kmp: planKm ? t('probBiasKm', { km: Math.round(planKm) }) : '' });
    else if (r.bias) bias = t('probBiasHalf', { b: num(r.bias * 100) });
    var todayLbl = rt ? t('probRetest', { d: fmtShort(rt.date) }) : cr.n >= 2 ? t('probTodayFromN', { n: cr.n }) :
      b.near !== b.used ? t('probTodayFrom', { r: t('r' + b.near.key) }) : t('probToday');
    // How the races were read: own slope share; their age
    var multi = '';
    if (cr && cr.n >= 2) multi += t('probMulti', { list: cr.used.map(function (x) { return t('r' + x.key); }).join(', '), l: Math.round(cr.lambda * 100) });
    if (cr && cr.parts.ref > 0) multi += (multi ? ' · ' : '') + t('probAge', { s: num(cr.parts.ref, 1) });
    var more = '<p class="prob-line">' + esc(todayLbl) + ' <b>' + F(r.today) + '</b></p>' +
      '<p class="prob-line">' + esc(t('probSafe')) + ' <b>' + F(r.safe) + '</b> · ' + esc(t('probDream')) + ' <b>' + F(r.dream) + '</b></p>' +
      '<p class="prob-line">' + esc(t('probRange', { a: F(r.range[0]), b: F(r.range[1]) })) + '</p>' +
      '<p class="note">' + esc(t('probGain', { g: num(r.gain, 1) })) + (room ? ' ' + esc(roomText(room)) : '') + ' · ' +
      esc(t(r.k > 1 ? 'probSpreadSlow' : 'probSpread', { s: num(r.sd * 100, 1), l: num(r.sdSlow * 100, 1) })) +
      (bias ? ' · ' + esc(bias) : '') + '</p>' +
      (multi ? '<p class="note">' + esc(multi) + '</p>' : '') +
      '<p class="note">' + esc(t('probHyp')) + '</p>';
    return {
      color: r.tier <= 1 ? 'green' : r.tier <= 3 ? 'orange' : 'red',
      main: '<div class="prob-pct">' + esc(t('probPct', { p: r.pct })) + ' <small>' + esc(t(of)) + '</small></div>' +
        '<div class="prob-label">' + esc(t('tier' + r.tier)) + '</div>',
      body: body, more: more, foot: '<p class="note prob-foot">' + esc(t('probNote')) + '</p>',
      pct: r.pct, of: of, lite: goal + alerts
    };
  }
  function renderProb() {
    var v = probView(), el = $('#probCard');
    el.className = 'card prob' + (v.color ? ' t-' + v.color : '');
    el.innerHTML = '<h3>' + esc(t('probTitle')) + '</h3>' + (v.msg || '<div class="prob-main">' + v.main + '</div>' + v.lite +
      '<details class="prob-more"' + (probMoreOpen ? ' open' : '') + '><summary>' + esc(t('probMore')) + '</summary>' + v.more + '</details>' + v.foot);
    renderBrief(v);
    renderFollow();
    slidePct(v.main ? v.pct : null);
  }
  /** F50: no motion when the device asks for less of it. */
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /** F50: counts from a to b in ms, calling show(n); always ends on b, even in a hidden tab (no animation frames there). */
  function countTo(a, b, ms, show) {
    var t0 = null, over = false;
    function step(now) {
      if (over) return;
      if (t0 === null) t0 = now;
      var p = Math.min(1, (now - t0) / ms);
      show(Math.round(a + (b - a) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step); else over = true;
    }
    requestAnimationFrame(step);
    setTimeout(function () { if (!over) { over = true; show(b); } }, ms + 200);
  }
  var lastPct = null;
  /** F50: the chances slide to their new value (the final one is already on screen: this only replays the way to it). */
  function slidePct(pct) {
    var from = lastPct;
    lastPct = pct;
    if (from === null || pct === null || from === pct || calm()) return;
    $all('.b-pct').forEach(function (el) { countTo(from, pct, 300, function (n) { el.textContent = t('probPct', { p: n }); }); });
  }

  /* ---------- F40: "Your plan at a glance", right above "Build my plan" ---------- */
  /** One line each: tier (change), chances (details), week pattern (see / other rotation), week 1 against my current
   *  volume. The week-1 warning shows here, before building. The details are the blocks the form had (same code). */
  function renderBrief(v) {
    if (!$('#briefCard')) return;
    var todo = '<span class="muted">' + esc(t('briefNoProb')) + '</span>';
    var ti = tierInfo();
    $('#briefTierVal').innerHTML = ti ? esc(t('tierLine', { n: ti.eff, name: t('tierName' + ti.eff) })) : todo;
    $('#briefProbVal').innerHTML = v && v.main
      ? '<b class="b-pct t-' + v.color + '">' + esc(t('probPct', { p: v.pct })) + '</b> ' + esc(t(v.of))
      : v && v.color === 'orange' ? '<span class="warn-ink">' + esc(t('briefCheck')) + '</span>' : todo;
    $('#briefWeekVal').innerHTML = briefWeekHtml();
    var p = cardPlan(), km = planKmInfo(p);
    $('#briefKmVal').innerHTML = km ? esc(t('briefKmVal', { a: Math.round(km.min), b: Math.round(km.max) })) : todo;
    var e = cardIndex();
    $('#briefEVal').innerHTML = e !== null && e !== undefined ? esc(e + ' · ' + t('eProf_' + Calc.eProfile(e))) : '<span class="muted">' + esc(t('briefENone')) + '</span>';
    var warn = p && p.warnings.filter(function (w) { return w.code === 'aboveCurrent'; })[0];
    $('#briefWarn').innerHTML = warn ? '<div class="box warn small">' + esc(t(warn.runs > 2 ? 'w_aboveCurrent' : 'w_aboveCurrent2', { run: Calc.fmtMinutes(warn.run), cur: Calc.fmtMinutes(warn.cur) })) + '</div>' : '';
    $('#briefFill').hidden = !!p;
    $('#briefFill').textContent = t('briefFill');
  }
  /** The week pattern on one line: "Tue Tempo · Wed Easy · …". */
  function briefWeekHtml() {
    var p = state.prefs;
    if (!p.days.some(Boolean)) return '<span class="muted">' + esc(t('briefNoProb')) + '</span>';
    var v = Plan.weekPreview({ runs: p.runs, option: p.option, avail: p.days, rotation: +p.rotation || 0, ppg: p.ppg,
      ppgDouble: p.ppgMode === 'double', dplus: state.race.dplus, raceKey: state.race.distance, tier: effTier() });
    if (v.error) return '<span class="warn-ink">' + esc(t('errDays', { n: v.need || p.runs })) + '</span>';
    var out = [];
    for (var d = 0; d < 7; d++) {
      var x = v.map[d];
      if (!x && !v.ppg[d]) continue;
      out.push('<span class="b-day"><b>' + esc(t('wd' + d)) + '</b> ' + esc(x ? t('s_' + x[0]) + (v.ppg[d] ? ' + ' + t('s_PPG') : '') : t('s_PPG')) + '</span>');
    }
    return out.join('<span class="b-sep"> · </span>');
  }
  /** F39: the line of each "Refine" block: what is filled in (step 3: the values, always set). */
  function renderRefine() {
    var p = state.profile, pr = state.prefs;
    function n(list) { return list.filter(Boolean).length; }
    var c2 = n([['0', '1', '3'].indexOf(String(p['n' + state.race.distance])) >= 0, filled(p.age), filled(p.runsNow), filled(p.structured), filled(p.vo2), filled(p.e3) || filled(p.e12),
      filled(p.weight), filled(p.hrMax), filled(p.hrLT1), filled(p.hrLT2)]);
    var bits3 = [t('s_PPG') + ' ' + pr.ppg];
    if ($('#optionField').style.display !== 'none') bits3.push(t('option') + ' ' + pr.option);
    if (doublesAllowed() && +pr.doubles) bits3.push(t('doubles') + ' ' + pr.doubles);
    if (maxWeekly()) bits3.push('max ' + Calc.fmtMinutes(maxWeekly()));
    var vals = { 2: c2 ? t('refineCount', { n: c2 }) : t('optional'), 3: bits3.join(' · ') };
    $all('[data-refine]').forEach(function (d) { d.querySelector('[data-refine-val]').textContent = vals[d.getAttribute('data-refine')]; });
  }

  /* ---------- UX: create the plan (form) / follow the plan (summary + plan) ---------- */
  var editing = !state.plan; // the form is open: no plan yet, or "Edit my plan"
  var editSnap = null;        // inputs before "Edit my plan", given back by "Cancel"
  function following() { return !!state.plan && !editing; }
  var phone = window.matchMedia ? window.matchMedia('(max-width: 640px)') : { matches: false };
  /** Summary shown instead of the form while following the plan: goal, chances (details on tap), "Edit my plan".
   *  F51: on a phone, two lines and the path of the plan; the rest unfolds. */
  function renderFollow() {
    var el = $('#followCard');
    if (!following()) { el.hidden = true; el.innerHTML = ''; return; }
    var r = state.race, ts = targetSec(), v = probView(), info = prepInfo();
    var bits = [t('d' + r.distance)];
    if (r.date) bits.push(fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));
    if (ts) bits.push(t('followTarget', { t: Calc.fmtTime(ts) }));
    el.hidden = false;
    // Plans save themselves: say so, and keep "My plans" one tap away.
    var name = r.name || t('d' + r.distance);
    var pill = isSaved() ? ' <span class="pill pill-saved" title="' + esc(t('savedAutoTip')) + '">✓ ' + esc(t('savedAuto')) + '</span>' : '';
    var act = '<div class="fw-act"><button type="button" class="btn-outline small" data-action="edit">' + esc(t('editPlan')) + '</button>' +
      '<button type="button" class="btn-clear small" data-action="plans">' + esc(t('myPlans')) + ' (' + state.saved.length + ')</button></div>';
    if (phone.matches) {
      var open = !!uiOpen.fw, sub = [];
      if (r.date) sub.push(fmtDate(r.date, { day: 'numeric', month: 'short' }));
      if (v.main && !state.journal.result) sub.push(t('probPct', { p: v.pct }) + ' ' + t(v.of));
      el.innerHTML = '<button type="button" class="fw-sum" data-fw-toggle aria-expanded="' + open + '" aria-controls="fwBody"><span class="fw-goal"><strong>' +
        esc(name + (ts ? ' · ' + Calc.fmtTime(ts) : '')) + '</strong><span class="muted">' + esc(sub.join(' · ')) + '</span></span></button>' + pathHtml(state.plan) +
        '<div id="fwBody"' + (open ? '' : ' hidden') + '><p class="muted fw-full">' + esc(bits.join(' · ')) + pill + '</p>' + followBriefHtml(v) + act + '</div>';
      return;
    }
    el.innerHTML = '<div class="fw-main"><div class="fw-goal"><strong>' + esc(name) + pill + '</strong>' +
      '<span class="muted">' + esc(bits.join(' · ')) + '</span></div>' + act + '</div>' + pathHtml(state.plan) + followBriefHtml(v);
  }
  /** F51: one bar per week (its planned load): green once over, framed for the current week, grey to come. */
  function pathHtml(plan) {
    var ws = plan.weeks, n = ws.length, today = todayIso(), live = liveWeek(plan), days = Plan.daysBetween(Plan.toDate(today), Plan.toDate(plan.raceDate));
    var max = Math.max.apply(null, ws.map(function (w) { return w.load || 0; })) || 1;
    var over = live >= 0 && Track.weekOver(ws[live], state.feedback, today), ended = days < 0 || (live === n - 1 && over);
    var gone = ended ? n : live < 0 ? 0 : live + (over ? 1 : 0);
    var left = ended ? t('fpEnd') : live < 0 ? t('fpStart', { d: dayText(ws[0].firstDay) }) :
      t(!over ? 'fpWeek' : Track.weekFull(ws[live], state.feedback) ? 'fpFull' : 'fpOver', { i: live + 1, n: n });
    var res = state.journal.result;
    var right = ended ? (res && res.sec ? t('plansResult', { t: Calc.fmtTime(res.sec) }) : '') : days > 1 ? t('fpDays', { n: days }) : t(days ? 'fpTomorrow' : 'fpToday');
    return '<div class="fw-path"><div class="fp-bars" role="img" aria-label="' + esc(t('fpAria', { a: gone, n: n })) + '">' + ws.map(function (w, i) {
      return '<i class="' + (i < gone ? 'done' : i === live ? 'now' : '') + '" style="height:' + Math.max(12, Math.round(w.load / max * 100)) + '%"></i>';
    }).join('') + '</div><div class="fp-txt muted"><span>' + esc(left) + '</span><span>' + esc(right) + '</span></div></div>';
  }
  /** After an answer, or on another day with the app left open: the path only (the rest of the summary does not depend on
   *  it); a week just over rises. */
  function refreshPath() {
    var p = $('#followCard .fw-path');
    if (!p) return;
    var was = p.querySelectorAll('.done').length;
    p.outerHTML = pathHtml(state.plan);
    var done = $all('#followCard .fw-path .done');
    if (done.length > was) done[done.length - 1].classList.add('pop');
  }
  /** F47: the plan in short, as "Your plan at a glance": chances (details), tier, km a week, endurance index, week pattern. */
  function followBriefHtml(v) {
    var row = function (k, val) { return '<div class="brief-row b-static"><span class="b-k">' + esc(t(k)) + '</span><span class="b-v">' + val + '</span></div>'; };
    var h = '<div class="fw-brief">';
    // F52: no chance left once the race is run
    if (v.main && !state.journal.result) h += '<details class="brief-row fw-chance"' + keepOpen('fw-chance', false) + '><summary><span class="b-k">' + esc(t('briefChance')) + '</span>' +
      '<span class="b-v"><b class="b-pct t-' + v.color + '">' + esc(t('probPct', { p: v.pct })) + '</b> ' + esc(t(v.of)) + '</span><span class="b-act">' + esc(t('briefDetails')) + '</span></summary>' +
      '<div class="b-body prob t-' + v.color + '"><div class="prob-main">' + v.main + '</div>' + v.lite + '<div class="prob-more-flat">' + v.more + '</div>' + v.foot + '</div></details>';
    var tier = cardTier(), km = planKmInfo(state.plan), e = cardIndex();
    if (tier) h += row('briefTier', esc(t('tierLine', { n: tier, name: t('tierName' + tier) })));
    if (km) h += row('briefKm', esc(t('briefKmVal', { a: Math.round(km.min), b: Math.round(km.max) })));
    h += row('briefE', e !== null && e !== undefined ? esc(e + ' · ' + t('eProf_' + Calc.eProfile(e))) : '<span class="muted">' + esc(t('briefENoneFw')) + '</span>');
    h += row('briefWeek', briefWeekHtml());
    return h + '</div>';
  }
  /** Form or summary, and the form's buttons: "Build my plan" first, then "Update my plan" + "Cancel". */
  function renderLayout() {
    var f = following();
    $('.app').classList.toggle('following', f);
    $('#setupForm').hidden = f;
    $('#buildBtn').textContent = t(state.plan ? 'updatePlan' : 'build');
    $('#cancelEdit').hidden = !(state.plan && editing);
    $('#saveAsNew').hidden = !(state.plan && editing);
    $('#clearBtn').hidden = !!state.plan; // with a plan: "New plan" in the ⋯ menu
    renderFollow();
    renderChanges();
    renderSaved();
    renderWizard();
    if (!f) renderRotPreview(); // its "from next Monday" note depends on the edit in progress
  }
  function startEdit() {
    editSnap = clone({ race: state.race, profile: state.profile, prefs: state.prefs });
    editing = true;
    uiOpen.fw = false; // F51: back to the short summary afterwards
    renderLayout();
    renderResult();
    $('.setup').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function cancelEdit() {
    if (editSnap) { state.race = editSnap.race; state.profile = editSnap.profile; state.prefs = editSnap.prefs; }
    editSnap = null;
    editing = false;
    asNew = false;
    state.errors = [];
    state.daysAsk = false;
    resetRaces();
    save();
    renderAll();
    window.scrollTo(0, 0);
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
    if (!info) { if (state.race.prepMode) errs.push(['errPrep']); } // default start: the missing race date is enough
    else if (info.error) errs.push(['errStartAfterRace']);
    else if (info.weeks < (Plan.MIN_WEEKS[state.race.distance] || 0)) errs.push(minWeeksErr(info.weeks));
    if (!best()) errs.push(['errResult']);
    var miss = levelMissing(); // F33: what the load tier needs
    if (miss.length) errs.push(['errLevelData', { list: miss.map(function (k) { return t('miss_' + k); }).join(', ') }]);
    var nd = state.prefs.days.filter(Boolean).length;
    if (nd < state.prefs.runs) errs.push(['errDays', { n: state.prefs.runs }]);
    return errs;
  }
  /** Preparation shorter than the minimum for the distance: the longest distance that fits, if any. */
  function minWeeksErr(n) {
    var d = state.race.distance, fit = ['marathon', 'half', '10k', '5k'].filter(function (k) { return Plan.MIN_WEEKS[k] <= n; })[0];
    var p = { dist: t('d' + d).toLowerCase(), min: Plan.MIN_WEEKS[d], n: n };
    if (!fit) return ['errMinWeeks5k', p];
    p.alt = t('d' + fit).toLowerCase();
    return ['errMinWeeks', p];
  }
  function build() {
    // F48: a new plan shows the building screen; an update shows what it changed (not "Save as a new plan")
    var isNew = !state.plan, isCopy = asNew;
    var before = editSnap && state.plan ? { race: editSnap.race, profile: editSnap.profile, prefs: editSnap.prefs, plan: state.plan } : null;
    state.errors = validate();
    if (!state.errors.length && ppgShortage() && state.prefs.ppgMode !== 'double') {
      renderErrors();
      askPPG();
      return;
    }
    if (!state.errors.length) {
      // The default start ("next Monday") is fixed into the plan, so a later rebuild keeps the same start.
      if (!state.race.prepMode) { state.race.startDate = defaultStart(); state.race.weeks = ''; state.race.prepMode = 'start'; }
      var rcBefore = state.journal.rotChanges.slice();
      if (editSnap) noteRotChange(editSnap.prefs); // another rotation on a started plan: from next Monday
      var plan = makePlan();
      if (plan.error) state.journal.rotChanges = rcBefore;
      if (plan.error === 'notEnoughDays') state.errors.push(['errDays', { n: plan.need }]);
      else if (plan.error) state.errors.push(['errStartAfterRace']);
      else {
        state.plan = plan;
        state.planKey = inputsKey();
        state.tab = 'plan';
        state.carry = null;
        if (editSnap && (editSnap.race.date !== state.race.date || editSnap.race.distance !== state.race.distance)) state.journal.result = null; // another race
        resetRaces();
        renderRaces();
      }
    }
    var wasEditing = editing, edited = !!editSnap;
    if (state.errors.length) editing = true; // show the form, where the errors are
    else {
      editing = false; editSnap = null;
      if (asNew) {
        // "Save as a new plan": the plan edited stays as it was in "My plans", this one gets its own entry
        asNew = false;
        state.currentId = null;
        autoStore(false);
      } else if (edited) autoStore(true); // "Edit my plan": the same entry of "My plans" follows the new inputs
      if (before && !isCopy) { before.at = state.plan.builtAt; changedFrom = before; }
    }
    save();
    renderErrors();
    renderLayout();
    renderResult();
    if (!state.errors.length && wasEditing) window.scrollTo(0, 0); // the plan, under the summary
    else if (state.errors.length && wizardOn()) {
      // Phone, step by step: back to the first step with an error
      var first = Math.min.apply(null, state.errors.map(function (e) { return STEP_ERR[e[0]] || 3; }));
      wizGo(first);
      $('#errors').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    else if (state.errors.length && !wasEditing) $('#errors').scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (state.errors.length) return;
    if (isNew) { showBuilding(); countUse('plan-construit'); }
    else if (before) countUse('plan-modifie');
  }

  /* ---------- F48: "Building your plan" (a new plan) and "What changed" (after "Update my plan") ---------- */
  var BUILD_BARS_MS = 1100, BUILD_COUNT_MS = 600, BUILD_MS = 2600;
  /** The plan is already built: its weeks rise one by one (their real load, the lighter ones in grey), then the chances
   *  count up, then the plan shows by itself (F50). "Skip", a click outside or Escape closes it. Never on an update, nor
   *  when the device asks for less motion. */
  function showBuilding() {
    if (calm()) return;
    var plan = state.plan, n = plan.weeks.length, km = planKmInfo(plan), tier = cardTier(), v = probView(), ts = targetSec();
    var max = Math.max.apply(null, plan.weeks.map(function (w) { return w.load || 0; })) || 1, light = false;
    function row(k, val) { return '<div class="bs-row"><span>' + esc(t(k)) + '</span><b>' + val + '</b></div>'; }
    var bars = plan.weeks.map(function (w, i) {
      var l = w.sessions.some(function (s) { return s.assim; });
      light = light || l;
      return '<i class="' + (l ? 'light' : '') + '" style="height:' + Math.max(6, Math.round(w.load / max * 100)) + '%;animation-delay:' + Math.round(i * BUILD_BARS_MS / n) + 'ms"></i>';
    }).join('');
    var m = showModal('<h3 id="modalTitle">' + esc(t('bsTitle')) + '</h3><p class="muted small bs-sub">' + esc(t('bsWeeks', { n: n })) + '</p>' +
      '<div class="bs-weeks" aria-hidden="true">' + bars + '</div><div class="bs-axis muted"><span>' + esc(t('bsFirst')) + '</span>' +
      (light ? '<span>' + esc(t('bsLight')) + '</span>' : '') + '<span>' + esc(t('bsRace')) + '</span></div>' +
      (tier ? row('briefTier', esc(t('tierLine', { n: tier, name: t('tierName' + tier) }))) : '') +
      (km ? row('briefKm', esc(t('briefKmVal', { a: Math.round(km.min), b: Math.round(km.max) }))) : '') +
      (v.main ? '<div class="bs-row bs-chance"><span>' + esc(t('bsGoal', { m: Calc.fmtTime(ts) })) + '</span><b><span class="bs-pct t-' + v.color + '">' + esc(t('probPct', { p: v.pct })) + '</span> ' + esc(t(v.of)) + '</b></div>' : '') +
      '<button type="button" class="link bs-skip" data-close>' + esc(t('bsSkip')) + '</button>');
    m.classList.add('building');
    m.querySelector('.bs-skip').focus();
    var pc = m.querySelector('.bs-pct');
    if (pc) {
      pc.textContent = '…';
      setTimeout(function () { countTo(0, v.pct, BUILD_COUNT_MS, function (x) { pc.textContent = t('probPct', { p: x }); }); }, BUILD_BARS_MS + 300);
    }
    setTimeout(function () { if (m.parentNode) closeModal(); }, BUILD_MS);
  }
  var changedFrom = null; // inputs and plan before the last update { race, profile, prefs, plan, at: build time of the new plan }
  /** What the runner looks at in a plan, for the state on screen. */
  function planFacts() {
    var r = state.race, ts = targetSec(), v = probView(), km = planKmInfo(state.plan), tier = cardTier(), info = prepInfo();
    return {
      goal: esc(t('d' + r.distance) + (ts ? ' · ' + Calc.fmtTime(ts) : '')),
      date: r.date ? esc(fmtDate(r.date)) : '',
      weeks: info && info.weeks ? esc(t('chWeeksVal', { n: info.weeks })) : '',
      runs: esc(t('chPerWeek', { n: state.prefs.runs })), ppg: esc(t('chPerWeek', { n: state.prefs.ppg })),
      tier: tier ? esc(t('tierLine', { n: tier, name: t('tierName' + tier) })) : '',
      lt2: P(state.plan.paces.lt2) + ' /km',
      km: km ? esc(t('briefKmVal', { a: Math.round(km.min), b: Math.round(km.max) })) : '',
      pct: v.main ? esc(t('probPct', { p: v.pct })) : '', week: briefWeekHtml()
    };
  }
  /** The same facts for the plan before the update: its inputs take the place of the current ones for the calculation only. */
  function factsBefore(b) {
    var keep = { race: state.race, profile: state.profile, prefs: state.prefs, plan: state.plan };
    try {
      ['race', 'profile', 'prefs', 'plan'].forEach(function (k) { state[k] = b[k]; });
      return planFacts();
    } finally { Object.keys(keep).forEach(function (k) { state[k] = keep[k]; }); }
  }
  /** Shown above the summary until closed, or until the plan is built again. Only what differs, plus the chances. */
  function renderChanges() {
    var el = $('#changesCard'), rows = '', diff = false;
    el.hidden = true; el.innerHTML = '';
    if (!changedFrom || !following() || changedFrom.at !== state.plan.builtAt) return;
    var a = factsBefore(changedFrom), b = planFacts();
    [['goal', 'chGoal'], ['date', 'chDate'], ['weeks', 'chWeeks'], ['runs', 'chRuns'], ['ppg', 's_PPG'], ['tier', 'briefTier'], ['lt2', 'mpLt2'],
      ['km', 'briefKm'], ['pct', 'briefChance'], ['week', 'briefWeek']].forEach(function (x) {
      var k = x[0], same = a[k] === b[k], val;
      if (!b[k] || (same && k !== 'pct')) return;
      if (!same) diff = true;
      val = same ? '<span class="muted">' + t('chSame', { v: b[k] }) + '</span>' : k === 'week' || !a[k] ? b[k] : a[k] + ' → <b>' + b[k] + '</b>';
      rows += '<div class="brief-row b-static"><span class="b-k">' + esc(t(x[1])) + '</span><span class="b-v">' + val + '</span></div>';
    });
    if (!diff) return;
    el.hidden = false;
    el.innerHTML = '<div class="ch-head"><h3>' + esc(t('chTitle')) + '</h3><button type="button" class="ch-x" data-ch-close aria-label="' + esc(t('close')) + '">×</button></div>' + rows;
  }

  /* ---------- F48: contact, privacy, legal notice, usage counts (addresses in js/config.js; empty = switched off) ---------- */
  function cfg(k) { var c = window.T2R_CONFIG || {}; return c[k]; }
  function cfgUrl(k) { var u = String(cfg(k) || '').trim(); return /^https:\/\/[^\s]+$/.test(u) ? u : ''; }
  var counted = {}; // each action counts once per visit
  /** Counts a visit ('/') or an action, by name only: no cookie, no answer, no time. Not on this computer (tests). */
  function countUse(name) {
    var u = cfgUrl('statsUrl');
    if (!u || state.noStats || counted[name]) return;
    var local = !/^https?:$/.test(location.protocol) || /^(localhost$|127\.|10\.|192\.168\.|\[::1\])/.test(location.hostname);
    if (local && cfg('statsLocal') !== true) return;
    counted[name] = true;
    try {
      fetch(u + '?p=' + encodeURIComponent(name) + (name === '/' ? '' : '&e=true') + '&rnd=' + Math.random().toString(36).slice(2, 8),
        { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(function () { /* offline or blocked: not counted */ });
    } catch (e) { /* old browser: not counted */ }
  }
  function renderLegalLinks() {
    $('#legalLinks').innerHTML = (cfgUrl('contactUrl') ? ['contact'] : []).concat(['privacy', 'legal']).map(function (k) {
      return '<button type="button" class="link" data-info="' + k + '">' + esc(t(k)) + '</button>';
    }).join('');
  }
  function openInfo(k) { if (k === 'contact') contactModal(); else infoModal(k); }
  function infoModal(k) {
    var ct = !!cfgUrl('contactUrl'), st = !!cfgUrl('statsUrl'), h = '';
    function sec(title, body) { return '<h4>' + esc(t(title)) + '</h4>' + body; }
    function par(key, vars) { return '<p>' + esc(t(key, vars)) + '</p>'; }
    if (k === 'privacy') {
      h = sec('pvWho', '<p>' + esc(t('pvWhoTxt', { n: cfg('publisher') || '—' })) + (ct ? ' ' + esc(t('pvWhoContact')) + ' <button type="button" class="link" data-info="contact">' + esc(t('pvWhoLink')) + '</button>' : '') + '</p>') +
        sec('pvStay', par('pvStayTxt')) +
        sec('pvOut', '<ul>' + ['pvHost', 'pvWx', 'pvApps'].concat(ct ? ['pvContact'] : [], st ? ['pvStats'] : []).map(function (x) {
          return '<li>' + esc(t(x)) + '</li>';
        }).join('') + '</ul>' + (st ? '<label class="info-stats"><input type="checkbox" data-stats-on' + (state.noStats ? '' : ' checked') + '> ' + esc(t('pvStatsOn')) + '</label>' : '')) +
        (ct || st ? sec('pvRights', '<p>' + esc(t('pvRightsTxt') + (ct ? ' ' + t('pvRightsHow') : '') + ' ' + t('pvCnil')) + '</p>') : '') +
        '<p class="muted small">' + esc(t('pvDate')) + '</p>';
    } else h = sec('lgPub', par('lgPubTxt')) + sec('lgHost', par('lgHostTxt')) + sec('lgUse', par('lgUseTxt')) + sec('lgCredits', par('lgCreditsTxt'));
    var m = showModal('<div class="modal-head"><h3 id="modalTitle">' + esc(t(k)) + '</h3><button type="button" class="link" data-close>' + esc(t('close')) + '</button></div>' +
      '<div class="info">' + h + '</div>', function (e) {
      var b = e.target.closest('[data-info]');
      if (b) openInfo(b.getAttribute('data-info'));
    });
    m.querySelector('.modal').classList.add('wide');
    m.addEventListener('change', function (e) {
      if (!e.target.hasAttribute('data-stats-on')) return;
      state.noStats = !e.target.checked;
      save();
    });
    m.querySelector('[data-close]').focus();
  }
  var ctDraft = { kind: 'bug', message: '', email: '' }; // kept for the visit if the window is closed before sending
  function contactModal() {
    var kinds = [['bug', 'ctBug'], ['idea', 'ctIdea'], ['question', 'ctQuestion']];
    var m = showModal('<div class="modal-head"><h3 id="modalTitle">' + esc(t('contact')) + '</h3><button type="button" class="link" data-close>' + esc(t('close')) + '</button></div>' +
      '<form class="ct" novalidate><div class="seg" role="group" aria-label="' + esc(t('ctKind')) + '">' + kinds.map(function (x) {
        return '<button type="button" data-ct-kind="' + x[0] + '">' + esc(t(x[1])) + '</button>';
      }).join('') + '</div>' +
      '<label class="field"><span>' + esc(t('ctMsg')) + '</span><textarea name="message" maxlength="4000" aria-describedby="ctErr1"></textarea></label><p class="ct-err" id="ctErr1" role="alert"></p>' +
      '<label class="field"><span>' + esc(t('ctMail')) + '</span><input type="email" name="email" autocomplete="email" maxlength="200" placeholder="' + esc(t('ctMailPh')) + '" aria-describedby="ctErr2"></label><p class="ct-err" id="ctErr2" role="alert"></p>' +
      // Trap for robots: people never see this field
      '<div class="ct-trap" aria-hidden="true"><input type="text" name="_gotcha" tabindex="-1" autocomplete="off"></div>' +
      '<p class="ct-note">' + esc(t('ctNote')) + ' <button type="button" class="link" data-info="privacy">' + esc(t('ctMore')) + '</button></p>' +
      '<p class="ct-err" id="ctErr3" role="alert"></p><button type="submit" class="btn-primary wide">' + esc(t('ctSend')) + '</button></form>', function (e) {
      var kd = e.target.closest('[data-ct-kind]'), inf = e.target.closest('[data-info]');
      if (kd) { ctDraft.kind = kd.getAttribute('data-ct-kind'); kind(); }
      else if (inf) openInfo(inf.getAttribute('data-info'));
    });
    var f = m.querySelector('form'), msg = f.elements.message, mail = f.elements.email, send = f.querySelector('[type=submit]');
    function err(i, k) { m.querySelector('#ctErr' + i).textContent = k ? t(k) : ''; }
    function kind() {
      [].forEach.call(f.querySelectorAll('[data-ct-kind]'), function (b) {
        var on = b.getAttribute('data-ct-kind') === ctDraft.kind;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
      });
      msg.placeholder = t('ctPh_' + ctDraft.kind);
    }
    msg.value = ctDraft.message; mail.value = ctDraft.email;
    kind();
    f.addEventListener('input', function () { ctDraft.message = msg.value; ctDraft.email = mail.value; err(1); err(2); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = msg.value.trim(), addr = mail.value.trim();
      err(1, text ? '' : 'ctErrMsg'); err(2, addr && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr) ? 'ctErrMail' : ''); err(3);
      if (m.querySelector('#ctErr1').textContent) { msg.focus(); return; }
      if (m.querySelector('#ctErr2').textContent) { mail.focus(); return; }
      var data = { type: ctDraft.kind, message: text, version: APP_RELEASE, lang: LANG, browser: navigator.userAgent, _gotcha: f.elements._gotcha.value };
      if (addr) data.email = addr;
      send.disabled = true; send.textContent = t('ctSending');
      fetch(cfgUrl('contactUrl'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(function (r) {
        if (!r.ok) throw new Error(r.status === 429 ? 'many' : 'send');
        ctDraft = { kind: 'bug', message: '', email: '' };
        if (!m.parentNode) return;
        f.innerHTML = '<div class="box ok" role="status"><b>' + esc(t('ctDone')) + '</b>' + (addr ? ' ' + esc(t('ctDoneMail')) : '') + '</div>';
      }).catch(function (x) {
        send.disabled = false; send.textContent = t('ctSend');
        err(3, x && x.message === 'many' ? 'ctErrMany' : 'ctErrSend');
      });
    });
    if (!narrow.matches) msg.focus(); // on a phone the keyboard would hide the form
  }
  /* ---------- F19: another rotation on a plan already started applies from the next Monday ---------- */
  function rotFrom() { return Plan.weekAfter(todayIso()); }
  function sameWeekSetup(a, b) {
    return a.runs === b.runs && a.option === b.option && JSON.stringify(a.days) === JSON.stringify(b.days) && (+a.rotation || 0) === (+b.rotation || 0);
  }
  /** Only the rotation changed (same runs, option and days) on a plan that has started: true if it waits for next Monday. */
  function rotLater(old) {
    if (!state.plan || !old) return false;
    var p = state.prefs, F = rotFrom();
    return old.runs === p.runs && old.option === p.option && JSON.stringify(old.days) === JSON.stringify(p.days) &&
      (+old.rotation || 0) !== (+p.rotation || 0) && F > state.plan.startDate && F <= state.plan.raceDate;
  }
  /** Keeps the weeks up to this Sunday on the rotation they had (journal, like "one more run"). */
  function noteRotChange(old) {
    if (!rotLater(old)) return;
    var F = rotFrom(), list = state.journal.rotChanges;
    var ex = list.filter(function (x) { return x.from === F; })[0];
    // Changed twice the same week: the weeks before still keep the setup from before the first change
    var prev = ex ? ex.prev : { runs: old.runs, option: old.option, days: old.days.slice(), rotation: +old.rotation || 0 };
    state.journal.rotChanges = list.filter(function (x) { return x.from !== F; });
    if (!sameWeekSetup(prev, state.prefs)) state.journal.rotChanges.push({ from: F, prev: prev });
  }
  var asNew = false; // the build in progress comes from "Save as a new plan"
  /** A second plan for the same race is told apart by its name: "Semi de Paris (2)". */
  function copyName(race) {
    var base = (race.name || '').trim() || entryName({ race: race });
    var names = state.saved.map(function (e) { return entryName(e).toLowerCase(); });
    if (names.indexOf(base.toLowerCase()) < 0) return race.name;
    base = base.replace(/\s*\(\d+\)$/, '');
    for (var n = 2; names.indexOf((base + ' (' + n + ')').toLowerCase()) >= 0; n++) { /* next free number */ }
    return base + ' (' + n + ')';
  }
  /** Rebuild after a change made in the result panel (V3 actions): stay on the same tab. */
  function rebuild() {
    asNew = false;
    var keep = state.tab, y = $('#result').scrollTop;
    build();
    renderProb();
    if (state.plan && !state.errors.length) { state.tab = keep; save(); renderResult(); $('#result').scrollTop = y; }
  }
  function makePlan() {
    var plan = Plan.build(planInput());
    if (!plan.error) {
      plan.issues = Plan.check(plan, { maxWeekly: maxWeekly() });
      plan.builtAt = Date.now();
      applyMoves(plan); // V4: sessions moved to another day of their week stay moved
    }
    return plan;
  }
  /** The plan builder's input from the form and the journal. */
  function planInput() {
    var info = prepInfo();
    return {
      raceDate: state.race.date, startDate: info.startDate, raceKey: state.race.distance, targetSec: targetSec(),
      runs: state.prefs.runs, option: state.prefs.option, ppg: state.prefs.ppg, maxWeekly: maxWeekly(),
      avail: state.prefs.days, vdot: best().used.vdot, ppgDouble: state.prefs.ppgMode === 'double',
      doubles: doublesAllowed() ? Math.min(Plan.DOUBLES_MAX, +state.prefs.doubles || 0) : 0,
      rotation: +state.prefs.rotation || 0,
      tier: effTier(), longRun: recentLong(), // long runs: first one and progression (PRD › Long runs)
      weeklyMin: weekMin(), // F33: week-1 tempo minutes, warning when week 1 runs far above it
      dplus: state.race.dplus,
      // F20 "one more run" and rotation changes: the weeks before `from` keep the week setup they had
      levelUps: state.journal.levelUps.concat(state.journal.rotChanges).map(function (u) {
        return { from: u.from, prev: { runs: u.prev.runs, option: u.prev.option, avail: u.prev.days, rotation: u.prev.rotation } };
      }),
      retests: state.journal.retests.map(function (r) { return { date: r.date, vdot: r.vdot }; }),
      adjust: state.journal.adjust.map(function (a) { return { sid: a.sid, tip: a.tip, n: a.info && a.info.n }; }),
      // F31: endurance index (test first, else races) and new tests during the plan
      eIndex: endur().index, eSource: endur().source || '',
      etests: state.journal.etests.map(function (r) { return { date: r.date, index: r.index }; })
    };
  }
  /** F31: the runner's endurance index from the form (3′ + 12′ test first, else flat races). */
  function endur() { return Calc.endurance(state.profile); }
  // A plan saved with older calculation rules is rebuilt silently when its inputs
  // are unchanged, so paces always follow the current PRD rules.
  function refreshStalePlan() {
    if (!state.plan || state.plan.model === Plan.MODEL || state.planKey !== inputsKey()) return;
    try {
      // A plan made before the shortest-preparation rule keeps following the current rules: that rule only
      // stops new plans (and edits) from being too short.
      // A plan made before F33 keeps its level (Débutant 1, Intermédiaire 3, Avancé 5) until the runner fills in the tier inputs.
      var errs = validate().filter(function (e) { return e[0] !== 'errMinWeeks' && e[0] !== 'errMinWeeks5k' && e[0] !== 'errLevelData'; });
      if (errs.length || (ppgShortage() && state.prefs.ppgMode !== 'double')) return;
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
  /** Every plan is kept in "My plans" by itself (no Save button). The plan on screen keeps its own entry;
   *  a new plan — even for the same race — gets a new one, so several plans can be kept side by side.
   *  sameEntry: the open plan was just edited, so its entry follows it even if the goal changed. */
  function autoStore(sameEntry) {
    if (!state.plan || editing) return;
    var g = goalOf(state.race), e = currentEntry();
    if (e && !sameEntry && goalOf(e.race) !== g) e = null;
    if (!e) {
      state.race.name = copyName(state.race); // same name as another plan: "Semi de Paris (2)"
      e = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) };
      state.saved.unshift(e);
    }
    state.currentId = e.id;
    if (e.key === snapshotKey() && goalOf(e.race) === g) syncEntry(); // same plan: feedback, check-ins, moves, times
    else storeEntry(e);
  }
  function openPlan(id) {
    var e = state.saved.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    function go() {
      state.race = clone(e.race); state.profile = clone(e.profile); state.prefs = clone(e.prefs);
      state.plan = clone(e.plan); state.planKey = e.planKey; state.feedback = clone(e.feedback || {});
      state.journal = withJournal(clone(e.journal));
      state.currentId = e.id; state.errors = []; state.tab = 'plan'; state.calMonth = ''; state.carry = null; raceEdit = false;
      editing = false; editSnap = null; resetRaces();
      applyMoves(state.plan);
      refreshStalePlan();
      save();
      renderAll();
      window.scrollTo(0, 0);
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
      renderFollow();
      renderResult();
    }, true);
  }
  /** "My plans" in the form before a plan exists; with a plan, in the ⋯ menu (plansModal). */
  function renderSaved() {
    var el = $('#myPlans');
    if (!state.saved.length || state.plan) { el.innerHTML = ''; el.style.display = 'none'; return; }
    el.style.display = '';
    el.innerHTML = '<h3>' + esc(t('myPlans')) + '</h3>' + plansListHtml();
  }
  function plansModal() {
    showModal('<h3 id="modalTitle">' + esc(t('myPlans')) + '</h3>' + (state.saved.length ? plansListHtml() : '<p class="muted">' + esc(t('noPlans')) + '</p>') +
      '<p class="muted small">' + esc(t('plansHint')) + '</p>' +
      '<div class="modal-actions"><button type="button" class="btn-primary" data-new-plan>' + esc(t('plansNew')) + '</button>' +
      '<button type="button" class="link" data-close>' + esc(t('close')) + '</button></div>', function (e) {
      var o = e.target.closest('[data-open-plan]'), d = e.target.closest('[data-del-plan]');
      if (o) { closeModal(); openPlan(o.getAttribute('data-open-plan')); }
      else if (d) { closeModal(); deletePlan(d.getAttribute('data-del-plan')); }
      else if (e.target.closest('[data-new-plan]')) { closeModal(); newPlan(); }
    });
  }
  function plansListHtml() {
    return '<ul class="plans">' + state.saved.map(function (e) {
      var r = e.race, ts = ((parseFloat(r.th) || 0) * 60 + (parseFloat(r.tm) || 0)) * 60 + (parseFloat(r.ts) || 0);
      var cur = e.id === state.currentId;
      return '<li class="' + (cur ? 'cur' : '') + '"><div class="p-main"><b>' + esc(entryName(e)) + '</b>' + (cur ? ' <span class="pill">' + esc(t('currentPlan')) + '</span>' : '') +
        '<span class="muted">' + esc(t('d' + r.distance)) + (ts ? ' · ' + Calc.fmtTime(ts) : '') + (r.date ? ' · ' + esc(fmtDate(r.date)) : '') +
        (e.journal && e.journal.result && e.journal.result.sec ? ' · <b>' + esc(t('plansResult', { t: Calc.fmtTime(e.journal.result.sec) })) + '</b>' : '') +
        (e.prefs && e.prefs.runs ? ' · ' + esc(t('plansRuns', { n: e.prefs.runs })) : '') +
        ' · ' + esc(t('savedOn', { d: fmtDate(Plan.iso(new Date(e.savedAt))) })) + '</span></div>' +
        // The plan on screen is saved by itself: it can't be deleted here (leave it with "New plan" first)
        '<div class="p-act">' + (cur && state.plan ? '' : '<button type="button" class="link" data-open-plan="' + esc(e.id) + '">' + esc(t('openPlan')) + '</button>' +
        '<button type="button" class="link danger" data-del-plan="' + esc(e.id) + '">' + esc(t('deletePlan')) + '</button>') + '</div></li>';
    }).join('') + '</ul>';
  }

  /* ---------- F18: clear values ---------- */
  function clearAll() {
    confirmBox(t('confirmClearTitle'), t('confirmClearText'), t('clearOk'), function () {
      autoStore(false); // the plan on screen stays in "My plans"
      var fresh = clone(DEFAULT);
      fresh.lang = state.lang; fresh.saved = state.saved; fresh.next = state.next; fresh.noStats = state.noStats;
      Object.keys(state).forEach(function (k) { delete state[k]; });
      merge(state, fresh);
      editing = true; editSnap = null; wizStep = 1; resetRaces(); racePick = '5k';
      save();
      renderAll();
      window.scrollTo(0, 0);
    }, true);
  }
  /** "New plan" (⋯ menu): the plan followed stays in "My plans"; same runner and training week, new goal. */
  function newPlan() {
    confirmBox(t('confirmNewTitle'), t('confirmNewText'), t('newOk'), function () { startPlan(); });
  }
  /** The form for another plan. o (F52): { profile, race, carry } from the plan just finished. */
  function startPlan(o) {
    o = o || {};
    autoStore(false);
    var fresh = clone(DEFAULT);
    fresh.lang = state.lang; fresh.saved = state.saved; fresh.next = state.next; fresh.noStats = state.noStats;
    fresh.profile = o.profile || clone(state.profile); fresh.prefs = clone(state.prefs); fresh.prefs.rotation = 0;
    merge(fresh.race, o.race || {});
    fresh.carry = o.carry || null;
    if (fresh.carry) fresh.carry.from = state.currentId;
    Object.keys(state).forEach(function (k) { delete state[k]; });
    merge(state, fresh);
    editing = true; editSnap = null; uiOpen = {}; wizStep = 1; raceEdit = false;
    if (o.carry) resetRaces();
    save();
    renderAll();
    window.scrollTo(0, 0);
  }
  /** F52: "Prepare my next plan", after the race: the time just run, the re-tests, the km a week and the longest run of
   *  the last normal weeks are filled in; the start waits for the easy weeks. Everything can be changed in the form. */
  function nextPlan() {
    var plan = state.plan, res = state.journal.result || {}, k = plan.raceKey, p = clone(state.profile), kept = '';
    var byDate = function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; };
    state.journal.retests.slice().sort(byDate).forEach(function (r) { if (RACES.indexOf(r.key) >= 0) Calc.addRace(p, r.key, r.value, r.dplus, r.date); });
    if (res.sec) {
      if (!Calc.addRace(p, k, Calc.fmtTime(res.sec), state.race.dplus, plan.raceDate)) kept = k;
      if (String(p['n' + k]) === '0') p['n' + k] = '1';
    }
    var et = state.journal.etests.slice().sort(byDate).pop();
    if (et) { p.e3 = String(et.e3); p.e12 = String(et.e12); }
    var vol = Track.recentVolume(plan, state.feedback);
    if (vol) { p.weekKm = String(vol.km); p.lrH = String(Math.floor(vol.longMin / 60)); p.lrM = String(vol.longMin % 60); }
    p.runsNow = String(state.prefs.runs);
    if (p.structured === 'no') p.structured = 'yes';
    var rest = res.sec ? Track.REST_WEEKS[k] : 0, start = addDaysIso(Plan.weekAfter(plan.raceDate), 7 * rest), race = { distance: k };
    if (rest && start >= defaultStart()) { race.prepMode = 'start'; race.startDate = start; } else rest = 0; // later: next Monday, as usual
    startPlan({ profile: p, race: race, carry: { start: start, rest: rest, km: vol ? p.weekKm : '', kept: kept } });
  }

  /* ---------- dialogs ---------- */
  function showModal(inner, onClick) {
    var again = !!$('#modal'); // refreshed while open: no entrance again
    closeModal();
    var m = document.createElement('div');
    m.className = 'modal-back' + (again ? '' : ' enter');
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
    // Three tabs: Next run (today: next run, check-in, advice), Plan (list of weeks or month view)
    // and Progress (paces & HR, load, check-ins, re-test).
    if (state.tab === 'cal') { state.tab = 'plan'; state.planView = 'month'; } // older saves
    if (state.tab === 'paces' || state.tab === 'track') state.tab = 'progress';
    var tabs = [['next', 'tabNext'], ['plan', 'tabPlan'], ['progress', 'tabProgress']];
    if (!tabs.some(function (x) { return x[0] === state.tab; })) state.tab = 'plan';
    var waiting = state.tab !== 'next' && nextWaiting(state.plan);
    var html = '<div class="tabs-row"><div class="tabs">' + tabs.map(function (x) {
      var dot = x[0] === 'next' && waiting ? '<span class="tab-dot" title="' + esc(t('tabNextDot')) + '"></span>' : '';
      return '<button type="button" data-tab="' + x[0] + '" class="' + (state.tab === x[0] ? 'on' : '') + '">' + esc(t(x[1])) + dot + '</button>';
    }).join('') + '</div>' + moreMenuHtml() + '</div><p class="muted small tool-note" id="toolNote"></p>';
    html += '<div id="outdated"></div>';
    if (state.tab === 'progress') html += progressHtml(state.plan);
    else if (state.tab === 'next') html += nextTabHtml(state.plan);
    else {
      var month = state.planView === 'month';
      html += '<div class="seg seg-small view-switch" role="group" aria-label="' + esc(t('viewLabel')) + '">' +
        '<button type="button" data-view="month" class="' + (month ? 'on' : '') + '">' + esc(t('viewMonth')) + '</button>' +
        '<button type="button" data-view="list" class="' + (month ? '' : 'on') + '">' + esc(t('viewList')) + '</button></div>' +
        planHeadHtml(state.plan) + (month ? calHtml(state.plan) : planHtml(state.plan));
    }
    el.innerHTML = html;
    open.forEach(function (id) { var d = el.querySelector('details[data-sid="' + id + '"]'); if (d) d.open = true; });
    el.scrollTop = scroll;
    renderOutdated();
    if (state.tab === 'progress') retestForm();
    refreshPath(); // F51
    fillOutfits(); // V4: outfit blocks need the forecast
  }

  var recapNow = false; // F51: "See the week's recap" tapped on an advice
  /** F51: the recap to show, with its check-in (F20) if one is due; null when there is none or it was closed. */
  function recapOf(plan) {
    var r = Track.recap(plan, state.feedback, todayIso());
    if (!r || state.journal.recap === r.week.end) return null;
    r.check = Track.checkIns(plan).filter(function (c) { return c.id === r.week.end && !(state.journal.checks[c.id] || {}).closed; })[0] || null;
    return r.say === 'none' && !r.check ? null : r;
  }
  function adviceApplied(a) { return state.journal.adjust.some(function (x) { return x.from === Track.sid(a.from); }); }
  /** F51: one card at most above the next run: the session to rate, else the load advice, else the week's recap.
   *  The reaction to a rating (F50) opens the card that follows it. */
  function topCardHtml(plan) {
    if (state.journal.result && !raceEdit) return raceResultHtml(plan); // F52: after the race, nothing else
    var race = raceAsk(plan);
    if (race) return raceAskHtml(race);
    if (raceOver(raceSess(plan))) return '';
    var s = askedSession(plan), said = !!s && fbSaid === Track.sid(s);
    if (s && !said) return askHtml(plan);
    var a = Track.advice(plan, state.feedback), rec = recapOf(plan), mine = !!a && said && Track.sid(a.from) === fbSaid;
    var adv = a && !(rec && (recapNow || (!mine && adviceApplied(a))));
    var more = adv && rec ? '<p><button type="button" class="link small" data-recap-now>' + esc(t('rcSee')) + '</button></p>' : '';
    if (!said) return adv ? adviceHtml(plan, false, more) : rec ? '<section class="box ask recap">' + recapHtml(plan, rec) + '</section>' : '';
    return '<section class="box ask" data-sid="' + esc(fbSaid) + '">' + reactHtml(s, false, more) +
      (adv ? (mine ? '' : adviceHtml(plan, false, more)) : rec ? '<div class="recap rc-under">' + recapHtml(plan, rec) + '</div>' : '') + '</section>';
  }
  /** The week in one look: its runs, its load, one sentence, the week to come, and every 3 weeks the check-in. */
  function recapHtml(plan, r) {
    var n = r.week.index, count = t(r.done > 1 ? 'rcRuns' : 'rcRun', { a: r.done, b: r.runs.length }), none = r.say === 'none';
    var h = '<h3 tabindex="-1">' + esc(!r.done ? t('rcOver', { n: n }) : t(r.done === r.runs.length ? 'rcFull' : 'rcPart', { n: n, s: count })) + '</h3>';
    if (!none) {
      h += '<div class="rc-days">' + r.runs.map(function (s) {
        var st = Track.isDone(state.feedback, s) ? 'done' : Track.isSkipped(state.feedback, s) ? 'skip' : 'open';
        return '<button type="button" class="rc-day ' + st + '" data-open="' + esc(Track.sid(s)) + '" aria-label="' + esc(t('rcAria', { d: dayText(s.date), s: sessName(s), r: t('rcSt_' + st) })) + '"><span>' +
          esc(t('wd' + Plan.weekday(Plan.toDate(s.date)))) + '</span></button>';
      }).join('') + '</div>';
      if (r.known) h += '<div class="rc-load"><div class="muted small"><span>' + esc(t('rcLoad')) + '</span><span>' + esc(t('rcLoadVal', { a: num(r.actual), p: num(r.planned) })) + '</span></div>' +
        '<div class="rc-bar" aria-hidden="true"><i style="width:' + Math.min(100, Math.round(r.actual / r.planned * 100)) + '%"></i></div></div>';
      h += '<p>' + esc(t('rc_' + (r.say === 'less' && r.skipped > 1 ? 'lessN' : r.say), { n: r.skipped })) + '</p>';
    }
    h += '<p class="rc-next"><b>' + esc(t(r.next.sessions.some(function (s) { return s.assim; }) ? 'rcNextLight' : 'rcNext', { n: r.next.index })) + '</b> ' + esc(weekInShort(r.next)) + '</p>';
    if (r.check) h += '<div class="rc-check" data-check="' + esc(r.check.id) + '"><p><b>' + esc(t('rcCheck')) + '</b></p>' + checkBody(plan, r.check, state.journal.checks[r.check.id] || {}, true) + '</div>';
    return h + '<button type="button" class="link small" data-recap-close>' + esc(t('rcClose')) + '</button>';
  }
  /** "41 km, 2 tempos, long run of 1 h 25": the distance and the sessions that matter (the easy runs when there are only those). */
  function weekInShort(w) {
    var c = { T: 0, X: 0, E: 0 }, out = fmtKm(w) ? [fmtKm(w)] : [], end = [];
    w.sessions.forEach(function (s) {
      if (s.type === 'T' || s.type === 'E') c[s.type]++;
      else if (s.type === 'X' || s.type === 'RP') c.X++;
      else if (s.type === 'SPR') end.push(t('n_SPR').toLowerCase());
      else if (s.type === 'L') end.push(t('rcLong', { d: Calc.fmtMinutes(Plan.totalMin(s)).replace(/ /g, '\u00a0') }));
      else if (s.type === 'RACE') end.push(t('rcRace'));
    });
    if (c.T || c.X || end.length) c.E = 0;
    ['T', 'X', 'E'].forEach(function (k) { if (c[k]) out.push(t('rc' + k + (c[k] > 1 ? 'n' : '1'), { n: c[k] })); });
    return out.concat(end).join(', ') + '.';
  }
  /** Closes the recap; an answered check-in goes with it, an unanswered one stays in "Progress". */
  function closeRecap() {
    var r = recapOf(state.plan);
    if (!r) return;
    state.journal.recap = r.week.end;
    recapNow = false;
    var c = r.check && state.journal.checks[r.check.id];
    if (c && Track.checkResult(c) !== 'open') c.closed = true;
    syncEntry();
    save();
    renderResult();
  }
  /** "Next run" tab: what to do now (one card at most, F51), then the next run. */
  function nextTabHtml(plan) {
    var res = state.journal.result, h = topCardHtml(plan) + (res ? '' : nextRunHtml(plan));
    if (!res && !raceAsk(plan) && !upcoming(plan).length) h += '<div class="box ok">' + esc(t(plan.raceDate < todayIso() ? 'nextAfterRace' : 'nextNone')) + '</div>';
    return h;
  }
  /** Something waits for the runner on "Next run" (a session to rate, a check-in to answer, advice not applied): dot on the tab. */
  function nextWaiting(plan) {
    if (raceOver(raceSess(plan))) return !!raceAsk(plan);
    if (!fbSaid && askedSession(plan)) return true;
    var r = recapOf(plan), a = Track.advice(plan, state.feedback);
    return !!(r && r.check) || !!(a && !adviceApplied(a));
  }
  /** "See in the plan": Plan tab, "Weeks" view, the session's week open and its row in view, highlighted a moment. */
  function showInPlan(id) {
    var s = Track.find(state.plan, id), w = s && weekOf(s);
    if (!s) return;
    state.tab = 'plan'; state.planView = 'list';
    if (w) uiOpen['w' + w.index + '|' + w.start] = true;
    save();
    renderResult();
    var d = $('#result .sess[data-sid="' + id + '"]');
    if (d) {
      d.scrollIntoView({ behavior: 'smooth', block: 'center' });
      d.classList.add('flash');
      setTimeout(function () { d.classList.remove('flash'); }, 1600);
    }
  }
  /** "⋯" menu: everything that isn't following the plan day to day (plans are saved by themselves). */
  function moreMenuHtml() {
    // F47: three groups (my plans, share, data); "Clear the values" last, in red, behind a confirmation
    var groups = [['menuPlans', [['plans', t('myPlans') + (state.saved.length ? ' (' + state.saved.length + ')' : '')], ['new', t('newPlan')]]],
      ['menuShare', [['ics', t('exportIcs')], ['print', t('print')], ['export', t('exportFile')]]],
      ['menuData', [['import', t('importFile')], ['clear', t('clearValues')]]]];
    if (cfgUrl('contactUrl')) groups.splice(2, 0, ['menuHelp', [['contact', t('contact')]]]); // F48
    return '<div class="more"><button type="button" class="more-btn" data-action="more" aria-haspopup="true" aria-expanded="false" aria-label="' + esc(t('more')) + '" title="' + esc(t('more')) + '">⋯</button>' +
      '<div class="more-menu" role="menu" hidden>' + groups.map(function (g, i) {
        return (i ? '<hr>' : '') + '<p class="more-h" role="presentation">' + esc(t(g[0])) + '</p>' + g[1].map(function (x) {
          return '<button type="button" role="menuitem"' + (x[0] === 'clear' ? ' class="danger"' : '') + ' data-action="' + x[0] + '">' + esc(x[1]) + '</button>';
        }).join('');
      }).join('') + '</div></div>';
  }
  function toggleMore(open) {
    var m = $('#result .more-menu'), b = $('#result .more-btn');
    if (!m) return;
    if (open === undefined) open = m.hidden;
    m.hidden = !open;
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { var first = m.querySelector('button'); if (first) first.focus(); }
  }

  /* ---------- session names (calendar, .ics, advice) ---------- */
  function sessName(s) {
    var n = t('n_' + s.type), half = s.pm ? ' (' + t('pm') + ')' : s.am ? ' (' + t('am') + ')' : '';
    switch (s.type) {
      case 'E': case 'L': return n + ' ' + Math.round(s.dur) + '′' + (s.walk ? ' + ' + t('walkPlus', { w: s.walk }) : '');
      case 'T': return n + half + ' ' + s.reps + ' × ' + fmtLen(s.repSec);
      case 'X': return n + ' ' + s.reps + ' × ' + fmtLen(s.repSec);
      case 'RP': return t('n_X') + ' ' + s.reps + ' × ' + fmtDist(s.repDist) + tailText(s); // race pace = the X-session close to the race
      case 'SPR': return n + ' 6 × 15″';
      case 'RACE': return n + ' ' + t('d' + state.plan.raceKey);
    }
    return n;
  }
  /** F31: " + 3 × 300 m" when a race-pace session ends with faster short reps. */
  function tailText(s) { return s.tail ? ' + ' + s.tail.reps + ' × ' + fmtDist(s.tail.dist) : ''; }
  /** Calendar colour: race-pace work is shown as the X-session it replaces. */
  function calType(s) { return s.type === 'RP' ? 'X' : s.type; }
  /** Compact label for narrow calendars (phones): "Tempo ☀ 3×10′", "Sess. X 12×1′", "SL 80′". */
  function sessShort(s) {
    var n = t('s_' + s.type), x = function (a, b) { return a + '×' + b; };
    switch (s.type) {
      case 'E': case 'L': return n + ' ' + Math.round(s.dur) + '′' + (s.walk ? ' + ' + s.walk + '′ ' + t('walkShort') : '');
      case 'T': return n + (s.pm ? ' ☾' : s.am ? ' ☀' : '') + ' ' + x(s.reps, fmtLen(s.repSec));
      case 'X': return n + ' ' + x(s.reps, fmtLen(s.repSec));
      case 'RP': return t('s_X') + ' ' + x(s.reps, fmtDist(s.repDist).replace(' ', '')) + (s.tail ? '+' + x(s.tail.reps, s.tail.dist) : '');
    }
    return n;
  }
  function longDay(ds) { return fmtDate(ds, { weekday: 'long', day: 'numeric', month: 'long' }); }

  /* ---------- F14: advice ---------- */
  /** short: right under the rating (F50), without the title nor the name of the session just rated. more: last line (F51). */
  function adviceHtml(plan, short, more) {
    var a = Track.advice(plan, state.feedback);
    if (!a) return '';
    var fromId = Track.sid(a.from);
    var done = state.journal.adjust.filter(function (x) { return x.from === fromId; })[0];
    if (done) {
      // F21: this advice is already applied to the plan.
      return '<div class="box ok advice"><strong>' + esc(t('adjTitle')) + '</strong><p>' + esc(adjText(done)) + '</p>' +
        (done.tip === 'T' ? '' : '<p class="muted small">' + esc(t('adjNext')) + '</p>') + '<button type="button" class="link" data-undo-adjust="' + esc(fromId) + '">' + esc(t('adjUndo')) + '</button>' + (more || '') + '</div>';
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
    return '<div class="box advice">' + (short ? '<p>' + esc(a.reason === 'much' ? t('re_muchAdv') : why) + '</p>' : '<strong>' + esc(t('advTitle')) + '</strong><p>' + esc(why) + '</p>') +
      '<p><b>→ ' + esc(tip) + '</b></p>' +
      (act ? '<div class="adv-act"><button type="button" class="btn-primary small" data-action="adjust">' + esc(t('adjApply')) + '</button>' +
        '<span class="muted small">' + esc(t('adjHint')) + '</span></div>' : '') + (more || '') + '</div>';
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
      e = all.slice(all.indexOf(a.from) + 1).filter(function (x) { return x.type === 'E' && !Track.isDone(state.feedback, x) && !Track.isSkipped(state.feedback, x); })[0];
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
  /** F51: asked in the week's recap; in "Progress", the one due can still be answered until it is closed. */
  function checkHtml(plan) {
    var c = Track.dueCheck(plan, todayIso()), a = c && state.journal.checks[c.id] || {};
    return !c || a.closed ? '' : '<div class="box check" data-check="' + esc(c.id) + '">' + checkBody(plan, c, a) + '</div>';
  }
  /** inRecap: under the recap's own title, and closed with it. */
  function checkBody(plan, c, a, inRecap) {
    var res = Track.checkResult(a), runs = state.prefs.runs;
    var h = (inRecap ? '' : '<strong>' + esc(t('chkTitle', { n: c.week })) + '</strong><p class="muted small">' + esc(t('chkIntro')) + '</p>') + '<ul class="chk-q">';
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
      (a.closed || inRecap ? '' : '<button type="button" class="link" data-chk-close>' + esc(t('ok')) + '</button>') +
      (state.journal.levelUps.some(function (u) { return u.from > lu.from; }) ? '' :
        ' <button type="button" class="link" data-undo-levelup="' + esc(c.id) + '">' + esc(t('chkUndo')) + '</button>');
    var from = res === 'up' && runs < 7 ? Track.levelUpFrom(plan, todayIso(), c) : null;
    if (res === 'up' && from) {
      h += '<p><b>' + esc(t('chkUp', { n: runs + 1, d: fmtDate(from) })) + '</b></p><p class="muted small">' + esc(t('chkUpHint')) + '</p>';
      if (!a.closed) h += '<div class="adv-act"><button type="button" class="btn-primary small" data-levelup="' + esc(from) + '">' + esc(t('chkUpBtn', { n: runs + 1 })) + '</button>' +
        (inRecap ? '' : '<button type="button" class="link" data-chk-close>' + esc(t('notNow')) + '</button>') + '</div>';
      return h;
    }
    h += '<p><b>' + esc(t(res === 'hold' ? 'chkHold' : runs >= 7 ? 'chkMax' : 'chkLate')) + '</b></p>';
    if (!a.closed && !inRecap) h += '<button type="button" class="link" data-chk-close>' + esc(t('ok')) + '</button>';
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

  /* ---------- F13: feedback; F50: one tap, the same buttons everywhere ---------- */
  var fbSaid = '';   // the session just answered: the reaction shows where it was rated (until another tab is opened)
  var askNow = '';   // question asked for by the runner: today's session before its planned end, or an answer to change
  var askLater = ''; // "Later": this session is not asked about again during the visit
  /** Ten buttons, 1 to 10; the current rating pressed. */
  function rpeHtml(cur) {
    var h = '';
    for (var i = 1; i <= 10; i++) {
      var on = String(cur) === String(i);
      h += '<button type="button" data-rpe="' + i + '" class="' + (on ? 'on' : '') + '" aria-pressed="' + on + '" aria-label="' + esc(t('askAria', { n: i })) + '">' + i + '</button>';
    }
    return '<div class="rpe-wrap"><div class="rpe">' + h + '</div></div>';
  }
  /* ---------- F52: after the race — its time, what it says, the next plan ---------- */
  var raceEdit = false; // "Change my time" tapped
  function raceSess(plan) { return Track.sessions(plan).filter(function (s) { return s.type === 'RACE'; })[0] || null; }
  function raceOver(s) { return !!s && (s.date < todayIso() || (s.date === todayIso() && sessOver(s))); }
  /** The race, when its time is to be asked: once over and for as long as there is no answer, or on demand; else null. */
  function raceAsk(plan) {
    var s = raceSess(plan), id = s && Track.sid(s);
    if (!s || raceEdit) return s;
    if (state.journal.result) return null;
    return askNow === id || (raceOver(s) && askLater !== id) ? s : null;
  }
  function raceName() { return state.race.name || t('d' + state.race.distance); }
  function raceFormHtml(inWindow) {
    var ts = state.plan.targetSec, res = state.journal.result, cur = res && res.sec;
    var hours = Plan.isShort(state.plan.raceKey) ? Math.max(ts, cur || 0) >= 3600 : true;
    function part(sec, k) { return k === 'h' ? Math.floor(sec / 3600) : k === 'm' ? Math.floor(sec % (hours ? 3600 : 1e9) / 60) : Math.round(sec) % 60; }
    function inp(k, lbl, max) {
      return '<input type="number" inputmode="numeric" min="0" max="' + max + '" data-rr="' + k + '" value="' + (cur ? part(cur, k) : '') + '" placeholder="' + (k === 'h' ? part(ts, k) : Calc.pad(part(ts, k))) +
        '" aria-label="' + esc(t(lbl)) + '"><span>' + esc(t(k === 'h' ? 'h' : k === 'm' ? 'min' : 'sec')) + '</span>';
    }
    return '<form class="rr-form" novalidate><div class="rr-time">' + (hours ? inp('h', 'rrH', 9) : '') + inp('m', 'rrM', hours ? 59 : 99) + inp('s', 'rrS', 59) + '</div>' +
      '<p class="small err rr-err" role="alert" hidden></p><button type="submit" class="btn-primary wide">' + esc(t('rrSave')) + '</button></form>' +
      '<div class="ask-foot"><button type="button" class="link small" data-race-none>' + esc(t('rrNone')) + '</button>' +
      (raceEdit ? '<button type="button" class="link small" data-race-cancel>' + esc(t('cancel')) + '</button>' :
        inWindow ? '' : '<button type="button" class="link small" data-ask-later>' + esc(t('askLater')) + '</button>') + '</div>';
  }
  function raceAskHtml(s) {
    var today = todayIso(), ts = state.plan.targetSec;
    var q = s.date === today ? t('rrAskToday') : s.date === addDaysIso(today, -1) ? t('rrAskYest') : t('rrAskDay', { d: fmtShort(s.date) });
    return '<section class="box ask" data-sid="' + esc(Track.sid(s)) + '"><h3>' + esc(q) + '</h3><p class="muted small">' + esc(raceName() + ' · ' + t('followTarget', { t: Calc.fmtTime(ts) })) + '</p>' + raceFormHtml() + '</section>';
  }
  /** The runner's time at the start of the plan on this race: their own race of less than 6 months on the distance, else
   *  the estimate the chance started from (est). */
  function raceStart() {
    var b = best(), plan = state.plan, k = plan.raceKey, d0 = plan.startDate;
    if (!b) return null;
    var own = b.all.filter(function (r) { return r.key === k; })[0], m = own ? Calc.monthsAgo(own.month, d0) : null;
    if (own && m !== null && m > Calc.MULTI.oldAlert) own = null;
    var cr = own ? null : Calc.chanceRef(b.all, k, d0), flat = own ? own.flatSec : cr && cr.sec;
    return flat ? { sec: Math.round(flat * Calc.hillFactor(state.race.dplus, Calc.DIST[k])), est: !own } : null;
  }
  /** "32 s", "1 min 28 s", "1 h 02 min" */
  function gapText(sec) {
    sec = Math.abs(Math.round(sec));
    if (sec < 60) return sec + '\u00a0s';
    if (sec >= 3600) return Calc.fmtMinutes(sec / 60).replace(/ /g, '\u00a0');
    return Math.floor(sec / 60) + '\u00a0min' + (sec % 60 ? '\u00a0' + sec % 60 + '\u00a0s' : '');
  }
  function raceTitle(r, sec) { return t(r.say === 'hit' ? 'rrHit' : r.say === 'near' ? 'rrNear' : 'rrDone', { t: Calc.fmtTime(sec), g: gapText(r.gap) }); }
  /** Start, target and time on one line: faster is further right. */
  function raceLineHtml(sec, target, start) {
    var pts = [sec, target].concat(start ? [start.sec] : []), hi = Math.max.apply(null, pts), lo = Math.min.apply(null, pts);
    function x(v) { return hi === lo ? 50 : Math.round((12 + 76 * (hi - v) / (hi - lo)) * 10) / 10; }
    var xs = start ? x(start.sec) : x(sec), xt = x(target), xr = x(sec);
    function lbl(at, k, v, low) { return '<i class="rr-tick" style="left:' + at + '%"></i><span class="rr-lbl' + (low ? ' low' : '') + '" style="left:' + at + '%">' + esc(t(k)) + '<br>' + esc(v) + '</span>'; }
    var tight = start && Math.abs(xs - xt) < 27;
    return '<div class="rr-line' + (tight ? ' tight' : '') + '" style="--x0:' + Math.min(xs, xr) + '%;--x:' + xr + '%"><i class="rr-rail"></i><i class="rr-run"></i>' +
      (start ? lbl(xs, 'rrStart', (start.est ? '≈ ' : '') + Calc.fmtTime(start.sec)) : '') + lbl(xt, 'rrGoal', Calc.fmtTime(target), tight) +
      '<i class="rr-dot"></i><b class="rr-val">' + esc(Calc.fmtTime(sec)) + '</b></div>';
  }
  function raceResultHtml(plan) {
    var res = state.journal.result, sec = res.sec, rest = Track.REST_WEEKS[plan.raceKey];
    var btn = '<button type="button" class="btn-primary wide" data-next-plan>' + esc(t('rrNext')) + '</button><p class="muted small">' + esc(t('rrNextSub')) + '</p>';
    if (!sec) return '<section class="box ask rr"><h3 tabindex="-1">' + esc(t('rrNoneT')) + '</h3><p>' + esc(t('rrNoneP')) + '</p>' + btn +
      '<button type="button" class="link small" data-race-edit>' + esc(t('askEdit')) + '</button></section>';
    var start = raceStart(), r = Track.raceResult(sec, plan.targetSec, start && start.sec), say = [];
    if (r.say === 'hit') say.push(r.gap ? t('rrBetter', { g: gapText(r.gap) }) : t('rrExact'));
    if (r.gain > 0) say.push(t(start.est ? 'rrGainEst' : 'rrGain', { g: gapText(start.est && r.gain >= 60 ? Math.round(r.gain / 60) * 60 : r.gain) }));
    if (!say.length) say.push(t('rrHard'));
    var runs = Track.sessions(plan).filter(isRun), done = runs.filter(function (s) { return Track.isDone(state.feedback, s); }).length;
    return '<section class="box ask rr"><h3 tabindex="-1">' + esc(raceTitle(r, sec)) + '</h3><p>' + esc(say.join(' ')) + '</p>' + raceLineHtml(sec, plan.targetSec, start) +
      '<p class="rr-plan"><span class="muted">' + esc(t('rrPlan')) + '</span><span>' + esc(t(done > 1 ? 'rrPlanVal' : 'rrWeeks', { w: plan.weeks.length, a: done, b: runs.length })) + '</span></p>' +
      '<button type="button" class="link small" data-race-edit>' + esc(t('rrEdit')) + '</button></section>' +
      '<section class="box rr-now"><h3>' + esc(t('rrNow')) + '</h3><p>' + esc(t(rest > 1 ? 'rrRestN' : 'rrRest1', { n: rest })) + '</p>' + btn + '</section>';
  }
  /** Session window of the race: its time instead of the 1–10 effort. */
  function raceWindowHtml(s, f) {
    var res = state.journal.result, start = res && res.sec ? raceStart() : null;
    return '<div class="fb" data-sid="' + esc(Track.sid(s)) + '"><div class="fb-head"><span class="fb-title">' + esc(t('rrTitle')) + '</span></div>' +
      (res && !raceEdit ? '<p><b>' + esc(res.sec ? raceTitle(Track.raceResult(res.sec, state.plan.targetSec, start && start.sec), res.sec) : t('rrNoneT')) + '</b></p>' +
        '<button type="button" class="link small" data-race-edit>' + esc(t(res.sec ? 'rrEdit' : 'askEdit')) + '</button>' : raceFormHtml(true)) + fbMoreHtml(s, f) + '</div>';
  }
  /** r: { sec } or { none: true }. Kept with the plan (journal); the race is marked done, or not done. */
  function setRace(r) {
    var s = raceSess(state.plan), id = Track.sid(s), f = state.feedback[id] || {};
    state.journal.result = r;
    if (r.sec) { f.done = true; delete f.skipped; countUse('seance-notee'); } else f = { skipped: true, note: f.note || '' };
    state.feedback[id] = f;
    raceEdit = false; askNow = ''; askLater = ''; fbSaid = '';
    syncEntry();
    save();
    renderFollow();
    renderResult();
    var inWin = refreshWindow(id), box = $('#result .rr');
    if (inWin || !box) return;
    box.classList.add('fresh');
    box.querySelector('h3').focus({ preventScroll: true });
    if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' });
  }
  function bindRace() {
    document.addEventListener('submit', function (e) {
      if (!e.target.classList || !e.target.classList.contains('rr-form')) return;
      e.preventDefault();
      var v = {}, bad = false, ts = state.plan.targetSec;
      Array.prototype.forEach.call(e.target.querySelectorAll('[data-rr]'), function (i) {
        v[i.getAttribute('data-rr')] = +i.value || 0;
        if (+i.value < 0 || +i.value > +i.max) bad = true;
      });
      var sec = (v.h || 0) * 3600 + v.m * 60 + v.s, err = e.target.querySelector('.rr-err');
      if (bad || !(sec > ts / 2 && sec < ts * 3)) { err.textContent = t('rrErr'); err.hidden = false; return; }
      setRace({ sec: sec });
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-race-none],[data-race-edit],[data-race-cancel],[data-next-plan],[data-carry-back]');
      if (!b) return;
      if (b.hasAttribute('data-next-plan')) { nextPlan(); return; }
      if (b.hasAttribute('data-carry-back')) {
        openPlan(state.carry.from);
        if (state.plan) { state.tab = 'next'; save(); renderResult(); }
        return;
      }
      if (b.hasAttribute('data-race-none')) { setRace({ none: true }); return; }
      raceEdit = b.hasAttribute('data-race-edit');
      renderResult();
      var inWin = refreshWindow(Track.sid(raceSess(state.plan)));
      var i = raceEdit && (inWin ? $('#modal') : $('#result')).querySelector('.rr-form input');
      if (i) i.focus({ preventScroll: true });
    });
  }

  /** Real duration, note and actual load, folded. */
  function fbMoreHtml(s, f) {
    var a = Track.actualLoad(state.feedback, s), id = Track.sid(s);
    return '<details class="fb-more"' + keepOpen('fb|' + id, false) + '><summary>' + esc(t('askMore')) + '</summary>' +
      (s.type === 'PPG' || s.type === 'RACE' || f.skipped ? '' : '<label class="fb-f"><span>' + esc(t('fbDur')) + '</span><input type="number" min="0" class="w-s" data-fb="dur" value="' + esc(f.dur || '') +
      '" placeholder="' + Math.round(Plan.totalMin(s)) + '"></label>') +
      '<input type="text" class="fb-note" data-fb="note" value="' + esc(f.note || '') + '" placeholder="' + esc(t('fbNote')) + '" aria-label="' + esc(t('fbNote')) + '">' +
      '<div class="fb-load">' + (a !== null ? esc(t('fbLoad', { n: num(a) })) : '') + '</div></details>';
  }
  /** Session window. Nothing for a session still to come, unless it already has an answer. */
  function feedbackHtml(s) {
    var id = Track.sid(s), f = state.feedback[id];
    if (!f && s.date > todayIso()) return '';
    f = f || {};
    if (s.type === 'RACE') return raceWindowHtml(s, f);
    var ppg = s.type === 'PPG';
    return '<div class="fb" data-sid="' + esc(id) + '"><div class="fb-head"><span class="fb-title">' + esc(t('fbTitle')) + '</span>' +
      '<label class="chk"><input type="checkbox" data-fb="done"' + (f.done ? ' checked' : '') + '> ' + esc(t('fbDone')) + '</label></div>' +
      (ppg ? '' : '<p class="muted small">' + esc(t('fbEffort', { e: s.effort })) + '<br>' + esc(t('askScale')) + '</p>' + rpeHtml(f.rpe) +
        '<button type="button" class="link small" data-skip aria-pressed="' + !!f.skipped + '">' + (f.skipped ? '✓ ' : '') + esc(t('askSkip')) + '</button>') +
      (fbSaid === id ? reactHtml(s, true) : '') + fbMoreHtml(s, f) + '</div>';
  }
  /** One reaction to the answer: the load advice when it comes from this session, else one short sentence. */
  function reactHtml(s, inWindow, more) {
    var id = Track.sid(s), f = state.feedback[id] || {}, a = Track.advice(state.plan, state.feedback), fromMe = f.rpe && a && Track.sid(a.from) === id;
    return '<div class="react" tabindex="-1"><p class="react-h">' + (f.skipped ? '' : '<span class="react-ok" aria-hidden="true">✓</span>') +
      '<b>' + esc(f.skipped ? t('askSkipped') : t('askRated', { r: f.rpe })) + '</b></p>' +
      (fromMe ? adviceHtml(state.plan, true, more) : '<p>' + esc(t('re_' + (f.skipped ? 'skip' : Track.reaction(s, f.rpe)))) + '</p>') + '</div>' +
      (inWindow ? '' : '<div class="react-foot">' + (f.skipped ? '' : fbMoreHtml(s, f)) + '<button type="button" class="link small" data-ask-edit>' + esc(t('askEdit')) + '</button></div>');
  }
  /** A session of today is over once its planned time has passed (evening session: 6 pm unless it has its own time). One
   *  moved to today without a start time of its own is not: the usual time says nothing about it. */
  function sessOver(s) {
    if (s.home && !state.journal.times[Track.sid(s)]) return false;
    var hm = (state.journal.times[Track.sid(s)] || (s.pm ? '18:00' : state.next.time)).split(':'), d = new Date();
    return +hm[0] * 60 + (+hm[1] || 0) + Plan.totalMin(s) <= d.getHours() * 60 + d.getMinutes();
  }
  /** The session the "Next run" tab asks about, or whose reaction it shows; null when there is none. */
  function askedSession(plan) {
    var s = (fbSaid || askNow) && Track.find(plan, fbSaid || askNow);
    if (s) return isRun(s) && s.type !== 'RACE' ? s : null; // the race is asked its time (raceAsk)
    s = Track.toAsk(plan, state.feedback, todayIso(), sessOver);
    return s && s.type !== 'RACE' && Track.sid(s) !== askLater ? s : null;
  }
  function askHtml(plan) {
    var s = askedSession(plan);
    if (!s) return '';
    var id = Track.sid(s), today = todayIso(), f = state.feedback[id] || {};
    var q = s.date === today ? t('askToday') : s.date === addDaysIso(today, -1) ? t('askYest') : t('askDay', { d: dayText(s.date) });
    return '<section class="box ask" data-sid="' + esc(id) + '"><h3>' + esc(q) + '</h3><p class="muted small">' + esc(t('askMeta', { s: sessName(s), e: s.effort })) + '<br>' + esc(t('askScale')) + '</p>' +
      rpeHtml(f.rpe) + '<div class="ask-foot"><button type="button" class="link small" data-skip>' + esc(t('askSkip')) + '</button>' +
      '<button type="button" class="link small" data-ask-later>' + esc(t('askLater')) + '</button></div></section>';
  }
  /** Feedback and check-in answers of an opened plan are saved with it. */
  function syncEntry() {
    var e = currentEntry();
    if (!e || goalOf(e.race) !== goalOf(state.race)) return;
    e.feedback = clone(state.feedback);
    e.journal = withJournal(e.journal);
    e.journal.checks = clone(state.journal.checks);
    e.journal.recap = state.journal.recap;
    e.journal.result = clone(state.journal.result);
    e.journal.moves = clone(state.journal.moves);  // V4: moved sessions and their own start times
    e.journal.times = clone(state.journal.times);
  }
  function setFeedback(id, field, el) {
    var f = state.feedback[id] || {};
    if (field === 'done') { f.done = el.checked; if (f.done) delete f.skipped; else delete f.rpe; } // unticked: its rating goes too
    else if (field === 'rpe') { f.rpe = el.value; f.done = true; delete f.skipped; }
    else if (field === 'skipped') { if (el.value) { f = { skipped: true, note: f.note || '' }; } else delete f.skipped; } // F50: "Not done"
    else f[field] = el.value;
    if (field === 'done' && !f.done && /\|RACE$/.test(id)) { state.journal.result = null; renderFollow(); } // F52: unticked: its time goes too
    if ((field === 'done' && f.done) || field === 'rpe') countUse('seance-notee');
    if (!f.done && !f.rpe && !f.dur && !f.note && !f.skipped) delete state.feedback[id]; else state.feedback[id] = f;
    syncEntry();
    save();
    if (field === 'dur' || field === 'note') { // typed details: nothing else moves, the next field keeps the focus
      var s = Track.find(state.plan, id), a = s && Track.actualLoad(state.feedback, s);
      $all('[data-sid="' + id + '"] .fb-load').forEach(function (x) { x.textContent = typeof a === 'number' ? t('fbLoad', { n: num(a) }) : ''; });
      return;
    }
    fbSaid = field === 'rpe' || f.skipped ? id : '';
    if (fbSaid) { wkAsk = null; askNow = ''; recapNow = false; }
    renderResult();
    var inWin = refreshWindow(id);
    if (!fbSaid) return;
    // The answer's reaction: read out by screen readers (focus), its tick pops once
    var r = (inWin ? $('#modal') : $('#result')).querySelector('.react');
    if (r) { r.classList.add('fresh'); r.focus({ preventScroll: true }); }
  }
  /** The open session window, drawn again at the same scroll position. */
  function refreshWindow(id) {
    var m = $('#modal');
    if (!m || m.getAttribute('data-sid') !== id) return false;
    var y = m.querySelector('.modal').scrollTop;
    openSession(id);
    m = $('#modal');
    if (m) m.querySelector('.modal').scrollTop = y;
    return !!m;
  }
  /** F50: taps on the rating buttons, "Not done", "Later", "Change my answer" and "Already done?". */
  function bindFeedback() {
    document.addEventListener('click', function (e) {
      if (!state.plan || !e.target.closest) return;
      var el = e.target.closest('[data-rpe],[data-skip],[data-ask-later],[data-ask-edit],[data-ask-now]'), box = el && el.closest('[data-sid]');
      if (box) {
        var id = box.getAttribute('data-sid'), f = state.feedback[id] || {};
        if (el.hasAttribute('data-rpe')) setFeedback(id, 'rpe', { value: el.getAttribute('data-rpe') });
        else if (el.hasAttribute('data-skip')) setFeedback(id, 'skipped', { value: box.classList.contains('fb') && f.skipped ? '' : '1' });
        else {
          if (el.hasAttribute('data-ask-later')) { askNow = ''; wkAsk = null; askLater = id; }
          else { if (box.classList.contains('wk-rpe')) wkAsk = id; else askNow = id; askLater = ''; }
          fbSaid = '';
          renderResult();
          var b = $('#result [data-sid="' + id + '"] [data-rpe], #result [data-sid="' + id + '"] .rr-form input');
          if (b) { b.focus({ preventScroll: true }); if (el.hasAttribute('data-ask-now')) b.closest('.box').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' }); }
        }
        return;
      }
      // The advice shown in the session window ("Next run" handles its own)
      var adv = e.target.closest('#modal [data-action="adjust"],#modal [data-undo-adjust]');
      if (adv) {
        var sid = $('#modal').getAttribute('data-sid');
        if (adv.hasAttribute('data-undo-adjust')) undoAdjust(adv.getAttribute('data-undo-adjust')); else applyAdvice();
        refreshWindow(sid);
      }
    });
    // F50: a block the runner opens comes in softly (not when a redraw puts it back open)
    document.addEventListener('click', function (e) {
      var d = e.target.closest && e.target.closest('summary');
      d = d && d.parentNode;
      if (!d || d.tagName !== 'DETAILS' || d.open) return;
      d.classList.add('soft');
      setTimeout(function () { d.classList.remove('soft'); }, 400);
    });
  }
  function openSession(id) {
    var s = Track.find(state.plan, id);
    if (!s) return;
    var m = showModal('<div class="modal-head"><h3 id="modalTitle"><span class="tag tag-' + calType(s) + '">' + esc(sessName(s)) + '</span></h3>' +
      '<button type="button" class="link" data-close>' + esc(t('close')) + '</button></div>' +
      '<p class="muted">' + esc(longDay(s.date)) + ' · ' + esc(Calc.fmtMinutes(Plan.totalMin(s))) + '</p>' +
      '<div class="detail in-modal">' + modalDetailHtml(s) + '</div>');
    m.setAttribute('data-sid', id);
    m.querySelector('.modal').classList.add('wide');
    fillOutfits();
  }

  /* ---------- V4: next run — time slot, move, outfit for the slot, fuel ---------- */
  var DRESS_URL = 'https://dress2run.github.io/dress2run/', FUEL_URL = 'https://fuel2run.github.io/Fuel2Run/';
  var GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search', FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
  // Town name for my position (free, no key, made to be called from the browser with its own position)
  var TOWN_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
  var RUN_TYPES = ['E', 'L', 'T', 'X', 'RP', 'SPR', 'RACE'], HARD = ['T', 'X', 'RP', 'RACE'];
  var USUAL = [['nrMorning', '07:00'], ['nrNoon', '12:00'], ['nrEvening', '18:00']];
  var FUEL_STRONG_MIN = 60; // F28: the fuel button is always there, highlighted beyond 1 h
  var wx = { key: '', data: null, at: 0, err: '', busy: '' }; // forecast cache (this visit only)
  var herePos = null;  // "my location": this visit only, never saved
  var locating = false; // waiting for the browser's position
  var nrPick = 0;      // which upcoming session the card shows
  var nrFocus = null;  // a session just moved (Track.sid): the card keeps showing it, even outside the 7 days

  function isRun(s) { return RUN_TYPES.indexOf(s.type) >= 0; }
  function addDaysIso(ds, n) { return Plan.iso(Plan.addDays(Plan.toDate(ds), n)); }
  /** Start time of a session: its own, else my usual time. */
  function sessTime(s) { return state.journal.times[Track.sid(s)] || state.next.time; }
  function fmtClock(hm) {
    var p = hm.split(':'), h = +p[0], m = p[1];
    return LANG === 'fr' ? h + ' h' + (m !== '00' ? ' ' + m : '') : h + ':' + m;
  }
  function dayText(ds) { return fmtDate(ds, { weekday: 'long', day: 'numeric', month: 'short' }); }
  function dayLabel(ds) { var x = dayText(ds); return x.charAt(0).toUpperCase() + x.slice(1); }
  function weekOf(s) { return state.plan.weeks.filter(function (w) { return w.sessions.indexOf(s) >= 0; })[0] || null; }

  /** V4: puts every session on its day — the one the plan gave it (s.home), or the day it was moved to. */
  function applyMoves(plan) {
    if (!plan || !plan.weeks) return plan;
    var mv = state.journal.moves || {};
    plan.weeks.forEach(function (w) {
      w.sessions.forEach(function (s, i) {
        var home = s.home || s.date, to = mv[Track.sid({ date: home, type: s.type, pm: s.pm })];
        if (to && to !== home) { s.home = home; s.date = to; } else { s.date = home; delete s.home; }
        s.wd = Plan.weekday(Plan.toDate(s.date));
        s._i = i;
      });
      w.sessions.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a._i - b._i; });
      w.sessions.forEach(function (s) { delete s._i; });
    });
    return plan;
  }
  /** The morning and evening halves of a double day move together. */
  function partners(s) {
    var w = weekOf(s), home = s.home || s.date;
    if (!w || !(s.am || s.pm)) return [s];
    return w.sessions.filter(function (x) { return x.type === s.type && (x.home || x.date) === home && (x.am || x.pm); });
  }
  /** Other days of the same plan week without a running session (never the race day). */
  function moveTargets(s) {
    var w = weekOf(s), plan = state.plan, out = [];
    if (!w || s.type === 'RACE') return out;
    var group = partners(s);
    for (var d = w.firstDay; d <= w.end; d = addDaysIso(d, 1)) {
      if (d === s.date || d === plan.raceDate) continue;
      if (d < todayIso() && d !== (s.home || s.date)) continue; // never into the past (putting it back home stays possible)
      var busy = w.sessions.some(function (x) { return x.date === d && isRun(x) && group.indexOf(x) < 0; });
      if (!busy) out.push(d);
    }
    return out;
  }
  function moveSession(id, to) {
    var s = Track.find(state.plan, id);
    if (!s) return;
    partners(s).forEach(function (x) {
      var k = Track.sid(x), home = x.home || x.date;
      if (!to || to === home) delete state.journal.moves[k]; else state.journal.moves[k] = to;
    });
    applyMoves(state.plan);
    nrFocus = Track.sid(s); // the card follows the moved session, so "Put it back" stays at hand
    nrPanel = '';           // F38: the moved line shows in the card, the move panel closes
    nrChanged(id);
  }
  /** F26: a hard session (or the long run) moved next to another hard day. */
  function spacingWarn(s) {
    if (!s.home) return null;
    var me = HARD.indexOf(s.type) >= 0, all = Track.sessions(state.plan);
    if (!me && s.type !== 'L') return null;
    var near = all.filter(function (x) {
      if (x === s || !isRun(x) || partners(s).indexOf(x) >= 0) return false;
      if (x.date !== addDaysIso(s.date, -1) && x.date !== addDaysIso(s.date, 1)) return false;
      return HARD.indexOf(x.type) >= 0 || (me && x.type === 'L');
    })[0];
    return near ? t('nrWarn', { o: sessName(near), d: dayText(near.date) }) : null;
  }
  /** Re-render after a V4 change, keeping an open session window up to date. */
  function nrChanged(id) {
    syncEntry();
    save();
    renderResult();
    var m = $('#modal');
    if (m && m.getAttribute('data-sid')) {
      var s = Track.find(state.plan, m.getAttribute('data-sid')) || (id && Track.find(state.plan, id));
      if (s) openSession(Track.sid(s));
    }
  }

  /* F25: upcoming running sessions not done yet, from today */
  function upcoming(plan) {
    var today = todayIso();
    return Track.sessions(plan).filter(function (s) { return isRun(s) && s.date >= today && !Track.isDone(state.feedback, s) && !Track.isSkipped(state.feedback, s); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : sessTime(a) < sessTime(b) ? -1 : sessTime(a) > sessTime(b) ? 1 : 0; });
  }
  function inForecast(s) { var today = todayIso(); return s.date >= today && s.date <= addDaysIso(today, Outfit.FORECAST_DAYS - 1); }
  /** F38: the next-run card. What to run first (the session in full, the weather hour by hour), then one row of actions
   *  (move, start time, outfit, fuel), each opening its panel under the row. F50: no feedback here, a session to come
   *  has none; the question is above the card (askHtml), with a link to it on the day of the session. */
  var nrPanel = ''; // the open panel: 'move' | 'time' | 'outfit' | 'fuel' (this visit only)
  var nrDetail = false;
  var wkAsk = null; // F47: the session just ticked Done in the weeks, asking for its RPE // F42: the session's steps unfolded in the card (this visit only)
  var NR_STEPS = ['f_warmup', 'f_main', 'f_rec', 'f_cd', 'f_note'];
  function nextRunHtml(plan) {
    var asked = raceAsk(plan) || askedSession(plan), list = upcoming(plan); // today's session stays here until it is rated: it may not be run yet
    if (!list.length) return '';
    var week = list.filter(function (x) { return inForecast(x) || Track.sid(x) === nrFocus; });
    if (!week.length) week = [list[0]];
    var fi = week.map(Track.sid).indexOf(nrFocus);
    if (fi >= 0) nrPick = fi; else nrFocus = null;
    nrPick = Math.max(0, Math.min(nrPick, week.length - 1));
    var s = week[nrPick], id = esc(Track.sid(s));
    var nav = week.length > 1
      ? '<div class="nr-nav"><button type="button" class="btn-outline small" data-nr-nav="-1"' + (nrPick ? '' : ' disabled') + ' aria-label="' + esc(t('nrPrev')) + '">‹</button>' +
        '<span class="muted small">' + esc(t('nrCount', { i: nrPick + 1, n: week.length })) + '</span>' +
        '<button type="button" class="btn-outline small" data-nr-nav="1"' + (nrPick < week.length - 1 ? '' : ' disabled') + '>' + esc(t('nrNext')) + ' ›</button></div>'
      : '';
    var steps = detailRows(s).filter(function (r) { return NR_STEPS.indexOf(r[0]) >= 0; });
    var h = '<section class="box nextrun nr-card" data-nr="' + id + '"><div class="nr-head"><strong>' + esc(t('nrTitle')) + '</strong>' + nav + '</div>' +
      '<div class="nr-when">' + esc(dayLabel(s.date) + ' · ' + fmtClock(sessTime(s))) +
      ' <button type="button" class="link small nr-inplan" data-in-plan="' + id + '">' + esc(t('nrInPlan')) + '</button></div>' +
      '<div class="nr-what2"><span class="tag tag-' + calType(s) + '">' + esc(t('n_' + s.type)) + '</span></div>' +
      '<p class="nr-main">' + esc(nrMain(s)) + '</p><p class="nr-meta muted">' + esc(nrMeta(s)) + '</p>' +
      // F42: the steps folded under "See the details" (kept open or closed for the visit); an easy or long run with
      // nothing more than its main line has no link
      (steps.length && !(steps.length === 1 && steps[0][0] === 'f_main' && (s.type === 'E' || s.type === 'L'))
        ? '<button type="button" class="link small nr-more" data-nr-more aria-expanded="' + nrDetail + '" aria-controls="nrSteps">' + esc(t(nrDetail ? 'nrLess' : 'nrMore')) + '</button>' +
          '<dl class="nr-steps" id="nrSteps"' + (nrDetail ? '' : ' hidden') + '>' + steps.map(function (r) { return '<dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>'
        : '');
    // Moved, or next to another hard day: always in view
    var warn = spacingWarn(s);
    if (s.home) h += '<p class="small nr-moved">' + esc(t('nrMoved', { d: dayText(s.home) })) + ' <button type="button" class="link small" data-nr-unmove="' + id + '">' + esc(t('nrUnmove')) + '</button></p>';
    if (warn) h += '<div class="box warn small">' + esc(warn) + '</div>';
    h += '<div class="nr-wxl" data-wxline="' + id + '">' + wxLineHtml(s) + '</div>' +
      (s.date === todayIso() && s !== asked ? '<p class="nr-asknow" data-sid="' + id + '"><button type="button" class="link small" data-ask-now>' + esc(t(s.type === 'RACE' ? 'askNowRace' : 'askNow')) + '</button></p>' : '');
    // Actions and their panels
    var days = s.type === 'RACE' ? null : moveTargets(s), strong = fuelStrong(s);
    var acts = [['move', 'calendar', 'nrActMove'], ['time', 'clock', 'nrActTime'], ['outfit', 'longSleeve', 'nrActOutfit'], ['fuel', 'bolt', 'nrActFuel']]
      .filter(function (a) { return a[0] !== 'move' || days; });
    if (!acts.some(function (a) { return a[0] === nrPanel; })) nrPanel = '';
    h += '<div class="nr-acts">' + acts.map(function (a) {
      var on = nrPanel === a[0];
      return '<button type="button" class="nr-act' + (on ? ' on' : '') + '" data-nr-panel="' + a[0] + '" aria-expanded="' + on + '" aria-controls="nrp-' + a[0] + '">' +
        icon(a[1]) + '<span>' + esc(t(a[2])) + '</span></button>';
    }).join('') + '</div>';
    function panel(k, inner) { return '<div class="nr-panel" id="nrp-' + k + '" data-nr-p="' + k + '"' + (nrPanel === k ? '' : ' hidden') + '>' + inner + '</div>'; }
    if (days) {
      h += panel('move', '<label class="nr-f"><span>' + esc(t('nrMove')) + '</span>' + (days.length
        ? '<select data-nr-move="' + id + '"><option value="">' + esc(t('nrMovePick')) + '</option>' +
          days.map(function (d) { return '<option value="' + d + '">' + esc(dayLabel(d)) + '</option>'; }).join('') + '</select>'
        : '<span class="muted small">' + esc(t('nrMoveNone')) + '</span>') + '</label>');
    }
    var usual = USUAL.map(function (u) {
      return '<button type="button" data-nr-usual="' + u[1] + '" class="' + (state.next.time === u[1] ? 'on' : '') + '">' + esc(t(u[0]) + ' ' + fmtClock(u[1])) + '</button>';
    }).join('');
    h += panel('time', '<label class="nr-f"><span>' + esc(t('nrTime')) + '</span><input type="time" class="w-m" data-nr-time="' + id + '" value="' + esc(sessTime(s)) + '"></label>' +
      '<div class="nr-usual"><span class="muted small">' + esc(t('nrUsual')) + '</span><div class="seg seg-small">' + usual + '</div>' +
      '<input type="time" class="w-m" data-nr-usual-time value="' + esc(state.next.time) + '" aria-label="' + esc(t('nrUsual')) + '"></div>');
    h += panel('outfit', '<div class="nr-outfit" data-outfit="' + id + '">' + outfitHtml(s, true) + '</div>' + dressBtnHtml(s));
    h += panel('fuel', (strong ? '' : '<p class="muted small nr-short">' + esc(t('nrShort')) + '</p>') +
      '<a class="' + (strong ? 'btn-primary' : 'btn-outline') + ' nr-go nr-fuel" data-fuel="' + id + '" href="' + esc(fuelHref(s)) + '" target="_blank" rel="noopener">' +
      icon('bolt') + '<span>' + esc(t('nrFuel')) + '</span>' + icon('external') + '</a>');
    return h + '</section>';
  }
  /** F38: the card's big line: what to run, at what pace (easy runs: their duration first). */
  function nrMain(s) {
    var x = shortText(s);
    return s.type === 'E' || s.type === 'L' ? Calc.fmtMinutes(s.dur) + ' · ' + x : x;
  }
  /** F38: duration, distance, heart rate and effort, on one line. */
  function nrMeta(s) {
    var out = [Calc.fmtMinutes(Plan.totalMin(s))];
    if (typeof s.km === 'number' && s.km > 0) out.push('≈ ' + num(s.km, 1) + ' km');
    var hr = detailRows(s).filter(function (r) { return r[0] === 'f_hr'; })[0];
    if (hr && hr[1] !== t('hrNone')) out.push(t('nrHr', { v: hr[1].split(' — ')[0] }));
    if (s.effort) out.push(t('nrEffort', { e: s.effort }));
    return out.join(' · ');
  }
  /** F38: the weather hour by hour on one line, under the session; the city is asked here when it isn't known. */
  function wxLineHtml(s) {
    var p = place();
    if (!inForecast(s)) return '<p class="muted small">' + esc(t('nrLater', { d: fmtDate(Outfit.availableFrom(s.date), { weekday: 'long', day: 'numeric', month: 'long' }) })) + '</p>';
    if (!p) return locating ? '<p class="muted small">' + esc(t('nrLocating')) + '</p>' : placeFormHtml();
    var head = '<p class="muted small nr-wxl-t">' + icon('pin') + esc(t('nrWxAt', { c: placeLabel(p) })) +
      ' · <button type="button" class="link small" data-nr-change>' + esc(t('nrChange')) + '</button></p>';
    if (wx.key !== placeKey(p) || (!wx.data && !wx.err)) return head + '<p class="muted small">' + esc(t('nrLoading')) + '</p>';
    if (!wx.data) {
      return head + '<p class="small err">' + esc(t(wx.err === 'offline' ? 'nrOffline' : 'nrService')) +
        ' <button type="button" class="link small" data-nr-retry>' + esc(t('nrRetry')) + '</button></p>';
    }
    return head + (hoursHtml(s, true) || '<p class="muted small">' + esc(t('nrPast')) + '</p>');
  }
  /** City field, its button and "My location". */
  function placeFormHtml() {
    return '<div class="nr-place"><label class="nr-f grow"><span>' + esc(t('nrCityAsk')) + '</span><input type="text" data-nr-city placeholder="' + esc(t('nrCityPh')) + '"></label>' +
      '<button type="button" class="btn-outline small" data-nr-city-go>' + esc(t('nrCityGo')) + '</button>' +
      (navigator.geolocation ? '<button type="button" class="btn-outline small" data-nr-here>' + icon('pin') + esc(t('nrHere')) + '</button>' : '') +
      '<p class="small err" data-nr-msg>' + esc(wx.err === 'notFound' || wx.err === 'geo' ? (wx.err === 'geo' ? t('nrGeo') : t('nrNotFound', { c: wx.city || '' })) : '') + '</p></div>';
  }

  /** F26–F28 block of a running session, on one grid (see style.css): in the card, the session line and "See the session";
   *  then start time and move | outfit button; moved line and warning; outfit or city field (full width); drink tip | fuel button.
   *  Outfit and fuel only in the next 7 days (always in the card). */
  function sessionNrHtml(s, inCard) {
    if (!isRun(s)) return '';
    var id = Track.sid(s), show = inCard || inForecast(s), h = '';
    if (inCard) {
      h += '<div class="nr-what"><span class="tag tag-' + calType(s) + '">' + esc(t('n_' + s.type)) + '</span> ' +
        esc(Calc.fmtMinutes(Plan.runMin(s)) + (shortText(s) ? ' · ' + shortText(s) : '')) + '</div>' +
        '<button type="button" class="btn-outline nr-go nr-open" data-open="' + esc(id) + '">' + icon('eye') + '<span>' + esc(t('nrDetails')) + '</span></button>' +
        '<hr class="nr-sep">';
    }
    h += '<div class="nr-row"><label class="nr-f"><span>' + esc(t('nrTime')) + '</span><input type="time" class="w-m" data-nr-time="' + esc(id) + '" value="' + esc(sessTime(s)) + '"></label>';
    if (s.type !== 'RACE') {
      var days = moveTargets(s);
      h += '<label class="nr-f"><span>' + esc(t('nrMove')) + '</span>' + (days.length
        ? '<select data-nr-move="' + esc(id) + '"><option value="">' + esc(t('nrMovePick')) + '</option>' +
          days.map(function (d) { return '<option value="' + d + '">' + esc(dayLabel(d)) + '</option>'; }).join('') + '</select>'
        : '<span class="muted small">' + esc(t('nrMoveNone')) + '</span>') + '</label>';
    }
    h += '</div>';
    if (show) h += dressBtnHtml(s);
    var warn = spacingWarn(s), extra = '';
    if (s.home) extra += '<p class="small nr-moved">' + esc(t('nrMoved', { d: dayText(s.home) })) + ' <button type="button" class="link small" data-nr-unmove="' + esc(id) + '">' + esc(t('nrUnmove')) + '</button></p>';
    if (warn) extra += '<div class="box warn small">' + esc(warn) + '</div>';
    if (extra) h += '<div class="nr-extra">' + extra + '</div>';
    if (show) {
      var strong = fuelStrong(s);
      h += '<div class="nr-outfit" data-outfit="' + esc(id) + '">' + outfitHtml(s) + '</div>' +
        (strong ? '' : '<p class="muted small nr-short">' + esc(t('nrShort')) + '</p>') +
        '<a class="' + (strong ? 'btn-primary' : 'btn-outline') + ' nr-go nr-fuel" data-fuel="' + esc(id) + '" href="' + esc(fuelHref(s)) + '" target="_blank" rel="noopener">' +
        icon('bolt') + '<span>' + esc(t('nrFuel')) + '</span>' + icon('external') + '</a>';
    }
    return '<div class="nr' + (inCard ? ' nr-card' : '') + '" data-nr="' + esc(id) + '"><div class="nr-layout">' + h + '</div></div>';
  }

  /* F28: fuel button (Fuel2Run, prefilled through the link) */
  /** Highlighted button when the session (or the race's target time) lasts more than 1 h. */
  function fuelStrong(s) {
    return (s.type === 'RACE' ? (state.plan.targetSec || 0) / 60 : s.dur) > FUEL_STRONG_MIN;
  }
  function slotWeather(s) {
    return wx.data && wx.key === placeKey(place()) ? Outfit.atSlot(wx.data, s.date, sessTime(s)) : null;
  }
  function linkType(s) { return s.type === 'RACE' ? 'race' : s.type === 'SPR' ? 'E' : s.type; }
  /** F29: only what is known, after the # (never sent to a server). */
  function fuelHref(s) {
    var q = [['src', 'train'], ['date', s.date], ['time', sessTime(s)], ['type', linkType(s)]].concat(sessionParams(s));
    var w = slotWeather(s);
    if (w) q.push(['temp', Math.round(w.temperature)]);
    q.push(['lang', LANG]);
    return FUEL_URL + '#' + q.map(function (x) { return x[0] + '=' + encodeURIComponent(x[1]); }).join('&');
  }
  /** Duration, distance, D+ and profile: what Fuel2Run needs. Also sent to Dress2Run, which passes it on to Fuel2Run. */
  function sessionParams(s) {
    var plan = state.plan, pr = state.profile, q = [];
    if (s.type === 'RACE') {
      q.push(['dur', Math.round(plan.targetSec / 60)], ['km', Math.round(Calc.DIST[plan.raceKey] / 100) / 10]);
      if (parseFloat(state.race.dplus) > 0) q.push(['dplus', Math.round(parseFloat(state.race.dplus))]);
    } else {
      q.push(['dur', Math.round(s.dur)]);
      if (s.pace && s.pace.fast && s.pace.slow) q.push(['km', Math.round(s.dur * 60 / ((s.pace.fast + s.pace.slow) / 2) * 10) / 10]);
    }
    [['weight', pr.weight], ['age', pr.age], ['vo2', pr.vo2], ['hrMax', pr.hrMax]].forEach(function (x) {
      var v = parseFloat(String(x[1]).replace(',', '.'));
      if (v > 0) q.push([x[0], v]);
    });
    return q;
  }
  /** Outfit button. No place yet: "Prepare my outfit" takes my position and shows the outfit right here in the card.
   *  Once the outfit is shown: "Open in Dress2Run" (new tab, same place and slot). */
  function dressBtnHtml(s) {
    var id = esc(Track.sid(s));
    if (!place() && navigator.geolocation) {
      return '<button type="button" class="btn-outline nr-go nr-dress" data-dress="' + id + '" data-nr-here' + (locating ? ' disabled' : '') + '>' +
        icon('longSleeve') + '<span>' + esc(t(locating ? 'nrLocating' : 'nrDress')) + '</span></button>';
    }
    return '<a class="btn-outline nr-go nr-dress" data-dress="' + id + '" href="' + esc(dressHref(s)) + '" target="_blank" rel="noopener">' +
      icon('longSleeve') + '<span>' + esc(t(place() ? 'nrDressOpen' : 'nrDress')) + '</span>' + icon('external') + '</a>';
  }
  /** City chosen in the card (or the town found for my position) → that city;
   *  otherwise Dress2Run asks the browser for my location itself (here=1: the position never travels in the link). */
  function dressHref(s) {
    var q = [['src', 'train'], ['date', s.date], ['time', sessTime(s)], ['type', linkType(s)]].concat(sessionParams(s));
    var p = place();
    q.push(p && p.name ? ['city', p.name] : ['here', 1]);
    q.push(['lang', LANG]);
    return DRESS_URL + '#' + q.map(function (x) { return x[0] + '=' + encodeURIComponent(x[1]); }).join('&');
  }

  /* F27: outfit for the slot, with Dress2Run's rules (outfit.js) */
  var UI_ICONS = {
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', external: '<path d="M7 17 17 7M9 7h8v8"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'
  };
  function icon(name) {
    return '<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      (Outfit.ICONS[name] || UI_ICONS[name] || '') + '</svg></span>';
  }
  function place() { return herePos || state.next.city; }
  function placeKey(p) { return p ? p.latitude.toFixed(2) + ',' + p.longitude.toFixed(2) : ''; }
  function placeLabel(p) { return p.isHere ? (p.name ? t('nrHereCity', { c: p.name }) : t('nrHereName')) : p.name; }
  /** Hour by hour on the session's day (6 h–22 h, from now if today), from the forecast already loaded.
   *  The session's span (start → start + duration) is highlighted; tapping an hour makes it the start time. */
  var HOURS_FROM = 6, HOURS_TO = 22, HOUR_RAIN = 30;
  function hoursHtml(s, bare) {
    var h = wx.data && wx.data.hourly;
    if (!h) return '';
    var from = HOURS_FROM;
    if (s.date === todayIso()) from = Math.max(from, new Date().getHours());
    var hm = sessTime(s).split(':'), st = +hm[0] * 60 + (+hm[1] || 0);
    var dur = s.type === 'RACE' ? (state.plan.targetSec || 0) / 60 : (s.dur || 0);
    var end = st + Math.max(dur, 1), first = true, cells = '', id = esc(Track.sid(s));
    for (var hr = from; hr <= HOURS_TO; hr++) {
      var i = h.time.indexOf(s.date + 'T' + Calc.pad(hr) + ':00');
      if (i < 0 || typeof h.apparent_temperature[i] !== 'number') continue;
      var d = Outfit.describe(h.weather_code ? h.weather_code[i] : null, h.is_day ? h.is_day[i] === 1 : true, LANG);
      var feels = Outfit.round(h.apparent_temperature[i]);
      var rain = h.precipitation_probability ? h.precipitation_probability[i] : null;
      var inRun = hr * 60 < end && (hr + 1) * 60 > st, start = inRun && first;
      if (inRun) first = false;
      cells += '<button type="button" class="nr-hour' + (inRun ? ' in' : '') + (start ? ' start' : '') + '" data-nr-hour="' + Calc.pad(hr) + ':00" data-sid="' + id + '"' +
        (start ? ' aria-current="time"' : '') + ' aria-label="' + esc(t('nrHourAria', { h: fmtClock(Calc.pad(hr) + ':00'), t: feels, w: d[0] })) + '">' +
        '<span class="nr-hh">' + esc(fmtClock(Calc.pad(hr) + ':00')) + '</span><span class="nr-he" aria-hidden="true">' + d[1] + '</span>' +
        '<span class="nr-ht">' + feels + '°</span>' +
        (typeof rain === 'number' && rain > HOUR_RAIN ? '<span class="nr-hr">💧' + Outfit.round(rain) + ' %</span>' : '') + '</button>';
    }
    if (!cells) return '';
    return '<div class="nr-hours-box">' + (bare ? '' : '<p class="muted tiny nr-hours-t">' + esc(t('nrHours')) + '</p>') + '<div class="nr-hours">' + cells + '</div></div>';
  }
  /** Keeps the session's first hour in view in each strip. */
  function scrollHours() {
    $all('.nr-hours').forEach(function (box) {
      var on = box.querySelector('.start');
      if (on && box.clientWidth) box.scrollLeft = Math.max(0, on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2); // .nr-hours is position: relative
    });
  }
  function outfitHtml(s, inCard) {
    var p = place(), tx = Outfit.TEXT[LANG === 'en' ? 'en' : 'fr'];
    if (!p && locating) return '<p class="muted small">' + esc(t('nrLocating')) + '</p>';
    // F38: in the card, the city is asked on the weather line
    if (!p) return inCard ? '<p class="muted small">' + esc(t('nrPickCity')) + '</p>' : placeFormHtml();
    var foot = '<div class="nr-foot"><span class="muted small">' + icon('pin') + esc(placeLabel(p)) +
      ' · <button type="button" class="link small" data-nr-change>' + esc(t('nrChange')) + '</button></span>' +
      '<label class="chk small"><input type="checkbox" data-nr-cold' + (state.next.cold ? ' checked' : '') + '> ' + esc(t('nrCold')) + '</label></div>';
    var head = '<div class="nr-ot"><strong>' + esc(t('nrOutfit')) + '</strong>';
    if (!inForecast(s)) return head + '</div><p class="muted small">' + esc(t('nrLater', { d: fmtDate(Outfit.availableFrom(s.date), { weekday: 'long', day: 'numeric', month: 'long' }) })) + '</p>' + foot;
    if (wx.key !== placeKey(p) || (!wx.data && !wx.err)) return head + '</div><p class="muted small">' + esc(t('nrLoading')) + '</p>' + foot;
    if (!wx.data) {
      return head + '</div><p class="small err">' + esc(t(wx.err === 'offline' ? 'nrOffline' : 'nrService')) +
        ' <button type="button" class="link small" data-nr-retry>' + esc(t('nrRetry')) + '</button></p>' + foot;
    }
    var hours = ''; // F38: the hours are on the card's weather line
    var w = Outfit.atSlot(wx.data, s.date, sessTime(s));
    if (!w) return head + '</div><p class="muted small">' + esc(t('nrPast')) + '</p>' + hours + foot;
    var type = Outfit.FROM_TRAIN[s.type] || 'easy', res = Outfit.build(w.apparent, state.next.cold, type, w); // w: rain at the slot (windbreaker rule)
    var d = Outfit.describe(w.code, w.isDay, LANG);
    // Same pill as Dress2Run: the real feels-like, then the adjusted one when the profile changes it
    var why = [];
    if (state.next.cold) why.push(t('nrWhyCold'));
    if (type !== 'easy') why.push(t('nrWhy_' + type));
    var feels = why.length
      ? t('nrFeelsAdj', { t: res.feels, h: fmtClock(sessTime(s)), a: res.adjusted, r: why.join(' + ') })
      : t('nrFeels', { t: res.feels, h: fmtClock(sessTime(s)) });
    // Weather first, then "Your outfit" with its pill, right above the clothes
    var weather =
      // As in Dress2Run: big feels-like on the left (what the outfit is chosen on), then the weather and the real temperature
      '<div class="nr-now first"><span class="nr-emoji" aria-hidden="true">' + d[1] + '</span>' +
      '<span class="nr-temp" aria-label="' + esc(t('nrFeelsNow', { t: Outfit.round(w.apparent) })) + '">' + Outfit.round(w.apparent) + ' °C</span>' +
      '<div class="nr-now-t"><p class="nr-desc">' + esc(d[0]) + '</p><p class="muted small">' + esc(t('nrReal', { t: Outfit.round(w.temperature) })) + '</p></div></div>' +
      '<p class="muted small nr-wx">' + esc(t('nrWind', { v: Outfit.round(w.wind) }) +
      (typeof w.rain === 'number' ? ' · ' + t('nrRain', { v: Outfit.round(w.rain) }) : '')) + '</p>' + hours;
    // Three sections, as in Dress2Run (Outfit.sections): top, bottom with socks, accessories on one line
    var sec = Outfit.sections(res.groups);
    var groups = Outfit.SECTION_ORDER.filter(function (k) { return sec[k].length; }).map(function (k) {
      return '<div class="nr-g nr-g-' + k + '"><span class="nr-gt">' + esc(tx.sections[k]) + '</span><ul>' + sec[k].map(function (it) {
        return '<li>' + icon(Outfit.ITEM_ICON[it]) + esc(tx.items[it]) + '</li>';
      }).join('') + '</ul></div>';
    }).join('');
    var tips = Outfit.tips(res.groups, w, type);
    head = '<div class="nr-ot nr-ot-low"><strong>' + esc(t('nrOutfit')) + '</strong><span class="pill nr-feels">' + esc(feels) + '</span></div>';
    return weather + head + '<div class="nr-groups">' + groups + '</div>' +
      (tips.length ? '<ul class="nr-tips">' + tips.map(function (k) { return '<li>' + icon(Outfit.TIP_ICON[k]) + esc(tx.tips[k]) + '</li>'; }).join('') + '</ul>' : '') +
      foot + '<p class="muted tiny">' + esc(t('nrCredit')) + '</p>';
  }
  /** Fills every outfit block on screen (and the fuel links, which carry the forecast temperature). */
  function fillOutfits() {
    $all('[data-outfit]').forEach(function (el) {
      var s = Track.find(state.plan, el.getAttribute('data-outfit'));
      if (s) el.innerHTML = outfitHtml(s, !!el.closest('.nr-card'));
    });
    $all('[data-wxline]').forEach(function (el) {
      var s = Track.find(state.plan, el.getAttribute('data-wxline'));
      if (s) el.innerHTML = wxLineHtml(s);
    });
    scrollHours();
    $all('a[data-fuel]').forEach(function (a) {
      var s = Track.find(state.plan, a.getAttribute('data-fuel'));
      if (s) a.href = fuelHref(s);
    });
    $all('[data-dress]').forEach(function (el) {
      var s = Track.find(state.plan, el.getAttribute('data-dress'));
      if (s) el.outerHTML = dressBtnHtml(s);
    });
    autoHere();
    loadWeather();
  }
  /** "My location" chosen before (state.next.here, a flag: the position itself is never saved):
   *  locate again at once, but only if the browser already allows it — never a permission prompt by itself. */
  var autoTried = false;
  function autoHere() {
    if (autoTried || place() || locating || !state.next.here || !document.querySelector('[data-wxline]')) return;
    autoTried = true;
    if (!navigator.geolocation || !navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({ name: 'geolocation' }).then(function (r) {
      if (r.state === 'granted' && !place()) useHere();
    }).catch(function () { /* unknown: the "My location" button stays */ });
  }
  function loadWeather(force) {
    var p = place();
    if (!p || !document.querySelector('[data-outfit],[data-wxline]')) return;
    var k = placeKey(p);
    if (!force && wx.key === k && (wx.data ? Date.now() - wx.at < 30 * 60000 : wx.err)) return;
    if (wx.busy === k) return;
    wx.busy = k;
    var q = 'latitude=' + p.latitude + '&longitude=' + p.longitude + '&hourly=' + Outfit.HOURLY + '&timezone=auto&forecast_days=' + Outfit.FORECAST_DAYS;
    getJson(FORECAST_URL + '?' + q, function (err, d) {
      wx.busy = '';
      if (placeKey(place()) !== k) return; // the place changed meanwhile
      wx = { key: k, data: !err && d && d.hourly && Array.isArray(d.hourly.time) ? d : null, at: Date.now(), err: err || (d && d.hourly ? '' : 'service'), busy: '' };
      fillOutfits();
    });
  }
  function getJson(url, cb) {
    var done = false, timer = setTimeout(function () { if (!done) { done = true; cb('offline'); } }, 10000);
    fetch(url).then(function (r) { if (!r.ok) throw new Error('service'); return r.json(); })
      .then(function (d) { if (!done) { done = true; clearTimeout(timer); cb('', d); } })
      .catch(function (e) { if (!done) { done = true; clearTimeout(timer); cb(e && e.message === 'service' ? 'service' : 'offline'); } });
  }
  function findCity(name) {
    name = name.trim();
    if (!name) return;
    getJson(GEO_URL + '?name=' + encodeURIComponent(name) + '&count=1&language=' + LANG + '&format=json', function (err, d) {
      var r = !err && d && d.results && d.results[0];
      if (r && typeof r.latitude === 'number') {
        state.next.city = { name: r.name, latitude: r.latitude, longitude: r.longitude };
        state.next.here = false;
        herePos = null;
        wx = { key: '', data: null, at: 0, err: '', busy: '' };
        save();
      } else {
        wx = { key: '', data: null, at: 0, err: err ? 'offline' : 'notFound', busy: '', city: name };
        if (err) { $all('[data-nr-msg]').forEach(function (m) { m.textContent = t('nrOffline'); }); return; }
      }
      fillOutfits();
    });
  }
  /** My position (this visit only, never saved), then the name of its town to show in the card. */
  function useHere() {
    if (!navigator.geolocation || locating) return;
    locating = true;
    fillOutfits();
    navigator.geolocation.getCurrentPosition(function (pos) {
      locating = false;
      var here = herePos = { isHere: true, name: '', latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      wx = { key: '', data: null, at: 0, err: '', busy: '' };
      if (!state.next.here) { state.next.here = true; save(); } // remember the choice, not the place
      fillOutfits();
      getJson(TOWN_URL + '?latitude=' + here.latitude + '&longitude=' + here.longitude + '&localityLanguage=' + LANG, function (err, d) {
        var name = !err && d && (d.city || d.locality);
        if (!name || herePos !== here) return; // no name: "Your location" stays
        here.name = String(name).slice(0, 60);
        fillOutfits();
      });
    }, function () {
      locating = false;
      wx = { key: '', data: null, at: 0, err: 'geo', busy: '' };
      fillOutfits();
    }, { timeout: 15000, maximumAge: 5 * 60 * 1000 });
  }
  /** A session's own start time (the start-time field or an hour of the strip); my usual time → no own time. */
  function setSessTime(id, v) {
    if (!/^\d{2}:\d{2}$/.test(v) || v === state.next.time) delete state.journal.times[id]; else state.journal.times[id] = v;
    nrChanged(id);
  }
  /** F38: one action panel open at a time under the card's action row; tapping the open one closes it. No re-render. */
  function toggleNrPanel(k) {
    nrPanel = nrPanel === k ? '' : k;
    $all('.nr-card [data-nr-panel]').forEach(function (b) {
      var on = b.getAttribute('data-nr-panel') === nrPanel;
      b.classList.toggle('on', on);
      b.setAttribute('aria-expanded', on);
    });
    $all('.nr-card [data-nr-p]').forEach(function (p) { p.hidden = p.getAttribute('data-nr-p') !== nrPanel; p.classList.add('soft-in'); });
    if (nrPanel === 'outfit') loadWeather();
  }
  /** V4 actions, in the plan and in a session window. */
  function bindNextRun() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-nr-nav],[data-nr-usual],[data-nr-unmove],[data-nr-city-go],[data-nr-here],[data-nr-change],[data-nr-retry],[data-nr-hour],[data-nr-panel],[data-nr-more]');
      if (!el || !state.plan) return;
      if (el.hasAttribute('data-nr-more')) { // F42: no re-render
        nrDetail = !nrDetail;
        var dl = document.getElementById('nrSteps');
        if (dl) { dl.hidden = !nrDetail; dl.classList.add('soft-in'); }
        el.setAttribute('aria-expanded', nrDetail);
        el.textContent = t(nrDetail ? 'nrLess' : 'nrMore');
      } else if (el.hasAttribute('data-nr-panel')) toggleNrPanel(el.getAttribute('data-nr-panel'));
      else if (el.hasAttribute('data-nr-hour')) setSessTime(el.getAttribute('data-sid'), el.getAttribute('data-nr-hour'));
      else if (el.hasAttribute('data-nr-nav')) { nrFocus = null; nrPick += +el.getAttribute('data-nr-nav'); renderResult(); }
      else if (el.hasAttribute('data-nr-usual')) { state.next.time = el.getAttribute('data-nr-usual'); nrChanged(); }
      else if (el.hasAttribute('data-nr-unmove')) moveSession(el.getAttribute('data-nr-unmove'), '');
      else if (el.hasAttribute('data-nr-city-go')) { var box = el.closest('.nr-place'), inp = box && box.querySelector('[data-nr-city]'); if (inp) findCity(inp.value); }
      else if (el.hasAttribute('data-nr-here')) useHere();
      else if (el.hasAttribute('data-nr-change')) { state.next.city = null; state.next.here = false; herePos = null; wx = { key: '', data: null, at: 0, err: '', busy: '' }; save(); fillOutfits(); }
      else if (el.hasAttribute('data-nr-retry')) { wx.err = ''; wx.data = null; fillOutfits(); loadWeather(true); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-nr-city')) { e.preventDefault(); findCity(e.target.value); }
    });
    document.addEventListener('change', function (e) {
      var el = e.target;
      if (!state.plan || !el.hasAttribute) return;
      if (el.hasAttribute('data-nr-time')) setSessTime(el.getAttribute('data-nr-time'), el.value);
      else if (el.hasAttribute('data-nr-usual-time')) {
        if (/^\d{2}:\d{2}$/.test(el.value)) { state.next.time = el.value; nrChanged(); }
      } else if (el.hasAttribute('data-nr-move')) {
        if (el.value) moveSession(el.getAttribute('data-nr-move'), el.value);
      } else if (el.hasAttribute('data-nr-cold')) {
        state.next.cold = el.checked; save(); fillOutfits();
      }
    });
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
    var byDate = {}, weekOf = {};
    plan.weeks.forEach(function (wk) {
      wk.sessions.forEach(function (s) { (byDate[s.date] = byDate[s.date] || []).push(s); if (!weekOf[s.date]) weekOf[s.date] = wk; });
    });
    var title = first.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
    var h = '<div class="cal-head"><button type="button" class="btn-outline small" data-cal="-1" aria-label="' + esc(t('calPrev')) + '"' + (i <= 0 ? ' disabled' : '') + '>‹</button>' +
      '<h3>' + esc(title) + '</h3><button type="button" class="btn-outline small" data-cal="1" aria-label="' + esc(t('calNext')) + '"' + (i >= months.length - 1 ? ' disabled' : '') + '>›</button></div>' +
      '<p class="muted small">' + esc(t('calHint')) + '</p><div class="cal">';
    for (var w = 0; w < 7; w++) h += '<div class="cal-wd">' + esc(t('wd' + w)) + '</div>';
    h += '<div class="cal-wd cal-tot">' + esc(t('calTotal')) + '</div>';
    // Total column: the sessions of each calendar row (Monday–Sunday). Plan weeks are counted back from race day,
    // so they only start on a Monday for a Sunday race: the row adds up its own days.
    var row = null;
    for (var d = start; d <= end; d = Plan.addDays(d, 1)) {
      var ds = Plan.iso(d), inPlan = ds >= plan.startDate && ds <= plan.raceDate;
      if (Plan.weekday(d) === 0 && d > start) { h += calWeekCell(row); row = null; }
      (byDate[ds] || []).forEach(function (s) {
        row = row || { index: weekOf[ds].index, phase: weekOf[ds].phase, total: 0, load: 0, km: 0, hasKm: true, run: 0, work: 0 };
        row.total += Plan.totalMin(s);
        row.run += runOf(s);
        row.work += workOf(s);
        row.load += s.load;
        if (typeof s.km === 'number') row.km += s.km; else row.hasKm = false; // plans built before the distance
      });
      var cls = 'cal-day' + (d.getMonth() !== m - 1 ? ' out' : '') + (inPlan ? '' : ' off') + (ds === today ? ' today' : '');
      h += '<div class="' + cls + '"><span class="cal-n">' + d.getDate() + '</span>';
      (byDate[ds] || []).forEach(function (s) {
        var done = Track.isDone(state.feedback, s);
        h += '<button type="button" class="chip tag-' + calType(s) + (done ? ' done' : '') + '" data-open="' + esc(Track.sid(s)) + '" title="' + esc(sessName(s) + ' · ' + Calc.fmtMinutes(Plan.totalMin(s))) + '">' +
          (done ? '✓ ' : '') + '<span class="full">' + esc(sessName(s)) + '</span><span class="short">' + esc(sessShort(s)) + '</span></button>';
      });
      h += '</div>';
    }
    return h + calWeekCell(row) + '</div>';
  }
  /** Target weekly distance, "52 km" (older plans without it: ''). */
  function fmtKm(w) { return typeof w.km === 'number' ? num(w.km) + ' km' : ''; }
  /** Running minutes of a session (race included, with its warm-up and cool-down; no PPG, no absorption walk). */
  function runOf(s) { return Plan.isRun(s.type) ? Plan.runMin(s) : 0; }
  /** Quality minutes: work at tempo intensity or harder only (tempo, X-session and race-pace reps, sprints),
   *  without warm-up, recoveries or cool-down. The race itself is not counted. */
  function workOf(s) {
    if (!((s.type === 'T' || s.type === 'X' || s.type === 'RP' || s.type === 'SPR') && s.reps && s.repSec)) return 0;
    return s.reps * s.repSec / 60 + (s.tail ? s.tail.reps * s.tail.repSec / 60 : 0);
  }
  /** Running time, quality share and load of a week (or calendar row): { run, work, pct } */
  function weekRun(w) {
    var run = 0, work = 0;
    w.sessions.forEach(function (s) { run += runOf(s); work += workOf(s); });
    return { run: run, work: work, pct: run ? Math.round(work / run * 100) : 0 };
  }
  /** Right of each calendar row: phase, running time, quality share and load (empty without sessions);
   *  the tooltip adds the time with PPG and the target distance. */
  function calWeekCell(w) {
    if (!w) return '<div class="cal-tot cal-tot-day"></div>';
    var km = w.hasKm ? num(w.km) + ' km' : '', run = Calc.fmtMinutes(w.run), pct = w.run ? Math.round(w.work / w.run * 100) : 0;
    var q = Calc.fmtMinutes(Math.round(w.work));
    return '<div class="cal-tot cal-tot-day" title="' + esc(t('week', { n: w.index }) + (w.phase ? ' · ' + t('phase_' + w.phase) : '') + ' · ' + t('runWeek', { d: run }) +
      (w.total !== w.run ? ' (' + t('withPpg', { d: Calc.fmtMinutes(w.total) }) + ')' : '') + ' · ' + t('qualMin', { d: q }) + ' (' + pct + ' %)' +
      (km ? ' · ' + t('kmTarget', { d: km }) : '') + ' · ' + t('load', { n: num(w.load) })) + '">' +
      // Phase of the row (the plan week of its first session): full name, short on a phone
      (w.phase ? '<span class="phase phase-' + w.phase + ' cal-ph"><span class="full">' + esc(t('phc_' + w.phase)) + '</span><span class="short">' + esc(t('phs_' + w.phase)) + '</span></span>' : '') +
      '<b><span class="full">' + esc(run) + '</span><span class="short">' + esc(run.replace(/\s+/g, '')) + '</span><span class="cal-lw"> ' + esc(t('calRun')) + '</span></b>' +
      '<span class="cal-thr"><span class="full">' + esc(q) + '</span><span class="short">' + esc(q.replace(/\s+/g, '')) + '</span><span class="cal-lw"> ' + esc(t('calQual')) + '</span> <span class="cal-pct">(' + pct + ' %)</span></span>' +
      (km ? '<span class="cal-km">' + esc(km) + '</span>' : '') +
      '<span class="cal-load"><span class="cal-lw">' + esc(t('calLoad')) + ' </span>' + esc(num(w.load)) + '</span></div>';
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
    for (var i = 0; label && i < n; i++) {
      if (i % every && i !== n - 1) continue;
      g += '<text x="' + (L + gw * (i + 0.5)) + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + esc(label(i)) + '</text>';
    }
    return g;
  }
  /** F45: the plan week holding today, or -1 before the plan starts and after the race. */
  function liveWeek(plan) {
    var w = plan.weeks, today = todayIso();
    if (!w.length || today < w[0].firstDay || today > w[w.length - 1].end) return -1;
    return curWeekIndex(plan);
  }
  /** F45: week labels on two lines, "W4" and the week's first day; thinned out to fit, the current week always shown. */
  function weekAxis(weeks, L, gw, H, cur) {
    var every = Math.max(1, Math.ceil(42 / gw)), shown = cur >= 0 ? [cur] : [], g = '';
    for (var i = 0; i < weeks.length; i++) {
      if (i === cur || (i % every && i !== weeks.length - 1)) continue;
      if (shown.every(function (j) { return Math.abs(i - j) >= every; })) shown.push(i);
    }
    shown.forEach(function (i) {
      var x = (L + gw * (i + 0.5)).toFixed(1), c = i === cur ? ' ax-cur' : '';
      g += '<text x="' + x + '" y="' + (H - 21) + '" class="ax' + c + '" text-anchor="middle">' + esc((LANG === 'fr' ? 'S' : 'W') + weeks[i].index) + '</text>' +
        '<text x="' + x + '" y="' + (H - 8) + '" class="ax ax-date' + c + '" text-anchor="middle">' + esc(fmtShort(weeks[i].firstDay)) + '</text>';
    });
    return g;
  }
  /** F45: the current week's column, framed over the phase bands (drawn under the data) ... */
  function curColumn(cur, L, gw, T, ih) {
    return cur < 0 ? '' : '<rect class="cur-col" x="' + (L + gw * cur + 1).toFixed(1) + '" y="' + (T - 18) + '" width="' + Math.max(0, gw - 2).toFixed(1) +
      '" height="' + (ih + 18) + '" rx="4"/>';
  }
  /** ... and its "This week" pill on top of the phase strip (drawn last). */
  function pillBox(cur, L, gw, xMax) {
    if (cur < 0) return null;
    var w = t('chartNow').length * 5.8 + 14;
    return { x: Math.max(L, Math.min(xMax - w, L + gw * (cur + 0.5) - w / 2)), w: w };
  }
  function curPill(cur, L, gw, T, xMax) {
    if (cur < 0) return '';
    var lbl = t('chartNow'), b = pillBox(cur, L, gw, xMax), w = b.w, x = b.x;
    return '<rect class="cur-pill" x="' + x.toFixed(1) + '" y="' + (T - 19) + '" width="' + w.toFixed(1) + '" height="15" rx="7.5"/>' +
      '<text class="cur-pill-t" x="' + (x + w / 2).toFixed(1) + '" y="' + (T - 8) + '" text-anchor="middle">' + esc(lbl) + '</text>';
  }
  function weekSpan(w) { return t('week', { n: w.index }) + ' (' + fmtShort(w.firstDay) + ' – ' + fmtShort(w.end) + ')'; }
  function legendHtml() {
    return '<div class="legend"><span><i style="background:' + C_PLAN + '"></i>' + esc(t('trPlanned')) + '</span><span><i style="background:' + C_ACT + '"></i>' + esc(t('trActual')) + '</span></div>';
  }
  /* Phase bands behind a weekly chart: general, specific, taper (race week included), light green getting
     darker towards the race, with the phase name in a header strip above the plot (needs T ≥ 20). */
  var PHASE_FILL = { general: '#eef7f1', specific: '#dbeee2', taper: '#c5e3cf' };
  function phaseBands(phases, L, gw, T, ih, avoid) {
    var bands = [], cur = null;
    phases.forEach(function (ph, i) {
      ph = ph === 'race' ? 'taper' : PHASE_FILL[ph] ? ph : 'general';
      if (cur && cur.ph === ph) cur.to = i; else bands.push(cur = { ph: ph, from: i, to: i });
    });
    return bands.map(function (b) {
      var x = L + gw * b.from, w = gw * (b.to - b.from + 1), full = t('phc_' + b.ph), short = t('phs_' + b.ph);
      var lbl = w >= full.length * 7.5 + 8 ? full : w >= short.length * 7.5 + 6 ? short : ''; // ~7.5 px per capital at 10 px
      var lx = x + w / 2;
      // F45: the "This week" pill sits on the strip: the phase name moves to the band's free side, or goes
      if (lbl && avoid && lx + lbl.length * 3.75 > avoid.x && lx - lbl.length * 3.75 < avoid.x + avoid.w) {
        var left = [x, Math.min(x + w, avoid.x)], right = [Math.max(x, avoid.x + avoid.w), x + w];
        var side = right[1] - right[0] >= left[1] - left[0] ? right : left, room = side[1] - side[0];
        var fit = room >= full.length * 7.5 + 8 ? full : room >= short.length * 7.5 + 6 ? short : '';
        lbl = fit; lx = (side[0] + side[1]) / 2;
      }
      return '<rect x="' + (x + 1).toFixed(1) + '" y="' + (T - 18) + '" width="' + Math.max(0, w - 2).toFixed(1) + '" height="' + (ih + 18) +
        '" rx="4" fill="' + PHASE_FILL[b.ph] + '"><title>' + esc(t('phc_' + b.ph)) + '</title></rect>' +
        (lbl ? '<text x="' + lx.toFixed(1) + '" y="' + (T - 6) + '" class="phlbl" text-anchor="middle">' + esc(lbl) + '</text>' : '');
    }).join('');
  }
  /* Distance & time per week: target km on the left axis, running time and quality time on the right axis.
     Both axes share the same 4 gridlines (each picks a round step so that 4 steps cover its maximum). */
  var C_KM = '#257de0', C_RUN = '#f47230', C_QUAL = '#00b894';
  function stepFor(max, steps) {
    for (var i = 0; i < steps.length; i++) if (steps[i] * 4 >= max) return steps[i];
    return Math.ceil(max / 4 / steps[steps.length - 1]) * steps[steps.length - 1];
  }
  function fmtAxisMin(m) { return m === 0 ? '0' : m % 60 ? Math.floor(m / 60) + ' h ' + pad2(m % 60) : (m / 60) + ' h'; }
  function pad2(v) { return (v < 10 ? '0' : '') + v; }
  function volChartHtml(plan, W) {
    var weeks = plan.weeks, n = weeks.length;
    var D = weeks.map(function (w) { var r = weekRun(w); return { index: w.index, km: w.km, run: r.run, work: r.work, pct: r.pct }; });
    var hasKm = D.every(function (d) { return typeof d.km === 'number'; });
    var H = 242, L = hasKm ? 40 : 12, R = 50, B = 38, T = 22, ih = H - T - B, pw = W - L - R, gw = pw / n, cur = liveWeek(plan);
    var kStep = stepFor(Math.max.apply(null, D.map(function (d) { return d.km || 0; })), [2, 5, 10, 15, 20, 25, 30, 40, 50]);
    var mStep = stepFor(Math.max.apply(null, D.map(function (d) { return d.run; })), [15, 30, 45, 60, 90, 120, 150, 180]);
    var g = phaseBands(weeks.map(function (w) { return w.phase; }), L, gw, T, ih, pillBox(cur, L, gw, L + pw)) + curColumn(cur, L, gw, T, ih);
    for (var k = 0; k <= 4; k++) {
      var y = T + ih - ih * k / 4;
      g += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + y + '" y2="' + y + '" class="grid' + (k ? '' : ' base') + '"/>';
      if (hasKm) g += '<text x="' + (L - 6) + '" y="' + (y + 4) + '" class="ax" text-anchor="end">' + esc(num(kStep * k)) + '</text>';
      g += '<text x="' + (L + pw + 6) + '" y="' + (y + 4) + '" class="ax">' + esc(fmtAxisMin(mStep * k)) + '</text>';
    }
    // Axis titles: which axis is which
    if (hasKm) g += '<text x="' + (L - 6) + '" y="' + (T - 10) + '" class="ax ax-t" text-anchor="end">km</text>';
    g += '<text x="' + (L + pw + 6) + '" y="' + (T - 10) + '" class="ax ax-t">' + esc(t('volDurAxis')) + '</text>';
    g += weekAxis(weeks, L, gw, H, cur);

    var series = [];
    if (hasKm) series.push({ key: 'km', max: kStep * 4, color: C_KM, label: t('trKmCol') });
    series.push({ key: 'run', max: mStep * 4, color: C_RUN, label: t('trRunCol') });
    series.push({ key: 'work', max: mStep * 4, color: C_QUAL, label: t('trQualCol') });
    var starts = [];
    series.forEach(function (s) {
      var p = D.map(function (d, i) { return [L + gw * (i + 0.5), T + ih - ih * d[s.key] / s.max]; });
      g += '<polyline points="' + p.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') +
        '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      g += '<circle cx="' + p[n - 1][0].toFixed(1) + '" cy="' + p[n - 1][1].toFixed(1) + '" r="4" fill="' + s.color + '" stroke="#fff" stroke-width="2"/>';
      if (cur >= 0 && cur !== n - 1) g += '<circle cx="' + p[cur][0].toFixed(1) + '" cy="' + p[cur][1].toFixed(1) + '" r="5" fill="' + s.color + '" stroke="#fff" stroke-width="2"/>';
      s.p = p;
      starts.push({ x: p[0][0], p: p, label: s.label, color: s.color });
    });
    // Quality share (quality time / running time) under each point of the quality line,
    // thinned out when the weeks are too narrow for the text.
    // All below the line when each one has room above the baseline, otherwise all above it.
    var pq = series[series.length - 1].p, every2 = Math.max(1, Math.ceil(30 / gw)), pctAbove = {};
    var below = pq.every(function (q, i) { return i % every2 || q[1] + 15 <= T + ih - 3; });
    D.forEach(function (d, i) {
      if (i % every2) return;
      if (!below) pctAbove[i] = true;
      g += '<text x="' + pq[i][0].toFixed(1) + '" y="' + (below ? pq[i][1] + 15 : pq[i][1] - 7).toFixed(1) + '" class="vlbl halo" text-anchor="middle">' + d.pct + ' %</text>';
    });
    // Direct labels at the start of each line, over the weeks the text spans: above the line,
    // or below it when another line runs just above.
    starts.forEach(function (e) {
      var x2 = e.x + e.label.length * 7.5;
      var span = function (pp) { return pp.filter(function (q) { return q[0] <= x2 + gw / 2; }).map(function (q) { return q[1]; }); };
      var mean = function (ys) { return ys.reduce(function (a, v) { return a + v; }, 0) / ys.length; };
      var own = span(e.p), top = Math.min.apply(null, own), low = Math.max.apply(null, own);
      var crowded = starts.some(function (o) {
        if (o === e) return false;
        var ys = span(o.p);
        return mean(ys) < mean(own) && top - Math.max.apply(null, ys) < 20; // runs above, closer than a text line
      });
      var y = crowded ? Math.min(low + 17, T + ih - 4) : Math.max(top - 7, T + 10);
      // The quality name goes one line higher when quality % labels sit above the line under it
      if (e.p === pq && !crowded && e.p.some(function (q, i) { return pctAbove[i] && q[0] <= x2 + gw / 2; })) y = Math.max(top - 19, T + 10);
      g += '<text x="' + (e.x - 4).toFixed(1) + '" y="' + y.toFixed(1) + '" class="dlbl halo" style="fill:' + e.color + '">' + esc(e.label) + '</text>';
    });
    // Hover: one point per line and per week, each with its own tooltip (the dot shows on hover).
    series.forEach(function (s) {
      D.forEach(function (d, i) {
        var val = s.key === 'km' ? num(d.km) + ' km' : s.key === 'run' ? Calc.fmtMinutes(d.run) :
          Calc.fmtMinutes(Math.round(d.work)) + ' (' + d.pct + ' % ' + t('volOfRun') + ')';
        var cx = s.p[i][0].toFixed(1), cy = s.p[i][1].toFixed(1);
        g += '<g class="pt"><circle class="pt-hit" cx="' + cx + '" cy="' + cy + '" r="8"/><circle class="pt-dot" cx="' + cx + '" cy="' + cy +
          '" r="4" fill="' + s.color + '"/><title>' + esc(weekSpan(weeks[i]) + ' · ' + s.label + (LANG === 'fr' ? ' : ' : ': ') + val) + '</title></g>';
      });
    });
    var leg = series.map(function (s) {
      return '<span><i style="background:' + s.color + '"></i>' + esc(s.label) + ' <span class="muted">(' + esc(t(s.key === 'km' ? 'volLeft' : 'volRight')) + ')</span></span>';
    }).join('');
    g += curPill(cur, L, gw, T, L + pw);
    return '<h3 class="sec">' + esc(t('volTitle')) + '</h3><div class="legend">' + leg + '</div>' +
      '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('volTitle')) + '">' + g + '</svg>';
  }
  function trackHtml(plan) {
    var S = Track.series(plan, state.feedback), n = S.length;
    // Drawn at the panel's real width so text stays at its true size.
    var W = Math.max(300, Math.min(900, ($('#result').clientWidth || 680) - 42)), H = 240, L = 48, B = 38, T = 28, ih = H - T - B, gw = (W - L) / n, cur = liveWeek(plan);
    var anyRated = S.some(function (x) { return x.rated; });
    var lastRated = -1;
    S.forEach(function (x, i) { if (x.rated) lastRated = i; });
    var tip = function (x) {
      return weekSpan({ index: x.index, firstDay: x.start, end: x.end }) + ' · ' + t('trPlanned') + ' ' + num(x.planned) + ' · ' + t('trActual') + ' ' + (x.rated ? num(x.actual) : '–') +
        ' · ' + t('trDone') + ' ' + x.done + '/' + x.count;
    };

    // Weekly bars: planned and actual side by side, 2px gap.
    var max = niceMax(Math.max.apply(null, S.map(function (x) { return Math.max(x.planned, x.actual); })));
    var bw = Math.max(3, Math.min(16, (gw - 8) / 2 - 1));
    var bars = phaseBands(S.map(function (x) { return x.phase; }), L, gw, T, ih, pillBox(cur, L, gw, W)) + curColumn(cur, L, gw, T, ih) + chartFrame(max, W, H, L, B, T, n, null) +
      weekAxis(plan.weeks, L, gw, H, cur);
    S.forEach(function (x, i) {
      var cx = L + gw * (i + 0.5), hp = ih * x.planned / max, ha = ih * x.actual / max;
      bars += '<path d="' + topRounded(cx - bw - 1, T + ih - hp, bw, hp, 4) + '" fill="' + C_PLAN + '"/>';
      if (x.rated) bars += '<path d="' + topRounded(cx + 1, T + ih - ha, bw, ha, 4) + '" fill="' + C_ACT + '"/>';
      bars += '<rect class="hit" x="' + (L + gw * i) + '" y="' + T + '" width="' + gw + '" height="' + ih + '"><title>' + esc(tip(x)) + '</title></rect>';
    });

    var tot = S[n - 1], doneN = S.reduce(function (a, x) { return a + x.done; }, 0), cnt = S.reduce(function (a, x) { return a + x.count; }, 0);
    var h = anyRated ? '<p>' + esc(t('trSummary', { a: num(tot.cumActual), p: num(tot.cumPlanned), pct: Math.round(tot.cumActual / tot.cumPlanned * 100), d: doneN, n: cnt })) + '</p>'
      : '<div class="box ok">' + esc(t('trEmpty')) + '</div>';
    bars += curPill(cur, L, gw, T, W);
    h += '<h3 class="sec">' + esc(t('trWeek')) + '</h3>' + legendHtml() +
      '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(t('trWeek')) + '">' + bars + '</svg>';
    h += volChartHtml(plan, W);
    // Per week: running time (no PPG), quality minutes (share of running), target km, then the load columns.
    h += '<div class="scroll-x"><table class="t"><tr><th>' + esc(t('trWeekCol')) + '</th><th>' + esc(t('trRunCol')) + '</th><th>' + esc(t('trQualCol')) +
      '</th><th>' + esc(t('trKmCol')) + '</th><th>' + esc(t('trLoadPCol')) + '</th><th>' + esc(t('trLoadACol')) +
      '</th><th>' + esc(t('trDone')) + '</th><th>' + esc(t('trCum')) + '</th></tr>';
    S.forEach(function (x, i) {
      var r = weekRun(plan.weeks[i]);
      h += '<tr' + (i === cur ? ' class="cur-row"' : '') + '><td><span class="nw">' + esc(t('week', { n: x.index })) + '</span> <span class="muted nw">' + esc(fmtShort(x.start)) + '</span></td><td class="nw">' + esc(Calc.fmtMinutes(r.run)) +
        '</td><td class="nw">' + esc(Calc.fmtMinutes(Math.round(r.work))) + ' <span class="muted">(' + r.pct + ' %)</span></td><td class="nw">' + esc(fmtKm(plan.weeks[i]) || '–') +
        '</td><td>' + num(x.planned) + '</td><td>' +
        (x.rated ? '<b>' + num(x.actual) + '</b>' : '–') + '</td><td>' + x.done + '/' + x.count + '</td><td class="muted">' + num(x.cumPlanned) +
        (i <= lastRated ? ' / <b>' + num(x.cumActual) + '</b>' : '') + '</td></tr>';
    });
    return h + '</table></div>';
  }
  /** "Progress" tab: paces & HR, load, check-ins every 3 weeks, then re-test. */
  /** F41 "Progress": my three everyday paces first; then three folded blocks (all paces, my load, check-ins and tests),
   *  each kept open or closed as the runner left it. */
  function progressHtml(plan) {
    var b = best(), checks = checksListHtml(plan), tests = '';
    if (checks) tests += '<h3 class="sec">' + esc(t('chkList')) + '</h3>' + checks + checkHtml(plan);
    if (b) tests += '<h3 class="sec">' + esc(t('rtTitle')) + '</h3>' + retestHtml(b);
    tests += '<h3 class="sec">' + esc(t('etTitle')) + '</h3>' + etestHtml(); // F31
    var folds = [['paces', t('allPaces'), t('allPacesSub'), pacesHtml()], ['load', t('myLoad'), t('myLoadSub'), trackHtml(plan)],
      ['tests', t('checksTests'), t('checksTestsSub'), tests]];
    return myPacesHtml() + folds.map(function (f) {
      return '<details class="prog-fold" id="prog-' + f[0] + '"' + keepOpen('prog-' + f[0], false) + '><summary><span class="pf-t">' + esc(f[1]) + '</span>' +
        '<span class="pf-s">' + esc(f[2]) + '</span></summary><div class="pf-body">' + f[3] + '</div></details>';
    }).join('');
  }
  /** F41: easy pace (and HR), tempo 3′ / 6′ / 10′, LT2 (and HR): what the sessions use every week. */
  function myPacesHtml() {
    var b = best();
    if (!b) return '';
    var rt = lastRetest(), pc = Calc.paces(rt ? rt.vdot : b.used.vdot), hr = Calc.heartRates(hrProfile());
    function rep(sec) {
      var r = pc.tempo.filter(function (x) { return x.sec === sec; })[0];
      return r ? P(r.mid) : '–';
    }
    var rows = [
      [t('mpEasy'), P(pc.easyFast) + '–' + P(pc.easySlow), hr ? hr.zones.easy[0] + '–' + hr.zones.easy[1] + ' bpm' : ''],
      [t('mpTempo'), rep(180) + ' / ' + rep(360) + ' / ' + rep(600), ''],
      [t('mpLt2'), P(pc.lt2), hr ? hr.lt2 + ' bpm' : '']
    ];
    return '<section class="box my-paces"><h2 class="prog-h">' + esc(t('myPaces')) + '</h2>' + rows.map(function (r) {
      return '<div class="mp-row"><span class="mp-k">' + esc(r[0]) + '</span><span class="mp-v"><b>' + esc(r[1]) + '</b> <small>/km</small></span>' +
        '<span class="mp-hr muted">' + esc(r[2]) + '</span></div>';
    }).join('') + '</section>';
  }
  /** F20: every level-up check of the plan, with its status. */
  function checksListHtml(plan) {
    var list = Track.checkIns(plan), today = todayIso();
    if (!list.length) return '';
    var h = '<p class="muted small">' + esc(t('chkIntro')) + '</p><div class="scroll-x"><table class="t">';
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
    // While editing, "Update my plan" in the form already says it; following the plan, it only shows for older data.
    var msg = !state.plan ? '' : state.planKey !== inputsKey() ? (editing ? '' : t('outdated')) : state.plan.model !== Plan.MODEL ? t('outdatedModel') : '';
    el.innerHTML = msg
      ? '<div class="box warn">' + esc(msg) + ' <button type="button" class="btn-ghost" data-action="build">' + esc(t('rebuild')) + '</button></div>'
      : '';
  }

  /** F36: how the plan starts near the current weekly time (shorter easy runs, a quality session or a run fewer). */
  function rampHtml(plan) {
    var r = plan.ramp;
    if (!r || r.cur === null) return '';
    var parts = [];
    if (r.eStart < r.eDefault) parts.push(t('rampE', { e: Calc.fmtMinutes(r.eStart), d: Calc.fmtMinutes(r.eDefault) }));
    if (!parts.length) return '';
    return '<div class="box info">' + esc(t('rampIntro', { cur: Calc.fmtMinutes(r.cur), list: parts.join(t('rampSep')) })) + '</div>';
  }
  /** Top of the Plan tab, the same in Month and List: title, week pattern, warnings, load check. */
  function planHeadHtml(plan) {
    var total = plan.weeks.reduce(function (a, w) { return a + w.total; }, 0);
    var title = state.race.name ? esc(state.race.name) : esc(t('d' + plan.raceKey));
    var h = '<div class="summary"><h2>' + title + '</h2><span class="muted">' +
      esc(t('planSummary', { weeks: plan.weeks.length, start: fmtDate(plan.startDate), race: fmtDate(plan.raceDate) })) +
      '</span><span class="muted">' + esc(t('totalTime', { t: Calc.fmtMinutes(total) })) + '</span></div>';

    var warns = []; // (sessions moved onto the runner's days: no banner, the plan just shows them there)
    plan.warnings.forEach(function (w) {
      if (w.code === 'daysRules') warns.push(t('w_daysRules', { rules: w.rules.map(function (r) { return t('rule_' + r); }).join(', ') }));
      else if (w.code === 'maxBelowTemplate') warns.push(t('w_maxBelowTemplate', { min: Calc.fmtMinutes(w.min) }));
      else if (w.code === 'aboveCurrent') warns.push(t(w.runs > 2 ? 'w_aboveCurrent' : 'w_aboveCurrent2', { run: Calc.fmtMinutes(w.run), cur: Calc.fmtMinutes(w.cur) }));
      else warns.push(t('w_' + w.code, { n: w.week }));
    });
    if (plan.weeks.some(function (w) { return w.ppgShort; })) warns.push(t('w_ppgShort'));
    var issues = (plan.issues || []).filter(function (i) { return i.code !== 'overMax'; });
    if (issues.length) warns.push(t('qualityWarn', { list: issues.map(function (i) { return t('q_' + i.code, { n: i.week }); }).join(', ') }));
    // F41: every remark of the plan in one folded banner, with the week pattern and the load summary
    // (open by default when one of them is a warning; then kept as the runner left it)
    var notes = warns.map(function (w) { return '<div class="box warn">' + esc(w) + '</div>'; });
    var ramp = rampHtml(plan);
    if (ramp) notes.push(ramp);
    if (plan.hilly && Track.sessions(plan).some(function (s) { return s.type === 'X'; })) notes.push('<div class="box ok">' + esc(t('hillyPlan')) + '</div>');
    var eb = enduranceBoxHtml(plan);
    if (eb) notes.push(eb);
    // Long runs: peak below the advised one for the distance, or faster rises to reach it (PRD › Long runs)
    var lg = plan.long, dn = t('d' + plan.raceKey).toLowerCase();
    if (lg && lg.limit === 'time') notes.push('<div class="box info">' + esc(t('longPeakTime', { p: Calc.fmtMinutes(lg.peak), c: Calc.fmtMinutes(lg.planned), m: Calc.fmtMinutes(maxWeekly() || 0) })) + '</div>');
    else if (lg && lg.limit === 'load') notes.push('<div class="box info">' + esc(t('longPeakLoad', { p: Calc.fmtMinutes(lg.peak), c: Calc.fmtMinutes(lg.planned) })) + '</div>');
    else if (lg && lg.peak < lg.cap) notes.push('<div class="box info">' + esc(t('longPeakLow', { p: Calc.fmtMinutes(lg.peak), c: Calc.fmtMinutes(lg.cap), dist: dn })) + '</div>');
    if (lg && lg.nAcc) notes.push('<div class="box info">' + esc(t(lg.nAcc === 1 ? 'longFastOne' : 'longFast', { k: lg.nAcc, c: Calc.fmtMinutes(Math.min(lg.peak, lg.cap)) })) + '</div>');
    var n = notes.length, bad = warns.length > 0 || notes.some(function (x) { return x.indexOf('box warn') >= 0; });
    var title = n > 1 ? t('planNotes', { n: n }) : n === 1 ? t('planNotes1') : t('planNotes0');
    return h + '<details class="plan-notes' + (bad ? ' has-warn' : '') + '"' + keepOpen('notes', bad) + '><summary>' + (bad ? '<span class="pn-dot" aria-hidden="true">!</span>' : '') +
      esc(title) + '</summary><div class="pn-body">' + notes.join('') + weekLineHtml(plan) + loadHtml(plan) + '</div></details>';
  }
  /** F31: the endurance index of the plan and what it changes (5k / 10k: the specific phase; half / marathon: nothing yet). */
  function enduranceBoxHtml(plan) {
    var en = plan.endurance;
    if (!en || (!en.applies && en.index === null)) return '';
    var h;
    if (en.index === null) h = t('ePlanNone');
    else h = t('ePlan', { i: en.index, p: t('eProf_' + en.profile), src: t(eSrcKey(en.source)) }) + ' ' +
      (en.applies ? t('eDoes_' + en.profile) : t('eNoEffect'));
    // The latest 3′ + 12′ test of the plan, when it changed the index
    var last = state.journal.etests.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
    if (last) h += ' ' + t('ePlanRetest', { d: fmtShort(last.date), i: last.index, p: t('eProf_' + Calc.eProfile(last.index)), from: fmtShort(Plan.weekAfter(last.date)) });
    // FR short months end with a dot ("14 déc.") before the sentence's own dot
    return '<div class="box info">' + esc(h.replace(/\.\.$/, '.')) + '</div>';
  }
  /** List view: the weeks. */
  function planHtml(plan) {
    var h = '';
    // This week is open and marked (F38: the view opens on it); the others are folded (open on tap, kept open while the page lives).
    var cur = curWeekIndex(plan);
    plan.weeks.forEach(function (w, i) { h += weekHtml(w, i === cur, i === cur && plan.weeks[i].start <= todayIso()); });
    return h;
  }
  function curWeekIndex(plan) {
    var today = todayIso(), cur = 0;
    while (cur < plan.weeks.length - 1 && plan.weeks[cur].end < today) cur++;
    return cur;
  }
  /** F38: bring this week to the top of the screen (when the "Weeks" view is shown). */
  function scrollToCurWeek() {
    var el = $('#result details.week.is-cur') || $('#result details.week[open]');
    if (el) el.scrollIntoView({ block: 'start' });
  }
  /** Folded blocks (weeks, load, rotation hint): open by default or as the runner left them. */
  var uiOpen = {};
  function keepOpen(key, byDefault) {
    var o = uiOpen[key] === undefined ? byDefault : uiOpen[key];
    return ' data-keep="' + esc(key) + '"' + (o ? ' open' : '');
  }

  /** Mon–Sun grid of a week pattern. map: Plan map; ppg: { weekday: truthy } (on a run day = "+ PPG" after it). */
  function weekGridHtml(map, ppg, hilly) {
    var cells = '';
    for (var d = 0; d < 7; d++) {
      // General phase: the X-session day is a third tempo (X in the specific phase only); tempo reps change week to week
      var x = map[d], isX = x && x[0] === 'X', p = ppg[d];
      var f = x && x[1] && x[0] !== 'T' && !isX ? Plan.FORMATS[Plan.hillFormat(x[1], hilly)] : null;
      var main = x || p ? (x ? (isX ? 'T' : x[0]) : 'PPG') : 'rest';
      // Full name, or the short one on a phone ("Foot.", "SL")
      var nm = function (k) { return '<span class="full">' + esc(t('n_' + k)) + '</span><span class="short">' + esc(t('s_' + k)) + '</span>'; };
      cells += '<div class="wk-d"><span class="wk-n">' + esc(t('wd' + d)) + '</span><span class="tag tag-' + main + '">' +
        (main === 'rest' ? esc(t('n_rest')) : nm(main)) + '</span>' + (f ? '<small>' + esc(f.reps + '×' + fmtLen(f.dur)) + '</small>' : isX ? '<small>' + esc(t('xSpecShort')) + '</small>' : '') +
        (x && p ? '<span class="tag tag-PPG" title="' + esc(t('afterRun')) + '">+ ' + nm('PPG') + '</span>' : '') + '</div>';
    }
    var hasX = map.some(function (x) { return x && x[0] === 'X'; });
    return '<div class="wk">' + cells + '</div>' + (hasX ? '<p class="muted small">' + esc(t('xSpecNote')) + '</p>' : '');
  }
  /** F19 in the form (step 3): the week these settings give, live, with "Another rotation" (applied by "Build / Update my plan"). */
  var rotCount = 1;
  function renderRotPreview() {
    var el = $('#rotPreview'), p = state.prefs;
    if (!el) return;
    if (!p.days.some(Boolean)) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    var v = Plan.weekPreview({ runs: p.runs, option: p.option, avail: p.days, rotation: +p.rotation || 0, ppg: p.ppg,
      ppgDouble: p.ppgMode === 'double', dplus: state.race.dplus, raceKey: state.race.distance, tier: effTier() });
    var h = '<div class="rot-head"><strong>' + esc(t('rotTitle')) + '</strong></div>';
    if (v.error) { rotCount = 1; el.innerHTML = h + '<p class="muted small">' + esc(t('errDays', { n: v.need || p.runs })) + '</p>'; return; }
    rotCount = v.count;
    h += weekGridHtml(v.map, v.ppg, v.hilly);
    h += v.count > 1
      ? '<div class="rot-nav"><button type="button" class="btn-outline small" data-rot="prev" aria-label="' + esc(t('rotPrev')) + '">‹</button>' +
        '<button type="button" class="btn-primary small" data-rot="next">' + esc(t('rotNext')) + ' ›</button>' +
        '<span class="muted small">' + esc(t(v.index ? 'rotCount' : 'rotAdvised', { i: v.index + 1, n: v.count })) + '</span>' +
        (v.index ? '<button type="button" class="link small" data-rot="first">' + esc(t('rotBack')) + '</button>' : '') + '</div>'
      : '<p class="muted small">' + esc(t('rotNone')) + '</p>';
    if (v.issues && v.issues.length) h += '<div class="box warn">' + esc(t('w_daysRules', { rules: v.issues.map(function (r) { return t('rule_' + r); }).join(', ') })) + '</div>';
    if (editing && editSnap && rotLater(editSnap.prefs)) h += '<p class="rot-later">' + esc(t('rotLater', { d: longDay(rotFrom()) })) + '</p>';
    h += '<details class="rot-why"><summary>' + esc(t('rotWhy')) + '</summary><p class="muted small rot-hint">' + esc(t('rotHint')) +
      (Object.keys(v.ppg).length ? ' ' + esc(t('rotPpg')) : '') + '</p></details>';
    var open = el.querySelector('.rot-why[open]');
    el.innerHTML = h;
    if (open) el.querySelector('.rot-why').open = true;
  }
  /** In the plan: the week pattern on one line, with "Change" (opens "Edit my plan" on it). */
  function weekLineHtml(plan) {
    if (!plan.map) return '';
    // From the latest change (rotation or one more run), PPG as placed in a full week of the general phase
    var last = state.journal.levelUps.concat(state.journal.rotChanges).reduce(function (m, u) { return u.from > m ? u.from : m; }, '');
    var full = plan.weeks.filter(function (w) { return w.phase !== 'race' && w.firstDay === w.start && w.start >= last; });
    var ref = full.filter(function (w) { return w.phase === 'general'; })[0] || full[0], ppg = {};
    if (ref) ref.sessions.forEach(function (s) { if (s.type === 'PPG') ppg[s.wd] = true; });
    var items = '';
    for (var d = 0; d < 7; d++) {
      var x = plan.map[d], f = x && x[1] && x[0] !== 'T' ? Plan.FORMATS[Plan.hillFormat(x[1], plan.hilly)] : null;
      if (!x && !ppg[d]) continue;
      items += '<span class="wl-d"><b>' + esc(t('wd' + d)) + '</b> <span class="tag tag-' + (x ? x[0] : 'PPG') + '"' +
        (x && x[0] === 'X' ? ' title="' + esc(t('xSpecTip')) + '"' : '') + '>' + esc(t('s_' + (x ? x[0] : 'PPG'))) +
        (f ? ' ' + esc(f.reps + '×' + fmtLen(f.dur)) : '') + (x && ppg[d] ? ' + ' + esc(t('s_PPG')) : '') + '</span></span>';
    }
    var later = last > todayIso() && state.journal.rotChanges.some(function (u) { return u.from === last; });
    return '<div class="week-line plan-info"><span class="wl-t">' + esc(t('weekLine')) + (later ? ' <span class="muted">(' + esc(t('weekLineFrom', { d: fmtShort(last) })) + ')</span>' : '') + '</span>' +
      items + '<button type="button" class="link small" data-action="editWeek">' + esc(t('editWeek')) + '</button></div>';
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
    // One line; the figures on tap (open by default when something is off).
    return '<details class="box fold plan-info ' + (bad ? 'warn' : 'ok') + '"' + keepOpen('load', bad) + '><summary><strong>' + esc(t(bad ? 'loadTitleBad' : 'loadTitle')) + '</strong></summary>' +
      '<ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></details>';
  }

  /** F38 "Weeks" view: a week = its head (dates, phase, three chips: running time, km, quality minutes),
   *  a line with the load and the quality share, then one row a day — rest days included. A row opens the session;
   *  its box marks it done. */
  function weekHtml(w, open, isCur) {
    var change = typeof w.loadChange === 'number' ? ' (' + pct(w.loadChange) + ')' : '', wr = weekRun(w);
    var chips = [t('runWeek', { d: Calc.fmtMinutes(wr.run) })];
    if (fmtKm(w)) chips.push(fmtKm(w));
    chips.push(t('qualMin', { d: Calc.fmtMinutes(Math.round(wr.work)) }));
    var h = '<details class="week' + (isCur ? ' is-cur' : '') + '" data-week="' + w.index + '"' + keepOpen('w' + w.index + '|' + w.start, open) + '><summary class="week-head"><div><span class="title">' + esc(t('week', { n: w.index })) + '</span>' +
      '<span class="dates">' + esc(fmtShort(w.firstDay)) + ' – ' + esc(fmtShort(w.end)) + '</span>' +
      (isCur ? ' <span class="pill wk-cur">' + esc(t('wkThis')) + '</span>' : '') + '</div>' +
      '<span class="phase phase-' + w.phase + '">' + esc(t('phase_' + w.phase)) + '</span>' +
      (w.levelUp ? '<span class="pill pill-up">' + esc(t('wkLevelUp', { n: w.levelUp })) + '</span>' : '') +
      (w.newPaces ? '<span class="pill pill-up">' + esc(t('wkNewPaces')) + '</span>' : '') +
      (w.newRotation ? '<span class="pill pill-up">' + esc(t('wkNewRotation')) + '</span>' : '') +
      '<span class="wk-chips">' + chips.map(function (c) { return '<span class="wk-chip">' + esc(c) + '</span>'; }).join('') + '</span></summary>' +
      '<p class="wk-more muted">' + esc(t('load', { n: num(w.load) }) + change + ' · ' + t('qualPct', { p: wr.pct }) + ' · ' + t('withPpg', { d: Calc.fmtMinutes(w.total) })) + '</p>';
    var start = Plan.toDate(w.start), first = Plan.toDate(w.firstDay), today = todayIso();
    for (var o = 0; o < 7; o++) {
      var d = Plan.addDays(start, o);
      if (d < first) continue;
      var ds = Plan.iso(d);
      var day = esc(t('wd' + Plan.weekday(d)) + ' ' + d.getDate()), dayCls = ds === today ? ' is-today' : '';
      var list = w.sessions.filter(function (s) { return s.date === ds; });
      if (!list.length) {
        h += '<div class="sess rest' + dayCls + '"><span class="day">' + day + '</span><span class="tag tag-rest">' + esc(t('n_rest')) + '</span></div>';
      }
      list.forEach(function (s) {
        var done = Track.isDone(state.feedback, s), id = esc(Track.sid(s));
        h += '<div class="sess' + (done ? ' is-done' : '') + dayCls + '" data-sid="' + id + '">' +
          '<button type="button" class="sess-open" data-open="' + id + '"><span class="day">' + day + '</span><span class="tag tag-' + calType(s) + '">' +
          esc(t('n_' + s.type)) + '</span><span class="what">' + esc(shortText(s)) +
          (Track.isSkipped(state.feedback, s) ? ' <span class="adapted skip">' + esc(t('wkSkip')) + '</span>' : '') +
          (s.adapted ? ' <span class="adapted" title="' + esc(t('adaptedNote')) + '">↓ ' + esc(t('adaptedShort')) + '</span>' : '') +
          (s.adjusted ? ' <span class="adapted adj" title="' + esc(t('adjustedNote')) + '">✎ ' + esc(t('adjustedShort')) + '</span>' : '') +
          (s.assim ? ' <span class="adapted assim" title="' + esc(t('assimNote')) + '">' + esc(t('assimBadge')) + '</span>' : '') +
          '</span><span class="dur">' + esc(Calc.fmtMinutes(Plan.totalMin(s))) + '</span></button>' +
          '<label class="sess-done" title="' + esc(t('wkDone', { s: sessName(s) })) + '"><input type="checkbox" data-wk-done="' + id + '"' + (done ? ' checked' : '') +
          ' aria-label="' + esc(t('wkDone', { s: sessName(s) + ', ' + dayText(s.date) })) + '"></label></div>';
        if (wkAsk === Track.sid(s)) { // F47: how hard was it? One tap fills the RPE (the real load)
          h += '<div class="wk-rpe" data-sid="' + id + '"><p>' + esc(t('wkRpeAsk')) + '</p>' + rpeHtml((state.feedback[wkAsk] || {}).rpe) +
            '<button type="button" class="link small" data-ask-later>' + esc(t('askLater')) + '</button></div>';
        } else if (fbSaid === Track.sid(s)) h += '<div class="wk-rpe" data-sid="' + id + '">' + reactHtml(s, false) + '</div>'; // F50
      });
    }
    return h + '</details>';
  }

  function shortText(s) {
    switch (s.type) {
      case 'E': case 'L': return P(s.pace.fast) + '–' + P(s.pace.slow) + ' /km' + (s.walk ? ' · ' + t('walkPlus', { w: s.walk }) : '');
      case 'T': return (s.pm ? t('pm') + ' · ' : s.am ? t('am') + ' · ' : '') + s.reps + ' × ' + fmtLen(s.repSec) + ' · ' + P(s.pace.fast) + '–' + P(s.pace.slow) + ' /km';
      case 'X': return t('mainX', { reps: s.reps, len: fmtLen(s.repSec) });
      case 'RP': return s.reps + ' × ' + fmtDist(s.repDist) + ' · ' + t('rpPace', { p: P(s.pace.mid) }) +
        (s.tail ? ' · ' + s.tail.reps + ' × ' + fmtDist(s.tail.dist) + ' ' + t('tailPace', { p: P(s.tail.pace) }) : '');
      case 'SPR': return '6 × 15″';
      case 'RACE': return t('d' + state.plan.raceKey) + ' · ' + Calc.fmtTime(state.plan.targetSec);
      case 'PPG': return t('mainPPG').split(':')[0] + (s.afterRun ? ' · ' + t('afterRunShort') : '');
    }
    return '';
  }

  /** F47: the session window: what to run first (main set, pace, HR, notes), the rest (warm-up, recoveries, cool-down,
   *  duration, distance, load…) folded under "See the details", kept open or closed for the visit. */
  var MD_TOP = ['f_main', 'f_pace', 'f_hr', 'f_note'];
  function modalDetailHtml(s) {
    var dl = function (rows) { return '<dl>' + rows.map(function (r) { return '<dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>'; };
    var rows = detailRows(s), top = rows.filter(function (r) { return MD_TOP.indexOf(r[0]) >= 0; }), rest = rows.filter(function (r) { return MD_TOP.indexOf(r[0]) < 0; });
    return dl(top) + (rest.length ? '<details class="md-more"' + keepOpen('md-detail', false) + '><summary><span class="md-show">' + esc(t('nrMore')) +
      '</span><span class="md-hide">' + esc(t('nrLess')) + '</span></summary>' + dl(rest) + '</details>' : '') + sessionNrHtml(s, false) + feedbackHtml(s);
  }
  function detailHtml(s) {
    return '<dl>' + detailRows(s).map(function (r) { return '<dt>' + esc(t(r[0])) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      sessionNrHtml(s, false) + feedbackHtml(s);
  }
  function detailRows(s) {
    var hr = Calc.heartRates(hrProfile()), rows = [];
    var hrNone = t('hrNone');
    function hrRange(z) { return hr ? t('hrEasy', { a: hr.zones[z][0], b: hr.zones[z][1] }) : hrNone; }
    var dur = Calc.fmtMinutes(s.dur);
    var raceName = t('d' + state.plan.raceKey);
    switch (s.type) {
      case 'E':
      case 'L':
        // Absorption week: part of the walk first, the rest after the run (PRD › Long runs).
        var w1 = s.walk ? (s.walk < 20 ? 5 : 10) : 0;
        if (s.walk) rows.push(['f_warmup', t('walkWarm', { m: w1 })]);
        rows.push(['f_main', t(s.type === 'E' ? 'mainE' : 'mainL', { d: dur })]);
        rows.push(['f_pace', t('paceEasy', { a: P(s.pace.fast), b: P(s.pace.slow) })]);
        rows.push(['f_hr', hrRange('easy')]);
        if (s.walk) {
          rows.push(['f_cd', t('walkCool', { m: s.walk - w1 })]);
          rows.push(['f_note', t('assimNote')]);
        }
        if (s.fast) rows.push(['f_note', t('longFastNote')]);
        break;
      case 'T':
        rows.push(['f_warmup', t('warmupText')]);
        rows.push(['f_main', t('mainT', { reps: s.reps, len: fmtLen(s.repSec) })]);
        rows.push(['f_pace', t('paceRep', { a: P(s.pace.fast), b: P(s.pace.slow), m: P(s.pace.mid) })]);
        rows.push(['f_hr', hr ? t('hrSub', { a: hr.zones.sub[0], b: hr.zones.sub[1] }) : hrNone]);
        rows.push(['f_rec', t('recTempo', { r: fmtRec(s.rec) })]);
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
        rows.push(['f_main', t('mainRP', { reps: s.reps, dist: fmtDist(s.repDist), race: raceName }) +
          (s.tail ? ' ' + t('mainTail', { reps: s.tail.reps, dist: fmtDist(s.tail.dist) }) : '')]);
        rows.push(['f_pace', t('paceRace', { p: P(s.pace.mid) }) + ' · ' + s.reps + ' × ' + Calc.fmtTime(s.repSec) +
          (s.tail ? ' — ' + fmtDist(s.tail.dist) + ' : ' + t('paceRace', { p: P(s.tail.pace) }) + ' · ' + Calc.fmtTime(s.tail.repSec) : '')]);
        rows.push(['f_rec', t('recText', { r: fmtRec(s.rec) }) + (s.tail ? ' — ' + fmtDist(s.tail.dist) + ' : ' + t('recTail', { r: fmtRec(s.tail.rec) }) : '')]);
        rows.push(['f_cd', t('cdText', { m: s.cooldown })]);
        break;
      case 'SPR':
        rows.push(['f_main', t('mainSPR')]);
        rows.push(['f_hr', hrRange('easy')]);
        break;
      case 'RACE':
        if (s.around) rows.push(['f_warmup', t('raceWarm', { m: s.around.warm })]);
        rows.push(['f_main', t('mainRACE', { dist: raceName, time: Calc.fmtTime(state.plan.targetSec) })]);
        rows.push(['f_pace', t('paceRace', { p: P(s.pace.mid) })]);
        if (s.around) rows.push(['f_cd', t('raceCool', { m: s.around.cool })]);
        break;
      case 'PPG':
        rows.push(['f_main', (s.afterRun ? t('afterRun') + ' ' : '') + t('mainPPG')]);
        break;
    }
    if (s.adapted) rows.push(['f_note', t('adaptedNote')]);
    if (s.adjusted) rows.push(['f_note', t(s.slowEnd ? 'adjustedSlow' : 'adjustedNote')]);
    rows.push(['f_dur', s.walk ? t('durWalk', { t: Calc.fmtMinutes(Plan.totalMin(s)), w: s.walk }) :
      s.around ? t('durRace', { t: Calc.fmtMinutes(Plan.totalMin(s)), r: dur }) : dur]);
    // Target distance at the session's paces, warm-up, recoveries and cool-down included (not the walk)
    if (typeof s.km === 'number' && s.km > 0) rows.push(['f_km', '≈ ' + num(s.km, 1) + ' km']);
    rows.push(['f_effort', s.effort + '/10 — ' + t(s.type === 'L' ? 'effL' + Math.min(5, Math.max(4, s.effort)) : 'eff' + Math.min(10, Math.max(2, s.effort)))]);
    rows.push(['f_load', s.type === 'PPG' ? t('ppgNoLoad') : num(s.load)]); // F32: PPG is not running load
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
    var h = '<div class="retest"><p class="muted small">' + esc(t('rtIntro')) + '</p>';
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

  /* ---------- F31: a new 3′ + 12′ test during the plan ---------- */
  function etestHtml() {
    var plan = state.plan, max = retestMax(plan), list = state.journal.etests.slice().sort(function (x, y) { return x.date < y.date ? -1 : 1; });
    var h = '<div class="retest"><p class="muted small">' + esc(t(Plan.isShort(plan.raceKey) ? 'etIntro' : 'etIntroLong')) + '</p>';
    if (list.length) {
      h += '<ul class="rt-list">' + list.map(function (r) {
        return '<li><span><b>' + esc(fmtDate(r.date)) + '</b> · 3′ ' + esc(num(r.e3)) + ' m · 12′ ' + esc(num(r.e12)) + ' m</span>' +
          '<span class="muted">' + esc(t('eShort', { i: r.index })) + ' · ' + esc(t('eProf_' + Calc.eProfile(r.index))) + ' · ' +
          esc(t('etFrom', { d: fmtShort(Plan.weekAfter(r.date)) })) + '</span>' +
          '<button type="button" class="link danger" data-del-etest="' + esc(r.id) + '">' + esc(t('deletePlan')) + '</button></li>';
      }).join('') + '</ul>';
    }
    if (plan.startDate > max) return h + '<p class="muted small">' + esc(t('etLater', { d: fmtDate(plan.startDate) })) + '</p></div>';
    return h + '<div class="row rt-form">' +
      '<label class="field"><span>' + esc(t('rtDate')) + '</span><input type="date" id="etDate" min="' + esc(plan.startDate) + '" max="' + esc(max) + '" value="' + esc(max) + '"></label>' +
      '<label class="field"><span>' + esc(t('e3')) + '</span><input type="number" min="0" class="w-m" id="etE3" placeholder="850"></label>' +
      '<label class="field"><span>' + esc(t('e12')) + '</span><input type="number" min="0" class="w-m" id="etE12" placeholder="2900"></label>' +
      '<button type="button" class="btn-primary small" data-action="etest">' + esc(t('etAdd')) + '</button></div>' +
      '<p class="small" id="etMsg"></p></div>';
  }
  function addEtest() {
    var plan = state.plan, max = retestMax(plan), msg = $('#etMsg');
    var date = $('#etDate').value, e3 = $('#etE3').value.trim(), e12 = $('#etE12').value.trim();
    msg.className = 'small err';
    if (!date || date < plan.startDate || date > max) { msg.textContent = t('rtErrDate', { a: fmtDate(plan.startDate), b: fmtDate(max) }); return; }
    var r = Calc.testIndex(e3, e12);
    if (!r || r.error) { msg.textContent = t(r ? 'eErr_' + r.error : 'etErrEmpty'); return; }
    state.journal.etests.push({ id: 'e' + Date.now().toString(36), date: date, e3: e3, e12: e12, index: r.index });
    rebuild();
  }
  function deleteEtest(id) {
    var r = state.journal.etests.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    confirmBox(t('etDelTitle'), t('etDelText', { d: fmtDate(r.date) }), t('deletePlan'), function () {
      state.journal.etests = state.journal.etests.filter(function (x) { return x.id !== id; });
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
          applyMoves(state.plan);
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
          '</td><td class="pn">' + esc(Calc.fmtMinutes(Plan.totalMin(s))) + '</td><td class="pn">' + s.effort + '/10</td><td class="pc">' + (done ? '✓' : '☐') + '</td></tr>';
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
    var pc = Calc.paces(rt ? rt.vdot : b.used.vdot), hr = Calc.heartRates(hrProfile());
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
    var crP = Calc.chanceRef(b.all, state.race.distance, todayIso());
    if (others.length) h += '<p class="muted small">' + esc(t(crP && crP.n >= 2 ? 'bestRuleMulti' : b.near !== used ? 'bestRuleNear' : 'bestRule',
      { r: t('r' + b.near.key), n: crP ? crP.n : 1 })) + '</p>';
    if (b.skipped.length) h += '<p class="muted small">' + esc(t('bestSkipped', { list: b.skipped.map(function (x) { return t('r' + x.key); }).join(', ') })) + '</p>';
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
    if (!state.plan) countUse('formulaire-commence');
    save();
    renderControls();
    renderProb();
    renderOutdated();
  }
  function bind() {
    $all('input[data-bind]').forEach(function (el) {
      el.addEventListener('input', function () { set(el.getAttribute('data-bind'), el.value); changed(); });
    });
    $all('select[data-bind]').forEach(function (el) {
      el.addEventListener('change', function () { set(el.getAttribute('data-bind'), el.value); changed(); });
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
    // F33: the tier picked; the computed one clears the pick (so the plan follows the data when they change)
    $('#tierPick').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-value]'), ti = tierInfo();
      if (!b || b.disabled || !ti) return;
      var v = +b.getAttribute('data-value');
      state.profile.tierPick = v === ti.tier ? '' : v;
      changed();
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
    $('#buildBtn').addEventListener('click', function () { asNew = false; build(); });
    $('#saveAsNew').addEventListener('click', function () { asNew = true; build(); });
    $('#ppgNote').addEventListener('click', function (e) {
      if (!e.target.closest('[data-action="resetPPG"]')) return;
      state.prefs.ppgMode = '';
      changed();
    });
    // F34: chance card — "Aim for 3:53:27" (chance of 10 % or less) and its folded details
    $('#probCard').addEventListener('click', function (e) {
      var b = e.target.closest('[data-action="aim"]');
      if (!b) return;
      var s = +b.getAttribute('data-sec');
      if (!(s > 0)) return;
      state.race.th = String(Math.floor(s / 3600)); state.race.tm = String(Math.floor(s % 3600 / 60)); state.race.ts = String(s % 60);
      fillInputs();
      changed();
    });
    $('#probCard').addEventListener('toggle', function (e) {
      if (e.target.classList && e.target.classList.contains('prob-more')) probMoreOpen = e.target.open;
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var m = $('#result .more-menu');
      if (m && !m.hidden) { toggleMore(false); $('#result .more-btn').focus(); return; }
      closeModal();
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.more')) toggleMore(false); });
    // Folded blocks remember how the runner left them ('toggle' doesn't bubble: capture)
    document.addEventListener('toggle', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-keep');
      if (k) uiOpen[k] = e.target.open;
    }, true);
    $('#followCard').addEventListener('click', function (e) {
      if (e.target.closest('[data-action="edit"]')) startEdit();
      else if (e.target.closest('[data-action="plans"]')) plansModal();
      var tg = e.target.closest('[data-fw-toggle]');
      if (!tg) return;
      uiOpen.fw = tg.getAttribute('aria-expanded') !== 'true';
      tg.setAttribute('aria-expanded', uiOpen.fw);
      var body = $('#fwBody');
      body.hidden = !uiOpen.fw;
      body.classList.toggle('soft-in', uiOpen.fw);
    });
    $('#changesCard').addEventListener('click', function (e) {
      if (e.target.closest('[data-ch-close]')) { changedFrom = null; renderChanges(); }
    });
    $('#legalLinks').addEventListener('click', function (e) {
      var b = e.target.closest('[data-info]');
      if (b) openInfo(b.getAttribute('data-info'));
    });
    $('#cancelEdit').addEventListener('click', cancelEdit);
    $('#rotPreview').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rot]');
      if (!b) return;
      var n = rotCount || 1, cur = +state.prefs.rotation || 0, to = b.getAttribute('data-rot');
      state.prefs.rotation = to === 'next' ? (cur + 1) % n : to === 'prev' ? (cur - 1 + n) % n : 0;
      changed();
    });
    // F39: "?" next to a question shows or hides its help line
    $('#setupForm').addEventListener('click', function (e) {
      var q = e.target.closest('.qhint');
      if (!q) return;
      e.preventDefault();
      var ids = q.getAttribute('aria-controls').split(' '), on = q.getAttribute('aria-expanded') !== 'true';
      ids.forEach(function (id) { var h = document.getElementById(id); if (h) h.classList.toggle('q-off', !on); });
      q.setAttribute('aria-expanded', on);
      q.classList.toggle('on', on);
    });
    $('#raceAdd').addEventListener('click', function (e) {
      if (e.target.closest('[data-race-more]')) { raceAddOpen = true; renderRaces(); return; }
      var b = e.target.closest('[data-add-race]');
      if (b) addRace(b.getAttribute('data-add-race'));
    });
    $('#racePick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick-race]');
      if (b) pickRace(b.getAttribute('data-pick-race'));
    });
    // F49: leaving an emptied field shows the calculated value again
    ['#startDate', '#weeks'].forEach(function (id) { $(id).addEventListener('blur', function () { setTimeout(renderPrep, 0); }); });
    $('#wizNext').addEventListener('click', wizNext);
    $('#wizBack').addEventListener('click', function () { state.errors = []; renderErrors(); wizGo(wizStep - 1); });
    if (narrow.addEventListener) narrow.addEventListener('change', renderWizard);
    else if (narrow.addListener) narrow.addListener(renderWizard);
    if (phone.addEventListener) phone.addEventListener('change', renderFollow);
    else if (phone.addListener) phone.addListener(renderFollow);
    $('#result').addEventListener('click', function (e) {
      var tab = e.target.closest('[data-tab]');
      var weeks = function () { if (state.tab === 'plan' && state.planView === 'list') scrollToCurWeek(); }; // F38: the view opens on this week
      if (tab || e.target.closest('[data-view]')) { fbSaid = ''; askNow = ''; recapNow = false; raceEdit = false; } // F50: the reaction goes with the view it was given in
      if (e.target.closest('[data-recap-close]')) { closeRecap(); return; }
      if (e.target.closest('[data-recap-now]')) {
        recapNow = true; fbSaid = '';
        renderResult();
        var rc = $('#result .recap');
        if (rc) { rc.classList.add('fresh'); rc.querySelector('h3').focus({ preventScroll: true }); }
        return;
      }
      if (tab) { state.tab = tab.getAttribute('data-tab'); save(); renderResult(); weeks(); return; }
      var view = e.target.closest('[data-view]');
      if (view) { state.planView = view.getAttribute('data-view'); save(); renderResult(); weeks(); return; }
      var inPlan = e.target.closest('[data-in-plan]');
      if (inPlan) { showInPlan(inPlan.getAttribute('data-in-plan')); return; }
      var jump = e.target.closest('[data-jump]');
      if (jump) { var sec = document.getElementById(jump.getAttribute('data-jump')); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (e.target.closest('[data-action="build"]')) { build(); return; }
      if (e.target.closest('[data-action="more"]')) { toggleMore(); return; }
      if (e.target.closest('.more-menu')) toggleMore(false);
      if (e.target.closest('[data-action="plans"]')) { plansModal(); return; }
      if (e.target.closest('[data-action="contact"]')) { contactModal(); return; }
      if (e.target.closest('[data-action="new"]')) { newPlan(); return; }
      if (e.target.closest('[data-action="clear"]')) { clearAll(); return; }
      if (e.target.closest('[data-action="editWeek"]')) {
        if (!editing) startEdit();
        if (narrow.matches && $('#setupForm.wizard')) wizGo(3);
        var rp = $('#rotPreview');
        $('#briefWeekRow').open = true; // F40: the week pattern is in the summary card
        if (rp && !rp.hidden) rp.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (e.target.closest('[data-action="ics"]')) { exportIcs(); return; }
      if (e.target.closest('[data-action="export"]')) { exportFile(); return; }
      if (e.target.closest('[data-action="import"]')) { importFile(); return; }
      if (e.target.closest('[data-action="print"]')) { printPlan(); return; }
      if (e.target.closest('[data-action="adjust"]')) { applyAdvice(); return; }
      if (e.target.closest('[data-action="retest"]')) { addRetest(); return; }
      if (e.target.closest('[data-action="etest"]')) { addEtest(); return; }
      var v3 = e.target.closest('[data-undo-adjust],[data-del-retest],[data-del-etest],[data-chk],[data-chk-close],[data-levelup],[data-undo-levelup]');
      if (v3) {
        var chk = v3.closest('[data-check]'), cid = chk && chk.getAttribute('data-check');
        if (v3.hasAttribute('data-undo-adjust')) undoAdjust(v3.getAttribute('data-undo-adjust'));
        else if (v3.hasAttribute('data-del-retest')) deleteRetest(v3.getAttribute('data-del-retest'));
        else if (v3.hasAttribute('data-del-etest')) deleteEtest(v3.getAttribute('data-del-etest'));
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
      if (e.target.hasAttribute && e.target.hasAttribute('data-wk-done')) { // F38; F47: ticked without an RPE yet, ask for it
        var wid = e.target.getAttribute('data-wk-done'), ws = Track.find(state.plan, wid), wf = state.feedback[wid] || {};
        wkAsk = e.target.checked && ws && ws.type !== 'PPG' && ws.type !== 'RACE' && !wf.rpe ? wid : null; // the race: its time, in "Next run"
        setFeedback(wid, 'done', e.target);
        return;
      }
      var el = e.target.closest('[data-fb]'), box = el && el.closest('[data-sid]');
      if (box) setFeedback(box.getAttribute('data-sid'), el.getAttribute('data-fb'), el);
    });
    bindFeedback();
    $('#clearBtn').addEventListener('click', clearAll);
    bindNextRun();
    bindRace();
    var rs, lastW = $('#result').clientWidth;
    window.addEventListener('resize', function () {
      clearTimeout(rs);
      rs = setTimeout(function () {
        // Charts are drawn at the panel's width: redraw only when the width changes (not when a phone's address bar hides)
        var w = $('#result').clientWidth;
        if (w !== lastW && state.plan && state.tab === 'progress') renderResult();
        lastW = w;
      }, 200);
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
    renderLayout();
    renderResult();
  }

  setupHints();
  bind();
  refreshStalePlan();
  // "Edit my plan" left unfinished (page closed): reopen the form with those changes, "Cancel" gives back the saved plan's inputs.
  (function () {
    var e = currentEntry();
    if (!state.plan || !e || state.planKey === inputsKey() || normKey(e.planKey || '') !== normKey(state.planKey || '')) return;
    if (normKey(inputsKeyOf(e.race, e.profile, e.prefs, e.journal)) !== normKey(state.planKey)) return;
    editing = true;
    editSnap = { race: clone(e.race), profile: clone(e.profile), prefs: clone(e.prefs) };
  })();
  // Coming back to the app: "Next run" first (the plan just built opened on "Plan"); nothing left to run → "Plan".
  if (state.plan) state.tab = upcoming(state.plan).length || askedSession(state.plan) || raceAsk(state.plan) || state.journal.result ? 'next' : 'plan';
  if (state.plan && !editing) save(); // a plan from before auto-save goes into "My plans" now
  renderAll();
  countUse('/'); // F48: one visit
})();
