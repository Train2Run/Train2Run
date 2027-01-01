/* Train2Run — tracking: session keys, RPE feedback, actual load, advice, level-up check-ins and .ics export.
   Rules: PRD.md › F12–F15, F20. Pure functions, no DOM. */
var Track = (function () {
  'use strict';

  var HARD = { T: true, X: true, RP: true };

  /** Feedback key: date + type (+ pm for an evening session). Survives a rebuild of the same plan. */
  // V4: a moved session keeps its id (s.home = the day the plan gave it), so its feedback and adjustments follow it.
  function sid(s) { return (s.home || s.date) + '|' + s.type + (s.pm ? '|pm' : ''); }

  /** All sessions of a plan in calendar order (morning before evening, PPG last). */
  function sessions(plan) {
    var out = [];
    plan.weeks.forEach(function (w) { w.sessions.forEach(function (s) { out.push(s); }); });
    return out;
  }
  function find(plan, id) { return sessions(plan).filter(function (s) { return sid(s) === id; })[0] || null; }

  function entry(fb, s) { return (fb && fb[sid(s)]) || null; }
  function isDone(fb, s) { var f = entry(fb, s); return !!(f && f.done); }
  /** F50: the runner said the session was not done. */
  function isSkipped(fb, s) { var f = entry(fb, s); return !!(f && f.skipped && !f.done); }
  /** F50: the session to ask about ("how hard was it?"), or null: the latest run already over, if it has no answer yet.
   *  Never an older one (no backlog), nor after ASK_DAYS days. isOver(s): a session of today is over. */
  var ASK_DAYS = 7;
  function toAsk(plan, fb, today, isOver) {
    var last = null;
    sessions(plan).forEach(function (s) {
      if (!Plan.isRun(s.type) || s.date > today || (s.date === today && !isOver(s))) return;
      if (!last || s.date >= last.date) last = s; // moved sessions: by date, not by place in the list
    });
    if (!last || isDone(fb, last) || isSkipped(fb, last)) return null;
    return last.date >= Plan.iso(Plan.addDays(Plan.toDate(today), -ASK_DAYS)) ? last : null;
  }
  /** F50: what to answer when there is no advice: 'race', 'easier' (2+ below the target), 'ok', 'harder' (1 above), 'much'. */
  function reaction(s, rpe) {
    var d = parseInt(rpe, 10) - s.effort;
    return s.type === 'RACE' ? 'race' : d <= -2 ? 'easier' : d <= 0 ? 'ok' : d === 1 ? 'harder' : 'much';
  }
  /** Real duration in minutes: typed value, else the planned one (with the walk of an absorption week, the warm-up of a race). */
  function realDur(fb, s) { var f = entry(fb, s), d = f && parseFloat(f.dur); return d > 0 ? d : Plan.totalMin(s); }
  /** F32: each RPE point above (below) the expected effort makes the session 25 % heavier (lighter). */
  var RPE_STEP = 1.25;
  /** Actual load = planned load per minute × real minutes × 1.25^(RPE − expected effort), or null when not done or
   *  not rated. A session done as planned and rated at its target effort keeps its planned load. PPG: 0 (not running load). */
  function actualLoad(fb, s) {
    var f = entry(fb, s), r = f && parseInt(f.rpe, 10);
    if (f && f.done && s.type === 'RACE' && !(r >= 1 && r <= 10)) return s.load || 0; // F52: a race is asked its time, not its effort
    if (!f || !f.done || !(r >= 1 && r <= 10)) return null;
    var planned = Plan.totalMin(s);
    if (!s.load || !planned) return 0;
    return Math.round(s.load / planned * realDur(fb, s) * Math.pow(RPE_STEP, r - Plan.effortRef(s)));
  }

  /** F15: planned and actual load per week, and added up over the programme. */
  function series(plan, fb) {
    var cp = 0, ca = 0;
    return plan.weeks.map(function (w) {
      var actual = 0, done = 0, count = 0, rated = 0;
      w.sessions.forEach(function (s) {
        count++;
        if (isDone(fb, s)) done++;
        var a = actualLoad(fb, s);
        if (a !== null) { actual += a; rated++; }
      });
      cp += w.load; ca += actual;
      return { index: w.index, start: w.firstDay, end: w.end, phase: w.phase, planned: w.load, actual: actual,
        done: done, count: count, rated: rated, cumPlanned: cp, cumActual: ca };
    });
  }

  /** F14: one tip, or null. Trigger: last rated session RPE ≥ planned + 2, or the last two rated both above planned. */
  function advice(plan, fb) {
    var all = sessions(plan);
    var rated = all.filter(function (s) { return actualLoad(fb, s) !== null; });
    if (!rated.length) return null;
    var last = rated[rated.length - 1], r = parseInt(entry(fb, last).rpe, 10);
    var reason = null;
    if (r >= last.effort + 2) reason = 'much';
    else if (rated.length >= 2) {
      var prev = rated[rated.length - 2];
      if (r > last.effort && parseInt(entry(fb, prev).rpe, 10) > prev.effort) reason = 'twice';
    }
    if (!reason) return null;
    var after = all.slice(all.indexOf(last) + 1).filter(function (s) { return !isDone(fb, s) && !isSkipped(fb, s); });
    var next = after.filter(function (s) { return HARD[s.type]; })[0];
    if (next) return { reason: reason, from: last, tip: next.type, session: next };
    var monday = after.filter(function (s) { return s.type === 'E' && s.wd === 0; })[0];
    return { reason: reason, from: last, tip: monday ? 'monday' : 'rest', session: monday || null };
  }

  /* ---------- F20: level-up check every 3 full weeks of the general phase ---------- */
  var CHECK_EVERY = 3, CHECK_QUESTIONS = ['pain', 'fatigue', 'time'];
  /** [{ id (week end), week (index), due (its Friday), left (general weeks after it) }] */
  function checkIns(plan) {
    var gen = plan.weeks.filter(function (w) { return w.phase === 'general' && w.firstDay === w.start; });
    var out = [];
    gen.forEach(function (w, i) {
      if ((i + 1) % CHECK_EVERY) return;
      out.push({ id: w.end, week: w.index, due: Plan.iso(Plan.addDays(Plan.toDate(w.end), -2)), left: gen.length - 1 - i });
    });
    return out;
  }
  /** The check-in to answer now: the latest one due on or before today. */
  function dueCheck(plan, today) {
    var due = checkIns(plan).filter(function (c) { return c.due <= today; });
    return due[due.length - 1] || null;
  }
  /** Answers { pain, fatigue, time } ('y' / 'n') → 'open' (not all answered), 'up' (all yes) or 'hold'. */
  function checkResult(a) {
    a = a || {};
    if (!CHECK_QUESTIONS.every(function (q) { return a[q] === 'y' || a[q] === 'n'; })) return 'open';
    return CHECK_QUESTIONS.every(function (q) { return a[q] === 'y'; }) ? 'up' : 'hold';
  }
  /** Monday from which one more run can start: the week after the check (or after today if answered late),
   *  only if at least 2 general-phase weeks are left from then (never just before the specific phase). */
  function levelUpFrom(plan, today, c) {
    var from = Plan.weekAfter(today > c.due ? today : c.due);
    var rest = plan.weeks.filter(function (w) { return w.start >= from && w.phase === 'general'; });
    return rest.length >= 2 ? from : null;
  }

  /* ---------- F51: where the runner stands in the plan, and the week's recap ---------- */
  function answered(fb, s) { return isDone(fb, s) || isSkipped(fb, s); }
  /** The week's runs by date (moved sessions included); PPG is never asked about, so it does not count. */
  function weekRuns(w) {
    return w.sessions.filter(function (s) { return Plan.isRun(s.type); }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  /** Over: its last run has an answer, or its days have passed. */
  function weekOver(w, fb, today) {
    var runs = weekRuns(w), last = runs[runs.length - 1];
    return !!(last && answered(fb, last)) || (today > w.end && (!last || last.date < today));
  }
  function weekFull(w, fb) { return weekRuns(w).every(function (s) { return isDone(fb, s); }); }
  /** Within ±15 % of the planned load: "well judged". */
  var RECAP_BAND = 0.15;
  /** The recap of the latest week over, or null: until a run of the next week has an answer, never for the race week.
   *  say: 'none' (nothing answered), 'open' (some runs without an answer), 'off' (no run done), 'less' (some not done),
   *  'full' (all done, not all rated), 'ok' / 'over' / 'under' (all done and rated: actual against planned load). */
  function recap(plan, fb, today) {
    var ws = plan.weeks, i = ws.length - 1;
    while (i >= 0 && !weekOver(ws[i], fb, today)) i--;
    if (i < 0 || i === ws.length - 1) return null;
    var runs = weekRuns(ws[i]), o = { week: ws[i], next: ws[i + 1], runs: runs, done: 0, skipped: 0, planned: 0, actual: 0 }, rated = 0;
    if (!runs.length || weekRuns(o.next).some(function (s) { return answered(fb, s); })) return null;
    runs.forEach(function (s) {
      var a = actualLoad(fb, s);
      o.planned += s.load || 0;
      if (isDone(fb, s)) o.done++; else if (isSkipped(fb, s)) o.skipped++;
      if (a !== null) { o.actual += a; rated++; }
    });
    o.known = o.done > 0 && rated === o.done && o.planned > 0; // a run done but not rated has no load: no total then
    var open = runs.length - o.done - o.skipped, r = o.known ? o.actual / o.planned : 1;
    o.say = open === runs.length ? 'none' : open ? 'open' : !o.done ? 'off' : o.skipped ? 'less' : !o.known ? 'full' :
      r > 1 + RECAP_BAND ? 'over' : r < 1 - RECAP_BAND ? 'under' : 'ok';
    return o;
  }

  /* ---------- F52: after the race ---------- */
  /** What the time says: 'hit' (target reached), 'near' (not reached, faster than at the start of the plan — or, when the
   *  target was not faster than the start, within 3 % of it), 'done'.
   *  gap: seconds over the target (< 0: under it); gain: seconds won since the start of the plan. */
  function raceResult(sec, target, start) {
    var gap = Math.round(sec - target), gain = start ? Math.round(start - sec) : 0;
    var close = start && start <= target && gap <= 0.03 * target;
    return { say: gap <= 0 ? 'hit' : gain > 0 || close ? 'near' : 'done', gap: gap, gain: gain };
  }
  /** Easy weeks before a new plan can start, by race distance. */
  var REST_WEEKS = { '5k': 1, '10k': 1, half: 2, marathon: 3 };
  /** Km a week and longest run over the last 4 weeks before the taper, from the runs done; runs without an answer count
   *  like the others. null when more than half of the km have no answer. */
  function recentVolume(plan, fb) {
    var ws = plan.weeks.filter(function (w) { return w.phase === 'general' || w.phase === 'specific'; }).slice(-4);
    var all = 0, ans = 0, done = 0, long = 0;
    ws.forEach(function (w) {
      weekRuns(w).forEach(function (s) {
        var km = s.km || 0;
        all += km;
        if (answered(fb, s)) ans += km;
        if (isDone(fb, s)) { done += km; long = Math.max(long, Plan.runMin(s)); }
      });
    });
    if (!all || ans < all / 2) return null;
    return { km: Math.round(all / ws.length * done / ans), longMin: Math.round(long) };
  }

  /* ---------- F12: .ics (RFC 5545) ---------- */
  function icsText(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function bytes(c) {
    var n = c.charCodeAt(0);
    if (n >= 0xDC00 && n < 0xE000) return 0; // low surrogate: counted with its pair
    return n < 0x80 ? 1 : n < 0x800 ? 2 : (n >= 0xD800 && n < 0xDC00) ? 4 : 3;
  }
  /** Fold a content line at 75 octets; continuation lines start with one space. */
  function fold(line) {
    var out = [], cur = '', size = 0, limit = 75;
    for (var i = 0; i < line.length; i++) {
      var c = line[i], b = bytes(c);
      if (b && size + b > limit) { out.push(cur); cur = ' '; size = 1; limit = 75; }
      cur += c; size += b;
    }
    out.push(cur);
    return out.join('\r\n');
  }
  function day(iso) { return iso.replace(/-/g, ''); }
  function nextDay(iso) { return day(Plan.iso(Plan.addDays(Plan.toDate(iso), 1))); }
  function stamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  /** events: [{ uid, date: 'YYYY-MM-DD', title, description }] → .ics text (all-day events). */
  function ics(events, calName, now) {
    var ts = stamp(now || new Date());
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Train2Run//Training plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsText(calName || 'Train2Run')];
    events.forEach(function (e) {
      lines.push('BEGIN:VEVENT', 'UID:' + e.uid, 'DTSTAMP:' + ts, 'DTSTART;VALUE=DATE:' + day(e.date), 'DTEND;VALUE=DATE:' + nextDay(e.date),
        'SUMMARY:' + icsText(e.title), 'DESCRIPTION:' + icsText(e.description || ''), 'TRANSP:TRANSPARENT', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  return { sid: sid, sessions: sessions, find: find, entry: entry, isDone: isDone, isSkipped: isSkipped, toAsk: toAsk, reaction: reaction, realDur: realDur,
    actualLoad: actualLoad, RPE_STEP: RPE_STEP, series: series, advice: advice, ics: ics, icsText: icsText, fold: fold, HARD: HARD,
    weekOver: weekOver, weekFull: weekFull, recap: recap, raceResult: raceResult, REST_WEEKS: REST_WEEKS, recentVolume: recentVolume, checkIns: checkIns, dueCheck: dueCheck, checkResult: checkResult, levelUpFrom: levelUpFrom, CHECK_QUESTIONS: CHECK_QUESTIONS };
})();
