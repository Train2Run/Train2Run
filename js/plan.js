/* Train2Run — plan builder and quality checks.
   Rules: PRD.md › "Training method", F5 and "Quality checks". */
var Plan = (function () {
  'use strict';

  // Version of the pace/plan rules. Bump it whenever a rule changes so plans
  // saved with older rules are rebuilt (see app.js › load).
  var MODEL = '2026-12-ramp-1'; // F36: quality capped by tier, easy runs by tier, start near the current volume; before: paces from the best recent VDOT ('2026-12-pace-2'), best VDOT whatever the goal ('2026-12-pace-1'), F33 load tiers ('2026-12-tier-1')

  var QUALITY ={ T: true, X: true, RP: true };
  var RUN_TYPES = { E: true, L: true, T: true, X: true, RP: true, SPR: true, RACE: true };
  function isQ(type) { return !!QUALITY[type]; }
  function isRun(type) { return !!RUN_TYPES[type]; }

  /* ---------- Sub-threshold formats ---------- */
  var FORMATS = {
    '20x45s': { reps: 20, dur: 45, rec: 15 },
    '7x3': { reps: 7, dur: 180, rec: 60 },
    '10x3': { reps: 10, dur: 180, rec: 60 },
    '3x6': { reps: 3, dur: 360, rec: 90 },
    '4x6': { reps: 4, dur: 360, rec: 90 },
    '5x6': { reps: 5, dur: 360, rec: 90 },
    '2x10': { reps: 2, dur: 600, rec: 120 },
    '3x10': { reps: 3, dur: 600, rec: 120 },
    '2x8': { reps: 2, dur: 480, rec: 120 },
    '2x5': { reps: 2, dur: 300, rec: 90 },
    hill20: { reps: 20, dur: 60, rec: 60, hill: true },
    hill15: { reps: 15, dur: 60, rec: 60, hill: true },
    hill12: { reps: 12, dur: 60, rec: 60, hill: true },
    // F22 hilly races: longer climbs, like the race's, for the same time uphill (20 × 1′ → 10 × 2′), jog down to recover.
    hillL10: { reps: 10, dur: 120, rec: 120, hill: true },
    hillL8: { reps: 8, dur: 120, rec: 120, hill: true },
    hillL6: { reps: 6, dur: 120, rec: 120, hill: true }
  };
  /** Lighter versions, used by the load control (X-session: 20 → 15 → 12 hills). */
  var REDUCED = { '5x6': '4x6', '4x6': '3x6', '3x10': '2x10', '10x3': '7x3', hill20: 'hill15', hill15: 'hill12', hillL10: 'hillL8', hillL8: 'hillL6' };
  /** F22: a race with at least 5 m of D+ per km is hilly; its X-session uses the long-climb formats. */
  var HILLY_PER_KM = 5;
  var HILLY_FMT = { hill20: 'hillL10', hill15: 'hillL8', hill12: 'hillL6' };
  function isHilly(dplus, raceKey) {
    var dist = Calc.DIST[raceKey];
    return !!dist && (parseFloat(dplus) || 0) / (dist / 1000) >= HILLY_PER_KM;
  }
  function hillFormat(fmtId, hilly) { return hilly && HILLY_FMT[fmtId] ? HILLY_FMT[fmtId] : fmtId; }

  /* ---------- Phases (PRD › "Threshold sessions") ---------- */
  /** Taper weeks, race week included. */
  var TAPER_WEEKS = { '5k': 1, '10k': 1, half: 2, marathon: 3 };
  /** Specific-phase weeks, by distance and plan length (n weeks). */
  function specWeeks(raceKey, n) {
    if (raceKey === '5k') return n <= 8 ? 3 : 4;
    if (raceKey === '10k') return n <= 8 ? 4 : 5;
    return n <= 8 ? 4 : n <= 12 ? 5 : 6;
  }
  /** { taper, spec } for an n-week plan: at least one general week when the plan allows it,
   *  and never a general week in the last 3 (race-pace sessions at W-2 and W-1). */
  function phaseWeeks(raceKey, n) {
    var taper = Math.min(TAPER_WEEKS[raceKey] || 1, n);
    return { taper: taper, spec: Math.max(0, Math.min(specWeeks(raceKey, n), n - taper - 1), Math.min(n, 3) - taper) };
  }

  /* ---------- Sub-threshold sessions: rep categories, weekly rotation, progression ---------- */
  /** Rep length and recovery (s): very short, short, medium, long, very long (half 15′, marathon 20′).
   *  Long reps: by load tier (LONG_REP, F33). */
  var TCAT = { vs: { dur: 45, rec: 15 }, s: { dur: 180, rec: 60 }, m: { dur: 360, rec: 90 }, l: { dur: 480, rec: 120 },
    vl: { dur: 900, rec: 180 } };
  /* F33: load tiers 1–5 (Débutant, Initié, Intermédiaire, Confirmé, Expert). Tiers 1, 3 and 5 keep the values of the
     old Beginner / Intermediate / Advanced levels; tiers 2 and 4 sit halfway (rounded down). Old plans and inputs
     that give a level instead of a tier: beginner 1, intermediate 3, advanced 5. */
  var TIER_OF_LEVEL = { beginner: 1, intermediate: 3, advanced: 5 };
  function tierOf(x) {
    if (typeof x === 'number' && x >= 1 && x <= 5) return Math.round(x);
    return TIER_OF_LEVEL[x] || 3;
  }
  /** Work minutes per tempo session: one line from the first week (TSTART, by tier) to the last specific week
   *  (TPEAK, by tier and race). Each session takes the reps of its category closest to that target. */
  var TSTART = { 1: 13, 2: 15, 3: 17, 4: 22, 5: 27 };
  var TPEAK = {
    1: { '5k': 22, '10k': 25, half: 28, marathon: 30 },
    2: { '5k': 26, '10k': 30, half: 34, marathon: 36 },
    3: { '5k': 30, '10k': 35, half: 40, marathon: 42 },
    4: { '5k': 35, '10k': 40, half: 45, marathon: 48 },
    5: { '5k': 40, '10k': 45, half: 50, marathon: 55 }
  };
  var VS_MAX = { 1: 28, 2: 32, 3: 36, 4: 40, 5: 44 }; // very short reps (45″/15″): most reps in a session
  var TEMPO_START_SHARE = 0.10; // F33: week-1 tempo minutes ≤ 10 % of the runner's current weekly time (min 5′)
  var ABOVE_CURRENT = 1.3;      // F33: warning when the first full week runs > 30 % above the current weekly time
  var DOUBLES_MAX = 1;          // F33: double threshold on 1 day a week at most
  // F36 (2026-12-17): quality sessions (tempo, X, race pace) a week at most, by tier; the extra days become easy runs
  var QMAX = { 1: 2, 2: 2, 3: 3, 4: 3, 5: 3 };
  // F36: easy-run length by tier, from the first week to the end of the general phase (min)
  var E_START = { 1: 30, 2: 35, 3: 45, 4: 45, 5: 45 }, E_END = { 1: 45, 2: 50, 3: 60, 4: 60, 5: 60 }, E_MIN = 30;
  // F36: when week 1 would run > 1.3 × the current weekly time: shorter easy runs (down to 30′), then one
  // quality session fewer, then one run fewer; what was taken away comes back from week 3, one thing every 2 weeks,
  // never in the last 3 weeks before race week.
  var RAMP = { back: 3, every: 2, lastK: 4 };
  /** Week pattern with at most `cap` quality days, `drop` fewer still (never below 1): keeps the quality day closest
   *  before the long run (race-pace day), then those furthest from it; the others become easy runs. */
  function capQuality(map, cap, drop) {
    var q = [], lDay = -1;
    for (var d = 0; d < 7; d++) if (map[d]) { if (map[d][0] === 'L') lDay = d; if (isQ(map[d][0])) q.push(d); }
    var n = Math.max(1, Math.min(cap, q.length) - (drop || 0));
    if (q.length <= n) return { map: map, cut: 0, q: q.length };
    var gap = function (x) { return lDay < 0 ? 7 - x : ((lDay - x + 7) % 7 || 7); };
    var order = q.slice().sort(function (a, b) { return gap(a) - gap(b); });
    var keep = [order[0]].concat(order.slice(1).reverse().slice(0, n - 1)), out = map.slice();
    q.forEach(function (x) { if (keep.indexOf(x) < 0) out[x] = ['E']; });
    return { map: out, cut: q.length - n, q: q.length };
  }
  /** The runner's current weekly running time (min), or null when unknown (older inputs). */
  function currentMin(inp) {
    var v = inp.weeklyMin;
    return v === null || v === undefined || v === '' || !isFinite(+v) || +v < 0 ? null : +v;
  }
  var TAPER_REPS = 0.75; // each taper week: 75 % of the peak minutes, then 75 % of that
  var THRESHOLD_MIN = [5, 60]; // check: minutes at threshold in one tempo session (outside race week)
  /** Long reps: 12′ (tier 1), 10′ (2), 8′ (3), 9′ (4), 10′ (5). */
  var LONG_REP = { 1: 720, 2: 600, 3: 480, 4: 540, 5: 600 };
  function repSecOf(cat, tier, raceKey) {
    if (cat === 'vl') return raceKey === 'marathon' ? 1200 : 900;
    if (cat === 'l') return LONG_REP[tierOf(tier)];
    return TCAT[cat].dur;
  }
  /** Categories of the week's tempo sessions, longest reps first.
   *  weekNo: week of the plan (1…) · spec: week of the specific phase of a half or marathon (1…), else 0.
   *  2 sessions: A weeks (1st, 3rd…) short + medium, B weeks very short + long.
   *  Half and marathon, specific phase, 3-week cycle: A short + long, B very short + very long, C medium + very long.
   *  1 session: short, very short, medium, long in turn (specific half / marathon: long, very long, very long).
   *  3 sessions: the pair plus a medium session; when the pair has it already, long (general) or short (specific). */
  function weekCats(nT, weekNo, spec) {
    if (nT <= 0) return [];
    var pair;
    if (spec) pair = [['l', 's'], ['vl', 'vs'], ['vl', 'm']][(spec - 1) % 3];
    else pair = weekNo % 2 === 1 ? ['m', 's'] : ['l', 'vs'];
    if (nT === 1) return spec ? [pair[0]] : [['s', 'vs', 'm', 'l'][(weekNo - 1) % 4]];
    if (nT === 2) return pair;
    var third = pair.indexOf('m') < 0 ? 'm' : spec ? 's' : 'l';
    return pair.concat([third]).sort(function (a, b) { return repRank(a) - repRank(b); });
  }
  function repRank(cat) { return ['vl', 'l', 'm', 's', 'vs'].indexOf(cat); } // longest reps first
  /** Weekday → category for the T days of a week pattern: the longest reps furthest from the long run,
   *  the shortest the day before it. */
  function tempoDays(map, weekNo, spec) {
    var lDay = -1, tDays = [];
    for (var d = 0; d < 7; d++) {
      if (!map[d]) continue;
      if (map[d][0] === 'L') lDay = d;
      if (map[d][0] === 'T') tDays.push(d);
    }
    var gap = function (d) { return lDay < 0 ? 7 - d : ((lDay - d + 7) % 7 || 7); };
    tDays.sort(function (a, b) { return gap(b) - gap(a); });
    var cats = weekCats(tDays.length, weekNo, spec), out = {};
    tDays.forEach(function (d, i) { out[d] = cats[i]; });
    return out;
  }

  /* ---------- Weekly templates (index 0 = Monday) ---------- */
  var SIX_A = [null, ['T', '3x10'], ['E'], ['T', '5x6'], ['E'], ['T', '10x3'], ['L']];
  var SIX_B = [null, ['T', '3x10'], ['E'], ['T', '5x6'], ['E'], ['X', 'hill20'], ['L']];
  var TEMPLATES = {
    '2': { seq: [null, ['E'], null, null, null, null, ['E']], range: [90, 120] },
    // F31: 5k and 10k at 2 runs, a tempo and an easy run
    '2T': { seq: [null, ['T', '2x10'], null, null, null, null, ['E']], range: [90, 120], tLen: [45, 60] },
    '3': { seq: [null, ['E'], null, ['T', '2x10'], null, null, ['L']], range: [150, 195], tLen: [45, 60] },
    '4': { seq: [null, ['T', '3x6'], ['E'], null, ['T', '2x10'], null, ['L']], range: [200, 245], tLen: [45, 55] },
    '5': { seq: [null, ['E'], ['T', '5x6'], null, ['E'], ['T', '3x10'], ['L']], range: [270, 330], tLen: [55, 65] },
    '6A': { seq: SIX_A, range: [335, 395], tLen: [55, 70] },
    '6B': { seq: SIX_B, range: [335, 395], tLen: [55, 70] },
    '7A': { seq: [['E']].concat(SIX_A.slice(1)), range: [380, 455], tLen: [55, 70] },
    '7B': { seq: [['E']].concat(SIX_B.slice(1)), range: [380, 455], tLen: [55, 70] }
  };
  /** The week pattern outside the specific phase: X-session days become tempo days. */
  function xAsTempo(map) { return map.map(function (x) { return x && x[0] === 'X' ? ['T'] : x; }); }
  /** 5k and 10k (F31): no option B (the endurance profile sets the X-sessions), 2 runs = tempo + easy run. */
  function templateKey(runs, option, raceKey) {
    if (isShort(raceKey)) return runs === 2 ? '2T' : runs >= 6 ? runs + 'A' : String(runs);
    return runs >= 6 ? runs + (option === 'B' ? 'B' : 'A') : String(runs);
  }

  /* ---------- F31: 5k and 10k, specific phase by endurance profile ---------- */
  var SHORT_RACES = { '5k': true, '10k': true };
  function isShort(raceKey) { return !!SHORT_RACES[raceKey]; }
  /* X-sessions at target race pace, by weeks before race week (k) and load tier [1, 3, 5] (2 and 4: xShort).
     Enduring profile: every specific week; powerful profile or no index: W-2 and W-1 only. 5k W-2 ends with
     300 m at the target's 1500 m pace (tail). Shorter plans drop the first rows (their specific phase is shorter). */
  function xr(reps, dist, rec, tail) { var o = { reps: reps, dist: dist, rec: rec }; if (tail) o.tail = { reps: tail, dist: 300, rec: 60 }; return o; }
  var X_SHORT = {
    '5k': {
      4: [xr(4, 800, 180), xr(5, 800, 150), xr(6, 800, 120)],
      3: [xr(4, 1000, 180), xr(5, 1000, 180), xr(6, 1000, 180)],
      2: [xr(4, 1000, 180), xr(5, 1000, 180, 3), xr(6, 1000, 180, 4)],
      1: [xr(3, 1000, 180), xr(3, 1000, 180), xr(4, 1000, 180)]
    },
    '10k': {
      5: [xr(5, 1000, 90), xr(6, 1000, 90), xr(8, 1000, 90)],
      4: [xr(3, 1500, 120), xr(4, 1500, 120), xr(5, 1500, 120)],
      3: [xr(3, 2000, 120), xr(4, 2000, 120), xr(5, 2000, 120)],
      2: [xr(2, 3000, 120), xr(3, 3000, 120), xr(3, 3000, 120)],
      1: [xr(5, 1000, 90), xr(6, 1000, 90), xr(8, 1000, 90)]
    }
  };
  /** F33: the X-session of a load tier. Tiers 1, 3, 5: the table's columns. Tiers 2 and 4: the column below,
   *  with the reps halfway to the column above, rounded down (5 × 1000 m and 6 → 5; 6 and 8 → 7). */
  function xShort(raceKey, k, tier) {
    var row = X_SHORT[raceKey][k], t = tierOf(tier);
    if (t % 2) return row[(t - 1) / 2];
    var lo = row[t / 2 - 1], hi = row[t / 2], o = xr(Math.floor((lo.reps + hi.reps) / 2), lo.dist, lo.rec);
    if (lo.tail) o.tail = { reps: lo.tail.reps, dist: lo.tail.dist, rec: lo.tail.rec };
    return o;
  }
  var E_RAMP = 0.15; // powerful profile: tempo minutes up to +15 % at W-1, in equal steps through the specific phase
  /** Does this week of a 5k / 10k plan hold an X-session? Enduring: every specific week; otherwise W-2 and W-1. */
  function shortXWeek(raceKey, k, phase, prof) {
    return isShort(raceKey) && phase === 'specific' && !!X_SHORT[raceKey][k] && (k <= 2 || prof === 'enduring');
  }

  /* ---------- Race-pace sessions, W-2 and W-1 Saturdays ---------- */
  var RACE_PACE = {
    '5k': [{ reps: 5, dist: 1000, rec: 120 }, { reps: 8, dist: 400, rec: 60 }],
    '10k': [{ reps: 3, dist: 3000, rec: 120 }, { reps: 8, dist: 1000, rec: 90 }],
    // Half pace is close to LT2, marathon pace near a medium tempo: about 1.6 × more distance at marathon pace
    half: [{ reps: 3, dist: 3000, rec: 120 }, { reps: 2, dist: 3000, rec: 120 }],
    marathon: [{ reps: 3, dist: 5000, rec: 90 }, { reps: 2, dist: 5000, rec: 90 }]
  };
  /** Option B: the X-sessions of W-4 and W-3 are at race pace too, on the X-session day (jog recoveries). */
  var RACE_PACE_X = {
    '5k': [{ reps: 3, dist: 1000, rec: 120 }, { reps: 5, dist: 800, rec: 120 }],
    '10k': [{ reps: 4, dist: 1500, rec: 120 }, { reps: 4, dist: 2000, rec: 120 }],
    half: [{ reps: 4, dist: 1500, rec: 120 }, { reps: 3, dist: 2500, rec: 120 }],
    marathon: [{ reps: 3, dist: 3000, rec: 90 }, { reps: 3, dist: 4000, rec: 90 }]
  };
  // Target effort (RPE 1–10). Race pace = the X-session close to the race: 8 for 5k pace, 7 otherwise.
  var RACE_EFFORT = { '5k': 8, '10k': 7, half: 7, marathon: 7 };
  var EFFORT = { E: 3, L: 4, T: 6, X: 8, SPR: 4, RACE: 9, PPG: 5 };
  /** F32: expected RPE of a session, continuous with its duration: easy run from 2 (≤ 32′30) to 3 (≥ 52′30), long run
   *  from 4 (≤ 62′30) to 5 (≥ 92′30); other sessions: their target effort. The actual load compares the runner's RPE
   *  with it (track.js), so a few more minutes never make a jump. */
  function effortRef(s) {
    if (s.type === 'E') return Math.min(3, Math.max(2, 2.5 + (s.dur - 42.5) / 20));
    if (s.type === 'L') return Math.min(5, Math.max(4, 4.5 + (s.dur - 77.5) / 30));
    return s.effort;
  }
  /** Finer target effort: easy run 2 (≤ 40′) or 3; long run 4 (≤ 75′) or 5 (the expected RPE, rounded);
   *  X-session 8 for the full 20 minutes uphill (20 × 1′ or 10 × 2′), 7 when lighter;
   *  F31: 5k / 10k X-session at race pace 1 lower when lighter than its table (fewer or shorter reps, fewer 300 m). */
  function effortFor(s) {
    if (s.type === 'E' || s.type === 'L') return Math.round(effortRef(s));
    if (s.type === 'X') return s.reps * (s.repSec || 60) >= 1200 ? 8 : 7;
    if (s.type === 'RP' && s.xFull) {
      var f = s.xFull, lighter = s.reps < f.reps || s.repDist < f.dist || (s.tail ? s.tail.reps : 0) < f.tail;
      return lighter ? f.effort - 1 : f.effort;
    }
    return null;
  }

  /* ---------- Long runs (PRD › "Long runs") ---------- */
  /* Minutes at easy pace, rounded to 5. cap: peak by distance · peakK: weeks before race week (J-21 / J-28)
     startBy: first long run when the runner gives no recent long run, by load tier (start / startBeginner: the
     old levels) · step: normal rise (Frandsen 2025: ≤ 10 %
     of the longest run of the previous 4 weeks) · acc*: faster rise, only when the peak can't be reached
     otherwise · assim: absorption week, run = 70 % + a walk · taper: each week after the peak = 75 % of the one before. */
  var LONG = { cap: { '5k': 75, '10k': 90, half: 120, marathon: 210 }, peakK: { '5k': 3, '10k': 3, half: 3, marathon: 4 },
    start: 60, startBeginner: 45, startBy: { 1: 45, 2: 50, 3: 60, 4: 60, 5: 60 }, step: 0.10, accStep: 0.20, accMin: 10, accFrom: 50, assim: 0.7, taper: 0.75,
    walkMin: 10, walkMax: 45 };
  /** Shortest preparation (weeks) by distance: the plan is not built below it (app.js › validate). */
  var MIN_WEEKS = { '5k': 6, '10k': 6, half: 10, marathon: 12 };
  function floor5(x) { return Math.floor(x / 5 + 1e-9) * 5; }
  /** Absorption week: the week before the peak, then every 4 weeks back, never before the 3rd week. */
  function isAssim(k, s, pk) { return k > pk && (k - pk - 1) % 4 === 0 && s >= 3; }
  /** Long run of every week of an n-week plan (s = 1…n; s = n is race week, no long run).
   *  acc: weeks (s) allowed the faster rise. */
  function longSeq(n, cap, pk, st, fl, acc) {
    var d = [], fast = {}, nAcc = 0;
    for (var s = 1; s <= n; s++) {
      var k = n - s, v, prev = d.slice(Math.max(0, s - 5), s - 1).filter(function (x) { return x > 0; });
      var m30 = prev.length ? Math.max.apply(null, prev) : st;
      if (k === 0) v = 0;
      else if (s === 1) v = Math.min(cap, st);
      else if (k < pk) v = Math.max(fl, round5(LONG.taper * d[s - 2]));
      else if (isAssim(k, s, pk)) v = Math.max(fl, round5(LONG.assim * m30));
      else {
        var step = Math.max(5, floor5(LONG.step * m30));
        if (acc[s] && m30 >= LONG.accFrom) {
          var big = Math.max(LONG.accMin, floor5(LONG.accStep * m30));
          if (big > step && m30 + step < cap) { step = big; fast[s] = true; nAcc++; }
        }
        v = Math.min(cap, m30 + step);
      }
      d.push(v);
    }
    return { d: d, fast: fast, nAcc: nAcc, peak: d[Math.max(0, n - pk - 1)] };
  }
  /** The long-run plan: Frandsen steps first; the faster rise on as few weeks as possible, the last ones
   *  before the peak, only when the peak can't be reached otherwise.
   *  → { byK: { k: { dur, assim, walk, fast } }, cap, peak, peakK, nAcc } */
  function longPlan(n, raceKey, tier, recent) {
    var cap = LONG.cap[raceKey] || 90, pk = LONG.peakK[raceKey] || 3;
    var def = LONG.startBy[tierOf(tier)];
    var st = recent > 0 ? Math.min(cap, Math.max(5, round5(recent))) : def;
    var fl = Math.min(def, st);
    var order = [];
    for (var s = n - pk; s >= 2; s--) if (!isAssim(n - s, s, pk)) order.push(s);
    var acc = {}, g = longSeq(n, cap, pk, st, fl, acc);
    for (var i = 0; g.peak < cap && i < order.length; i++) { acc[order[i]] = true; g = longSeq(n, cap, pk, st, fl, acc); }
    var byK = {};
    g.d.forEach(function (v, j) {
      var s2 = j + 1, k = n - s2, a = isAssim(k, s2, pk) && j > 0;
      byK[k] = { dur: v, assim: a, fast: !!g.fast[s2] };
      if (a) byK[k].walk = Math.min(LONG.walkMax, Math.max(LONG.walkMin, round5(g.d[j - 1] - v)));
    });
    return { byK: byK, cap: cap, peak: g.peak, peakK: pk, nAcc: g.nAcc, start: st, def: def };
  }

  /* ---------- Dates ---------- */
  function toDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function iso(d) { return d.getFullYear() + '-' + Calc.pad(d.getMonth() + 1) + '-' + Calc.pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function weekday(d) { return (d.getDay() + 6) % 7; }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function round5(x) { return Math.round(x / 5) * 5; }
  function ceil5(x) { return Math.ceil(x / 5) * 5; }

  /** Preparation length: start date from weeks, or weeks from start date. */
  function prep(raceDate, startDate, weeks) {
    if (!raceDate) return null;
    var D = toDate(raceDate);
    if (startDate) {
      var S = toDate(startDate);
      var days = daysBetween(S, D) + 1;
      if (days < 1) return { error: 'startAfterRace' };
      return { startDate: startDate, weeks: Math.ceil(days / 7) };
    }
    var w = parseInt(weeks, 10);
    if (w > 0) return { startDate: iso(addDays(D, -7 * w + 1)), weeks: w };
    return null;
  }

  /* ---------- Placing the template on the user's days ---------- */
  function patternIssues(map, runs) {
    var issues = {};
    for (var d = 0; d < 7; d++) {
      var a = map[d], b = map[(d + 1) % 7], c = map[(d + 2) % 7];
      if (a && b && isQ(a[0]) && isQ(b[0])) issues.consecutiveQuality = true;
      if (runs === 3 && a && b) issues.noRestDay = true;
      if (a && a[0] === 'X' && ((b && isQ(b[0])) || (c && isQ(c[0])))) issues.xRecovery = true;
    }
    return Object.keys(issues);
  }
  function combos(arr, k) {
    var out = [];
    (function rec(start, acc) {
      if (acc.length === k) { out.push(acc.slice()); return; }
      for (var i = start; i < arr.length; i++) { acc.push(arr[i]); rec(i + 1, acc); acc.pop(); }
    })(0, []);
    return out;
  }
  function arrange(seq, avail, runs) {
    var items = [], refDays = [];
    for (var i = 0; i < 7; i++) if (seq[i]) { items.push(seq[i]); refDays.push(i); }
    if (refDays.every(function (d) { return avail[d]; })) return { map: seq.slice(), moved: false, issues: [] };
    var days = [];
    for (i = 0; i < 7; i++) if (avail[i]) days.push(i);
    if (days.length < items.length) return { map: null, need: items.length };
    var n = items.length, best = null;
    combos(days, n).forEach(function (c) {
      for (var r = 0; r < n; r++) {
        var map = [null, null, null, null, null, null, null];
        for (var j = 0; j < n; j++) map[c[j]] = items[(j + r) % n];
        var hard = patternIssues(map, runs).length, soft = 0;
        for (var d = 0; d < 7; d++) {
          var s = map[d];
          if (!s) continue;
          if (s[0] === 'L' && d < 5) soft += 3;
          if (runs === 5 && s[0] === 'L' && !(map[(d + 6) % 7] && map[(d + 6) % 7][0] === 'T')) soft += 2;
          if (runs === 2 && map[(d + 1) % 7]) soft += 2;
          if (!seq[d] || seq[d][0] !== s[0]) soft += 1;
        }
        var total = hard * 100 + soft;
        if (!best || total < best.total) best = { map: map, total: total };
      }
    });
    return { map: best.map, moved: true, issues: patternIssues(best.map, runs) };
  }

  /* ---------- Other week rotations (user's "Another rotation" button) ---------- */
  /** Preference score of a week (lower is better): long run at the weekend, T the day before L at 5 runs,
   *  spacing at 2 runs, close to the reference days. Same scoring as arrange(). */
  function softScore(map, seq, runs) {
    var soft = 0;
    for (var d = 0; d < 7; d++) {
      var s = map[d];
      if (!s) continue;
      if (s[0] === 'L' && d < 5) soft += 3;
      if (runs === 5 && s[0] === 'L' && !(map[(d + 6) % 7] && map[(d + 6) % 7][0] === 'T')) soft += 2;
      if (runs === 2 && map[(d + 1) % 7]) soft += 2;
      if (!seq[d] || seq[d][0] !== s[0]) soft += 1;
    }
    return soft;
  }
  function typeKey(map) { return map.map(function (x) { return x ? x[0] : '-'; }).join('.'); }
  /** Distinct orders of a multiset of session types (e.g. T, E, T, L → 12 orders). */
  function uniquePerms(types) {
    var count = {}, keys = [], out = [];
    types.forEach(function (t) { if (!count[t]) { count[t] = 0; keys.push(t); } count[t]++; });
    (function rec(acc) {
      if (acc.length === types.length) { out.push(acc.slice()); return; }
      keys.forEach(function (k) { if (count[k]) { count[k]--; acc.push(k); rec(acc); acc.pop(); count[k]++; } });
    })([]);
    return out;
  }
  /** All weeks that respect the Norwegian-method spacing rules on the user's days.
   *  list[0] is always the advised week (arrange()); the others follow, best score first.
   *  Same sessions as the template; formats keep the template order through the week.
   *  If no week respects the rules, only the advised one (with its warnings) is offered. */
  function rotations(seq, avail, runs) {
    var base = arrange(seq, avail, runs);
    if (!base.map) return { list: [], need: base.need };
    var list = [base];
    if (base.issues.length) return { list: list };
    var items = seq.filter(Boolean), types = items.map(function (x) { return x[0]; });
    var fmts = {};
    items.forEach(function (x) { (fmts[x[0]] = fmts[x[0]] || []).push(x); });
    var days = [];
    for (var i = 0; i < 7; i++) if (avail[i]) days.push(i);
    var seen = {}, alts = [];
    seen[typeKey(base.map)] = true;
    var perms = uniquePerms(types);
    combos(days, items.length).forEach(function (c) {
      perms.forEach(function (p) {
        var map = [null, null, null, null, null, null, null], used = {};
        c.forEach(function (d, j) { var t = p[j]; used[t] = used[t] || 0; map[d] = fmts[t][used[t]++]; });
        var k = typeKey(map);
        if (seen[k] || patternIssues(map, runs).length) return;
        seen[k] = true;
        alts.push({ map: map, moved: true, issues: [], score: softScore(map, seq, runs), order: alts.length });
      });
    });
    alts.sort(function (a, b) { return a.score - b.score || a.order - b.order; });
    return { list: list.concat(alts) };
  }

  /* ---------- Sessions ---------- */
  /** Session minutes: 20′ warm-up, reps and recoveries, cool-down. tail: a second block of reps after one more recovery (F31). */
  function qualityMinutes(f, repSec, tail) {
    var dur = repSec || f.dur;
    var sub = 20 + f.reps * dur / 60 + (f.reps - 1) * f.rec / 60;
    if (tail) sub += f.rec / 60 + tail.reps * tail.repSec / 60 + (tail.reps - 1) * tail.rec / 60;
    var cd = sub < 50 ? 8 : 5;
    return { total: Math.round(sub + cd), cooldown: cd };
  }
  function session(date, type, extra) {
    var s = { date: iso(date), wd: weekday(date), type: type };
    for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) s[k] = extra[k];
    s.effort = s.effort || effortFor(s) || EFFORT[type] || 3;
    s.load = loadOf(s);
    return s;
  }
  /* ---------- F32: training load (PRD › "Training load") ----------
     Banister TRIMP, minute by minute: a minute weighs x · 0.64 · e^(1.92 x), x = the intensity of its pace as a share of
     the VO2 reserve, (VO2 − 3.5) / (VDOT − 3.5) (≈ share of the heart-rate reserve), with the VDOT of the week's paces.
     Warm-up, cool-down, easy and long runs: middle of the easy range. Reps: their target pace. Recoveries: between the
     rep and easy running (the heart rate comes down with a ~1′ time constant). A continuous effort drifts towards the
     maximum as it uses up the time the pace can be held (VDOT model: 45′ at 10k pace, 67′ at LT2), so a race reaches
     it at the finish and a tempo hardly moves. Each minute past the 60th weighs a little more (+30 % per hour, growing).
     Absorption walk at 5 km/h. PPG is not running load (0). */
  var TRIMP = { k: 1.92, tau: 60, durFrom: 60, durPerHour: 0.3, walkVO2: 0.1 * 5000 / 60 };
  var RACE_AROUND = { warm: 15, cool: 10 }; // race day: easy warm-up and cool-down (minutes)
  var lctx = null; // paces of the week being built: { vd, xe (easy intensity) } — set by useLoadPaces
  var tlimCache = {};
  function useLoadPaces(pc) { lctx = { vd: pc.vdot }; lctx.xe = intensity((pc.easyFast + pc.easySlow) / 2); }
  function intensity(paceSec) { return (Calc.vo2(60000 / paceSec) - 3.5) / (lctx.vd - 3.5); }
  function trimpW(x) { x = Math.max(0, x); return x * 0.64 * Math.exp(TRIMP.k * x); }
  /** Mean of trimpW while x goes linearly from a to b. */
  function trimpMean(a, b) {
    if (Math.abs(b - a) < 1e-9) return trimpW(a);
    var k = TRIMP.k, F = function (x) { return Math.exp(k * x) * (x / k - 1 / (k * k)); };
    return 0.64 * (F(b) - F(a)) / (b - a);
  }
  /** Minutes a pace can be held (VDOT model); Infinity at 80 % of VDOT or less. */
  function timeLimit(paceSec) {
    var key = lctx.vd.toFixed(3) + '|' + paceSec.toFixed(2);
    if (tlimCache[key] !== undefined) return tlimCache[key];
    var f = Calc.vo2(60000 / paceSec) / lctx.vd, lo = 0.1, hi = 1e5;
    if (f <= 0.8) return (tlimCache[key] = Infinity);
    for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (Calc.pctMax(m) > f) lo = m; else hi = m; }
    return (tlimCache[key] = (lo + hi) / 2);
  }
  /** A continuous effort of L minutes at a pace: { w: weighted minutes, x: intensity at its end }. */
  function effortBlock(paceSec, L) {
    var x0 = intensity(paceSec), T = timeLimit(paceSec), up = Math.max(0, 1 - x0);
    if (!up || !isFinite(T) || L <= 0) return { w: L * trimpW(x0), x: x0 };
    var tr = Math.min(L, T), x1 = x0 + up * tr / T;
    return { w: tr * trimpMean(x0, x1) + (L - tr) * trimpW(x1), x: x1 };
  }
  /** Mean intensity of a recovery of rec seconds after an effort ending at x. */
  function recoveryX(x, rec) { return rec > 0 ? lctx.xe + (x - lctx.xe) * TRIMP.tau / rec * (1 - Math.exp(-rec / TRIMP.tau)) : x; }
  /** n reps of sec seconds at a pace with rec seconds between them: { w, min, x (end of a rep) }. */
  function repsLoad(n, sec, rec, paceSec) {
    if (!n) return { w: 0, min: 0, x: lctx.xe };
    var b = effortBlock(paceSec, sec / 60);
    return { w: n * b.w + (n - 1) * rec / 60 * trimpW(recoveryX(b.x, rec)), min: (n * sec + (n - 1) * rec) / 60, x: b.x };
  }
  /** Session load (F32). */
  function loadOf(s) {
    if (s.type === 'PPG' || !lctx) return 0;
    var w = 0, min = 0, r;
    function add(p) { w += p.w; min += p.min; }
    switch (s.type) {
      case 'T': add(repsLoad(s.reps, s.repSec, s.rec, s.pace.mid)); break;
      case 'X': add(repsLoad(s.reps, s.repSec, s.rec, s.pace.ref)); break;
      case 'RP':
        r = repsLoad(s.reps, s.repSec, s.rec, s.pace.mid); add(r);
        if (s.tail) {
          add({ w: s.rec / 60 * trimpW(recoveryX(r.x, s.rec)), min: s.rec / 60 });
          add(repsLoad(s.tail.reps, s.tail.repSec, s.tail.rec, s.tail.pace));
        }
        break;
      case 'SPR': add({ w: s.reps * s.repSec / 60 * trimpW(1), min: s.reps * s.repSec / 60 }); break;
      case 'RACE': r = effortBlock(s.pace.mid, s.dur); add({ w: r.w, min: s.dur }); break;
    }
    var run = runMin(s);
    w += Math.max(0, run - min) * trimpW(lctx.xe);
    if (run > TRIMP.durFrom) w *= 1 + TRIMP.durPerHour * Math.pow(run - TRIMP.durFrom, 2) / (2 * 60 * run);
    if (s.walk) w += s.walk * trimpW(TRIMP.walkVO2 / (lctx.vd - 3.5));
    return Math.round(w);
  }
  /** Load of a session at given paces, outside a build (checks). */
  function loadAt(s, pc) { var keep = lctx; useLoadPaces(pc); var l = loadOf(s); lctx = keep; return l; }
  /** Running minutes: the session, plus the warm-up and cool-down around a race. */
  function runMin(s) { return s.dur + (s.around ? s.around.warm + s.around.cool : 0); }
  /** Time out: running minutes plus the walk. */
  function totalMin(s) { return runMin(s) + (s.walk || 0); }
  /** Target distance of a session (km), at its target paces: reps at rep pace (race distance for race pace),
   *  everything else (warm-up, recoveries, cool-down, easy and long runs, sprints) at the middle of the easy
   *  pace range. The absorption walk is not counted. PPG: 0. */
  function sessionKm(s, pc, raceKey) {
    var easy = s.pace && s.pace.fast && s.pace.slow && (s.type === 'E' || s.type === 'L') ? (s.pace.fast + s.pace.slow) / 2 : (pc.easyFast + pc.easySlow) / 2;
    var work = s.reps && s.repSec ? s.reps * s.repSec : 0, rest = Math.max(0, s.dur * 60 - work);
    switch (s.type) {
      case 'E': case 'L': case 'SPR': return s.dur * 60 / easy;
      case 'T': return work / s.pace.mid + rest / easy;
      case 'X': return work / s.pace.ref + rest / easy;
      case 'RP': return s.reps * s.repDist / 1000 + (s.tail ? s.tail.reps * s.tail.dist / 1000 : 0) + rest / easy;
      case 'RACE': return Calc.DIST[raceKey] / 1000 + (s.around ? (s.around.warm + s.around.cool) * 60 / easy : 0);
    }
    return 0;
  }
  function easySession(date, type, dur, pc) {
    return session(date, type, { dur: dur, pace: { fast: pc.easyFast, slow: pc.easySlow } });
  }
  function thresholdSession(date, fmtId, pc) {
    var f = FORMATS[fmtId];
    var m = qualityMinutes(f);
    if (f.hill) {
      return session(date, 'X', { fmt: fmtId, reps: f.reps, repSec: f.dur, rec: f.rec, hill: true,
        dur: m.total, cooldown: m.cooldown, pace: { ref: pc.predicted['5k'] / 5 } });
    }
    var rp = Calc.tempoPace(pc.lt2, f.dur); // tempo: just under LT2, slower for longer reps
    return session(date, 'T', { fmt: fmtId, reps: f.reps, repSec: f.dur, rec: f.rec,
      thresholdMin: f.reps * f.dur / 60, dur: m.total, cooldown: m.cooldown,
      pace: { fast: rp.fast, slow: rp.slow, mid: rp.mid } });
  }
  /** Tempo session of one rep category. minReps: fewest reps the load control may leave.
   *  paceSec: rep length that sets the pace, when not the rep's own (very long reps: the long reps' pace). */
  function tempoSession(date, t, pc) {
    var m = qualityMinutes({ reps: t.reps, rec: t.rec }, t.repSec);
    var rp = Calc.tempoPace(pc.lt2, t.paceSec || t.repSec);
    var extra = t.paceSec ? { paceSec: t.paceSec } : {};
    return session(date, 'T', Object.assign(extra, { cat: t.cat, reps: t.reps, repSec: t.repSec, rec: t.rec, minReps: t.minReps,
      thresholdMin: t.reps * t.repSec / 60, dur: m.total, cooldown: m.cooldown,
      pace: { fast: rp.fast, slow: rp.slow, mid: rp.mid } }));
  }
  /** Race-pace session. tailPace (s/km): pace of spec.tail, the short reps that end the session (F31: 5k W-2). */
  function racePaceSession(date, spec, raceKey, racePace, tailPace) {
    var repSec = racePace * spec.dist / 1000;
    var tail = spec.tail && tailPace ? { reps: spec.tail.reps, dist: spec.tail.dist, rec: spec.tail.rec,
      repSec: tailPace * spec.tail.dist / 1000, pace: tailPace } : null;
    var m = qualityMinutes({ reps: spec.reps, rec: spec.rec }, repSec, tail);
    var extra = { reps: spec.reps, repDist: spec.dist, repSec: repSec, rec: spec.rec,
      dur: m.total, cooldown: m.cooldown, effort: RACE_EFFORT[raceKey], pace: { mid: racePace } };
    if (tail) extra.tail = tail;
    return session(date, 'RP', extra);
  }

  /* ---------- Build ---------- */
  /** One week configuration: template and its placement on the available days. */
  function setup(c) {
    var key = templateKey(c.runs, c.option, c.raceKey), tpl = TEMPLATES[key];
    if (!tpl) return { error: 'notEnoughDays', need: c.runs };
    var rot = rotations(tpl.seq, c.avail, c.runs);
    if (!rot.list.length) return { error: 'notEnoughDays', need: rot.need };
    var rotIndex = (Math.max(0, parseInt(c.rotation, 10) || 0)) % rot.list.length;
    var arr = rot.list[rotIndex];
    // F36: quality days capped by tier (and one fewer while the plan builds up to the runner's volume)
    var qc = capQuality(arr.map, QMAX[tierOf(c.tier || 3)], c.qDrop);
    if (qc.cut) arr = { map: qc.map, moved: arr.moved, issues: arr.issues };
    // Which weekday holds the race-pace session: last quality session before the long run
    // (no long run, 5k / 10k at 2 runs: the last quality session of the week).
    var rpDay = -1, lDay = -1;
    for (var d = 0; d < 7; d++) if (arr.map[d] && arr.map[d][0] === 'L') lDay = d;
    if (lDay >= 0) {
      for (var b = 1; b < 7; b++) {
        var dd = (lDay - b + 7) % 7;
        if (arr.map[dd] && isQ(arr.map[dd][0])) { rpDay = dd; break; }
      }
    } else {
      for (d = 6; d >= 0 && rpDay < 0; d--) if (arr.map[d] && isQ(arr.map[d][0])) rpDay = d;
    }
    return { key: key, tpl: tpl, rot: rot, rotIndex: rotIndex, arr: arr, rpDay: rpDay, runs: c.runs, avail: c.avail,
      qCut: qc.cut, qDrop: c.qDrop || 0, qCount: qc.q };
  }
  /** The week pattern for these settings, without building the plan (form preview, F19):
   *  { map, issues, index, count, hilly, ppg: { weekday: 'own' | 'after' } } or { error, need }. */
  function weekPreview(c) {
    var s = setup({ runs: c.runs, option: c.option, avail: c.avail, rotation: c.rotation, raceKey: c.raceKey, tier: c.tier });
    if (s.error) return { error: s.error, need: s.need };
    // PPG placed as in a full general week (free days first, away from hard days)
    var mon = toDate('2024-01-01'); // a Monday
    var week = { start: iso(mon), firstDay: iso(mon), end: iso(addDays(mon, 6)), sessions: [] };
    for (var d = 0; d < 7; d++) {
      var it = s.arr.map[d];
      if (it) week.sessions.push(session(addDays(mon, d), it[0], { dur: 30, effort: 1 }));
    }
    addPPG(week, { ppg: c.ppg, ppgDouble: c.ppgDouble, avail: c.avail, runs: c.runs }, s.arr.map);
    var ppg = {};
    week.sessions.forEach(function (x) { if (x.type === 'PPG') ppg[x.wd] = x.afterRun ? 'after' : 'own'; });
    return { map: s.arr.map, issues: s.arr.issues, index: s.rotIndex, count: s.rot.list.length,
      hilly: isHilly(c.dplus, c.raceKey), ppg: ppg, ppgShort: week.ppgShort || 0 };
  }
  /** Monday after a test day: new paces start with the next week (F23). */
  function weekAfter(ds) { var d = toDate(ds); return iso(addDays(d, 7 - weekday(d))); }

  /** inp: { raceDate, startDate, raceKey, targetSec, runs, option, ppg, maxWeekly (min), avail[7], vdot, doubles (0–3, advanced only),
   *        dplus (race D+ in m, F22), rotation, levelUps: [{ from, prev: { runs, option, avail, rotation } }] (F20: the weeks before `from` keep `prev`),
   *        retests: [{ date, vdot }] (F23: new paces from the Monday after), adjust: [{ sid, tip }] (F21),
   *        eIndex (F31: endurance index on the 3′ + 12′ scale, or null), eSource ('test' | 'races'),
   *        etests: [{ date, index }] (F31: a new 3′ + 12′ test; its profile from the Monday after) } */
  /** F36: the plan, starting near the runner's current weekly time. When week 1 would run more than 1.3 × it:
   *  shorter easy runs (5′ at a time, down to 30′), then one quality session fewer, then one run fewer (with
   *  shorter easy runs again), the first setting that fits; none fits → the lightest, and the warning stays.
   *  What was taken away comes back from week 3 (the run first, then the quality session 2 weeks later), never in
   *  the last 3 weeks before race week. Week 1 = the setup of the first week (before any "one more run", F20). */
  function build(inp) {
    var base = buildWith(inp, null), curMin = currentMin(inp);
    if (base.error || curMin === null) return base;
    var cap = ABOVE_CURRENT * curMin;
    function w1(p) { var w = p.weeks.filter(function (x) { return isFull(x) && x.phase !== 'race'; })[0]; return w ? w.runMin : 0; }
    if (w1(base) <= cap) return base;
    var tier = tierOf(inp.tier || inp.level), D = toDate(inp.raceDate), n = base.weeks.length;
    var ups = (inp.levelUps || []).filter(function (u) { return u && u.from && u.prev; }).sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    var c0 = ups.length ? ups[0].prev : { runs: inp.runs, option: inp.option, avail: inp.avail, rotation: inp.rotation };
    var s0 = setup({ runs: c0.runs, option: c0.option, avail: c0.avail, rotation: c0.rotation, raceKey: inp.raceKey, tier: tier });
    if (s0.error) return base;
    // Weeks that may bring something back: week 3 (week 2 in a 6-week plan), then every 2 weeks, k ≥ 4
    var backs = [];
    for (var idx = Math.min(RAMP.back, n - RAMP.lastK); idx >= 2 && n - idx >= RAMP.lastK; idx += RAMP.every) backs.push(iso(addDays(D, -7 * (n - idx) - 6)));
    var userFrom = ups.length ? ups[0].from : '9999';
    var levels = [[0, 0], [0, 1], [1, 0], [1, 1]].filter(function (l) {
      return (!l[1] || Math.min(QMAX[tier], s0.qCount) > 1) && (!l[0] || c0.runs > 2);
    });
    var best = null, bestRun = Infinity;
    for (var li = 0; li < levels.length; li++) {
      var rd = levels[li][0], qd = levels[li][1], auto = [];
      var cfg = function (r, q) { return { runs: c0.runs - r, option: c0.option, avail: c0.avail, rotation: c0.rotation, qDrop: q }; };
      // Back in order: the run, then the quality session
      if (rd && qd) { if (backs[0]) auto.push({ from: backs[0], prev: cfg(1, 1) }); if (backs[1]) auto.push({ from: backs[1], prev: cfg(0, 1) }); }
      else if (rd || qd) { if (backs[0]) auto.push({ from: backs[0], prev: cfg(rd, qd) }); }
      if (!backs.length) auto.push({ from: '9999', prev: cfg(rd, qd) }); // too short to bring it back
      auto = auto.filter(function (u) { return u.from < userFrom || u.from === '9999'; });
      if ((rd || qd) && !auto.length) continue;
      for (var e = E_START[tier]; e >= E_MIN; e -= 5) {
        if (!rd && !qd && e === E_START[tier]) continue; // that's the base plan
        var p = buildWith(inp, { eStart: e, ups: auto, drop: { runs: rd, q: qd } });
        if (p.error) continue;
        var r = w1(p);
        if (r <= cap) return p;
        if (r < bestRun) { best = p; bestRun = r; }
      }
    }
    return best && bestRun < w1(base) ? best : base;
  }
  function buildWith(inp, ramp) {
    var D = toDate(inp.raceDate), S = toDate(inp.startDate);
    var totalDays = daysBetween(S, D) + 1;
    if (totalDays < 1) return { error: 'startAfterRace' };
    var nBlocks = Math.ceil(totalDays / 7);
    var tier = tierOf(inp.tier || inp.level);
    var cur = setup({ runs: inp.runs, option: inp.option, avail: inp.avail, rotation: inp.rotation, raceKey: inp.raceKey, tier: tier });
    if (cur.error) return cur;
    var key = cur.key, tpl = cur.tpl, rot = cur.rot, rotIndex = cur.rotIndex, arr = cur.arr;

    // F20: earlier week configurations (before each "one more run"), oldest first.
    // F36: plus the lighter first weeks (one run or one quality session fewer), before the runner's own changes.
    var levelUps = (inp.levelUps || []).filter(function (u) { return u && u.from && u.prev; })
      .concat(ramp && ramp.ups ? ramp.ups : [])
      .sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    var setups = {};
    function confFor(ws) {
      for (var i = 0; i < levelUps.length; i++) {
        if (ws < levelUps[i].from) {
          var c = levelUps[i].prev, ck = JSON.stringify(c);
          if (!setups[ck]) setups[ck] = setup({ runs: c.runs, option: c.option, avail: c.avail, rotation: c.rotation, raceKey: inp.raceKey, tier: tier, qDrop: c.qDrop });
          return setups[ck].error ? cur : setups[ck];
        }
      }
      return cur;
    }
    // F23: paces from the latest re-test before this week.
    var retests = (inp.retests || []).filter(function (r) { return r && r.date && r.vdot > 0; })
      .map(function (r) { return { from: weekAfter(r.date), vdot: r.vdot }; })
      .sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    var paceCache = {};
    function vdotFor(ws) {
      var v = inp.vdot;
      retests.forEach(function (r) { if (r.from <= ws) v = r.vdot; });
      return v;
    }
    function pcFor(ws) { var v = vdotFor(ws); return paceCache[v] || (paceCache[v] = Calc.paces(v)); }
    // F31: endurance index from the latest 3′ + 12′ re-test before this week, else the one given
    var eIndex0 = typeof inp.eIndex === 'number' && isFinite(inp.eIndex) ? inp.eIndex : null;
    var etests = (inp.etests || []).filter(function (r) { return r && r.date && typeof r.index === 'number' && isFinite(r.index); })
      .map(function (r) { return { from: weekAfter(r.date), index: r.index }; })
      .sort(function (a, b) { return a.from < b.from ? -1 : 1; });
    function eIndexFor(ws) {
      var v = eIndex0;
      etests.forEach(function (r) { if (r.from <= ws) v = r.index; });
      return v;
    }

    var pc = pcFor(inp.startDate);
    var racePace = inp.targetSec / (Calc.DIST[inp.raceKey] / 1000);
    var long = inp.raceKey === 'half' || inp.raceKey === 'marathon';
    var short = isShort(inp.raceKey);
    var hilly = isHilly(inp.dplus, inp.raceKey); // F22
    // F31: pace of the 300 m that end the 5k W-2 X-session: the target's 1500 m pace (flat equivalent)
    var dist = Calc.DIST[inp.raceKey];
    var tailPace = Calc.predictSec(1500, Calc.vdot(dist, inp.targetSec / Calc.hillFactor(inp.dplus, dist) / 60)) / 1.5;
    // F33: load tier (older inputs give a level). Week-1 tempo minutes: at most 10 % of the runner's current
    // weekly running time (min 5′), when it is known.
    var nGeneral = Math.max(nBlocks - 3, 0); // easy-run progression
    // F36: easy runs from their tier's start (or shorter, to start near the current volume) to their tier's end
    var eS = ramp && ramp.eStart ? ramp.eStart : E_START[tier], eE = E_END[tier];
    var ph = phaseWeeks(inp.raceKey, nBlocks), nProg = nBlocks - ph.taper; // tempo reps grow up to the last specific week
    var curMin = currentMin(inp);
    var tStart = TSTART[tier], tPeak = TPEAK[tier][inp.raceKey] || TPEAK[tier]['10k'];
    if (curMin !== null) tStart = Math.min(tStart, Math.max(5, TEMPO_START_SHARE * curMin));
    // Floor: the shortest session of the last normal week, at most that week's target (so rounding up never compounds)
    var tK = null, tNormal = false, tMins = [], tFloor = 0;
    /** Target work minutes of a tempo session in week k: start → peak through the plan, 75 % per taper week.
     *  F31: 5k / 10k, powerful profile: × up to 1.15 at W-1, in equal steps through the specific phase. */
    function tempoTarget(k) {
      if (k > 0 && k < ph.taper) return tPeak * Math.pow(TAPER_REPS, ph.taper - k);
      var p = nProg > 1 ? Math.min(1, (nBlocks - 1 - k) / (nProg - 1)) : 1;
      return (tStart + (tPeak - tStart) * Math.max(0, p)) * rampFor(k);
    }
    function rampFor(k) {
      if (!short || k < ph.taper || k >= ph.taper + ph.spec) return 1;
      if (Calc.eProfile(eIndexFor(iso(addDays(D, -7 * k - 6)))) !== 'powerful') return 1;
      return 1 + E_RAMP * (ph.taper + ph.spec - k) / ph.spec;
    }
    /** Tempo of category cat in week k: the reps closest to the target minutes, never more than 1′ under the floor
     *  unless the extra rep would overshoot the target by more than 25 % (absorption and taper weeks aside);
     *  very short reps capped by tier.
     *  Very long reps: a set number of reps (peak ÷ 15′ half / 20′ marathon), the rep length grows up to 15′ / 20′.
     *  Absorption week: one rep fewer (very long: about one long rep less in all). */
    function tempoSpec(cat, k, assim) {
      var taper = k > 0 && k < ph.taper;
      if (k !== tK) {
        if (tK !== null && tNormal && tMins.length) tFloor = Math.min(tempoTarget(tK), Math.min.apply(null, tMins));
        tMins = []; tK = k; tNormal = !assim && !taper;
      }
      var target = tempoTarget(k), floor = assim || taper ? 0 : tFloor, lDur = repSecOf('l', tier, inp.raceKey) / 60;
      var reps, len, capped = false;
      if (cat === 'vl') {
        // Same number of reps all along (peak ÷ max length); the rep length grows with the target
        var maxLen = repSecOf('vl', tier, inp.raceKey) / 60, minLen = lDur + 1;
        reps = Math.max(1, Math.round(tPeak / maxLen));
        len = Math.min(maxLen, Math.max(minLen, Math.round(target / reps)));
        while (reps * len < floor - 1 && len < maxLen) len++;
        if (assim) len = Math.max(lDur, Math.round((reps * len - lDur) / reps));
      } else {
        len = repSecOf(cat, tier, inp.raceKey) / 60;
        reps = Math.max(1, Math.round(target / len));
        // 1′ of tolerance; no extra rep that would overshoot the target by more than 25 % (12′ reps of beginners)
        var up = Math.ceil((floor - 1) / len - 1e-9);
        if (reps * len < floor - 1 && up * len <= target * 1.25) reps = up;
        if (cat === 'vs' && reps > VS_MAX[tier]) { reps = VS_MAX[tier]; capped = true; }
        if (assim) reps = Math.max(1, reps - 1);
      }
      if (!capped && tNormal) tMins.push(reps * len);
      var startReps = cat === 'vl' ? 1 : Math.max(1, Math.round(tStart / len));
      return { cat: cat, reps: reps, repSec: Math.round(len * 60), rec: TCAT[cat].rec,
        // never under 5′ of work (very short reps: 7 × 45″), so a lighter session is still a tempo
        minReps: Math.max(1, Math.ceil(startReps / 2), Math.ceil(THRESHOLD_MIN[0] * 60 / Math.round(len * 60) - 1e-9)),
        // Very long reps run at the pace of the tier's long reps (not slower: they stay a tempo)
        paceSec: cat === 'vl' ? repSecOf('l', tier, inp.raceKey) : 0 };
    }
    /** F31: the 5k / 10k X-session of week k (table X_SHORT at target race pace). Hilly 10k, W-5: long climbs
     *  (10 × 2′) as before, unless a quality session follows within two days (the X-session needs two easy days). */
    function shortXSession(date, k, map, day) {
      if (hilly && inp.raceKey === '10k' && k === 5) {
        var n1 = map[(day + 1) % 7], n2 = map[(day + 2) % 7];
        if (!(n1 && isQ(n1[0])) && !(n2 && isQ(n2[0]))) return thresholdSession(date, hillFormat('hill20', true), pc);
      }
      var x = racePaceSession(date, xShort(inp.raceKey, k, tier), inp.raceKey, racePace, tailPace);
      // The table's size and effort: a lighter version (load control, advice) is 1 effort point lower
      x.xFull = { reps: x.reps, dist: x.repDist, tail: x.tail ? x.tail.reps : 0, effort: x.effort };
      return x;
    }
    var warnings = [];
    if (arr.issues.length) warnings.push({ code: 'daysRules', rules: arr.issues });
    if (inp.maxWeekly && inp.maxWeekly < tpl.range[0]) warnings.push({ code: 'maxBelowTemplate', min: tpl.range[0] });
    if (nBlocks < 4) warnings.push({ code: 'shortPlan' });
    var lp = longPlan(nBlocks, inp.raceKey, tier, parseFloat(inp.longRun) || 0);

    var weeks = [], pcOf = {}, prevCs = null, prevPc = null;
    for (var k = nBlocks - 1; k >= 0; k--) {
      var wStart = addDays(D, -7 * k - 6);
      var cs = confFor(iso(wStart));
      pc = pcFor(iso(wStart));
      useLoadPaces(pc);
      var rpDay = cs.rpDay, lk = lp.byK[k] || { dur: 0 };
      var phase = k === 0 ? 'race' : k < ph.taper ? 'taper' : k < ph.taper + ph.spec ? 'specific' : 'general';
      var gi = nBlocks - 1 - k;
      var prog = k >= 3 ? (nGeneral > 1 ? gi / (nGeneral - 1) : 1) : 1;
      // X-sessions in the specific phase only: elsewhere their day is a third tempo (option B = option A)
      var wMap = phase === 'specific' ? cs.arr.map : xAsTempo(cs.arr.map);
      // A / B weeks from the first week; half and marathon: A / B / C weeks through the specific phase
      var tDays = tempoDays(wMap, gi + 1, long && phase === 'specific' ? ph.taper + ph.spec - k : 0);
      var week = { index: nBlocks - k, k: k, phase: phase, start: iso(wStart), end: iso(addDays(D, -7 * k)),
        firstDay: iso(wStart < S ? S : wStart), sessions: [], runs: cs.runs, tpl: cs.key, lt2: pc.lt2, easyFast: pc.easyFast };
      // F31: endurance profile of the week (5k / 10k); an X-session on the race-pace day when the profile calls for one
      var eIdx = eIndexFor(iso(wStart)), eProf = Calc.eProfile(eIdx);
      if (short) { week.eIndex = eIdx; week.eProfile = eProf; }
      var xWeek = shortXWeek(inp.raceKey, k, phase, eProf);
      // A new week setup: one more run (F20), or the same runs on another rotation (changed from the next Monday)
      if (prevCs && cs !== prevCs) {
        if (cs.runs !== prevCs.runs) week.levelUp = cs.runs;
        else if (cs.qDrop !== prevCs.qDrop) week.qBack = cs.qCount - cs.qCut; // F36: the quality session taken away comes back
        else if (cs.key !== prevCs.key || cs.rotIndex !== prevCs.rotIndex || JSON.stringify(cs.arr.map) !== JSON.stringify(prevCs.arr.map)) week.newRotation = true;
      }
      week.qCut = cs.qCut; // F36: quality days turned into easy runs (tier cap, lighter start)
      week.l2Floor = Math.min(50, lp.def); // F36: shortest long run the load control may leave as a last resort
      if (prevPc && pc !== prevPc) week.newPaces = Math.round(pc.vdot * 10) / 10;
      prevCs = cs; prevPc = pc;
      pcOf[week.index] = pc;
      var wInp = { runs: cs.runs, avail: cs.avail, ppg: inp.ppg, ppgDouble: inp.ppgDouble, doubles: inp.doubles,
        raceKey: inp.raceKey, targetSec: inp.targetSec };

      if (k === 0) {
        buildRaceWeek(week, D, S, wInp, pc, racePace);
      } else {
        var eDur = round5(eS + (eE - eS) * prog);
        if (lk.assim) week.assim = true;
        if (k < lp.peakK) week.taper = true;
        if (k === lp.peakK) week.peak = true;
        for (var o = 0; o < 7; o++) {
          var date = addDays(wStart, o);
          if (date < S) continue;
          var item = wMap[weekday(date)];
          if (!item) continue;
          var type = item[0], s;
          if (xWeek && weekday(date) === rpDay) {
            s = shortXSession(date, k, cs.arr.map, rpDay);
          } else if (!short && (k === 1 || k === 2) && weekday(date) === rpDay) {
            s = racePaceSession(date, RACE_PACE[inp.raceKey][k === 2 ? 0 : 1], inp.raceKey, racePace);
          } else if (!short && (k === 3 || k === 4) && type === 'X' && RACE_PACE_X[inp.raceKey]) {
            // Only in the specific phase: before it, the X-session day is a tempo (wMap)
            s = racePaceSession(date, RACE_PACE_X[inp.raceKey][k === 4 ? 0 : 1], inp.raceKey, racePace);
          } else if (type === 'E') {
            s = easySession(date, type, eDur, pc);
          } else if (type === 'L') {
            s = easySession(date, type, lk.dur, pc);
            if (lk.assim) { s.assim = true; s.walk = lk.walk; s.load = loadOf(s); }
            if (lk.fast) s.fast = true;
          } else if (type === 'T') {
            s = tempoSession(date, tempoSpec(tDays[weekday(date)], k, lk.assim), pc);
          } else {
            s = thresholdSession(date, hillFormat(item[1], hilly), pc);
          }
          week.sessions.push(s);
        }
        addDoubles(week, inp, pc, function (cat) { return tempoSpec(cat, k, lk.assim); });
        // The long run stays the longest session of the week (running time), except while it tapers.
        var maxOther = 0, lSess = null;
        week.sessions.forEach(function (x) { if (x.type === 'L') lSess = x; else maxOther = Math.max(maxOther, x.dur); });
        if (lSess && lSess.dur < maxOther && !week.taper) {
          setDur(lSess, ceil5(maxOther));
          // Absorption week: the walk still makes up the gap with the week before (10–45′)
          if (lSess.walk && lp.byK[k + 1]) { lSess.walk = Math.min(LONG.walkMax, Math.max(LONG.walkMin, round5(lp.byK[k + 1].dur - lSess.dur))); lSess.load = loadOf(lSess); }
        }
        addPPG(week, wInp, wMap);
      }
      applyAdjust(week, inp.adjust);
      fitWeek(week, inp, pc, warnings);
      weeks.push(week);
    }
    controlLoad(weeks, function (w) { return pcOf[w.index]; }, warnings, inp.maxWeekly);
    // F33: the first full week runs more than 30 % above the runner's current weekly time: say so (one run fewer)
    var w1 = weeks.filter(isFull)[0];
    if (curMin !== null && w1 && w1.phase !== 'race') {
      recalc(w1);
      if (w1.runMin > ABOVE_CURRENT * curMin) warnings.push({ code: 'aboveCurrent', week: w1.index, run: w1.runMin, cur: Math.round(curMin), runs: w1.runs });
    }
    // Target distance per session (km, 2 decimals) and per week (1 decimal), at the paces of that week
    weeks.forEach(function (w) {
      w.km = Math.round(w.sessions.reduce(function (a, s) {
        var km = sessionKm(s, pcOf[w.index], inp.raceKey);
        s.km = Math.round(km * 100) / 100;
        return a + km;
      }, 0) * 10) / 10;
    });
    var plan = {
      model: MODEL,
      raceDate: inp.raceDate, startDate: inp.startDate, raceKey: inp.raceKey, targetSec: inp.targetSec,
      runs: inp.runs, templateKey: key, moved: arr.moved, map: arr.map, paces: pcFor(weeks[weeks.length - 1].start), racePace: racePace,
      rotation: { index: rotIndex, count: rot.list.length }, hilly: hilly,
      weeks: weeks, warnings: warnings,
      // F31: index and profile at the start (5k / 10k: it shapes the specific phase; half / marathon: shown only)
      endurance: { index: eIndex0, source: eIndex0 === null ? '' : inp.eSource || '', profile: Calc.eProfile(eIndex0), applies: short }
    };
    // F36: how the plan starts near the current weekly time (shown above the plan)
    if (ramp) {
      var wq = weeks.filter(function (w) { return w.qBack; })[0], wr = ramp.drop.runs ? weeks.filter(function (w) { return w.levelUp; })[0] : null;
      plan.ramp = { eStart: eS, eDefault: E_START[tier], runs: ramp.drop.runs, q: ramp.drop.q, cur: curMin === null ? null : Math.round(curMin),
        runsBack: wr ? wr.index : null, qBack: wq ? wq.index : null };
    }
    // Long-run summary for the plan header: peak reached (after max time and load control) and faster rises.
    // A long run shortened by them is no longer a faster rise.
    var nFast = 0;
    weeks.forEach(function (w) {
      w.sessions.forEach(function (s) {
        if (s.type !== 'L' || !s.fast) return;
        if (s.dur < ((lp.byK[w.k] || {}).dur || 0)) delete s.fast; else nFast++;
      });
    });
    var pw = weeks.filter(function (w) { return w.k === lp.peakK; })[0];
    var pl = pw && pw.sessions.filter(function (s) { return s.type === 'L'; })[0];
    if (pl) {
      plan.long = { cap: lp.cap, peak: pl.dur, planned: lp.peak, peakK: lp.peakK, nAcc: nFast, start: lp.start,
        // shortened at the peak by the runner's max weekly time, or by the load control
        limit: pl.dur < lp.peak ? (inp.maxWeekly && pw.total >= inp.maxWeekly - 5 ? 'time' : 'load') : '' };
    }
    plan.loadStats = loadStats(plan);
    lctx = null;
    return plan;
  }

  /* ---------- Training load control ---------- */
  /* step: max load increase week to week · acwrMax: acute (this week) / chronic (previous 4 weeks)
     share*: max part of running time spent in quality reps · taperMax: race week vs last full week */
  // shareRacePace: a week with a race-pace session (W-2, W-1) may hold more quality, so the race-pace
  // session and the last tempos keep their size.
  var LOAD = { step: 0.10, acwrMax: 1.3, shareGeneral: 0.25, shareSpecific: 0.30, shareRacePace: 0.40, taperMax: 0.8 };
  function isFull(w) { return w.firstDay === w.start; }
  function workMin(s) {
    if (!(s.type === 'T' || s.type === 'X' || s.type === 'RP')) return 0;
    return s.reps * s.repSec / 60 + (s.tail ? s.tail.reps * s.tail.repSec / 60 : 0);
  }
  function shareLimit(w) {
    if (w.sessions.some(function (s) { return s.type === 'RP'; })) return LOAD.shareRacePace;
    return w.phase === 'general' ? LOAD.shareGeneral : LOAD.shareSpecific;
  }
  function recalc(w) {
    w.total = w.sessions.reduce(function (a, s) { return a + totalMin(s); }, 0);
    w.load = w.sessions.reduce(function (a, s) { return a + s.load; }, 0);
    var run = w.sessions.filter(function (s) { return isRun(s.type) && s.type !== 'RACE'; });
    w.runMin = run.reduce(function (a, s) { return a + s.dur; }, 0);
    w.workMin = run.reduce(function (a, s) { return a + workMin(s); }, 0);
  }
  function shareAfter(w, minus) { return w.runMin - minus > 0 ? w.workMin / (w.runMin - minus) : 1; }
  function maxOtherRun(w) {
    var m = 0;
    w.sessions.forEach(function (s) { if (isRun(s.type) && s.type !== 'L') m = Math.max(m, s.dur); });
    return m;
  }
  function longestEasy(w) {
    return w.sessions.filter(function (s) { return s.type === 'E' && s.dur > 30; }).sort(function (a, b) { return b.dur - a.dur; })[0];
  }
  /* Each step makes the week a little lighter, or returns false when it can't. */
  var STEPS = {
    // Shorter easy run, only while quality stays within its share of running time.
    E: function (w) {
      var e = longestEasy(w);
      if (!e || shareAfter(w, 5) > shareLimit(w)) return false;
      setDur(e, e.dur - 5); return true;
    },
    // Shorter long run, staying the longest session of the week.
    L: function (w) {
      var l = w.sessions.filter(function (s) { return s.type === 'L'; })[0];
      if (!l || l.dur - 5 < Math.max(50, maxOtherRun(w)) || shareAfter(w, 5) > shareLimit(w)) return false;
      setDur(l, l.dur - 5); return true;
    },
    // Lighter tempo (one rep fewer, down to half its starting reps) or X-session (the next lighter format).
    // Picks the reduction that removes the least work, so the week changes as little as possible.
    Q: function (w, pc) {
      var best = -1, bestDrop = Infinity;
      w.sessions.forEach(function (s, i) {
        var drop;
        if (s.type === 'T' && s.cat) { if (s.reps <= (s.minReps || 1)) return; drop = s.repSec / 60; }
        else if ((s.type === 'T' || s.type === 'X') && REDUCED[s.fmt]) { var f = FORMATS[REDUCED[s.fmt]]; drop = workMin(s) - f.reps * f.dur / 60; }
        else return;
        if (drop < bestDrop) { best = i; bestDrop = drop; }
      });
      if (best < 0) return false;
      var old = w.sessions[best];
      if (old.cat) {
        old.reps -= 1; old.thresholdMin = old.reps * old.repSec / 60; old.adapted = true;
        requal(old); return true;
      }
      var n = thresholdSession(toDate(old.date), REDUCED[old.fmt], pc);
      n.adapted = true;
      if (old.pm) n.pm = true;
      if (old.am) n.am = true;
      if (old.slowEnd) slowEnd(n);
      if (old.adjusted) n.adjusted = true;
      w.sessions[best] = n; return true;
    },
    // Double threshold: drop an evening session (the day keeps its morning tempo).
    D: function (w) {
      var i = -1;
      w.sessions.forEach(function (s, j) { if (s.pm) i = j; });
      if (i < 0) return false;
      var date = w.sessions[i].date;
      w.sessions.splice(i, 1);
      w.sessions.forEach(function (s) { if (s.date === date && s.am) { s.am = false; s.adapted = true; } });
      return true;
    },
    // F31: one fewer of the short fast reps that end a race-pace session (the race-pace reps stay).
    RPt: function (w) {
      var s = w.sessions.filter(function (x) { return x.type === 'RP' && x.tail; })[0];
      if (!s) return false;
      s.tail.reps -= 1;
      if (!s.tail.reps) delete s.tail;
      s.adapted = true;
      requal(s); return true;
    },
    // One race-pace rep fewer (never below 2).
    RP: function (w) {
      var s = w.sessions.filter(function (x) { return x.type === 'RP' && x.reps > 2; })[0];
      if (!s) return false;
      s.reps -= 1;
      var m = qualityMinutes({ reps: s.reps, rec: s.rec }, s.repSec, s.tail);
      s.cooldown = m.cooldown; s.adapted = true;
      setDur(s, m.total); return true;
    },
    // Shorter race-pace reps: 500 m less, only for reps of 2 km or more (so never below 1.5 km).
    RPd: function (w) {
      var s = w.sessions.filter(function (x) { return x.type === 'RP' && x.repDist >= 2000; })[0];
      if (!s) return false;
      s.repSec = s.repSec * (s.repDist - 500) / s.repDist;
      s.repDist -= 500;
      var m = qualityMinutes({ reps: s.reps, rec: s.rec }, s.repSec, s.tail);
      s.cooldown = m.cooldown; s.adapted = true;
      setDur(s, m.total); return true;
    },
    // Last resort for the max weekly time: the long run may become shorter than another session.
    // F36: down to 50′, or 45′ at tier 1 (its default first long run; its easy runs are short too).
    L2: function (w) {
      var l = w.sessions.filter(function (s) { return s.type === 'L' && s.dur - 5 >= (w.l2Floor || 50); })[0];
      if (!l || shareAfter(w, 5) > shareLimit(w)) return false;
      setDur(l, l.dur - 5); w.longTrimmed = true; return true;
    },
    Eany: function (w) {
      var e = longestEasy(w);
      if (!e) return false;
      setDur(e, e.dur - 5); return true;
    },
    // Absorption week: a shorter walk (never below 10′).
    W: function (w) {
      var l = w.sessions.filter(function (s) { return s.walk > LONG.walkMin; })[0];
      if (!l) return false;
      l.walk -= 5; l.load = loadOf(l); return true;
    }
  };
  // Max weekly time: the absorption walk, then easy volume. Load spikes: easy runs first (while quality stays
  // within its share of running time), then hard sessions; the long run last, so its progression holds.
  // Too much quality for the running time: lighter quality only.
  var ORDER = { time: ['W', 'E', 'L', 'Q', 'D', 'L2', 'RPt', 'RP', 'RPd', 'Eany'], load: ['E', 'Q', 'D', 'RPt', 'RP', 'RPd', 'L', 'L2'], share: ['Q', 'D', 'RPt', 'RP', 'RPd'] };
  function trimOnce(w, pc, mode) {
    recalc(w);
    var steps = ORDER[mode];
    for (var i = 0; i < steps.length; i++) if (STEPS[steps[i]](w, pc)) { recalc(w); return true; }
    return false;
  }
  /** Keep the load under control:
   *  quality within its share of running time, each full week at most +10% on the previous one,
   *  and at most 1.3 × the average of the previous 4 full weeks. */
  function controlLoad(weeks, pcOf, warnings, maxWeekly) {
    var prev = null, hist = [];
    // A rep fewer can make a session longer (the cool-down goes from 5′ to 8′ under 50′):
    // the week is fitted into the max weekly time again before its load is kept.
    function refit(w, pc) {
      if (!maxWeekly || w.total <= maxWeekly) return;
      var g = 300;
      while (w.total > maxWeekly && g-- > 0 && trimOnce(w, pc, 'time')) { /* shorter */ }
      if (w.total > maxWeekly && !warnings.some(function (x) { return x.code === 'overMax' && x.week === w.index; })) warnings.push({ code: 'overMax', week: w.index });
    }
    weeks.forEach(function (w) {
      var pc = pcOf(w);
      useLoadPaces(pc);
      recalc(w);
      if (w.phase === 'race') return;
      var guard = 100;
      while (w.runMin && w.workMin / w.runMin > shareLimit(w) + 1e-9 && guard-- > 0 && trimOnce(w, pc, 'share')) { /* lighter quality */ }
      refit(w, pc);
      if (!isFull(w)) return;
      // Absorption week: lighter on purpose, left out of the +10 % and 1.3 × checks; the next week is
      // compared with the week before it.
      // F36 (2026-12-17): still at most +10 % on the week before, though (after a level-up week trimmed down, the
      // absorption week used to spring back: +24 % on a 10k, tier 2, 4 → 5 runs).
      if (w.assim) {
        if (w.levelUp || w.qBack) { hist = []; prev = null; }
        if (prev !== null) {
          var g2 = 300;
          while (w.load > prev * (1 + LOAD.step) && g2-- > 0 && trimOnce(w, pc, 'load')) { /* lighter */ }
          refit(w, pc);
        }
        w.loadChange = prev ? w.load / prev - 1 : undefined; return;
      }
      if (prev !== null) {
        var cap = prev * (1 + LOAD.step);
        if (hist.length >= 2) {
          var last = hist.slice(-4);
          cap = Math.min(cap, LOAD.acwrMax * last.reduce(function (a, x) { return a + x; }, 0) / last.length);
        }
        guard = 300;
        while (w.load > cap && guard-- > 0 && trimOnce(w, pc, 'load')) { /* lighter */ }
        refit(w, pc);
        // F20: the week with one more run starts as light as the rules allow; the extra run itself is the
        // runner's planned step, so the +10 % and 1.3 × limits restart from this week.
        if (w.load > cap && !w.levelUp && !w.qBack) warnings.push({ code: 'loadSpike', week: w.index });
        w.loadChange = w.load / prev - 1;
      }
      if (w.levelUp || w.qBack) hist = [];
      prev = w.load;
      hist.push(w.load);
    });
    var race = weeks[weeks.length - 1];
    if (prev && race && race.phase === 'race') {
      // Without the race itself: shows the taper.
      var day = race.sessions.filter(function (s) { return s.type === 'RACE'; })[0];
      race.loadChange = (race.load - (day ? day.load : 0)) / prev - 1;
    }
  }
  /** Load figures used by the checks and shown to the user. */
  function loadStats(plan) {
    var full = plan.weeks.filter(function (w) { return w.phase !== 'race' && isFull(w) && !w.assim; });
    var st = { maxStep: 0, maxAcwr: 0, maxShare: 0, shareOver: false, taper: null };
    var seg = 0; // F20: limits restart at a week with one more run
    var restart = {}, carry = false;
    plan.weeks.forEach(function (w) {
      if (w.phase === 'race' || !isFull(w)) return;
      if (!w.assim) { if (w.levelUp || carry) restart[w.index] = true; carry = false; return; }
      // Absorption weeks are out of the load steps (a level-up there restarts them on the next week),
      // but their quality share still counts.
      if (w.levelUp) carry = true;
      recalc(w);
      if (w.runMin && w.workMin / w.runMin > shareLimit(w) + 1e-9) st.shareOver = true;
    });
    full.forEach(function (w, i) {
      recalc(w);
      if (restart[w.index]) seg = i;
      if (i > seg) st.maxStep = Math.max(st.maxStep, w.load / full[i - 1].load - 1);
      if (i - seg >= 2) {
        var prev = full.slice(Math.max(seg, i - 4), i);
        var chronic = prev.reduce(function (a, x) { return a + x.load; }, 0) / prev.length;
        st.maxAcwr = Math.max(st.maxAcwr, w.load / chronic);
      }
      if (w.runMin) {
        var sh = w.workMin / w.runMin;
        st.maxShare = Math.max(st.maxShare, sh);
        if (sh > shareLimit(w) + 1e-9) st.shareOver = true;
      }
    });
    var race = plan.weeks[plan.weeks.length - 1];
    if (race && race.phase === 'race' && full.length) {
      var raceDay = race.sessions.filter(function (s) { return s.type === 'RACE'; })[0];
      st.taper = (race.load - (raceDay ? raceDay.load : 0)) / full[full.length - 1].load;
    }
    return st;
  }

  function setDur(s, dur) { s.dur = dur; s.effort = effortFor(s) || s.effort; s.load = loadOf(s); }

  /* ---------- F21: adjustments accepted from the RPE advice ---------- */
  function sidOf(s) { return s.date + '|' + s.type + (s.pm ? '|pm' : ''); }
  function requal(s) {
    var m = qualityMinutes({ reps: s.reps, rec: s.rec }, s.repSec, s.tail);
    s.cooldown = m.cooldown;
    setDur(s, m.total);
  }
  /** Tempo at the slow end of its range (target = slow edge). */
  function slowEnd(s) { s.pace.mid = s.pace.slow; s.slowEnd = true; s.load = loadOf(s); } // F32: a slower pace is a lighter load
  /** list: [{ sid, tip, n }] — X: two-thirds of the hills · T: slow end of the range · RP: one rep fewer · drop: no session.
   *  n = rep count shown in the advice (the session as the runner saw it, after load control). */
  function applyAdjust(week, list) {
    (list || []).forEach(function (a) {
      var i = -1;
      week.sessions.forEach(function (s, j) { if (sidOf(s) === a.sid) i = j; });
      if (i < 0) return;
      var s = week.sessions[i];
      if (a.tip === 'drop') {
        if (s.type !== 'E') return;
        week.sessions.splice(i, 1);
        week.dropped = true;
        return;
      }
      var n = parseInt(a.n, 10);
      if (a.tip === 'X' && s.type === 'X') { s.reps = Math.max(1, n > 0 ? Math.min(n, s.reps) : Math.round(s.reps * 2 / 3)); s.fmt = null; requal(s); }
      else if (a.tip === 'RP' && s.type === 'RP') { s.reps = Math.max(1, n > 0 ? Math.min(n, s.reps) : s.reps - 1); requal(s); }
      else if (a.tip === 'T' && s.type === 'T') slowEnd(s);
      else return;
      s.adjusted = true;
    });
  }

  function buildRaceWeek(week, D, S, inp, pc, racePace) {
    var used = {};
    used[0] = session(D, 'RACE', { dur: Math.round(inp.targetSec / 60), effort: inp.raceKey === '5k' || inp.raceKey === '10k' ? 10 : 9,
      pace: { mid: racePace }, around: { warm: RACE_AROUND.warm, cool: RACE_AROUND.cool } });
    function ok(off) {
      var date = addDays(D, -off);
      return off >= 1 && off <= 6 && !used[off] && date >= S && inp.avail[weekday(date)];
    }
    function place(off, make) {
      var tries = [off, off + 1, off - 1];
      for (var i = 0; i < tries.length; i++) if (ok(tries[i])) { used[tries[i]] = make(addDays(D, -tries[i])); return true; }
      return false;
    }
    var placed = 0;
    if (inp.runs >= 3 && place(4, function (dt) { return thresholdSession(dt, '2x8', pc); })) placed++;
    if (inp.runs >= 5 && place(2, function (dt) { return thresholdSession(dt, '2x5', pc); })) placed++;
    if (inp.runs >= 3 && place(1, function (dt) { return session(dt, 'SPR', { dur: 30, reps: 6, repSec: 15 }); })) placed++;
    var easy = inp.runs - 1 - placed;
    [6, 5, 3, 2, 4].forEach(function (off) {
      if (easy > 0 && ok(off)) { used[off] = easySession(addDays(D, -off), 'E', 35, pc); easy--; }
    });
    for (var off = 6; off >= 0; off--) if (used[off]) week.sessions.push(used[off]);
  }

  /** F16 double threshold (load tier 5, F33: 1 day a week at most): the first tempo day gets an evening tempo session.
   *  Never on X-session or race-pace days (only type T), never in race week (not called there). */
  function addDoubles(week, inp, pc, specOf) {
    var n = Math.min(DOUBLES_MAX, inp.doubles || 0);
    if (!n) return;
    week.sessions.filter(function (s) { return s.type === 'T'; }).slice(0, n).forEach(function (am) {
      // Evening: shorter reps than the morning (very short after short or very short reps, else short)
      var pm = tempoSession(toDate(am.date), specOf(am.repSec <= 180 ? 'vs' : 's'), pc);
      pm.pm = true; am.am = true;
      week.sessions.splice(week.sessions.indexOf(am) + 1, 0, pm);
    });
  }

  function addPPG(week, inp, map) {
    var n = inp.ppg || 0;
    // A partial first week gets PPG in proportion to its days.
    var days = daysBetween(toDate(week.firstDay), toDate(week.end)) + 1;
    if (days < 7) n = Math.round(n * days / 7);
    if (!n) return;
    var taken = {};
    week.sessions.forEach(function (s) { taken[s.date] = s; });
    var free = [];
    for (var o = 0; o < 7; o++) {
      var date = addDays(toDate(week.start), o);
      if (date < toDate(week.firstDay) || taken[iso(date)] || !inp.avail[weekday(date)]) continue;
      var next = map[(weekday(date) + 1) % 7];
      var score = next ? (isQ(next[0]) ? 2 : next[0] === 'L' ? 1 : 0) : 0;
      free.push({ date: date, score: score });
    }
    free.sort(function (a, b) { return a.score - b.score || a.date - b.date; });
    free.slice(0, n).forEach(function (f) { week.sessions.push(session(f.date, 'PPG', { dur: 30 })); });
    var short = n - Math.min(n, free.length);
    if (short && inp.ppgDouble) {
      // Second session of the day: PPG after an easy run first, then the long run, never on a hard day.
      var runDays = week.sessions.filter(function (s) { return isRun(s.type); }).map(function (s) {
        var next = map[(s.wd + 1) % 7];
        var score = (s.type === 'E' ? 0 : s.type === 'L' ? 1 : 5) + (next && isQ(next[0]) ? 2 : 0);
        return { date: toDate(s.date), score: score };
      }).filter(function (r) { return r.score < 5; });
      runDays.sort(function (a, b) { return a.score - b.score || a.date - b.date; });
      runDays.slice(0, short).forEach(function (r) { week.sessions.push(session(r.date, 'PPG', { dur: 30, afterRun: true })); });
      short -= Math.min(short, runDays.length);
    }
    if (short) week.ppgShort = short;
    week.sessions.sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.type === 'PPG') - (b.type === 'PPG');
    });
  }

  /** Fit the week into the maximum weekly time: easy runs first, then the long run, then lighter quality. */
  function fitWeek(week, inp, pc, warnings) {
    if (!inp.maxWeekly || week.phase === 'race') return;
    recalc(week);
    var guard = 300;
    while (week.total > inp.maxWeekly && guard-- > 0 && trimOnce(week, pc, 'time')) { /* shorter */ }
    if (week.total > inp.maxWeekly) warnings.push({ code: 'overMax', week: week.index });
  }

  /* ---------- Quality checks on a built plan (B, B2, C) ---------- */
  function check(plan, inp) {
    var issues = [];
    var byDate = {};
    plan.weeks.forEach(function (w) { w.sessions.forEach(function (s) { if (isRun(s.type)) byDate[s.date] = { s: s, w: w }; }); });
    var dates = Object.keys(byDate).sort();
    dates.forEach(function (ds) {
      var cur = byDate[ds], d = toDate(ds);
      var n1 = byDate[iso(addDays(d, 1))], n2 = byDate[iso(addDays(d, 2))];
      if (isQ(cur.s.type) && n1 && isQ(n1.s.type)) issues.push({ code: 'consecutiveQuality', date: ds });
      if (cur.s.type === 'X' && ((n1 && isQ(n1.s.type)) || (n2 && isQ(n2.s.type)))) issues.push({ code: 'xRecovery', date: ds });
      var wRuns = cur.w.runs || plan.runs, lt2 = cur.w.lt2 || plan.paces.lt2, easyFast = cur.w.easyFast || plan.paces.easyFast;
      if (wRuns === 3 && cur.w.phase !== 'race' && n1 && n1.w.phase !== 'race' && (n1.w.runs || plan.runs) === 3) issues.push({ code: 'noRestDay', date: ds });
      // W-2 / W-1; half and marathon option B also W-4 / W-3, on the X-session day.
      // F31: 5k / 10k, before W-2 only in the specific phase of an enduring runner.
      var rpMax = isShort(plan.raceKey) ? (cur.w.eProfile === 'enduring' && cur.w.phase === 'specific' ? 5 : 2)
        : RACE_PACE_X[plan.raceKey] ? RACE_PACE_X[plan.raceKey].length + 2 : 2;
      if (cur.s.type === 'RP' && cur.w.k > rpMax) issues.push({ code: 'racePaceTooEarly', date: ds });
      if (cur.s.type === 'T') {
        if (cur.w.phase !== 'race' && (cur.s.thresholdMin < THRESHOLD_MIN[0] || cur.s.thresholdMin > THRESHOLD_MIN[1])) issues.push({ code: 'thresholdVolume', date: ds });
        if (cur.s.pace.fast < lt2 * 0.99 - 0.5) issues.push({ code: 'tooFast', date: ds });
        // Tempo pace must follow the PRD curve for this exact rep length (F21: or its slow end when the runner chose it).
        var want = Calc.tempoPace(lt2, cur.s.paceSec || cur.s.repSec), wantMid = cur.s.slowEnd ? want.slow : want.mid;
        if (Math.abs(cur.s.pace.mid - wantMid) > 0.5 || Math.abs(cur.s.pace.fast - want.fast) > 0.5 || Math.abs(cur.s.pace.slow - want.slow) > 0.5) {
          issues.push({ code: 'tempoPace', date: ds });
        }
      }
      if ((cur.s.type === 'E' || cur.s.type === 'L') && cur.s.pace.fast < easyFast - 0.5) issues.push({ code: 'tooFast', date: ds });
    });
    plan.weeks.forEach(function (w) {
      if (w.phase === 'race') return;
      var runs = w.sessions.filter(function (s) { return isRun(s.type); });
      var L = runs.filter(function (s) { return s.type === 'L'; })[0];
      if (L && !w.longTrimmed && runs.some(function (s) { return s !== L && s.dur > L.dur; }) && !w.taper) issues.push({ code: 'longNotLongest', week: w.index });
      if (inp && inp.maxWeekly && w.total > inp.maxWeekly) issues.push({ code: 'overMax', week: w.index });
      var full = w.firstDay === w.start;
      if (full && w.phase === 'general' && !w.dropped) {
        var want = {}, got = {};
        // General phase: X-session days are tempo days
        xAsTempo(TEMPLATES[w.tpl || plan.templateKey].seq).forEach(function (x) { if (x) want[x[0]] = (want[x[0]] || 0) + 1; });
        // F36: quality days capped by tier (or one fewer at the start) are easy runs
        if (w.qCut) { want.T = (want.T || 0) - w.qCut; want.E = (want.E || 0) + w.qCut; if (!want.T) delete want.T; }
        runs.forEach(function (s) { if (!s.pm) got[s.type] = (got[s.type] || 0) + 1; });
        Object.keys(want).concat(Object.keys(got)).forEach(function (t) {
          if ((want[t] || 0) !== (got[t] || 0)) issues.push({ code: 'typeCount', week: w.index, type: t });
        });
      }
    });
    // E. Training load under control
    var st = loadStats(plan);
    if (st.maxStep > LOAD.step + 1e-9) issues.push({ code: 'loadSpike' });
    if (st.maxAcwr > LOAD.acwrMax) issues.push({ code: 'acwr' });
    if (st.shareOver) issues.push({ code: 'qualityShare' });
    if (st.taper !== null && st.taper > LOAD.taperMax) issues.push({ code: 'taper' });
    var seen = {};
    return issues.filter(function (i) { var key = i.code + (i.week || ''); if (seen[key]) return false; seen[key] = 1; return true; });
  }

  return {
    MODEL: MODEL, LONG: LONG, MIN_WEEKS: MIN_WEEKS, longPlan: longPlan, totalMin: totalMin, sessionKm: sessionKm,
    TCAT: TCAT, TSTART: TSTART, TPEAK: TPEAK, VS_MAX: VS_MAX, TAPER_WEEKS: TAPER_WEEKS, phaseWeeks: phaseWeeks, weekCats: weekCats, tempoDays: tempoDays,
    FORMATS: FORMATS, TEMPLATES: TEMPLATES, effortFor: effortFor, effortRef: effortRef, RACE_PACE: RACE_PACE, LOAD: LOAD, loadStats: loadStats,
    TRIMP: TRIMP, RACE_AROUND: RACE_AROUND, runMin: runMin, loadAt: loadAt,
    templateKey: templateKey, prep: prep, arrange: arrange, rotations: rotations, patternIssues: patternIssues, weekAfter: weekAfter, weekPreview: weekPreview,
    isShort: isShort, X_SHORT: X_SHORT, E_RAMP: E_RAMP, RACE_PACE_X: RACE_PACE_X,
    tierOf: tierOf, TIER_OF_LEVEL: TIER_OF_LEVEL, xShort: xShort, LONG_REP: LONG_REP, repSecOf: repSecOf,
    TEMPO_START_SHARE: TEMPO_START_SHARE, ABOVE_CURRENT: ABOVE_CURRENT, DOUBLES_MAX: DOUBLES_MAX,
    QMAX: QMAX, E_START: E_START, E_END: E_END, E_MIN: E_MIN, RAMP: RAMP, capQuality: capQuality,
    isHilly: isHilly, hillFormat: hillFormat, HILLY_PER_KM: HILLY_PER_KM,
    build: build, check: check, isQ: isQ, isRun: isRun,
    toDate: toDate, iso: iso, addDays: addDays, weekday: weekday, daysBetween: daysBetween
  };
})();
