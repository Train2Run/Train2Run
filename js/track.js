/* Train2Run — V2 tracking: session keys, RPE feedback, actual load, advice and .ics export.
   Rules: PRD.md › F12–F15. Pure functions, no DOM. */
var Track = (function () {
  'use strict';

  var HARD = { T: true, X: true, RP: true };

  /** Feedback key: date + type (+ pm for an evening session). Survives a rebuild of the same plan. */
  function sid(s) { return s.date + '|' + s.type + (s.pm ? '|pm' : ''); }

  /** All sessions of a plan in calendar order (morning before evening, PPG last). */
  function sessions(plan) {
    var out = [];
    plan.weeks.forEach(function (w) { w.sessions.forEach(function (s) { out.push(s); }); });
    return out;
  }
  function find(plan, id) { return sessions(plan).filter(function (s) { return sid(s) === id; })[0] || null; }

  function entry(fb, s) { return (fb && fb[sid(s)]) || null; }
  function isDone(fb, s) { var f = entry(fb, s); return !!(f && f.done); }
  /** Real duration in minutes: typed value, else the planned one. */
  function realDur(fb, s) { var f = entry(fb, s), d = f && parseFloat(f.dur); return d > 0 ? d : s.dur; }
  /** Actual load = real duration × RPE, or null when not done or not rated. */
  function actualLoad(fb, s) {
    var f = entry(fb, s), r = f && parseInt(f.rpe, 10);
    if (!f || !f.done || !(r >= 1 && r <= 10)) return null;
    return Math.round(realDur(fb, s) * r);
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
    var after = all.slice(all.indexOf(last) + 1).filter(function (s) { return !isDone(fb, s); });
    var next = after.filter(function (s) { return HARD[s.type]; })[0];
    if (next) return { reason: reason, from: last, tip: next.type, session: next };
    var monday = after.filter(function (s) { return s.type === 'E' && s.wd === 0; })[0];
    return { reason: reason, from: last, tip: monday ? 'monday' : 'rest', session: monday || null };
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

  return { sid: sid, sessions: sessions, find: find, entry: entry, isDone: isDone, realDur: realDur,
    actualLoad: actualLoad, series: series, advice: advice, ics: ics, icsText: icsText, fold: fold, HARD: HARD };
})();
