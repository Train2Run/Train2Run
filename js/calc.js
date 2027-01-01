/* Train2Run — calculations: VDOT, paces, heart rates, success probability.
   Rules: PRD.md › "Pace and heart rate calculator rules" and "Race success probability rules". */
var Calc = (function () {
  'use strict';

  var DIST = { '5k': 5000, '10k': 10000, half: 21097.5, marathon: 42195 };
  var RESULT_KEYS = ['5k', '10k', 'half', 'marathon'];

  /* ---------- VDOT (Daniels & Gilbert) ---------- */
  function vo2(v) { return -4.60 + 0.182258 * v + 0.000104 * v * v; }            // v in m/min
  function pctMax(t) {                                                              // t in min
    return 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  }
  function vdot(distM, timeMin) { return vo2(distM / timeMin) / pctMax(timeMin); }
  function speedForVO2(x) {
    var a = 0.000104, b = 0.182258, c = -4.60 - x;
    return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  }
  /** Pace (seconds per km) at a fraction of VDOT. */
  function paceAt(vd, frac) { return 60000 / speedForVO2(vd * frac); }

  /** Predicted time (seconds) on a distance for a given VDOT. */
  function predictSec(distM, vd) {
    var lo = 1, hi = 3000;
    for (var i = 0; i < 80; i++) {
      var m = (lo + hi) / 2;
      if (vdot(distM, m) > vd) lo = m; else hi = m;
    }
    return (lo + hi) / 2 * 60;
  }

  /* ---------- Sub-threshold rep bands and recoveries ---------- */
  var BANDS = [
    { id: 'b1', maxSec: 60, lo: -1, hi: 1 },
    { id: 'b2', maxSec: 180, lo: 1, hi: 3 },
    { id: 'b3', maxSec: 300, lo: 3, hi: 6 },
    { id: 'b4', maxSec: Infinity, lo: 6, hi: 9 }
  ];
  function bandFor(durSec) {
    for (var i = 0; i < BANDS.length; i++) if (durSec <= BANDS[i].maxSec) return BANDS[i];
    return BANDS[BANDS.length - 1];
  }
  /** Rep pace range from threshold pace T (s/km) and rep length. mid is rounded to 5 s. */
  function repPace(T, durSec) {
    var b = bandFor(durSec);
    var fast = T * (1 + b.lo / 100), slow = T * (1 + b.hi / 100);
    return { fast: fast, slow: slow, mid: Math.round((fast + slow) / 2 / 5) * 5, band: b.id };
  }
  /* Tempo pace by rep length, generalised from the reference table: each band's fast edge sits at its
     shortest rep and its slow edge at its longest rep, which gives a continuous curve (rep length in s →
     % slower than LT2): 45″ −1 %, 1′ +1 %, 3′ +3 %, 5′ +6 %, 12′ +9 %, linear in between, flat outside. */
  // Very long reps (half 15′, marathon 20′) are not on the curve: they run at the pace of the long reps (Plan).
  var TEMPO_CURVE = [[45, -1], [60, 1], [180, 3], [300, 6], [720, 9]];
  var TEMPO_RANGE = 1; // ± % around the target
  function tempoPct(durSec) {
    var c = TEMPO_CURVE;
    if (durSec <= c[0][0]) return c[0][1];
    for (var i = 1; i < c.length; i++) {
      if (durSec <= c[i][0]) return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * (durSec - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
    }
    return c[c.length - 1][1];
  }
  /** Tempo pace for one rep length: target and range (±1 %, kept within −1 % … +9 % of LT2). */
  function tempoPace(T, durSec) {
    var p = tempoPct(durSec);
    var lo = Math.max(p - TEMPO_RANGE, TEMPO_CURVE[0][1]), hi = Math.min(p + TEMPO_RANGE, TEMPO_CURVE[TEMPO_CURVE.length - 1][1]);
    return { pct: p, fast: T * (1 + lo / 100), slow: T * (1 + hi / 100), mid: T * (1 + p / 100) };
  }
  var RECOVERIES = [[45, 15], [180, 60], [360, 90], [600, 120]];
  /** Recovery (s) for a sub-threshold rep, from the nearest reference format (ties -> longer). */
  function recoveryFor(durSec) {
    var best = RECOVERIES[0];
    RECOVERIES.forEach(function (r) {
      if (Math.abs(r[0] - durSec) <= Math.abs(best[0] - durSec)) best = r;
    });
    return best[1];
  }

  /* ---------- Parsing and formatting ---------- */
  function parseTime(str, distKey) {
    if (str === null || str === undefined) return null;
    str = String(str).trim().replace(/[hH]/g, ':').replace(/['’′]/g, ':').replace(/["”″]/g, '');
    if (!str) return null;
    var p = str.split(':').filter(function (s) { return s !== ''; }).map(Number);
    if (!p.length || p.some(function (n) { return isNaN(n) || n < 0; })) return null;
    var long = distKey === 'half' || distKey === 'marathon';
    var s;
    if (p.length === 3) s = p[0] * 3600 + p[1] * 60 + p[2];
    else if (p.length === 2) s = (long && p[0] < 7) ? p[0] * 3600 + p[1] * 60 : p[0] * 60 + p[1];
    else s = (long && p[0] < 7) ? p[0] * 3600 : p[0] * 60;
    return s > 0 ? s : null;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtPace(sec) {
    if (!isFinite(sec)) return '—';
    var r = Math.round(sec);
    return Math.floor(r / 60) + "'" + pad(r % 60);
  }
  function fmtTime(sec) {
    if (!isFinite(sec)) return '—';
    var r = Math.round(sec), h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), s = r % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }
  function fmtMinutes(min) {
    min = Math.round(min);
    if (min < 60) return min + ' min';
    return Math.floor(min / 60) + ' h ' + pad(min % 60);
  }

  /* ---------- Which result to use ---------- */
  /* D+ on a road course that comes back to its start altitude (loop or out-and-back):
     time on the hilly course = flat time × (1 + HILL_K × D+ ÷ distance), i.e. 1 m of D+ ≈ 2 m of flat,
     ≈ +0.2 % of time per metre of D+ per km (range k = 1–3.5). Below 2 m/km the D+ is treated as GPS noise.
     Source: reports/Impact du dénivelé sur route.md (Minetti 2002, Townshend 2010, Strava GAP, Racecast). */
  var HILL_K = 2, HILL_MIN_PER_KM = 2;
  function hillFactor(dplus, distM) {
    var d = Math.max(0, parseFloat(dplus) || 0);
    if (!distM || d / (distM / 1000) < HILL_MIN_PER_KM) return 1;
    return 1 + HILL_K * d / distM;
  }

  /** profile: { t5k, t10k, thalf, tmarathon, d5k…dmarathon (D+ in m), halfCooper (m), cooper (m) }
   *  A hilly race is converted to its flat-equivalent time before computing the VDOT. */
  function results(profile) {
    var out = [];
    RESULT_KEYS.forEach(function (k) {
      var s = parseTime(profile['t' + k], k);
      var dplus = Math.max(0, parseFloat(profile['d' + k]) || 0);
      if (s) {
        var flat = s / hillFactor(dplus, DIST[k]);
        out.push({ key: k, dist: DIST[k], dplus: dplus, sec: s, flatSec: flat, vdot: vdot(DIST[k], flat / 60),
          month: String(profile['m' + k] || '') }); // month of the race ('YYYY-MM', 'old' = older, '' = not said)
      }
    });
    var hc = parseFloat(profile.halfCooper), c = parseFloat(profile.cooper);
    if (hc > 0) out.push({ key: 'halfCooper', dist: hc, sec: 360, vdot: vdot(hc, 6) });
    if (c > 0) out.push({ key: 'cooper', dist: c, sec: 720, vdot: vdot(c, 12) });
    return out.filter(function (r) { return isFinite(r.vdot) && r.vdot > 10 && r.vdot < 95; });
  }
  /** F23: one test result (race time with optional D+, or half-Cooper / Cooper distance in m) → its result with VDOT, or null. */
  function testResult(key, value, dplus) {
    var p = {};
    if (key === 'halfCooper' || key === 'cooper') p[key] = value;
    else { p['t' + key] = value; p['d' + key] = dplus; }
    return results(p)[0] || null;
  }
  /** F52: a race run during the plan goes into the profile (one race per distance, `date` ISO). The rule of bestResult
   *  applies: a faster race of the last 6 months (or of a month not said) stays. → true when the new one is taken. */
  function addRace(profile, key, value, dplus, date) {
    var now = testResult(key, value, dplus), old = testResult(key, profile['t' + key], profile['d' + key]);
    if (!now) return false;
    var m = monthsAgo(String(profile['m' + key] || ''), date);
    if (old && old.vdot > now.vdot && !(m !== null && m > MULTI.oldAlert)) return false;
    profile['t' + key] = value; profile['d' + key] = dplus || ''; profile['m' + key] = date.slice(0, 7);
    return true;
  }
  /** The reference results (2026-12, "same paces whatever the goal"). Pool: the races, or the half-Cooper / Cooper tests
   *  only when no race is entered (a 6–12 min effort overstates the thresholds of a less enduring runner).
   *  → { used: the highest VDOT (paces, HR, age-graded %: the runner today, the same for every goal),
   *      near: the result closest in distance to the target race (the chance: it predicts that race best), all,
   *      skipped: races over 6 months old left out of `used` because a more recent race is entered (decided 2026-12-17;
   *      a race whose month isn't said counts as recent; with only old races, the best of them still sets the paces) } */
  function bestResult(profile, raceKey, today) {
    var all = results(profile);
    if (!all.length) return null;
    var races = all.filter(function (r) { return r.key !== 'halfCooper' && r.key !== 'cooper'; });
    var pool = races.length ? races : all, target = DIST[raceKey] || 10000, near = pool[0];
    var old = function (r) { var m = monthsAgo(r.month, today || new Date().toISOString().slice(0, 10)); return m !== null && m > MULTI.oldAlert; };
    var recent = races.filter(function (r) { return !old(r); });
    var paceable = races.length && recent.length ? recent : pool, used = paceable[0];
    paceable.forEach(function (r) { if (r.vdot > used.vdot) used = r; });
    pool.forEach(function (r) { if (Math.abs(r.dist - target) < Math.abs(near.dist - target)) near = r; });
    return { used: used, near: near, all: all, skipped: paceable === recent ? races.filter(old) : [] };
  }

  /* ---------- F31: endurance index ---------- */
  /* Riegel exponent k = least-squares slope of ln(time) on ln(distance); index = 100 × (2 − k), rounded
     (the trails-in-france.com calculator's index). The 3′ + 12′ test sets the scale. Two flat races or more are
     brought onto it: their index − the index of a typical runner on the same races (VDOT model) + E_TEST.
     From E_THRESHOLD up the runner is "enduring", below "powerful". */
  // Races: flat under 5 m of D+ per km; 5–10 m/km still used, at their flat-equivalent time, index marked approximate
  var E_TEST = 91, E_THRESHOLD = 89, E_FLAT_MAX = 5, E_HILLY_MAX = 10, E_RATIO_MIN = 2;
  /** pts: [{ dist (m), sec }] → raw index, or null if fewer than 2 points or distances and times don't both rise. */
  function rawIndex(pts) {
    var p = pts.slice().sort(function (a, b) { return a.dist - b.dist; }), n = p.length;
    if (n < 2) return null;
    for (var i = 1; i < n; i++) if (!(p[i].dist > p[i - 1].dist && p[i].sec > p[i - 1].sec)) return null;
    var xs = p.map(function (q) { return Math.log(q.dist); }), ys = p.map(function (q) { return Math.log(q.sec); });
    var mx = xs.reduce(function (a, x) { return a + x; }, 0) / n, my = ys.reduce(function (a, y) { return a + y; }, 0) / n;
    var sxx = 0, sxy = 0;
    for (i = 0; i < n; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (ys[i] - my); }
    return 100 * (2 - sxy / sxx);
  }
  /** The 3′ + 12′ test (metres in each): { index, raw, source: 'test' }, { error } or null when not filled.
   *  error: 'order' (12′ not longer than 3′), 'range' (unlikely distances), 'incoherent' (index over 100 or below 0). */
  function testIndex(e3, e12) {
    var a = parseFloat(e3), b = parseFloat(e12);
    if (!(a > 0) || !(b > 0)) return null;
    if (b <= a) return { error: 'order' };
    var v3 = vdot(a, 3), v12 = vdot(b, 12);
    if (!(v3 > 10 && v3 < 95 && v12 > 10 && v12 < 95)) return { error: 'range' };
    var raw = rawIndex([{ dist: a, sec: 180 }, { dist: b, sec: 720 }]);
    if (raw === null || raw > 100 || raw < 0) return { error: 'incoherent' };
    return { index: Math.round(raw), raw: raw, source: 'test' };
  }
  /** Recent races under 10 m of D+ per km (at their flat-equivalent time), the longest at least twice the shortest,
   *  brought onto the test scale: { index, raw, expected, source: 'races' or 'racesApprox' (a race with 5–10 m/km), keys },
   *  { error } or null when there are fewer than 2 usable races. */
  function raceIndex(profile) {
    var races = results(profile).filter(function (r) { return RESULT_KEYS.indexOf(r.key) >= 0; });
    var flat = races.filter(function (r) { return r.dplus / (r.dist / 1000) < E_HILLY_MAX; });
    // Two races or more, but too few usable ones: say which ones don't count (D+)
    if (flat.length < 2 && races.length >= 2) return { error: 'hilly', hilly: races.filter(function (r) { return flat.indexOf(r) < 0; }).map(function (r) { return { key: r.key, dplus: r.dplus }; }) };
    if (flat.length < 2) return null;
    var dists = flat.map(function (r) { return r.dist; });
    if (Math.max.apply(null, dists) / Math.min.apply(null, dists) < E_RATIO_MIN) return { error: 'ratio' };
    var raw = rawIndex(flat.map(function (r) { return { dist: r.dist, sec: r.flatSec }; }));
    if (raw === null || raw > 100 || raw < 0) return { error: 'incoherent' };
    var vd = flat.reduce(function (a, r) { return a + r.vdot; }, 0) / flat.length;
    var expected = rawIndex(flat.map(function (r) { return { dist: r.dist, sec: predictSec(r.dist, vd) }; }));
    var approx = flat.some(function (r) { return r.dplus / (r.dist / 1000) >= E_FLAT_MAX; });
    return { index: Math.round(raw - expected + E_TEST), raw: raw, expected: expected, source: approx ? 'racesApprox' : 'races',
      approx: approx, keys: flat.map(function (r) { return r.key; }) };
  }
  /** The runner's endurance index: the test first, else the races. { index, source, … } or { index: null, test, races }
   *  (test / races: what went wrong with each, if anything). */
  function endurance(profile) {
    var t = testIndex(profile.e3, profile.e12);
    if (t && !t.error) return t;
    var r = raceIndex(profile);
    if (r && !r.error) return r;
    return { index: null, test: t, races: r };
  }
  /** 'enduring' (index ≥ 89), 'powerful' (below) or '' (no index). */
  function eProfile(index) { return typeof index === 'number' && isFinite(index) ? (index >= E_THRESHOLD ? 'enduring' : 'powerful') : ''; }

  /* ---------- Paces ---------- */
  var TEMPO_LENGTHS = [45, 180, 300, 360, 480, 600];
  var EASY = [0.55, 0.65];
  function paces(vd) {
    var T = paceAt(vd, 0.88);
    var reps = BANDS.map(function (b) {
      var rp = repPace(T, b.id === 'b1' ? 50 : b.id === 'b2' ? 120 : b.id === 'b3' ? 240 : 600);
      return { band: b.id, fast: rp.fast, slow: rp.slow, mid: rp.mid };
    });
    // Tempo paces for the rep lengths used in the plans.
    var tempo = TEMPO_LENGTHS.map(function (d) { var tp = tempoPace(T, d); tp.sec = d; return tp; });
    var predicted = {};
    RESULT_KEYS.forEach(function (k) { predicted[k] = predictSec(DIST[k], vd); });
    return {
      vdot: vd,
      lt2: T,
      lt1: paceAt(vd, 0.80),
      // Easy running (endurance fondamentale), aimed at 60–70 % of max HR: 55–65 % of VDOT.
      easyFast: paceAt(vd, EASY[1]),
      easySlow: paceAt(vd, EASY[0]),
      reps: reps,
      tempo: tempo,
      predicted: predicted
    };
  }

  /* ---------- Heart rates ---------- */
  // Estimated LT1 / LT2 heart rates, as a share of max HR, by running level: F35 picks the row from the age-graded %
  // (hrLevel: < 55 %, 55–69 %, ≥ 70 %); without it, from the load tier (1–2 / 3 / 4–5). Measured values come first.
  var HR_LT = { beginner: [0.77, 0.84], intermediate: [0.80, 0.87], advanced: [0.82, 0.89] };
  var HR_AG = [55, 70];
  function hrLevel(ag) { return ag < HR_AG[0] ? 'beginner' : ag < HR_AG[1] ? 'intermediate' : 'advanced'; }
  function heartRates(profile) {
    var age = parseFloat(profile.age);
    var est = age > 0 ? Math.round(208 - 0.7 * age) : null;
    var maxIn = parseFloat(profile.hrMax), l1In = parseFloat(profile.hrLT1), l2In = parseFloat(profile.hrLT2);
    var max = maxIn > 0 ? Math.round(maxIn) : est;
    if (!max) return null;
    // Estimated thresholds (% of max HR) depend on the running level
    var pct = HR_LT[profile.level] || HR_LT.intermediate;
    var res = {
      max: max, maxEst: !(maxIn > 0),
      lt1: l1In > 0 ? Math.round(l1In) : Math.round(pct[0] * max), lt1Est: !(l1In > 0),
      lt2: l2In > 0 ? Math.round(l2In) : Math.round(pct[1] * max), lt2Est: !(l2In > 0),
      warning: false
    };
    if (!(res.lt1 < res.lt2 && res.lt2 < res.max)) {
      res.warning = true;
      res.lt1 = Math.round(pct[0] * max); res.lt1Est = true;
      res.lt2 = Math.round(pct[1] * max); res.lt2Est = true;
    }
    // Easy running (endurance fondamentale): 60–70 % of max HR.
    var easyLo = Math.round(0.60 * max), easyHi = Math.min(Math.round(0.70 * max), res.lt1 - 1);
    res.zones = {
      easy: [easyLo, easyHi],
      steady: [easyHi + 1, res.lt1],
      sub: [res.lt1 + 1, res.lt2],
      x: [res.lt2 + 1, max]
    };
    return res;
  }

  /* ---------- F33: load tier ---------- */
  /* Age-graded %: the 10 km age standard of the runner's age and sex ÷ the 10 km his VDOT predicts (so any
     reference works: race of any distance, Cooper). WMA road standards, 2015 edition (Alan Jones), 10 km, in
     seconds, every 5 years from 30 to 90, linear in between; open standard under 30, the 90-year value above.
     Source: github.com/jbuckner/agegrader › age_grading_data.json. No age: the open standard (no age bonus). */
  var AG_10K = {
    M: [1603, 1618, 1663, 1730, 1803, 1882, 1968, 2063, 2169, 2326, 2574, 2970, 3640],
    F: [1820, 1833, 1874, 1947, 2056, 2186, 2333, 2502, 2696, 2924, 3204, 3680, 4581]
  };
  function ageStd10k(age, sex) {
    var t = AG_10K[sex === 'F' ? 'F' : 'M'], a = Math.max(30, Math.min(90, parseFloat(age) || 30));
    var i = Math.min(11, Math.floor((a - 30) / 5)), f = (a - 30 - 5 * i) / 5;
    return t[i] + (t[i + 1] - t[i]) * f;
  }
  /** Age-graded % (100 = the age standard) of a VDOT, or null without a VDOT or a sex. */
  function ageGrade(vd, age, sex) {
    if (!(vd > 0) || (sex !== 'F' && sex !== 'M')) return null;
    return 100 * ageStd10k(age, sex) / predictSec(10000, vd);
  }
  /** Weekly running time (min) of a weekly distance (km), at the middle of the easy pace range. */
  function weekMinOf(km, vd) {
    var p = paces(vd);
    return km * (p.easyFast + p.easySlow) / 2 / 60;
  }
  /* Load tier 1–5: a weighted mean of four notes (1–5, linear between the anchors, so no jump at any anchor),
     rounded. One ceiling: under a year of regular running, tier 3 at most (twice the injury rate in the first
     year). Injury that stopped the runner ≥ 2 weeks in the last 12 months: one tier lower.
     Weights and anchors are judgement calls (reports/Niveau coureur et chances de réussite.md). */
  var TIER = {
    w: { vol: 0.30, long: 0.25, years: 0.25, ag: 0.20 },
    a: { vol: [60, 120, 180, 270, 360], long: [30, 45, 60, 80, 100], ag: [40, 48, 56, 64, 72] },
    firstYearMax: 3,
    doubleTier: 5, doubleMin: 360, doubleRuns: 6 // double threshold: tier 5, ≥ 6 h a week now, ≥ 6 runs, no injury
  };
  function tierNote(x, a) {
    if (!(x > a[0])) return 1;
    for (var i = 1; i < a.length; i++) if (x <= a[i]) return i + (x - a[i - 1]) / (a[i] - a[i - 1]);
    return a.length;
  }
  /** o: { weekMin, longMin, years (1: < 6 months, 2: 6–12 months, 3: 1–2 years, 4: 3–5 years, 5: 6 years +),
   *       ag (age-graded %), injury (bool) } → { notes, score, tier, capped (first-year ceiling), injured } */
  function loadTier(o) {
    var n = { vol: tierNote(o.weekMin, TIER.a.vol), long: tierNote(o.longMin, TIER.a.long),
      years: Math.max(1, Math.min(5, Math.round(o.years) || 1)), ag: tierNote(o.ag, TIER.a.ag) };
    var score = TIER.w.vol * n.vol + TIER.w.long * n.long + TIER.w.years * n.years + TIER.w.ag * n.ag;
    var t = Math.floor(score + 0.5 + 1e-9);
    var capped = n.years <= 2 && t > TIER.firstYearMax;
    if (capped) t = TIER.firstYearMax;
    if (o.injury) t = Math.max(1, t - 1);
    return { notes: n, score: score, tier: t, capped: capped, injured: !!o.injury };
  }
  /** The tier the plan uses: the computed one, or the runner's pick (lower freely, at most one above). */
  function pickTier(auto, pick) {
    pick = +pick;
    return pick >= 1 && pick <= 5 ? Math.min(Math.round(pick), auto + 1) : auto;
  }
  /** Old 3-level scale: the card's tier name, and the gain and estimated HR thresholds of plans without the F35 data. */
  function tierLevel(t) { return t <= 2 ? 'beginner' : t === 3 ? 'intermediate' : 'advanced'; }
  /** Double threshold allowed: tier 5, ≥ 6 h of running a week now, ≥ 6 runs in the plan, no recent injury. */
  function doublesOk(tier, weekMin, runs, injury) {
    return tier >= TIER.doubleTier && weekMin >= TIER.doubleMin && runs >= TIER.doubleRuns && !injury;
  }

  /* ---------- Success probability ---------- */
  /* Calibration: see reports/Calibrage gains entraînement coureurs.md
     Gain of VDOT (%) = cap × (1 − e^(−weeks/tau)) × runs factor: fast early gains, then a plateau.
     Caps from VO2max / race-time studies by training status (Weston 2014, Milanović 2015, Muñoz 2014);
     tau and the runs factor are judgement calls (reference = 4 runs, the typical amateur runs 3–4 times a week). */
  var GAIN = {
    beginner: { cap: 12, tau: 10 },
    intermediate: { cap: 6, tau: 8 },
    advanced: { cap: 3, tau: 6 }
  };
  var RUN_FACTOR = { 2: 0.65, 3: 0.85, 4: 1.0, 5: 1.1, 6: 1.15, 7: 1.2 };
  /* F35 (room to progress, step 3). The gain no longer follows the load tier: what the runner can absorb is not what
     is left to gain. cap = cap from the age-graded % (the gain in % falls as the starting level rises: Weston 2014,
     Lock 2023; age and sex don't change it, and age-grading already removes them) × the years-of-running factor (about
     4 years to reach one's best: Rae 2005), raised to 0.85 for a runner who never followed a structured plan (the
     stimulus is new: Festa 2020, Vesterinen 2016). τ by years of running. Runs factor relative to the runner's habit:
     T(plan) ÷ √T(now), 0.6–1.25, 1.0 at most from 70 % age-graded (Montero & Lundby 2017). Without a sex, the cap
     from the VDOT (same as the age-grading for a man of open age). Values: judgement anchored on those studies
     (reports/Niveau coureur et chances de réussite.md). Years: 1 < 6 months, 2 6–12 months, 3 1–2 years, 4 3–5, 5 6 +. */
  var ROOM = { ag: [10.5, 0.32, 50], agCap: [1.5, 13], vd: [12, 0.36, 33], vdCap: [2.5, 13],
    years: [1, 1, 0.85, 0.7, 0.6], tau: [10, 10, 8, 7, 6], newStimulus: 0.85, runs: [0.6, 1.25], agHigh: 70 };
  /** o: { ag (age-graded % of the reference), vdot, years (1–5), structured ('yes' / 'no' / ''), runs (plan), runsNow (2–7 or '') }
   *  → { cap, tau, f, base (cap before the years factor), m (years factor), src ('ag' / 'vdot'), runsNow }; null without years. */
  function gainRoom(o) {
    var R = ROOM, y = Math.round(+o.years);
    if (!(y >= 1 && y <= 5)) return null;
    var src = o.ag > 0 ? 'ag' : 'vdot', a = src === 'ag' ? R.ag : R.vd, lim = src === 'ag' ? R.agCap : R.vdCap;
    var base = Math.max(lim[0], Math.min(lim[1], a[0] - a[1] * ((src === 'ag' ? o.ag : o.vdot) - a[2])));
    var m = R.years[y - 1];
    if (o.structured === 'no') m = Math.max(m, R.newStimulus);
    var now = RUN_FACTOR[o.runsNow] ? +o.runsNow : o.runs;
    var f = Math.max(R.runs[0], Math.min(R.runs[1], (RUN_FACTOR[o.runs] || 1) / Math.sqrt(RUN_FACTOR[now] || 1)));
    if (o.ag >= R.agHigh) f = Math.min(1, f);
    return { cap: base * m, tau: R.tau[y - 1], f: f, base: base, m: m, src: src, runsNow: now };
  }
  /* F34 (honest chance). The spread no longer depends on the level: it sums, in quadrature (% of time),
     - the race-day noise by distance and experience of that distance (Hopkins & Hewson 2001, Machado 2015):
       DAY_SD[distance] = [experienced (≥ 3 races and ≥ 65 % age-graded), in between, novice (0 race or < 50 %)],
       a first marathon 6.4 %;
     - the jump from the reference distance to the race: 1.5 % × |ln(race ÷ reference)|;
     - the expected gain: half of the time it saves, at least 0.85 %.
     Marathon: the prediction is optimistic (Vickers & Vertosick 2016) and its error leans slow (the wall,
     Smyth 2021). The median is the projection × e^b, b by the planned volume (mean km of W-10…W-3); the slow side
     of the spread is k × the fast side (two-piece normal, log scale). Values: judgement anchored on those studies. */
  var DAY_SD = { '5k': [1.5, 2.5, 3.5], '10k': [1.5, 2.0, 2.5], half: [2.4, 3.0, 3.9], marathon: [3.0, 4.0, 6.0] };
  var CHANCE = { firstMarathonSd: 6.4, projSd: 1.5, gainShare: 0.5, gainMin: 0.85,
    agNovice: 50, agExpert: 65, racesExpert: 3,
    marKm: [45, 70], marLongKm: 30, marBias: [0.06, 0.04, 0.02], marK: [1.5, 1.3, 1.3], refMarK: 1.3,
    firstBias: 0.02, firstK: 1.5, maxBias: 0.08, halfBias: 0.01, halfKm: 30, halfRefMax: 5000,
    safe: 0.8, range: [0.1, 0.9], step: 5, min: 5, max: 95 };

  function erf(x) {
    var s = x < 0 ? -1 : 1; x = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * x);
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  function phi(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }

  /** Expected VDOT gain (%) after some weeks: from a gainRoom (F35), or from an old level row (plans without years of running). */
  function gainPct(level, weeks, runs) {
    if (!(weeks > 0)) return 0;
    if (level && typeof level === 'object') return level.cap * (1 - Math.exp(-weeks / level.tau)) * level.f;
    var g = GAIN[level] || GAIN.intermediate;
    return g.cap * (1 - Math.exp(-weeks / g.tau)) * (RUN_FACTOR[runs] || 1);
  }
  /** Experience of the race distance: 0 experienced, 1 in between, 2 novice. races: finished on that distance (0 / 1 / 3 = 3 or more). */
  function distExp(races, ag) {
    var n = +races || 0, a = ag > 0 ? ag : null;
    if (n === 0 || (a !== null && a < CHANCE.agNovice)) return 2;
    return n >= CHANCE.racesExpert && a !== null && a >= CHANCE.agExpert ? 0 : 1;
  }
  /** Race-day noise (%, fast side) for a distance and an experience (distExp); a first marathon 6.4 %. */
  function daySd(raceKey, exp, races) {
    if (raceKey === 'marathon' && !(+races > 0)) return CHANCE.firstMarathonSd;
    return (DAY_SD[raceKey] || DAY_SD['10k'])[exp];
  }
  /** Median bias b and slow-side factor k. o: { raceKey, refDist (m), races, planKm (mean km of W-10…W-3), longKm (longest long run) } */
  function chanceBias(o) {
    var C = CHANCE, km = o.planKm > 0 ? o.planKm : 0;
    if (o.raceKey === 'marathon') {
      if (o.refDist >= 42000) return { b: 0, k: C.refMarK };                // from a recent marathon
      var i = km >= C.marKm[1] && o.longKm >= C.marLongKm ? 2 : km >= C.marKm[0] ? 1 : 0;
      var b = C.marBias[i], k = C.marK[i];
      if (!(+o.races > 0)) { b = Math.min(C.maxBias, b + C.firstBias); k = C.firstK; } // first marathon
      return { b: b, k: k };
    }
    if (o.raceKey === 'half' && o.refDist > 0 && o.refDist <= C.halfRefMax && km < C.halfKm) return { b: C.halfBias, k: 1 };
    return { b: 0, k: 1 };
  }
  /** Two-piece normal (log scale): mode 0, SD s on the fast side, k × s on the slow side. */
  function tpCdf(y, s, k) {
    return y <= 0 ? 2 / (1 + k) * phi(y / s) : 1 / (1 + k) + 2 * k / (1 + k) * (phi(y / (k * s)) - 0.5);
  }
  function tpInv(q, s, k) {
    var lo = -2, hi = 2;
    for (var i = 0; i < 80; i++) { var m = (lo + hi) / 2; if (tpCdf(m, s, k) < q) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  /** The probability rounded to 5 % and kept within 5–95 % (finer would be false precision). */
  function shownPct(p) { var C = CHANCE; return Math.max(C.min, Math.min(C.max, Math.round(p * 100 / C.step) * C.step)); }
  var TIERS = [95, 75, 50, 25, 10, 0];
  function tierFor(pct) {
    for (var i = 0; i < TIERS.length; i++) if (pct >= TIERS[i]) return i;
    return TIERS.length - 1;
  }
  /** inp: { raceKey, targetSec, dplus, vdot, weeks, runs, room (gainRoom, F35) or level (old gain row), refDist (m) or refKey (result used for the VDOT),
   *        races (finished on the race distance: 0 / 1 / 3), ag (age-graded %), planKm, longKm (marathon bias),
   *        projSd, refSd, mixSd (from chanceRef: distance jump, age of the races, disagreement; % of time),
   *        weeksDone (F23: weeks already trained when the VDOT comes from a re-test; only the rest of the curve is still to gain) }
   *  → { today, projected (= median), raw (projection without bias), probability, pct (shown), tier, sd, sdSlow, bias, k,
   *      safe (80 % chance), dream (50 %), range [10 %, 90 %], exp, parts { day, proj, gain } } */
  function success(inp) {
    var dist = DIST[inp.raceKey], hill = hillFactor(inp.dplus, dist);
    var refDist = inp.refDist > 0 ? inp.refDist : DIST[inp.refKey] || 0;
    var done = Math.max(0, Math.min(inp.weeks, inp.weeksDone || 0));
    var g = inp.room || inp.level;
    var gain = Math.max(0, gainPct(g, inp.weeks, inp.runs) - gainPct(g, done, inp.runs));
    var now = predictSec(dist, inp.vdot) * hill, raw = predictSec(dist, inp.vdot * (1 + gain / 100)) * hill;
    var exp = distExp(inp.races, inp.ag);
    var parts = {
      day: daySd(inp.raceKey, exp, inp.races),
      proj: inp.projSd >= 0 ? inp.projSd : refDist > 0 ? CHANCE.projSd * Math.abs(Math.log(dist / refDist)) : 0,
      gain: Math.max(CHANCE.gainShare * 100 * (1 - raw / now), CHANCE.gainMin),
      ref: inp.refSd > 0 ? inp.refSd : 0,   // age of the races (chanceRef)
      mix: inp.mixSd > 0 ? inp.mixSd : 0    // races that disagree with the typical slope (chanceRef)
    };
    var s = Math.sqrt(parts.day * parts.day + parts.proj * parts.proj + parts.gain * parts.gain + parts.ref * parts.ref + parts.mix * parts.mix) / 100;
    var bk = chanceBias({ raceKey: inp.raceKey, refDist: refDist, races: inp.races, planKm: inp.planKm, longKm: inp.longKm });
    // The mode sits below the median when the slow side is wider: shift it so that the median stays at e^b.
    var m = bk.b - (bk.k > 1 ? bk.k * tpInvStd(0.5 + (bk.k - 1) / (4 * bk.k)) : 0) * s;
    function at(q) { return raw * Math.exp(m + tpInv(q, s, bk.k)); }
    var p = tpCdf(Math.log(inp.targetSec / raw) - m, s, bk.k), pct = shownPct(p);
    return {
      today: now * Math.exp(bk.b), gain: gain, projected: raw * Math.exp(bk.b), raw: raw, probability: p, pct: pct,
      tier: tierFor(pct), sd: s, sdSlow: s * bk.k, bias: bk.b, k: bk.k, exp: exp, parts: parts,
      safe: at(CHANCE.safe), dream: raw * Math.exp(bk.b), range: [at(CHANCE.range[0]), at(CHANCE.range[1])]
    };
  }
  /* Chance from several races (2026-12). Two races or more on different distances show how the runner slows as the
     distance grows (the slope of the endurance index, Blythe & Király 2016; two races predict a marathon better than
     one, Vickers & Vertosick 2016). With two races the slope is uncertain (2–3 % of race-day noise on each moves it by
     about ±0.05), so it is mixed with the typical VDOT slope: own share λ = τ² ÷ (τ² + its variance), τ = 0.04
     (≈ 0.4 for a 10k + a half, ≈ 0.7 for a 5k + a half, more with 3 races; less when a race is old). The prediction
     follows the line through the races' weighted centre (weights 1 ÷ (race-day noise² + age²), least squares in log)
     with the mixed slope: a race that disagrees is read partly as a good or a bad day. Spread: the jump × 0.5 when the goal lies between the races, × 0.8 beyond; + half of
     the gap between the runner's own slope and the typical one (alert over 6 %); + the age of the races: 0.5 % a month
     after 2 months, 3 % at most (older than the list: 24 months). Values: judgement anchored on those studies. */
  var MULTI = { tau: 0.04, day: { '5k': 2.5, '10k': 2.0, half: 3.0, marathon: 4.0 }, interp: 0.5, extrap: 0.8,
    mixShare: 0.5, alert: 0.06, refFree: 2, refPerMonth: 0.5, refMax: 3, oldMonths: 24, oldAlert: 6 };
  /** Whole months from a race month ('YYYY-MM', or 'old') to today (ISO date); null when not said. */
  function monthsAgo(m, today) {
    if (m === 'old') return MULTI.oldMonths;
    var a = /^(\d{4})-(\d{2})/.exec(m || ''), b = /^(\d{4})-(\d{2})/.exec(today || '');
    return a && b ? Math.max(0, (b[1] - a[1]) * 12 + (b[2] - a[2])) : null;
  }
  /** Extra spread (% of time) for a race that many months old: 0 up to 2 months, then 0.5 % a month, 3 % at most. */
  function refSd(months) { return months === null || months === undefined ? 0 : Math.min(MULTI.refMax, MULTI.refPerMonth * Math.max(0, months - MULTI.refFree)); }
  function isRace(r) { return RESULT_KEYS.indexOf(r.key) >= 0; }
  /** The chance's starting point. all: results (Calc.results), raceKey, today (ISO).
   *  → { sec (flat time today on the race distance), vdot (its VDOT), refDist, near, used (results in the estimate), n,
   *      interp, lambda, kp (own slope), gap (own ÷ typical prediction − 1), alert, old (every race over 6 months),
   *      parts { proj, ref, mix } (% of time) }, or null without a result. */
  function chanceRef(all, raceKey, today) {
    if (!all || !all.length) return null;
    var D = DIST[raceKey] || 10000, races = all.filter(isRace), pool = races.length ? races : all, near = pool[0];
    pool.forEach(function (r) { if (Math.abs(r.dist - D) < Math.abs(near.dist - D)) near = r; });
    function age(r) { return refSd(monthsAgo(r.month, today)); }
    function jump(r) { return CHANCE.projSd * Math.abs(Math.log(D / r.dist)); }
    var nm = monthsAgo(near.month, today);
    var out = { sec: predictSec(D, near.vdot), vdot: near.vdot, refDist: near.dist, near: near, used: [near], n: 1, interp: false,
      lambda: 0, kp: null, gap: 0, alert: false, old: nm !== null && nm > MULTI.oldAlert, parts: { proj: jump(near), ref: age(near), mix: 0 } };
    var el = races.filter(function (r) { return r.dplus / (r.dist / 1000) < E_HILLY_MAX; });
    if (el.length < 2 || el.indexOf(near) < 0) return out;
    // Weighted least squares of ln(time) on ln(distance): the runner's own slope and its variance
    var pts = el.map(function (r) {
      var day = MULTI.day[r.key], ref = age(r);
      return { r: r, x: Math.log(r.dist), y: Math.log(r.flatSec), w: 1 / ((day * day + ref * ref) * 1e-4), day: day, ref: ref };
    });
    var sw = 0, sx = 0, sy = 0;
    pts.forEach(function (p) { sw += p.w; sx += p.w * p.x; sy += p.w * p.y; });
    var mx = sx / sw, my = sy / sw, sxx = 0, sxy = 0;
    pts.forEach(function (p) { sxx += p.w * (p.x - mx) * (p.x - mx); sxy += p.w * (p.x - mx) * (p.y - my); });
    if (!(sxx > 0)) return out;
    var kp = sxy / sxx, lambda = MULTI.tau * MULTI.tau / (MULTI.tau * MULTI.tau + 1 / sxx);
    // The line through the weighted centre of the races, with the mixed slope (the typical one: the VDOT curve of a
    // runner who would run that centre point, from there to the goal)
    var dm = Math.exp(mx), vm = vdot(dm, Math.exp(my) / 60), xD = Math.log(D);
    var kt = Math.abs(xD - mx) > 1e-9 ? Math.log(predictSec(D, vm) / predictSec(dm, vm)) / (xD - mx) : 1;
    var sL = my + (lambda * kp + (1 - lambda) * kt) * (xD - mx), sR = 0, sw2 = 0;
    pts.forEach(function (p) { sR += p.w * p.ref; sw2 += p.w; });
    sR /= sw2;
    var dists = el.map(function (r) { return r.dist; }), lo = Math.min.apply(null, dists), hi = Math.max.apply(null, dists);
    var interp = D >= lo && D <= hi;
    var own = near.flatSec * Math.pow(D / near.dist, kp), typ = predictSec(D, near.vdot), gap = own / typ - 1;
    var sec = Math.exp(sL), months = el.map(function (r) { return monthsAgo(r.month, today); });
    return { sec: sec, vdot: vdot(D, sec / 60), refDist: near.dist, near: near, used: el, n: el.length, interp: interp,
      lambda: lambda, kp: kp, gap: gap, alert: Math.abs(gap) > MULTI.alert,
      old: months.every(function (m) { return m !== null && m > MULTI.oldAlert; }),
      parts: { proj: (interp ? MULTI.interp : MULTI.extrap) * jump(near), ref: sR, mix: MULTI.mixShare * 100 * Math.abs(Math.log(own / typ)) } };
  }
  /** Inverse of the standard normal CDF (bisection; only used for the tail shift). */
  function tpInvStd(q) {
    var lo = -8, hi = 8;
    for (var i = 0; i < 80; i++) { var m = (lo + hi) / 2; if (phi(m) < q) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  return {
    DIST: DIST, RESULT_KEYS: RESULT_KEYS, BANDS: BANDS,
    vo2: vo2, pctMax: pctMax, vdot: vdot, paceAt: paceAt, predictSec: predictSec,
    hillFactor: hillFactor, HILL_K: HILL_K, HILL_MIN_PER_KM: HILL_MIN_PER_KM,
    bandFor: bandFor, repPace: repPace, tempoPct: tempoPct, tempoPace: tempoPace, recoveryFor: recoveryFor, EASY: EASY,
    parseTime: parseTime, fmtPace: fmtPace, fmtTime: fmtTime, fmtMinutes: fmtMinutes, pad: pad,
    results: results, testResult: testResult, bestResult: bestResult, paces: paces, heartRates: heartRates,
    AG_10K: AG_10K, ageGrade: ageGrade, weekMinOf: weekMinOf, TIER: TIER, tierNote: tierNote, loadTier: loadTier,
    pickTier: pickTier, tierLevel: tierLevel, doublesOk: doublesOk,
    rawIndex: rawIndex, testIndex: testIndex, raceIndex: raceIndex, endurance: endurance, eProfile: eProfile,
    E_TEST: E_TEST, E_THRESHOLD: E_THRESHOLD, E_FLAT_MAX: E_FLAT_MAX, E_HILLY_MAX: E_HILLY_MAX, E_RATIO_MIN: E_RATIO_MIN,
    addRace: addRace, chanceRef: chanceRef, MULTI: MULTI, monthsAgo: monthsAgo, refSd: refSd,
    gainPct: gainPct, gainRoom: gainRoom, ROOM: ROOM, hrLevel: hrLevel, success: success, tierFor: tierFor, phi: phi,
    DAY_SD: DAY_SD, CHANCE: CHANCE, distExp: distExp, daySd: daySd, chanceBias: chanceBias, tpCdf: tpCdf, shownPct: shownPct,
    GAIN: GAIN, RUN_FACTOR: RUN_FACTOR
  };
})();
