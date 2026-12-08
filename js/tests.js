/* Train2Run — quality checks (PRD.md › "Quality checks"). Uses the same code as the app. */
(function () {
  'use strict';
  var results = [], group = '';
  function section(name) { group = name; }
  function ok(cond, name, info) { results.push({ group: group, pass: !!cond, name: name, info: info || '' }); }
  function sec(p) { var m = p.split("'"); return +m[0] * 60 + +m[1]; }

  var RACE = '2027-04-25'; // a Sunday
  var D = Plan.toDate(RACE);
  function vdotOf(key, timeStr) { return Calc.vdot(Calc.DIST[key], Calc.parseTime(timeStr, key) / 60); }
  function mk(o) {
    o = o || {};
    var weeks = o.weeks || 16;
    var inp = {
      raceDate: RACE, startDate: Plan.iso(Plan.addDays(D, -7 * weeks + 1)), raceKey: o.raceKey || '10k',
      targetSec: o.targetSec || 45 * 60, runs: o.runs || 4, option: o.option || 'A', ppg: o.ppg || 0,
      maxWeekly: o.maxWeekly || 10000, avail: o.avail || [true, true, true, true, true, true, true],
      vdot: o.vdot || vdotOf('10k', '45:00'), ppgDouble: !!o.ppgDouble, doubles: o.doubles || 0, rotation: o.rotation || 0,
      levelUps: o.levelUps || [], retests: o.retests || [], adjust: o.adjust || [], dplus: o.dplus || '',
      level: o.level || 'intermediate', longRun: o.longRun || null
    };
    var plan = Plan.build(inp);
    plan.inp = inp;
    return plan;
  }
  function weekK(plan, k) { return plan.weeks[plan.weeks.length - 1 - k]; }
  function on(week, date) { return week.sessions.filter(function (s) { return s.date === Plan.iso(date); })[0]; }
  function runsOf(week) { return week.sessions.filter(function (s) { return Plan.isRun(s.type); }); }
  function codes(issues) { return issues.map(function (i) { return i.code + (i.week ? '@' + i.week : '') + (i.date ? '@' + i.date : ''); }).join(', '); }

  /* ---------- A. Pace table ---------- */
  section('A. Reference pace table');
  var TABLE = [
    ['35:00', "3'38", ["3'36", "3'40"], ["3'40", "3'45"], ["3'45", "3'51"], ["3'51", "3'58"]],
    ['40:00', "4'07", ["4'05", "4'10"], ["4'10", "4'15"], ["4'15", "4'22"], ["4'22", "4'30"]],
    ['45:00', "4'37", ["4'34", "4'39"], ["4'39", "4'45"], ["4'45", "4'53"], ["4'53", "5'01"]],
    ['50:00', "5'05", ["5'02", "5'09"], ["5'09", "5'15"], ["5'15", "5'24"], ["5'24", "5'33"]],
    ['55:00', "5'34", ["5'31", "5'37"], ["5'37", "5'44"], ["5'44", "5'54"], ["5'54", "6'04"]],
    ['60:00', "6'03", ["5'59", "6'06"], ["6'06", "6'13"], ["6'13", "6'24"], ["6'24", "6'35"]]
  ];
  TABLE.forEach(function (row) {
    var pc = Calc.paces(vdotOf('10k', row[0]));
    var got = [Calc.fmtPace(pc.lt2)], want = [row[1]], good = Math.abs(pc.lt2 - sec(row[1])) <= 1;
    for (var b = 0; b < 4; b++) {
      var r = pc.reps[b];
      got.push(Calc.fmtPace(r.fast) + '–' + Calc.fmtPace(r.slow));
      want.push(row[b + 2][0] + '–' + row[b + 2][1]);
      if (Math.abs(r.fast - sec(row[b + 2][0])) > 1 || Math.abs(r.slow - sec(row[b + 2][1])) > 1) good = false;
    }
    ok(good, '10k in ' + row[0] + ' → LT2 ' + row[1] + ' and 4 rep bands within ±1 s', 'got ' + got.join(' | ') + ' — want ' + want.join(' | '));
  });
  // Between the table rows: LT2 must match a straight line between the two nearest rows (every 15 s, 35:00 → 60:00).
  var worstLT2 = 0, worstAt = '';
  for (var s10 = 35 * 60; s10 <= 60 * 60; s10 += 15) {
    var i0 = Math.min(Math.floor((s10 / 60 - 35) / 5), TABLE.length - 2), m0 = 35 + 5 * i0;
    var want0 = sec(TABLE[i0][1]) + (sec(TABLE[i0 + 1][1]) - sec(TABLE[i0][1])) * (s10 / 60 - m0) / 5;
    var got0 = Calc.paces(Calc.vdot(10000, s10 / 60)).lt2;
    if (Math.abs(got0 - want0) > worstLT2) { worstLT2 = Math.abs(got0 - want0); worstAt = Calc.fmtTime(s10); }
  }
  ok(worstLT2 <= 1, 'LT2 for every flat 10k time from 35:00 to 60:00 (every 15 s) within ±1 s of the table', 'worst ' + worstLT2.toFixed(2) + ' s at ' + worstAt);
  var half = Calc.paces(vdotOf('half', '1:30:00'));
  var r310 = Calc.repPace(half.lt2, 600);
  ok(Math.abs(half.lt2 - 251) <= 1, "Half in 1:30:00 → LT2 4'11", 'got ' + Calc.fmtPace(half.lt2));
  ok(Math.abs(r310.fast - 266) <= 1 && Math.abs(r310.slow - 274) <= 1 && r310.mid === 270,
    "3 × 10′ → 4'26–4'34, aim 4'30", 'got ' + Calc.fmtPace(r310.fast) + '–' + Calc.fmtPace(r310.slow) + ' aim ' + Calc.fmtPace(r310.mid));
  // Tempo pace: continuous curve through the table's band edges.
  var anchors = [[45, -1], [60, 1], [180, 3], [300, 6], [720, 9], [30, -1], [900, 9], [360, 6 + 3 * 60 / 420], [600, 6 + 3 * 300 / 420]];
  ok(anchors.every(function (a) { return Math.abs(Calc.tempoPct(a[0]) - a[1]) < 1e-9; }),
    'Tempo curve: 45″ −1 %, 1′ +1 %, 3′ +3 %, 5′ +6 %, 12′ +9 %, flat outside, linear in between',
    anchors.map(function (a) { return a[0] + 's ' + Calc.tempoPct(a[0]).toFixed(2); }).join(', '));
  var mono2 = true;
  for (var d = 30; d <= 900; d += 15) if (Calc.tempoPct(d + 15) < Calc.tempoPct(d)) mono2 = false;
  ok(mono2, 'Tempo pace never gets faster as reps get longer');
  var p45 = Calc.paces(vdotOf('10k', '45:00'));
  ok(TABLE.every(function (row) {
    var pc = Calc.paces(vdotOf('10k', row[0]));
    return [[50, 2], [120, 3], [240, 4], [600, 5]].every(function (x) {
      var tp = Calc.tempoPace(pc.lt2, x[0]);
      return tp.mid >= sec(row[x[1]][0]) - 1 && tp.mid <= sec(row[x[1]][1]) + 1;
    });
  }), 'Tempo targets fall inside the reference band for 50″, 2′, 4′ and 10′ reps (all 6 rows)');
  var t3 = Calc.tempoPace(p45.lt2, 180), t6 = Calc.tempoPace(p45.lt2, 360), t10 = Calc.tempoPace(p45.lt2, 600);
  ok(t3.mid < t6.mid && t6.mid < t10.mid && Calc.fmtPace(t3.mid) === "4'45" && Calc.fmtPace(t6.mid) === "4'54" && Calc.fmtPace(t10.mid) === "4'59",
    "10k 45:00: tempo 3′ 4'45 < 6′ 4'54 < 10′ 4'59", Calc.fmtPace(t3.mid) + ' / ' + Calc.fmtPace(t6.mid) + ' / ' + Calc.fmtPace(t10.mid));
  var t310 = Calc.tempoPace(half.lt2, 600);
  ok(Math.abs(t310.mid - 270) <= 2, "Half 1:30:00: tempo 3 × 10′ aims ≈ 4'30", Calc.fmtPace(t310.fast) + '–' + Calc.fmtPace(t310.slow) + ' aim ' + Calc.fmtPace(t310.mid));
  var hr40 = Calc.heartRates({ age: '40' });
  ok(hr40.zones.easy[0] === 108 && hr40.zones.easy[1] === 126, 'Easy (endurance fondamentale) HR zone = 60–70 % of max HR (age 40 → 108–126)', hr40.zones.easy.join('–'));
  ok(Math.abs(Calc.paceAt(p45.vdot, 0.65) - p45.easyFast) < 1e-9 && Math.abs(Calc.paceAt(p45.vdot, 0.55) - p45.easySlow) < 1e-9,
    'Easy pace = 55–65 % of VDOT (10k 45:00 → ' + Calc.fmtPace(p45.easyFast) + '–' + Calc.fmtPace(p45.easySlow) + ')');
  ok(Calc.recoveryFor(45) === 15 && Calc.recoveryFor(180) === 60 && Calc.recoveryFor(360) === 90 && Calc.recoveryFor(600) === 120,
    'Recoveries 45″→15″, 3′→1′, 6′→1′30, 10′→2′');
  var hr = Calc.heartRates({ age: 40 });
  ok(hr.max === 180 && hr.lt1 === 144 && hr.lt2 === 157 && hr.lt1Est && hr.lt2Est, 'HR estimates: age 40 → max 180, LT1 144, LT2 157 (intermediate by default)', JSON.stringify([hr.max, hr.lt1, hr.lt2]));
  var hrB = Calc.heartRates({ age: 40, level: 'beginner' }), hrI = Calc.heartRates({ age: 40, level: 'intermediate' }), hrA = Calc.heartRates({ age: 40, level: 'advanced' });
  ok(hrB.lt1 === 139 && hrB.lt2 === 151 && hrI.lt1 === 144 && hrI.lt2 === 157 && hrA.lt1 === 148 && hrA.lt2 === 160,
    'HR thresholds by level (max 180): beginner 77/84 % → 139/151, intermediate 80/87 % → 144/157, advanced 82/89 % → 148/160',
    JSON.stringify([[hrB.lt1, hrB.lt2], [hrI.lt1, hrI.lt2], [hrA.lt1, hrA.lt2]]));
  var hr4 = Calc.heartRates({ age: 40, level: 'beginner', hrLT1: 170, hrLT2: 160 });
  ok(hr4.warning && hr4.lt1 === 139 && hr4.lt2 === 151, 'Inconsistent HRs fall back to the estimates of the level');
  var hr2 = Calc.heartRates({ age: 40, hrMax: 190, hrLT1: 150, hrLT2: 172 });
  ok(hr2.max === 190 && hr2.lt1 === 150 && hr2.lt2 === 172 && !hr2.lt1Est, 'Measured HRs replace the estimates');
  var hr3 = Calc.heartRates({ age: 40, hrLT1: 170, hrLT2: 160 });
  ok(hr3.warning && hr3.lt1 < hr3.lt2, 'LT1 HR ≥ LT2 HR → warning and estimates used');
  ok(Calc.parseTime('1:30:00', 'half') === 5400 && Calc.parseTime('1:30', 'half') === 5400 && Calc.parseTime('45:00', '10k') === 2700,
    'Time parsing: 1:30:00, 1:30 (half) and 45:00');

  /* ---------- Preparation length ---------- */
  section('Preparation length');
  var p1 = Plan.prep(RACE, '', 12);
  ok(p1.weeks === 12 && p1.startDate === Plan.iso(Plan.addDays(D, -83)), '12 weeks → start date = race date − 12 weeks (Monday)', p1.startDate);
  var p2 = Plan.prep(RACE, p1.startDate, '');
  ok(p2.weeks === 12, 'That start date → 12 weeks', String(p2.weeks));
  ok(Plan.prep(RACE, '2027-05-01', '').error === 'startAfterRace', 'Start date after the race → error');

  /* ---------- B. Week structure ---------- */
  section('B. Week structure on reference days');
  ['2', '3', '4', '5', '6A', '6B', '7A', '7B'].forEach(function (key) {
    var runs = +key[0], option = key[1] || 'A';
    var plan = mk({ runs: runs, option: option });
    var tpl = Plan.TEMPLATES[key];
    var wk = weekK(plan, 5), good = true, msg = []; // 10k, 16 weeks: a specific week with the X-session (W-4 / W-3: race pace)
    var start = Plan.toDate(wk.start);
    for (var o = 0; o < 7; o++) {
      var d = Plan.addDays(start, o), s = on(wk, d), want = tpl.seq[Plan.weekday(d)];
      // Tempo formats follow the weekly rotation (section B3); other formats follow the template
      var gotT = s ? s.type + (s.fmt && s.type !== 'T' ? ' ' + s.fmt : '') : '-';
      var wantT = want ? want[0] + (want[1] && want[0] !== 'T' ? ' ' + want[1] : '') : '-';
      if (gotT !== wantT) { good = false; msg.push(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Plan.weekday(d)] + ': ' + gotT + ' ≠ ' + wantT); }
    }
    ok(good, key + ' runs: full-volume week matches the template day by day', msg.join('; '));
    var issues = Plan.check(plan, plan.inp);
    ok(!issues.length, key + ' runs: whole plan passes the plan checks', codes(issues));
  });
  var p6b = mk({ runs: 6, option: 'B' }), w6b = weekK(p6b, 5);
  ok(on(w6b, Plan.addDays(Plan.toDate(w6b.start), 5)).type === 'X' && on(w6b, Plan.addDays(Plan.toDate(w6b.start), 6)).type === 'L' &&
    !on(weekK(p6b, 2), Plan.toDate(weekK(p6b, 2).start)), '6 B: X on Saturday, then long run and Monday rest');
  var p7 = mk({ runs: 7, option: 'B' });
  ok(on(weekK(p7, 3), Plan.toDate(weekK(p7, 3).start)).type === 'E', '7 runs: Monday becomes an easy run');
  // X-sessions in the specific phase only; general and taper weeks keep three tempo sessions (option B = option A there)
  var xBad = [], xSpec = 0, xTgt = { '5k': 21 * 60, '10k': 45 * 60, half: 100 * 60, marathon: 210 * 60 };
  ['6', '7'].forEach(function (r) {
    ['5k', '10k', 'half', 'marathon'].forEach(function (rk) {
      [8, 16, 24].forEach(function (n) {
        var pb = mk({ runs: +r, option: 'B', raceKey: rk, targetSec: xTgt[rk], weeks: n }), pa = mk({ runs: +r, option: 'A', raceKey: rk, targetSec: xTgt[rk], weeks: n });
        pb.weeks.forEach(function (w, i) {
          var nx = w.sessions.filter(function (s) { return s.type === 'X'; }).length;
          if (w.phase === 'specific') { xSpec += nx; return; }
          if (nx) xBad.push(r + 'B ' + rk + ' ' + n + 'w W' + w.index + ' (' + w.phase + ')');
          else if (w.phase === 'general' && sig(w) !== sig(pa.weeks[i])) xBad.push(r + 'B ' + rk + ' ' + n + 'w W' + w.index + ' ≠ option A');
        });
      });
    });
  });
  ok(!xBad.length && xSpec > 0, 'Option B: X-sessions in the specific phase only; general weeks are the same as option A (three tempo sessions)', xBad.slice(0, 4).join(' | '));

  section('B. Week structure on other days');
  var p3 = mk({ runs: 3, avail: [true, false, true, false, true, true, false] });
  var w3 = weekK(p3, 3), r3 = runsOf(w3);
  var t3 = r3.map(function (s) { return s.type; }).sort().join('');
  ok(t3 === 'ELT', '3 runs on Mon/Wed/Fri/Sat → 1 easy, 1 threshold, 1 long', r3.map(function (s) { return s.type + '@' + s.date; }).join(' '));
  ok(!Plan.check(p3, p3.inp).length && !p3.warnings.some(function (w) { return w.code === 'daysRules'; }),
    '… with a rest day between sessions (no rule broken)', codes(Plan.check(p3, p3.inp)));
  ok(r3.every(function (s) { return s.type !== 'T' || (s.thresholdMin >= 15 && s.thresholdMin <= 35); }), '… and 15–35 min of reps (intermediate)');
  var p5 = mk({ runs: 5, avail: [true, true, false, true, true, true, true] });
  ok(!Plan.check(p5, p5.inp).length, '5 runs without Wednesday: plan passes the checks', codes(Plan.check(p5, p5.inp)));
  var pBad = mk({ runs: 6, option: 'B', avail: [true, true, true, true, true, true, false] });
  ok(pBad.moved && !pBad.error, '6 runs on 6 days without Sunday: sessions moved', pBad.error || '');
  ok(Plan.build({ raceDate: RACE, startDate: '2027-01-04', raceKey: '10k', targetSec: 2700, runs: 5, option: 'A', ppg: 0,
    maxWeekly: 1000, avail: [true, true, true, false, false, false, false], vdot: 45 }).error === 'notEnoughDays', '5 runs on 3 days → "not enough days"');

  /* ---------- B2. Race-specific weeks ---------- */
  section('B2. Race-specific weeks');
  function rpCheck(raceKey, want, runs) {
    var plan = mk({ raceKey: raceKey, runs: runs || 7, option: 'B', targetSec: raceKey === '5k' ? 21 * 60 : raceKey === 'half' ? 100 * 60 : raceKey === 'marathon' ? 210 * 60 : 45 * 60 });
    var w2 = weekK(plan, 2), w1 = weekK(plan, 1);
    var s2 = w2.sessions.filter(function (s) { return s.type === 'RP'; }), s1 = w1.sessions.filter(function (s) { return s.type === 'RP'; });
    function desc(s) { return s ? s.reps + 'x' + s.repDist + ' r' + s.rec + ' ' + Plan.weekday(Plan.toDate(s.date)) : 'none'; }
    ok(s2.length === 1 && s2[0].reps === want[0][0] && s2[0].repDist === want[0][1] && s2[0].rec === want[0][2] &&
      Math.abs(s2[0].pace.mid - plan.racePace) < 0.01,
      raceKey + ' (' + (runs || 7) + ' runs): W-2 race-pace ' + want[0][0] + ' × ' + want[0][1] + ' m, rec ' + want[0][2] + ' s', desc(s2[0]));
    ok(s1.length === 1 && s1[0].reps === want[1][0] && s1[0].repDist === want[1][1] && s1[0].rec === want[1][2],
      raceKey + ' (' + (runs || 7) + ' runs): W-1 race-pace ' + want[1][0] + ' × ' + want[1][1] + ' m, rec ' + want[1][2] + ' s', desc(s1[0]));
    return plan;
  }
  var p10 = rpCheck('10k', [[3, 3000, 120], [8, 1000, 90]]);
  ok(Plan.weekday(Plan.toDate(weekK(p10, 2).sessions.filter(function (s) { return s.type === 'RP'; })[0].date)) === 5, '10k: race-pace session on Saturday (D-15, D-8)');
  var rw = weekK(p10, 0);
  var d4 = on(rw, Plan.addDays(D, -4)), d2 = on(rw, Plan.addDays(D, -2)), d1 = on(rw, Plan.addDays(D, -1)), d0 = on(rw, D);
  ok(d4 && d4.fmt === '2x8' && d2 && d2.fmt === '2x5' && d1 && d1.type === 'SPR' && d0 && d0.type === 'RACE',
    'Race week: 2 × 8′ at D-4, 2 × 5′ at D-2, sprints at D-1, race at D');
  ok(runsOf(rw).every(function (s) { return ['E', 'SPR', 'RACE'].indexOf(s.type) >= 0 || s === d4 || s === d2; }), 'Race week: nothing else harder than easy');
  ok(rw.total - d0.dur < weekK(p10, 3).total * 0.6, 'Race week: clearly less volume than a normal week',
    (rw.total - d0.dur) + ' vs ' + weekK(p10, 3).total + ' min');
  rpCheck('5k', [[5, 1000, 120], [8, 400, 60]]);
  var ph = rpCheck('half', [[3, 3000, 120], [2, 3000, 120]]);
  rpCheck('marathon', [[3, 5000, 90], [2, 5000, 90]]);
  var L2 = weekK(ph, 2).sessions.filter(function (s) { return s.type === 'L'; })[0];
  var L1 = weekK(ph, 1).sessions.filter(function (s) { return s.type === 'L'; })[0];
  ok(L1 && L2 && L1.dur === Math.max(60, Math.round(L2.dur * 0.75 / 5) * 5), 'Half: W-1 long run = 75 % of W-2 (taper), rounded to 5′', L1.dur + ' vs ' + L2.dur);
  var tw1 = weekK(ph, 1).sessions.filter(function (s) { return s.type === 'T' && !s.pm && !s.adapted; });
  ok(weekK(ph, 1).phase === 'taper' && tw1.length && tw1.every(function (s) {
    var want = Math.max(1, Math.round(Plan.TPEAK.intermediate.half * 0.75 * 60 / s.repSec));
    return s.reps === (s.cat === 'vs' ? Math.min(want, Plan.VS_MAX.intermediate) : want);
  }), 'Half: W-1 is a taper week, tempo = 75 % of the peak minutes (40′ → 30′)', tw1.map(function (s) { return s.cat + ' ' + s.reps; }).join(', '));
  var p4 = rpCheck('10k', [[3, 3000, 120], [8, 1000, 90]], 4);
  ok(Plan.weekday(Plan.toDate(weekK(p4, 2).sessions.filter(function (s) { return s.type === 'RP'; })[0].date)) === 4,
    '10k at 4 runs: race pace replaces the last threshold before the long run (Friday)');
  [p10, ph, p4].forEach(function (pl) {
    ok(!Plan.check(pl, pl.inp).some(function (i) { return i.code === 'racePaceTooEarly'; }), pl.raceKey + ' ' + pl.runs + ' runs: no race-pace work before W-2' + (pl.runs >= 6 && pl.raceKey === '10k' ? ' (W-4 for 5k / 10k option B)' : ''));
  });
  // 5k and 10k, option B: the X-sessions of W-4 and W-3 at race pace, 2′ recoveries; option A and 4 runs keep their tempos there
  var rpX = { '5k': [[3, 1000, 120], [5, 800, 120]], '10k': [[4, 1500, 120], [4, 2000, 120]], half: [[4, 1500, 120], [3, 2500, 120]], marathon: [[3, 3000, 90], [3, 4000, 90]] }, rpXBad = [];
  var rpXT = { '5k': 21 * 60, '10k': 45 * 60, half: 100 * 60, marathon: 210 * 60 };
  ['5k', '10k', 'half', 'marathon'].forEach(function (rk) {
    [[6, 'B', 16], [7, 'B', 16], [6, 'B', Math.max(10, Plan.MIN_WEEKS[rk])], [6, 'A', 16], [5, 'A', 16]].forEach(function (c) {
      var pl = mk({ raceKey: rk, runs: c[0], option: c[1], weeks: c[2], targetSec: rpXT[rk] }), tag = rk + ' ' + c[0] + c[1] + ' ' + c[2] + 'w';
      [4, 3].forEach(function (k, j) {
        var w = weekK(pl, k), rp = w.sessions.filter(function (s) { return s.type === 'RP'; }), x = w.sessions.filter(function (s) { return s.type === 'X'; });
        if (c[1] === 'B') {
          var want = rpX[rk][j];
          if (rp.length !== 1 || x.length || rp[0].reps !== want[0] || rp[0].repDist !== want[1] || rp[0].rec !== want[2] || Math.abs(rp[0].pace.mid - pl.racePace) > 0.01)
            rpXBad.push(tag + ' W-' + k + ': ' + rp.map(function (s) { return s.reps + '×' + s.repDist; }).join(',') + (x.length ? ' + X' : ''));
        } else if (rp.length) rpXBad.push(tag + ' W-' + k + ': race pace in option ' + c[1]);
      });
      if (Plan.check(pl, pl.inp).length) rpXBad.push(tag + ': ' + codes(Plan.check(pl, pl.inp)));
    });
  });
  ok(!rpXBad.length, 'Option B: W-4 / W-3 at race pace on the X-session day — 5k 3 × 1 km / 5 × 800 m, 10k 4 × 1.5 / 4 × 2 km, half 4 × 1.5 / 3 × 2.5 km (rec 2′), marathon 3 × 3 / 3 × 4 km (rec 1′30); not in option A or 5 runs; every check passes',
    rpXBad.slice(0, 4).join(' | '));

  /* ---------- B3. Phases and tempo sessions ---------- */
  section('B3. Phases and tempo sessions');
  var phRef = [['5k', 8, 1, 3], ['5k', 9, 1, 4], ['10k', 8, 1, 4], ['10k', 12, 1, 5], ['half', 10, 2, 5], ['half', 12, 2, 5], ['half', 13, 2, 6],
    ['marathon', 12, 3, 5], ['marathon', 18, 3, 6]];
  var phBad = phRef.filter(function (r) { var x = Plan.phaseWeeks(r[0], r[1]); return x.taper !== r[2] || x.spec !== r[3]; });
  ok(!phBad.length, 'Taper 1 / 1 / 2 / 3 weeks (5k / 10k / half / marathon); specific 3–4 (5k), 4–5 (10k), 4–6 (half, marathon) by plan length',
    phBad.map(function (r) { return r[0] + ' ' + r[1] + 'w: ' + JSON.stringify(Plan.phaseWeeks(r[0], r[1])); }).join('; '));
  var ph16 = mk({ raceKey: 'half', targetSec: 6000 }), phCount = {};
  ph16.weeks.forEach(function (w) { phCount[w.phase] = (phCount[w.phase] || 0) + 1; });
  ok(phCount.general === 8 && phCount.specific === 6 && phCount.taper === 1 && phCount.race === 1 &&
    ph16.weeks.map(function (w) { return w.phase[0]; }).join('') === 'ggggggggsssssstr', 'Half in 16 weeks: 8 general, 6 specific, 2 taper (race week included)', JSON.stringify(phCount));
  var wc = [Plan.weekCats(2, 1, 0), Plan.weekCats(2, 2, 0), Plan.weekCats(2, 1, 1), Plan.weekCats(2, 2, 2), Plan.weekCats(2, 3, 3),
    Plan.weekCats(3, 1, 0), Plan.weekCats(3, 2, 0), Plan.weekCats(1, 1, 0), Plan.weekCats(1, 2, 0), Plan.weekCats(1, 3, 0), Plan.weekCats(1, 4, 0)].map(function (c) { return c.join('+'); });
  ok(wc.join(' ') === 'm+s l+vs l+s vl+vs vl+m l+m+s l+m+vs s vs m l',
    'Rotation: A short + medium, B very short + long; half / marathon specific: A short + long, B very short + very long, C medium + very long; 3 sessions add the medium (or long); 1 session in turn',
    wc.join(' '));
  function catsOf(w) { return w.sessions.filter(function (s) { return s.type === 'T' && !s.pm; }).map(function (s) { return s.cat; }).sort().join('+'); }
  var p10r = mk({ raceKey: '10k' }), rotBad = [];
  p10r.weeks.forEach(function (w, i) {
    if (w.phase === 'race' || w.sessions.some(function (s) { return s.type === 'RP'; })) return;
    var want = i % 2 === 0 ? 'm+s' : 'l+vs';
    if (catsOf(w) !== want) rotBad.push('W' + w.index + ' ' + catsOf(w));
    // the shorter reps the day before the long run (Fri), the longer ones on Tuesday
    var t = w.sessions.filter(function (s) { return s.type === 'T'; });
    if (t.length === 2 && !(t[0].repSec > t[1].repSec && t[1].wd === 4)) rotBad.push('W' + w.index + ' order');
  });
  ok(!rotBad.length, '10k, 4 runs: A / B weeks alternate; the shorter reps on Friday, before the long run', rotBad.join(', '));
  function specCheck(raceKey, weeks, repVl) {
    var pl = mk({ raceKey: raceKey, weeks: weeks, targetSec: raceKey === 'half' ? 6000 : 4 * 3600 }), bad = [], j = 0;
    pl.weeks.forEach(function (w) {
      if (w.phase !== 'specific') return;
      j++;
      var c = catsOf(w), want = ['l+s', 'vl+vs', 'm+vl'][(j - 1) % 3];
      if (w.sessions.some(function (s) { return s.type === 'RP'; })) return;
      if (c !== want) bad.push('W' + w.index + ' ' + c + ' ≠ ' + want);
      w.sessions.forEach(function (s) { if (s.cat === 'vl' && (s.repSec > repVl || s.repSec < 540)) bad.push('W' + w.index + ' vl ' + s.repSec); });
    });
    ok(!bad.length && j >= 5, raceKey + ' ' + weeks + ' weeks: specific phase A / B / C (very long reps of 9′ up to ' + repVl / 60 + '′)', bad.join(', '));
  }
  specCheck('half', 16, 900);
  specCheck('marathon', 18, 1200);
  // Very long reps run at the pace of the level's long reps (beginner 12′, intermediate 8′, advanced 10′)
  var vlBad = [], vlN = 0;
  [['beginner', 720], ['intermediate', 480], ['advanced', 600]].forEach(function (lv) {
    ['half', 'marathon'].forEach(function (rk) {
      var pl = mk({ raceKey: rk, weeks: 16, level: lv[0], targetSec: rk === 'half' ? 6000 : 14400 });
      pl.weeks.forEach(function (w) { w.sessions.forEach(function (s) {
        if (s.cat !== 'vl') return;
        vlN++;
        var l = Calc.tempoPace(w.lt2, lv[1]);
        if (s.paceSec !== lv[1] || Math.abs(s.pace.mid - l.mid) > 0.5 || Math.abs(s.pace.slow - l.slow) > 0.5) vlBad.push(lv[0] + ' ' + rk + ' W' + w.index);
      }); });
    });
  });
  ok(!vlBad.length && vlN > 10, 'Very long reps (15′ half, 20′ marathon) at the pace of the long reps of the level', vlBad.join(', '));
  // Minutes per session never fall below the shortest session of the last normal week (absorption, taper, lightened
  // sessions and capped very short reps aside), and the last specific week is well above the first week
  var progBad = [];
  [['10k', 4, 'intermediate'], ['half', 5, 'beginner'], ['marathon', 6, 'advanced'], ['5k', 3, 'intermediate'], ['marathon', 5, 'intermediate'], ['half', 6, 'advanced']].forEach(function (c) {
    var pl = mk({ raceKey: c[0], runs: c[1], option: 'A', level: c[2], weeks: c[0] === 'marathon' ? 18 : 16, targetSec: { '5k': 1260, '10k': 2700, half: 6000, marathon: 14400 }[c[0]] });
    var nB = pl.weeks.length, nP = nB - Plan.TAPER_WEEKS[c[0]], st = Plan.TSTART[c[2]], pk = Plan.TPEAK[c[2]][c[0]];
    var targetOf = function (k) { return st + (pk - st) * Math.max(0, Math.min(1, (nB - 1 - k) / (nP - 1))); };
    var floor = 0, firstAvg = 0, lastAvg = 0;
    pl.weeks.forEach(function (w) {
      if (w.phase === 'taper' || w.phase === 'race' || w.assim) return;
      var ms = [];
      w.sessions.forEach(function (s) {
        if (s.type !== 'T' || !s.cat || s.pm || s.adapted) return;
        if (s.cat === 'vs' && s.reps >= Plan.VS_MAX[c[2]]) return;
        var len = s.repSec / 60, up = Math.ceil((floor - 1) / len - 1e-9) * len; // the extra rep would overshoot by > 25 %: allowed
        if (s.thresholdMin < floor - 1 - 1e-9 && (s.cat === 'vl' || up <= targetOf(w.k) * 1.25)) progBad.push(c.join(' ') + ' W' + w.index + ' ' + s.cat + ' ' + s.thresholdMin + '′ < ' + floor + '′');
        ms.push(s.thresholdMin);
      });
      if (!ms.length) return;
      floor = Math.min(targetOf(w.k), Math.min.apply(null, ms));
      var avg = ms.reduce(function (a, v) { return a + v; }, 0) / ms.length;
      if (!firstAvg) firstAvg = avg;
      lastAvg = avg;
    });
    var peak = Plan.TPEAK[c[2]][c[0]], start = Plan.TSTART[c[2]];
    if (lastAvg < start + (peak - start) * 0.7) progBad.push(c.join(' ') + ' last ' + lastAvg + '′ vs peak ' + peak + '′');
  });
  ok(!progBad.length, 'Tempo minutes per session: never more than 1′ under last week (its shortest session, at most its target), and climb to the peak (10k, half, marathon, 5k; 3 levels)', progBad.join('; '));
  // Peaks by level and race: marathon intermediate 42′ (e.g. 7 × 6′)
  ok(Plan.TPEAK.intermediate.marathon === 42 && Plan.TPEAK.beginner['5k'] === 22 && Plan.TPEAK.advanced.marathon === 55,
    'Tempo peaks: 5k / 10k / half / marathon — beginner 22 / 25 / 28 / 30′, intermediate 30 / 35 / 40 / 42′, advanced 40 / 45 / 50 / 55′');
  var lvBad = [];
  [['beginner', 12, 15], ['intermediate', 15, 20], ['advanced', 25, 30]].forEach(function (lv) {
    var pl = mk({ runs: 4, level: lv[0] });
    pl.weeks.slice(0, 2).forEach(function (w) {
      w.sessions.forEach(function (s) { if (s.type === 'T' && !s.adapted && (s.thresholdMin < lv[1] || s.thresholdMin > lv[2])) lvBad.push(lv[0] + ' W' + w.index + ' ' + s.cat + ' ' + s.thresholdMin); });
    });
  });
  ok(!lvBad.length, 'First weeks: beginner 12–15′, intermediate 15–20′, advanced 25–30′ at threshold per session', lvBad.join(', '));
  // 10k in 16 weeks: target minutes from the first week (k = 15, 17′) to the last specific week (k = 1, 35′);
  // each session within one rep of it, one rep fewer in an absorption week
  var pAs = mk({ runs: 4 }), asBad = [], nAs = 0;
  pAs.weeks.forEach(function (w) {
    w.sessions.forEach(function (s) {
      if (s.type !== 'T' || !s.cat || s.adapted || w.phase === 'race') return;
      if (s.cat === 'vs' && s.reps >= Plan.VS_MAX.intermediate - (w.assim ? 1 : 0)) return; // capped very short reps
      var len = s.repSec / 60, want = 17 + (35 - 17) * (15 - w.k) / 14, got = s.thresholdMin + (w.assim ? len : 0);
      if (w.assim) nAs++;
      if (Math.abs(got - want) > len + 0.01) asBad.push('W' + w.index + ' ' + s.cat + ' ' + s.thresholdMin + '′ vs ' + Math.round(want * 10) / 10 + '′');
    });
  });
  ok(!asBad.length && nAs >= 2, 'Tempo minutes = start + (peak − start) × progress (within one rep), one rep fewer in absorption weeks', asBad.join(', '));

  /* ---------- C. Volumes and intensity ---------- */
  section('C. Volumes and intensity');
  ['3', '4', '5', '6A', '6B', '7A', '7B'].forEach(function (key) {
    // First week (start of the tempo progression) and the peak (last specific week)
    var plan = mk({ runs: +key[0], option: key[1] || 'A' }), tpl = Plan.TEMPLATES[key];
    var wk = plan.weeks[0], peak = weekK(plan, 1);
    var lens = runsOf(wk).filter(function (s) { return s.type === 'T' || s.type === 'X'; }).map(function (s) { return s.dur; });
    var lensP = runsOf(peak).filter(function (s) { return s.type === 'T' || s.type === 'X'; }).map(function (s) { return s.dur; });
    ok(lens.concat(lensP).every(function (l) { return l >= 40 && l <= 75; }), key + ' runs: quality sessions 40–75 min (warm-up 20′ + reps + cool-down)', lens.join(', ') + ' → ' + lensP.join(', '));
    ok(wk.total <= tpl.range[1] + 5, key + ' runs: first week no longer than the template (' + tpl.range[1] + ' min)', wk.total + ' min');
    var tm = runsOf(wk).filter(function (s) { return s.type === 'T' && !s.adapted; }).map(function (s) { return s.thresholdMin; });
    ok(tm.every(function (m) { return m >= 15 && m <= 20; }), key + ' runs: first week, intermediate, 15–20 min at threshold per session', tm.join(', '));
    var tp = runsOf(peak).filter(function (s) { return s.type === 'T'; }).map(function (s) { return s.thresholdMin; });
    ok(tp.every(function (m) { return m >= 27 && m <= 39; }), key + ' runs: peak week, intermediate 10k, about 35 min at threshold per session (27–39′)', tp.join(', '));
  });
  var pMax = mk({ runs: 4, maxWeekly: 210 });
  ok(pMax.weeks.every(function (w) { return w.phase === 'race' || w.total <= 210; }), 'Max weekly time 3 h 30 respected every week (easy runs shortened first)');
  var pLow = mk({ runs: 4, maxWeekly: 180 });
  ok(pLow.warnings.some(function (w) { return w.code === 'maxBelowTemplate'; }), 'Max weekly time below template minimum → suggest one run fewer');
  var pP = mk({ runs: 4, ppg: 2 });
  ok(weekK(pP, 3).sessions.filter(function (s) { return s.type === 'PPG'; }).length === 2, '2 PPG sessions placed on free days');
  var fourDays = [true, true, false, false, true, false, true];
  var pNo = mk({ runs: 4, ppg: 2, avail: fourDays });
  ok(weekK(pNo, 3).ppgShort === 2, '4 runs on 4 days + 2 PPG, no second session → 2 PPG missing');
  var pDbl = mk({ runs: 4, ppg: 2, avail: fourDays, ppgDouble: true });
  var wD = weekK(pDbl, 3), ppgD = wD.sessions.filter(function (s) { return s.type === 'PPG'; });
  ok(ppgD.length === 2 && !wD.ppgShort && ppgD.every(function (p) {
    var run = runsOf(wD).filter(function (s) { return s.date === p.date; })[0];
    return p.afterRun && run && (run.type === 'E' || run.type === 'L');
  }), '… with second session → 2 PPG after an easy or long run, never on a hard day',
    ppgD.map(function (p) { return p.date; }).join(', '));
  ok(!Plan.check(pDbl, pDbl.inp).length, '… and the plan still passes the checks', codes(Plan.check(pDbl, pDbl.inp)));

  // Every tempo session follows the PRD curve for its own rep length (incl. race week and lightened sessions).
  var tBad = [], tSeen = {};
  [3, 4, 5, 6, 7].forEach(function (r) {
    ['10k', 'half', 'marathon'].forEach(function (rk) {
      var p = mk({ runs: r, raceKey: rk, targetSec: { '10k': 2700, half: 6000, marathon: 12600 }[rk] });
      if (p.error) return;
      p.weeks.forEach(function (w) { w.sessions.forEach(function (s) {
        if (s.type !== 'T') return;
        var want = Calc.tempoPace(p.paces.lt2, s.paceSec || s.repSec); // very long reps: the long reps' pace
        tSeen[s.repSec / 60 + '′'] = true;
        if (Math.abs(s.pace.mid - want.mid) > 0.5 || Math.abs(s.pace.fast - want.fast) > 0.5 || Math.abs(s.pace.slow - want.slow) > 0.5) tBad.push(r + ' ' + rk + ' ' + s.date);
      }); });
    });
  });
  ok(!tBad.length, 'Tempo sessions: pace = tempo curve for the rep length (' + Object.keys(tSeen).join(', ') + ')', tBad.slice(0, 3).join(' | '));
  var pM = mk({ runs: 4 });
  ok(pM.model === Plan.MODEL, 'Plans carry the rules version (' + Plan.MODEL + ') so older plans get rebuilt');
  var stale = JSON.parse(JSON.stringify(pM)), tS = null;
  stale.weeks.forEach(function (w) { w.sessions.forEach(function (s) { if (!tS && s.type === 'T') tS = s; }); });
  tS.pace = { fast: stale.paces.lt2 * 1.01, slow: stale.paces.lt2 * 1.03, mid: stale.paces.lt2 * 1.02 };
  ok(Plan.check(stale, pM.inp).some(function (i) { return i.code === 'tempoPace'; }), 'Check flags a tempo pace that does not match its rep length');

  /* ---------- E. Load control ---------- */
  section('E. Load control');
  var LOADCODES = ['loadSpike', 'acwr', 'qualityShare', 'taper'];
  var sweepN = 0, sweepBad = [], otherBad = [], adaptedPlans = 0, worstStep = 0;
  var TGT = { '5k': 21 * 60, '10k': 45 * 60, half: 100 * 60, marathon: 210 * 60 };
  [2, 3, 4, 5, 6, 7].forEach(function (r) {
    ['A', 'B'].forEach(function (op) {
      if (r < 6 && op === 'B') return;
      ['5k', '10k', 'half', 'marathon'].forEach(function (rk) {
        [3, 6, 10, 16, 24].forEach(function (wk) {
          [0, 2].forEach(function (pp) {
            [false, true].forEach(function (tight) {
              var o = { runs: r, option: op, raceKey: rk, weeks: wk, ppg: pp, targetSec: TGT[rk], ppgDouble: true };
              if (tight) {
                var probe = mk(o);
                if (probe.error) return;
                o.maxWeekly = Math.max.apply(null, probe.weeks.map(function (w) { return w.total; })) - 40;
              }
              var p = mk(o);
              if (p.error) return;
              sweepN++;
              var label = r + op + ' ' + rk + ' ' + wk + 'w ppg' + pp + (tight ? ' max' + o.maxWeekly : '');
              var is = Plan.check(p, p.inp);
              var load = is.filter(function (i) { return LOADCODES.indexOf(i.code) >= 0; });
              var other = is.filter(function (i) { return LOADCODES.indexOf(i.code) < 0; });
              // Load limits: only for plans the app builds (not below the shortest preparation, e.g. a half in 6 weeks)
              if (load.length && wk >= Plan.MIN_WEEKS[rk]) sweepBad.push(label + ': ' + codes(load));
              if (other.length) otherBad.push(label + ': ' + codes(other));
              if (p.weeks.some(function (w) { return w.sessions.some(function (s) { return s.adapted; }); })) adaptedPlans++;
              worstStep = Math.max(worstStep, p.loadStats.maxStep);
            });
          });
        });
      });
    });
  });
  ok(!sweepBad.length, sweepN + ' plans (all run counts, distances, 3–24 weeks, PPG, tight max time) keep the load under control (those the app builds: not below the shortest preparation)',
    sweepBad.length ? sweepBad.slice(0, 3).join(' | ') : 'biggest weekly rise +' + Math.round(worstStep * 100) + ' %, ' + adaptedPlans + ' plans with lightened sessions');
  ok(!otherBad.length, '… and lightening never breaks another rule (long run, max time, threshold volume…)', otherBad.slice(0, 3).join(' | '));
  var p6 = mk({ runs: 6, option: 'A' });
  // Absorption weeks are lighter on purpose: the week after is compared with the week before them.
  var full6 = p6.weeks.filter(function (w) { return w.phase !== 'race' && w.firstDay === w.start && !w.assim; });
  ok(full6.every(function (w, i) { return !i || w.load <= full6[i - 1].load * 1.1 + 0.5; }), '6A, 16 weeks: no week more than +10 % on the one before (absorption weeks set aside)',
    full6.map(function (w) { return w.load; }).join(' → '));
  var hasRP = function (w) { return w.sessions.some(function (s) { return s.type === 'RP'; }); };
  ok(p6.weeks.every(function (w) { return w.phase === 'race' || w.workMin / w.runMin <= (hasRP(w) ? 0.40 : w.phase === 'general' ? 0.25 : 0.30) + 1e-9; }),
    '6A: quality ≤ 25 % of running time (30 % in the specific phase, 40 % in a week with a race-pace session)',
    p6.weeks.map(function (w) { return Math.round(w.workMin / w.runMin * 100); }).join(', '));
  // Half and marathon without a max weekly time: the race-pace weeks keep their race-pace session and tempos whole
  var rpCut = [];
  [['half', 6300], ['marathon', 14400]].forEach(function (c) {
    ['beginner', 'intermediate'].forEach(function (lv) {
      var pl = mk({ raceKey: c[0], targetSec: c[1], level: lv, runs: 5, weeks: 16 });
      pl.weeks.filter(hasRP).forEach(function (w) {
        w.sessions.forEach(function (s) { if ((s.type === 'RP' || s.type === 'T') && s.adapted) rpCut.push(c[0] + ' ' + lv + ' W' + w.index + ' ' + (s.cat || s.type)); });
      });
    });
  });
  ok(!rpCut.length, 'Half / marathon, no max time: race-pace weeks are not lightened (40 % quality allowed)', rpCut.join(', '));
  ok(p6.loadStats.taper !== null && p6.loadStats.taper <= 0.8, 'Race week (without the race) ≤ 80 % of the last normal week', Math.round(p6.loadStats.taper * 100) + ' %');
  var pTight = mk({ runs: 3, raceKey: 'half', weeks: 6, targetSec: 6000, maxWeekly: 145 });
  var rpT = pTight.weeks.map(function (w) { return w.sessions.filter(function (s) { return s.type === 'RP'; })[0]; }).filter(Boolean);
  ok(rpT.some(function (s) { return s.adapted; }) && !Plan.check(pTight, pTight.inp).length,
    'Half, 3 runs, max 2 h 25: race-pace session lightened (marked) instead of a load spike',
    rpT.map(function (s) { return s.reps + '×' + s.repDist + (s.adapted ? '↓' : ''); }).join(', '));
  // Shorter race-pace reps: 500 m steps, only from 2 km (never below 1.5 km); shorter reps keep their distance
  var rpdBad = [], rpdSeen = [];
  [['half', 6000, 3, 145], ['half', 6000, 3, 130], ['marathon', 12600, 3, 150], ['10k', 2700, 6, 300], ['10k', 2700, 3, 120], ['5k', 1260, 3, 110]].forEach(function (c) {
    var pl = mk({ runs: c[2], option: 'B', raceKey: c[0], weeks: 12, targetSec: c[1], maxWeekly: c[3] });
    var base = mk({ runs: c[2], option: 'B', raceKey: c[0], weeks: 12, targetSec: c[1] });
    pl.weeks.forEach(function (w, i) {
      var s = w.sessions.filter(function (x) { return x.type === 'RP'; })[0], b = base.weeks[i].sessions.filter(function (x) { return x.type === 'RP'; })[0];
      if (!s || !b || s.repDist === b.repDist) return;
      rpdSeen.push(c[0] + ' ' + b.repDist + '→' + s.repDist);
      if ((b.repDist - s.repDist) % 500 || s.repDist < 1500 || b.repDist < 2000) rpdBad.push(c[0] + ' W' + w.index + ' ' + b.repDist + '→' + s.repDist);
    });
  });
  ok(rpdSeen.length && !rpdBad.length, 'Load control: race-pace reps 500 m shorter at a time, only from 2 km, never below 1.5 km',
    (rpdBad.join(', ') || rpdSeen.join(', ')));

  /* ---------- D. Success probability ---------- */
  section('D. Success probability');
  var vd = vdotOf('10k', '45:00');
  var base = Calc.success({ raceKey: '10k', targetSec: 2700, dplus: 0, vdot: vd, weeks: 12, runs: 4, level: 'intermediate' });
  function prob(target) { return Calc.success({ raceKey: '10k', targetSec: target, dplus: 0, vdot: vd, weeks: 12, runs: 4, level: 'intermediate' }); }
  ok(prob(base.projected).pct === 50, 'Target = projected time → 50%', prob(base.projected).pct + '%');
  ok(prob(base.projected * 1.06).pct >= 95, '10k intermediate: target 6% slower → at least 95%', prob(base.projected * 1.06).pct + '%');
  ok(prob(base.projected * 0.90).pct < 10, 'Target 10% faster → under 10%', prob(base.projected * 0.90).pct + '%');
  var g2 = Calc.gainPct('intermediate', 2, 4), g100 = Calc.gainPct('intermediate', 100, 4);
  ok(g2 > 0 && g2 < 1.5 && g100 <= 6 + 1e-9 && g100 > 5.9, 'Gain: small but real after 2 weeks, never above the cap (intermediate 6%)', g2.toFixed(2) + '% / ' + g100.toFixed(2) + '%');
  ok(Math.abs(Calc.gainPct('intermediate', 8, 4) - 6 * (1 - Math.exp(-1))) < 1e-9 && Math.abs(Calc.gainPct('beginner', 12, 4) - 8.39) < 0.01,
    'Gain curve: intermediate 8 weeks ≈ 3.8%, beginner 12 weeks ≈ 8.4% (report calibration)',
    Calc.gainPct('intermediate', 8, 4).toFixed(2) + '% / ' + Calc.gainPct('beginner', 12, 4).toFixed(2) + '%');
  ok(Calc.spreadFor('5k', 'intermediate') < Calc.spreadFor('10k', 'intermediate') && Calc.spreadFor('10k', 'intermediate') < Calc.spreadFor('half', 'intermediate') &&
    Calc.spreadFor('half', 'intermediate') < Calc.spreadFor('marathon', 'intermediate') &&
    Calc.spreadFor('10k', 'beginner') > Calc.spreadFor('10k', 'intermediate') && Calc.spreadFor('10k', 'intermediate') > Calc.spreadFor('10k', 'advanced'),
    'Race-day spread grows with distance and is wider for beginners');
  function mar(ref) { return Calc.success({ raceKey: 'marathon', targetSec: 4 * 3600, dplus: 0, vdot: vd, weeks: 12, runs: 4, level: 'intermediate', refKey: ref }); }
  ok(Math.abs(mar('10k').projected / mar('half').projected - 1.03) < 1e-9, 'Marathon predicted from a 10k: 3% slower than from a half with the same VDOT');
  var mono = true;
  [4, 8, 12, 20, 40].reduce(function (prev, w) { var g = Calc.gainPct('intermediate', w, 4); if (g < prev) mono = false; return g; }, 0);
  [2, 3, 4, 5, 6, 7].reduce(function (prev, r) { var g = Calc.gainPct('intermediate', 12, r); if (g < prev) mono = false; return g; }, 0);
  if (!(Calc.gainPct('beginner', 12, 4) >= Calc.gainPct('intermediate', 12, 4) && Calc.gainPct('intermediate', 12, 4) >= Calc.gainPct('advanced', 12, 4))) mono = false;
  ok(mono, 'Longer plan, more runs or a lower level never lower the gain');
  ok(base.safe > base.dream, 'Safe target is slower than dream target');
  ok([[100, 0], [95, 0], [94, 1], [75, 1], [74, 2], [50, 2], [49, 3], [25, 3], [24, 4], [10, 4], [9, 5], [0, 5]]
    .every(function (x) { return Calc.tierFor(x[0]) === x[1]; }), 'Each probability gets the label of its range');
  ok(prob(50 * 60).tier === 0 && prob(38 * 60).tier === 5, 'Done-when: 45:00 10k, 12 weeks → 50:00 "walk in the park", 38:00 "Jimmy Gressier"',
    prob(50 * 60).pct + '% / ' + prob(38 * 60).pct + '%');
  var hilly = Calc.success({ raceKey: '10k', targetSec: 2700, dplus: 300, vdot: vd, weeks: 12, runs: 4, level: 'intermediate' });
  ok(Math.abs(hilly.today / base.today - 1.06) < 1e-9, 'Target race D+: 300 m on a 10k → predicted time +6 % (1 m D+ = 2 m flat)',
    Calc.fmtTime(base.today) + ' → ' + Calc.fmtTime(hilly.today));

  /* ---------- D+ rule (road) ---------- */
  section('D+ on road courses');
  var flatR = Calc.results({ t10k: '45:00' })[0], hillR = Calc.results({ t10k: '45:00', d10k: '200' })[0];
  ok(hillR.dist === 10000 && hillR.dplus === 200 && Math.abs(hillR.flatSec - 2700 / 1.04) < 1e-9 &&
    Math.abs(hillR.vdot - Calc.vdot(10000, 2700 / 1.04 / 60)) < 1e-9 && hillR.vdot > flatR.vdot,
    'Recent race with D+: 10k in 45:00 with 200 m D+ → flat ' + Calc.fmtTime(hillR.flatSec) + ' (÷ 1.04) → higher VDOT', flatR.vdot.toFixed(1) + ' → ' + hillR.vdot.toFixed(1));
  var mine = Calc.results({ t10k: '41:45', d10k: '63' })[0], minePc = Calc.paces(mine.vdot);
  var mineTable = 247 + 30 * (mine.flatSec / 60 - 40) / 5; // reference table, between the 40:00 and 45:00 rows
  ok(Calc.fmtTime(mine.flatSec) === '41:14' && Math.abs(minePc.lt2 - mineTable) <= 1,
    "10k in 41:45 with 63 m D+ → 41:14 flat → LT2 ≈ 4'14–4'15, as the table (was 39:09 / 4'02 with the trail rule)",
    Calc.fmtTime(mine.flatSec) + ' / ' + Calc.fmtPace(minePc.lt2));
  var noise = Calc.results({ t10k: '41:45', d10k: '15' })[0];
  ok(noise.flatSec === noise.sec && Calc.hillFactor(19, 10000) === 1 && Calc.hillFactor(20, 10000) > 1, 'D+ under 2 m/km is ignored (GPS noise)');
  ok([5000, 10000, 21097.5, 42195].every(function (d) {
    var dp = d / 100; // 10 m/km
    return Math.abs(Calc.hillFactor(dp, d) - 1.02) < 1e-9;
  }), '10 m of D+ per km → +2 % of time on every distance');
  ok(Math.abs(Calc.success({ raceKey: '10k', targetSec: 2700, dplus: 63, vdot: mine.vdot, weeks: 12, runs: 4, level: 'intermediate' }).today - mine.sec) < 0.5,
    'Same rule both ways: the 41:45 / 63 m race is predicted back at 41:45 on the same course');

  /* ---------- F. Version 2 ---------- */
  section('F. Version 2');
  ok(I18N.fr.n_X === 'Session X' && I18N.en.n_X === 'X-Session', 'X-sessions are named "Session X" (FR) / "X-Session" (EN)');

  // F16 double threshold
  var pD = mk({ runs: 6, option: 'B', doubles: 2 });
  var dBad = [];
  pD.weeks.forEach(function (w) {
    var pms = w.sessions.filter(function (s) { return s.pm; });
    if (w.phase === 'race' && pms.length) dBad.push('race week ' + w.index);
    if (pms.length > 2) dBad.push('week ' + w.index + ': ' + pms.length);
    pms.forEach(function (pm) {
      var am = w.sessions.filter(function (s) { return s.date === pm.date && !s.pm && Plan.isRun(s.type); })[0];
      if (!am || am.type !== 'T') dBad.push(pm.date + ' not on a tempo day');
      [am, pm].forEach(function (s) {
        if (!s || s.type !== 'T') return;
        var want = Calc.tempoPace(pD.paces.lt2, s.paceSec || s.repSec);
        if (Math.abs(s.pace.mid - want.mid) > 0.5 || s.pace.fast < pD.paces.lt2 * 0.99 - 0.5) dBad.push(s.date + ' pace');
      });
    });
  });
  var gen = pD.weeks.filter(function (w) { return w.phase === 'general' && w.firstDay === w.start; });
  var pmGen = gen.map(function (w) { return w.sessions.filter(function (s) { return s.pm; }).length; });
  ok(!dBad.length && pmGen.every(function (n) { return n >= 1 && n <= 2; }) && pmGen.some(function (n) { return n === 2; }),
    'Double threshold (6B, 2 days): evening tempo on tempo days only, never in race week or on X/race-pace days, paces on the tempo curve',
    dBad.slice(0, 3).join(' | ') || 'evening sessions per general week: ' + pmGen.join(', '));
  ok(!Plan.check(pD, pD.inp).length, '… and the plan passes every check, load control included', codes(Plan.check(pD, pD.inp)));
  var dSweep = [], dN = 0;
  [3, 4, 5, 6, 7].forEach(function (r) {
    [1, 2, 3].forEach(function (dn) {
      ['5k', '10k', 'half', 'marathon'].forEach(function (rk) {
        [6, 16].forEach(function (wk) {
          var p = mk({ runs: r, option: r >= 6 ? 'A' : 'A', doubles: dn, raceKey: rk, weeks: wk, targetSec: TGT[rk] });
          if (p.error) return;
          dN++;
          var is = Plan.check(p, p.inp);
          if (is.length) dSweep.push(r + ' runs ' + dn + 'd ' + rk + ' ' + wk + 'w: ' + codes(is));
        });
      });
    });
  });
  ok(!dSweep.length, dN + ' plans with 1–3 double days (3–7 runs, all distances) pass every check', dSweep.slice(0, 3).join(' | '));
  ok(!mk({ runs: 6, doubles: 0 }).weeks.some(function (w) { return w.sessions.some(function (s) { return s.pm; }); }), 'No double days unless asked');

  // F19 other week rotations
  var ALL7 = [true, true, true, true, true, true, true];
  var rotBad = [], rotInfo = [];
  ['2', '3', '4', '5', '6A', '6B', '7A', '7B'].forEach(function (key) {
    var runs = +key[0], tpl = Plan.TEMPLATES[key];
    [ALL7, [true, false, true, false, true, false, true], [false, true, true, false, true, true, true]].forEach(function (av, ai) {
      var R = Plan.rotations(tpl.seq, av, runs);
      if (!R.list.length) return;
      var base = Plan.arrange(tpl.seq, av, runs);
      if (JSON.stringify(R.list[0].map) !== JSON.stringify(base.map)) rotBad.push(key + ': rotation 1 ≠ advised week');
      var keys = {};
      R.list.forEach(function (o, i) {
        var k = o.map.map(function (x) { return x ? x[0] : '-'; }).join('');
        if (keys[k]) rotBad.push(key + ' days#' + ai + ': duplicate ' + k);
        keys[k] = true;
        if (i && Plan.patternIssues(o.map, runs).length) rotBad.push(key + ' ' + k + ': ' + Plan.patternIssues(o.map, runs).join('/'));
        if (o.map.some(function (x, d) { return x && !av[d]; })) rotBad.push(key + ' ' + k + ': session on a day off');
        var want = {}, got = {};
        tpl.seq.forEach(function (x) { if (x) want[x[0] + x[1]] = (want[x[0] + x[1]] || 0) + 1; });
        o.map.forEach(function (x) { if (x) got[x[0] + x[1]] = (got[x[0] + x[1]] || 0) + 1; });
        if (JSON.stringify(Object.keys(want).sort().map(function (z) { return z + want[z]; })) !== JSON.stringify(Object.keys(got).sort().map(function (z) { return z + got[z]; }))) rotBad.push(key + ' ' + k + ': sessions differ');
      });
      if (ai === 0) rotInfo.push(key + ': ' + R.list.length);
    });
  });
  ok(!rotBad.length, 'Other rotations: same sessions as the template, only on chosen days, never two hard days in a row, 2 easy days after X, rest days at 3 runs; rotation 1 = advised week',
    rotBad.slice(0, 3).join(' | ') || 'rotations with all 7 days — ' + rotInfo.join(', '));
  var rotPlans = [], rN = 0;
  [3, 4, 5, 6].forEach(function (r) {
    [1, 2, 3, 5, 8].forEach(function (ri) {
      ['10k', 'half'].forEach(function (rk) {
        var p = mk({ runs: r, option: r === 6 ? 'B' : 'A', rotation: ri, raceKey: rk, targetSec: TGT[rk], weeks: 12 });
        if (p.error) return;
        rN++;
        var is = Plan.check(p, p.inp);
        if (is.length) rotPlans.push(r + ' runs rot ' + ri + ' ' + rk + ': ' + codes(is));
      });
    });
  });
  ok(!rotPlans.length, rN + ' plans built on other rotations pass every check (spacing, load control, race-pace day…)', rotPlans.slice(0, 3).join(' | '));
  var pr0 = mk({ runs: 4 }), pr1 = mk({ runs: 4, rotation: 1 }), prWrap = mk({ runs: 4, rotation: pr0.rotation.count });
  ok(pr0.rotation.index === 0 && pr1.rotation.index === 1 && JSON.stringify(pr0.map) !== JSON.stringify(pr1.map) && prWrap.rotation.index === 0,
    '"Another rotation" changes the week; after the last one it comes back to the advised week', '4 runs, 7 days: ' + pr0.rotation.count + ' rotations');
  var one = Plan.rotations(Plan.TEMPLATES['4'].seq, [true, false, true, false, true, false, true], 4);
  ok(one.list.length >= 1, 'With few days, at least the advised week is offered', one.list.length + ' rotation(s) on Mon/Wed/Fri/Sun');

  // F13 / F15 feedback and load
  var pF = mk({ runs: 4 }), allF = Track.sessions(pF), fb = {};
  var s1 = allF[0], s2 = allF[1], s3 = allF[2];
  fb[Track.sid(s1)] = { done: true, rpe: '5' };
  fb[Track.sid(s2)] = { done: true, rpe: '4', dur: '30' };
  fb[Track.sid(s3)] = { done: true };
  ok(Track.actualLoad(fb, s1) === Math.round(s1.dur * 5) && Track.actualLoad(fb, s2) === 120 && Track.actualLoad(fb, s3) === null,
    'Actual load = real duration (planned by default) × RPE; none without RPE');
  var ser = Track.series(pF, fb), sumP = 0;
  ok(ser.every(function (x, i) { sumP += pF.weeks[i].load; return x.planned === pF.weeks[i].load && x.cumPlanned === sumP; }) &&
    ser[ser.length - 1].cumActual === Math.round(s1.dur * 5) + 120 && ser[0].done === 3,
    'Planned and actual loads add up week by week', 'total planned ' + sumP + ', actual ' + ser[ser.length - 1].cumActual);
  ok(Track.sid({ date: '2027-01-05', type: 'T', pm: true }) === '2027-01-05|T|pm', 'Feedback key = date + type (+ pm)');

  // F14 advice
  function rate(list) { var f = {}; list.forEach(function (x) { f[Track.sid(x[0])] = { done: true, rpe: String(x[1]) }; }); return f; }
  var firstT = allF.filter(function (s) { return s.type === 'T'; })[0];
  var idxT = allF.indexOf(firstT), easyBefore = allF.slice(0, idxT).filter(function (s) { return s.type === 'E' || s.type === 'L'; });
  ok(Track.advice(pF, {}) === null && Track.advice(pF, rate([[firstT, firstT.effort + 1]])) === null, 'No advice without feedback, or for RPE only 1 above planned');
  var aMuch = Track.advice(pF, rate([[firstT, firstT.effort + 2]]));
  var nextHard = allF.slice(idxT + 1).filter(function (s) { return Track.HARD[s.type]; })[0];
  ok(aMuch && aMuch.reason === 'much' && aMuch.session === nextHard && aMuch.tip === nextHard.type,
    'RPE 2+ above planned → one tip about the next hard session', aMuch ? aMuch.tip + ' on ' + aMuch.session.date : 'none');
  var twoE = allF.filter(function (s) { return s.type === 'E' || s.type === 'L'; }).slice(0, 2);
  var aTwice = Track.advice(pF, rate([[twoE[0], twoE[0].effort + 1], [twoE[1], twoE[1].effort + 1]]));
  ok(aTwice && aTwice.reason === 'twice', 'Two sessions in a row harder than planned → advice');
  var lastHard = allF.filter(function (s) { return Track.HARD[s.type]; }).pop();
  var aEnd = Track.advice(pF, rate([[lastHard, 10]]));
  ok(aEnd && (aEnd.tip === 'rest' || aEnd.tip === 'monday'), 'No hard session left → rest-day (or Monday easy run) tip', aEnd && aEnd.tip);
  void easyBefore;

  // F12 .ics
  var evs = allF.map(function (s) { return { uid: Track.sid(s).replace(/\|/g, '-') + '@train2run', date: s.date, title: 'Tempo 3 × 6′, test; ok', description: 'Échauffement : 10′ footing\nAllure : 4\'31 /km — une très longue description pour vérifier le pliage des lignes à 75 octets, avec des accents éèà' }; });
  var icsTxt = Track.ics(evs, 'Train2Run · test', new Date(Date.UTC(2026, 11, 5, 8, 0, 0)));
  var icsLines = icsTxt.split('\r\n');
  var tooLong = icsLines.filter(function (l) { return unescape(encodeURIComponent(l)).length > 75; });
  ok(icsTxt.indexOf('BEGIN:VCALENDAR\r\nVERSION:2.0') === 0 && /END:VCALENDAR\r\n$/.test(icsTxt) &&
    (icsTxt.match(/BEGIN:VEVENT/g) || []).length === allF.length && !tooLong.length && icsTxt.indexOf('\n') === icsTxt.indexOf('\r\n') + 1,
    '.ics: valid calendar, one all-day event per session (' + allF.length + '), lines ≤ 75 octets, CRLF', tooLong[0] || '');
  var unfolded = icsTxt.replace(/\r\n /g, '');
  ok(unfolded.indexOf('SUMMARY:Tempo 3 × 6′\\, test\\; ok') > 0 && unfolded.indexOf('DTSTART;VALUE=DATE:' + allF[0].date.replace(/-/g, '')) > 0 &&
    unfolded.indexOf('DTEND;VALUE=DATE:' + Plan.iso(Plan.addDays(Plan.toDate(allF[0].date), 1)).replace(/-/g, '')) > 0 && unfolded.indexOf('\\nAllure') > 0,
    '.ics: text escaped (, ; newline), dates as all-day DTSTART / next-day DTEND, folding is lossless');

  // F6 target effort by type and size
  var ef = Plan.effortFor;
  ok(ef({ type: 'E', dur: 35 }) === 2 && ef({ type: 'E', dur: 40 }) === 2 && ef({ type: 'E', dur: 50 }) === 3,
    'Easy run: effort 2 up to 40′, 3 when longer');
  ok(ef({ type: 'L', dur: 70 }) === 4 && ef({ type: 'L', dur: 75 }) === 4 && ef({ type: 'L', dur: 80 }) === 5,
    'Long run: effort 4 up to 75′, 5 when longer');
  ok(ef({ type: 'X', reps: 20 }) === 8 && ef({ type: 'X', reps: 15 }) === 7 && ef({ type: 'X', reps: 12 }) === 7,
    'X-session (hills): 8 for 20 reps, 7 for lighter sets');
  var effBad = [], effSeen = {};
  [['5k', 20 * 60], ['10k', 45 * 60], ['half', 100 * 60], ['marathon', 210 * 60]].forEach(function (r) {
    [[3, 'A'], [4, 'A'], [5, 'A'], [6, 'B']].forEach(function (c) {
      var p = mk({ raceKey: r[0], targetSec: r[1], runs: c[0], option: c[1], vdot: vdotOf('10k', '45:00') });
      p.weeks.forEach(function (w) {
        w.sessions.forEach(function (s) {
          var want = s.type === 'E' ? (s.dur <= 40 ? 2 : 3) : s.type === 'L' ? (s.dur > 75 ? 5 : 4) :
            s.type === 'T' ? 6 : s.type === 'X' ? (s.reps >= 20 ? 8 : 7) : s.type === 'RP' ? (r[0] === '5k' ? 8 : 7) : s.effort;
          effSeen[s.type + s.effort] = 1;
          if (s.effort !== want || s.load !== Math.round(s.dur * s.effort + (s.walk || 0) * 2)) effBad.push(r[0] + ' ' + s.date + ' ' + s.type + ' ' + s.dur + '′ → ' + s.effort);
        });
      });
    });
  });
  ok(!effBad.length, 'Every session of 16 plans has the right target effort and load = minutes × effort (+ walk × 2 in absorption weeks)',
    effBad[0] || Object.keys(effSeen).sort().join(' '));
  // X 7 (lighter hills) only comes from an applied advice or the load control: see the effortFor check above and F21
  ok(effSeen.E2 && effSeen.E3 && effSeen.L4 && effSeen.L5 && effSeen.T6 && effSeen.X8 && effSeen.RP7 && effSeen.RP8,
    'All effort levels appear across the plans (E 2/3, L 4/5, T 6, X 8)', Object.keys(effSeen).sort().join(' '));

  /* ---------- G. Version 3 ---------- */
  section('G. Version 3');
  var ALLD = [true, true, true, true, true, true, true];
  function sig(w) { return w.sessions.map(function (s) { return Track.sid(s) + ':' + s.dur + ':' + (s.reps || '') + ':' + Math.round((s.pace && (s.pace.mid || s.pace.fast)) || 0); }).join(','); }

  // F20 level-up check-ins
  var p16 = mk({ runs: 4 }), ci = Track.checkIns(p16);
  var genW = p16.weeks.filter(function (w) { return w.phase === 'general' && w.firstDay === w.start; });
  ok(ci.length === Math.floor(genW.length / 3) && ci.every(function (c, i) { return c.week === genW[3 * i + 2].index && Plan.weekday(Plan.toDate(c.due)) === 4; }),
    'Level-up check every 3 full general weeks, due on that week’s Friday', ci.map(function (c) { return 'W' + c.week + ' ' + c.due; }).join(', '));
  var lastC = ci[ci.length - 1], firstC = ci[0];
  ok(Track.levelUpFrom(p16, firstC.due, firstC) === Plan.weekAfter(firstC.due) && Track.levelUpFrom(p16, lastC.due, lastC) === null,
    'One more run starts the Monday after the check, never with fewer than 2 general weeks left', 'first → ' + Track.levelUpFrom(p16, firstC.due, firstC));
  ok(Track.checkResult({ pain: 'y', fatigue: 'y' }) === 'open' && Track.checkResult({ pain: 'y', fatigue: 'y', time: 'y' }) === 'up' &&
    Track.checkResult({ pain: 'y', fatigue: 'n', time: 'y' }) === 'hold', 'Three yes → suggest one more run; any no → keep the week');

  var luBad = [], luN = 0;
  [2, 3, 4, 5, 6].forEach(function (r) {
    ['10k', 'half', 'marathon'].forEach(function (rk) {
      var base = mk({ runs: r, option: 'A', raceKey: rk, targetSec: TGT[rk] });
      var c = Track.checkIns(base)[0];
      var from = c && Track.levelUpFrom(base, c.due, c);
      if (!from) return;
      var up = mk({ runs: r + 1, option: 'A', raceKey: rk, targetSec: TGT[rk],
        levelUps: [{ from: from, prev: { runs: r, option: 'A', avail: ALLD, rotation: 0 } }] });
      luN++;
      up.weeks.forEach(function (w, i) {
        if (w.start < from && sig(w) !== sig(base.weeks[i])) luBad.push(r + ' ' + rk + ': week ' + w.index + ' changed');
        var want = w.start < from ? r : r + 1, got = w.sessions.filter(function (s) { return Plan.isRun(s.type) && !s.pm; }).length;
        if (w.phase !== 'race' && w.firstDay === w.start && got !== want) luBad.push(r + ' ' + rk + ': week ' + w.index + ' has ' + got + ' runs');
      });
      var first = up.weeks.filter(function (w) { return w.start === from; })[0];
      if (!first || first.levelUp !== r + 1) luBad.push(r + ' ' + rk + ': first week not marked');
      var is = Plan.check(up, up.inp);
      if (is.length) luBad.push(r + '→' + (r + 1) + ' ' + rk + ': ' + codes(is));
    });
  });
  ok(luN >= 10 && !luBad.length, luN + ' plans with one more run from a check-in: weeks before unchanged, new run count after, every check passes (load control included)',
    luBad.slice(0, 3).join(' | '));

  // F23 re-test
  var rtDate = Plan.iso(Plan.addDays(Plan.toDate(p16.startDate), 30)), rtFrom = Plan.weekAfter(rtDate), vNew = vdotOf('10k', '43:30');
  var pR = mk({ runs: 4, retests: [{ date: rtDate, vdot: vNew }] }), pcNew = Calc.paces(vNew), pcOld = Calc.paces(vdotOf('10k', '45:00'));
  var rtBad = [];
  pR.weeks.forEach(function (w, i) {
    var want = w.start >= rtFrom ? pcNew.lt2 : pcOld.lt2;
    if (Math.abs(w.lt2 - want) > 1e-9) rtBad.push('week ' + w.index + ' LT2');
    if (w.start < rtFrom && sig(w) !== sig(p16.weeks[i])) rtBad.push('week ' + w.index + ' changed');
    if ((w.start === rtFrom) !== !!w.newPaces) rtBad.push('week ' + w.index + ' mark');
  });
  ok(Plan.weekday(Plan.toDate(rtFrom)) === 0 && rtFrom > rtDate && !rtBad.length && !Plan.check(pR, pR.inp).length,
    'Re-test: new paces from the Monday after, weeks before unchanged, tempo paces on the new curve', rtBad.slice(0, 3).join(' | ') || codes(Plan.check(pR, pR.inp)));
  var t10 = Calc.testResult('10k', '43:30', ''), tc = Calc.testResult('cooper', '3000'), th = Calc.testResult('10k', '43:30', '80');
  ok(t10 && Math.abs(t10.vdot - vNew) < 1e-9 && tc && Math.abs(tc.vdot - Calc.vdot(3000, 12)) < 1e-9 && th.vdot > t10.vdot && !Calc.testResult('10k', 'abc', ''),
    'Re-test result → VDOT (race with D+ rule, or Cooper); bad input rejected');
  var sBase = { raceKey: '10k', targetSec: 44 * 60, vdot: vNew, weeks: 16, runs: 4, level: 'intermediate', refKey: '10k' };
  var s0 = Calc.success(sBase), s8 = Calc.success(Object.assign({}, sBase, { weeksDone: 8 })), s16 = Calc.success(Object.assign({}, sBase, { weeksDone: 16 }));
  ok(Math.abs(s8.gain - (Calc.gainPct('intermediate', 16, 4) - Calc.gainPct('intermediate', 8, 4))) < 1e-9 && s8.gain < s0.gain && s16.gain === 0 &&
    s8.projected > s0.projected, 'After a re-test only the rest of the expected gain is added', 'gain ' + s0.gain.toFixed(2) + ' → ' + s8.gain.toFixed(2) + ' %');

  // F21 auto-adjust
  var pA = mk({ runs: 6, option: 'B', raceKey: '10k' });
  var aw = pA.weeks.filter(function (w) { return w.phase === 'specific' && !w.assim && !w.sessions.some(function (s) { return s.type === 'RP'; }); })[0];
  var xS = aw.sessions.filter(function (s) { return s.type === 'X'; })[0], tS = aw.sessions.filter(function (s) { return s.type === 'T'; })[0];
  var eS = aw.sessions.filter(function (s) { return s.type === 'E'; })[0];
  var rpW = pA.weeks.filter(function (w) { return w.sessions.some(function (s) { return s.type === 'RP'; }); })[0], rpS = rpW.sessions.filter(function (s) { return s.type === 'RP'; })[0];
  // n = what the advice shows for the session as the runner sees it (after load control)
  var adj = [{ sid: Track.sid(xS), tip: 'X', n: Math.round(xS.reps * 2 / 3) }, { sid: Track.sid(tS), tip: 'T' }, { sid: Track.sid(eS), tip: 'drop' },
    { sid: Track.sid(rpS), tip: 'RP', n: rpS.reps - 1 }];
  var pA2 = mk({ runs: 6, option: 'B', raceKey: '10k', adjust: adj });
  var aw2 = pA2.weeks[pA.weeks.indexOf(aw)], rpW2 = pA2.weeks[pA.weeks.indexOf(rpW)];
  var x2 = Track.find(pA2, Track.sid(xS)), t2 = Track.find(pA2, Track.sid(tS)), rp2 = Track.find(pA2, Track.sid(rpS));
  ok(x2 && x2.adjusted && x2.reps === Math.round(xS.reps * 2 / 3) && x2.dur < xS.dur && x2.effort === 7 &&
    t2 && t2.adjusted && t2.slowEnd && Math.abs(t2.pace.mid - t2.pace.slow) < 1e-9 && t2.pace.fast === tS.pace.fast &&
    !Track.find(pA2, Track.sid(eS)) && rp2 && rp2.reps === rpS.reps - 1 && rp2.adjusted,
    'Applied advice: X-session to two-thirds of the hills, tempo at the slow end, easy run removed, one race-pace rep fewer');
  var before = pA2.weeks.slice(0, pA.weeks.indexOf(aw));
  ok(before.every(function (w, i) { return sig(w) === sig(pA.weeks[i]); }) && aw2.load < aw.load && rpW2.load <= rpW.load &&
    !Plan.check(pA2, pA2.inp).length, '… earlier weeks unchanged, lighter week, and the plan still passes every check (load control included)',
    codes(Plan.check(pA2, pA2.inp)) || 'week ' + aw.index + ': ' + aw.load + ' → ' + aw2.load);
  var nxt = pA2.weeks[pA.weeks.indexOf(aw) + 1];
  ok(nxt.load <= aw2.load * (1 + Plan.LOAD.step) + 1e-9, 'The week after an adjusted week rises by 10 % at most', aw2.load + ' → ' + nxt.load);

  // F22 hilly races: longer climbs in the X-session, same time uphill
  ok(!Plan.isHilly(49, '10k') && Plan.isHilly(50, '10k') && Plan.isHilly(106, 'half') && !Plan.isHilly(100, 'half') && !Plan.isHilly('', 'marathon'),
    'A race is hilly from 5 m of D+ per km (10k: 50 m, half: 106 m)');
  var hBad = [], hN = 0;
  ['6B', '7B'].forEach(function (key) {
    ['10k', 'half', 'marathon'].forEach(function (rk) {
      var runs = +key[0], dist = Calc.DIST[rk] / 1000;
      var flat = mk({ runs: runs, option: 'B', raceKey: rk, targetSec: TGT[rk], dplus: Math.floor(dist * 4) });
      var hill = mk({ runs: runs, option: 'B', raceKey: rk, targetSec: TGT[rk], dplus: Math.ceil(dist * 8) });
      hN++;
      if (!hill.hilly || flat.hilly) hBad.push(key + ' ' + rk + ': hilly flag');
      flat.weeks.forEach(function (w, i) {
        var xf = w.sessions.filter(function (s) { return s.type === 'X'; })[0], xh = hill.weeks[i].sessions.filter(function (s) { return s.type === 'X'; })[0];
        if (!!xf !== !!xh) { hBad.push(key + ' ' + rk + ' W' + w.index + ': X missing'); return; }
        if (!xf) return;
        if (xf.repSec !== 60 || xh.repSec !== 120 || xh.rec !== 120) hBad.push(key + ' ' + rk + ' W' + w.index + ': ' + xf.reps + '×' + xf.repSec + ' / ' + xh.reps + '×' + xh.repSec);
        // Same time uphill, unless the load control lightened one of them (its steps differ: 20→15 vs 10→8 × 2′)
        if (!xf.adapted && !xh.adapted && Math.abs(xh.reps * xh.repSec - xf.reps * xf.repSec) > 120) hBad.push(key + ' ' + rk + ' W' + w.index + ': uphill time ' + xf.reps * xf.repSec / 60 + '′ vs ' + xh.reps * xh.repSec / 60 + '′');
        if (xh.reps * xh.repSec >= 1200 && xh.effort !== 8) hBad.push('effort');
      });
      var is = Plan.check(hill, hill.inp);
      if (is.length) hBad.push(key + ' ' + rk + ': ' + codes(is));
    });
  });
  var hx = mk({ runs: 6, option: 'B', dplus: 80 }).weeks.filter(function (w) { return w.phase === 'specific'; }).map(function (w) {
    var x = w.sessions.filter(function (s) { return s.type === 'X'; })[0]; return x ? x.reps + '×' + x.repSec / 60 + '′' : '-';
  });
  ok(hN === 6 && !hBad.length, 'Hilly race (6–7 runs, option B): X-session in 2′ climbs (10 × 2′, lighter 8 / 6 × 2′ under load control) with the same time uphill as the 1′ hills; every check passes',
    hBad.slice(0, 3).join(' | ') || '10k D+ 80 m: ' + hx.join(' '));
  var a6 = mk({ runs: 6, option: 'A', dplus: 120 }), f6 = mk({ runs: 6, option: 'A' });
  ok(a6.weeks.every(function (w, i) { return sig(w) === sig(f6.weeks[i]); }), 'Plans without an X-session (option A, 2–5 runs) do not change with D+');

  /* ---------- H. Version 4: next run (shared outfit rules) ---------- */
  section('H. Version 4');
  function wear(feels, cold, type) { var r = Outfit.build(feels, cold, type), all = []; Outfit.GROUP_ORDER.forEach(function (g) { all = all.concat(r.groups[g]); }); return { r: r, all: all.join(',') }; }
  var o12 = wear(12, false, 'easy'), oM2 = wear(-2, false, 'easy'), o5c = wear(5, true, 'easy'), o5ci = wear(5, true, 'intense'), o5r = wear(5, false, 'race');
  ok(o12.all === 'shortSleeve,shorts,lightSocks', 'Outfit (Dress2Run rules): feels like 12 °C, easy → short-sleeve T-shirt, shorts, light socks', o12.all);
  ok(oM2.all === 'beanie,neckWarmer,longSleeve,extraLayers,windbreaker,gloves,tights,warmSocks', 'Feels like −2 °C → beanie, neck warmer, layers, windbreaker, gloves, tights, warm socks', oM2.all);
  ok(o5c.r.adjusted === 2 && o5c.all === 'longSleeve,windbreaker,tights,warmSocks' && o5ci.r.adjusted === 6 && o5ci.all === 'longSleeve,tights,lightSocks',
    'Feels like 5 °C + feels the cold → 2 °C (windbreaker, warm socks); + intense → 6 °C (long sleeves, tights)', o5c.all + ' | ' + o5ci.all);
  var tr5 = Outfit.tips(o5r.r.groups, { apparent: 5, rain: 0, wind: 5 }, 'race');
  ok(o5r.r.adjusted === 12 && o5r.r.groups.top.join() === 'shortSleeve,armSleeves' && tr5.join() === 'raceDrink,raceFood,raceLayer',
    'Race at 5 °C → adjusted 12 °C, short sleeves + arm sleeves, race tips (drink, food, old top)', o5r.all + ' | ' + tr5.join());
  var sM2 = Outfit.sections(oM2.r.groups), s5r = Outfit.sections(o5r.r.groups), s12 = Outfit.sections(o12.r.groups);
  ok(Outfit.SECTION_ORDER.join() === 'top,bottom,extras' && sM2.top.join() === 'longSleeve,extraLayers,windbreaker' && sM2.bottom.join() === 'tights,warmSocks' &&
    sM2.extras.join() === 'beanie,neckWarmer,gloves' && s5r.top.join() === 'shortSleeve' && s5r.extras.join() === 'armSleeves' && s12.extras.length === 0 &&
    Outfit.TEXT.fr.sections.extras === 'Accessoires' && Outfit.TEXT.en.sections.bottom === 'Bottom',
    'Outfit shown in 3 sections, as in Dress2Run: top / bottom with socks / accessories (head, hands, arm sleeves)', JSON.stringify(sM2) + ' | ' + JSON.stringify(s5r));
  var ft = Outfit.FROM_TRAIN;
  ok(ft.E === 'easy' && ft.SPR === 'easy' && ft.L === 'long' && ft.T === 'intense' && ft.X === 'intense' && ft.RP === 'intense' && ft.RACE === 'race',
    'Train2Run session → Dress2Run session: easy run → Easy, Long Run → Long run, tempo / X-session / race pace → Intense, race → Race');
  var fake = { hourly: { time: ['2026-12-14T08:00', '2026-12-14T09:00'], temperature_2m: [4, 6], apparent_temperature: [1, 3],
    relative_humidity_2m: [80, 75], precipitation_probability: [10, 20], wind_speed_10m: [8, 12], weather_code: [3, 2], is_day: [1, 1] } };
  var s9 = Outfit.atSlot(fake, '2026-12-14', '09:00'), s840 = Outfit.atSlot(fake, '2026-12-14', '08:40'), s820 = Outfit.atSlot(fake, '2026-12-14', '08:20');
  ok(s9 && s9.apparent === 3 && s9.rain === 20 && s840.apparent === 3 && s820.apparent === 1 && Outfit.atSlot(fake, '2026-12-15', '09:00') === null,
    'Weather at the slot: hourly forecast at the session time (rounded to the nearest hour); none outside the forecast');
  ok(Outfit.availableFrom('2026-12-20') === '2026-12-14', 'A session on 20 Dec gets its forecast from 14 Dec (7-day forecast)', Outfit.availableFrom('2026-12-20'));
  var mv = { date: '2026-12-19', home: '2026-12-20', type: 'L' };
  ok(Track.sid(mv) === '2026-12-20|L', 'A moved session keeps its id (its feedback and adjustments follow it)', Track.sid(mv));

  /* ---------- I. Long runs (PRD › Long runs) ---------- */
  section('I. Long runs');
  function seqOf(n, rk, level, recent) {
    var lp = Plan.longPlan(n, rk, level || 'intermediate', recent || 0), out = [];
    for (var k = n - 1; k >= 0; k--) out.push(lp.byK[k].dur);
    return { lp: lp, d: out };
  }
  ok(Plan.MIN_WEEKS['5k'] === 6 && Plan.MIN_WEEKS['10k'] === 6 && Plan.MIN_WEEKS.half === 10 && Plan.MIN_WEEKS.marathon === 12,
    'Shortest preparation: 5k 6, 10k 6, half 10, marathon 12 weeks');
  var LR_REF = [
    ['10k', 8, '', 0, '60 65 75 60 90 70 60 0'],
    ['5k', 16, '', 0, '60 65 70 60 75 75 75 60 75 75 75 60 75 60 60 0'],
    ['half', 16, '', 0, '60 65 70 60 75 80 85 60 90 95 100 70 120 90 70 0'],
    ['marathon', 16, '', 0, '60 65 60 75 90 105 75 125 150 180 125 210 160 120 90 0'],
    ['marathon', 24, '', 0, '60 65 60 70 75 80 60 85 90 95 65 100 110 120 85 130 155 185 130 210 160 120 90 0'],
    ['half', 16, 'beginner', 0, '45 50 55 45 60 65 70 50 75 90 105 75 120 90 70 0'],
    ['marathon', 16, '', 120, '120 130 90 140 150 165 115 180 195 210 145 210 160 120 90 0']
  ];
  LR_REF.forEach(function (r) {
    var got = seqOf(r[1], r[0], r[2], r[3]).d.join(' ');
    ok(got === r[4], r[0] + ', ' + r[1] + ' weeks' + (r[2] ? ', ' + r[2] : '') + (r[3] ? ', recent long run ' + r[3] + '′' : '') + ': long runs as in the PRD table', got);
  });
  var m12 = seqOf(12, 'marathon').lp;
  ok(m12.peak === 130 && m12.peak < m12.cap, 'Marathon in 12 weeks from 60′: peak 130′ (below 210′, the plan says so)', String(m12.peak));
  // Rises, peaks, absorption walks and taper on every distance, 6–24 weeks, 3 levels / recent long runs
  var lrBad = [], lrN = 0;
  ['5k', '10k', 'half', 'marathon'].forEach(function (rk) {
    [6, 8, 10, 12, 16, 20, 24].forEach(function (n) {
      [['intermediate', 0], ['beginner', 0], ['intermediate', 90], ['intermediate', 150]].forEach(function (lv) {
        var lp = Plan.longPlan(n, rk, lv[0], lv[1]), L = Plan.LONG, pk = lp.peakK, tag = rk + ' ' + n + 'w ' + lv.join('/');
        lrN++;
        var d = []; for (var k = n - 1; k >= 0; k--) d.push(lp.byK[k]);
        d.forEach(function (x, j) {
          var k = n - 1 - j, prev = d.slice(Math.max(0, j - 4), j).map(function (y) { return y.dur; }).filter(Boolean);
          var m30 = prev.length ? Math.max.apply(null, prev) : 0;
          if (k === 0 && x.dur) lrBad.push(tag + ': long run in race week');
          if (x.dur > lp.cap) lrBad.push(tag + ': over the cap');
          if (!m30 || x.dur <= m30 || k < pk) return;
          var rise = x.dur - m30;
          var normal = Math.max(5, Math.floor(m30 * L.step / 5 + 1e-9) * 5), fast = Math.max(L.accMin, Math.floor(m30 * L.accStep / 5 + 1e-9) * 5);
          if (!x.fast && rise > normal) lrBad.push(tag + ' W' + (j + 1) + ': +' + rise + '′ on ' + m30 + '′ (> 10 %)');
          if (x.fast && (rise > fast || m30 < L.accFrom)) lrBad.push(tag + ' W' + (j + 1) + ': fast +' + rise + '′ on ' + m30 + '′');
        });
        d.forEach(function (x, j) {
          var k = n - 1 - j;
          if (x.assim) {
            if (k <= pk || j < 2) lrBad.push(tag + ': absorption week at k=' + k);
            var want = Math.min(L.walkMax, Math.max(L.walkMin, Math.round((d[j - 1].dur - x.dur) / 5) * 5));
            if (x.walk !== want) lrBad.push(tag + ' W' + (j + 1) + ': walk ' + x.walk + ' ≠ ' + want);
          } else if (x.walk) lrBad.push(tag + ': walk outside an absorption week');
          if (k > 0 && k < pk && j > 0 && x.dur !== Math.max(Math.min(lv[0] === 'beginner' ? 45 : 60, lp.start), Math.round(d[j - 1].dur * L.taper / 5) * 5)) lrBad.push(tag + ': taper W' + (j + 1));
        });
        // The faster rise only when the peak can't be reached otherwise
        if (lp.nAcc && Plan.longPlan(n, rk, lv[0], lv[1]).peak === lp.cap) {
          var slow = (function () { var g = Plan.LONG.accStep; Plan.LONG.accStep = 0; Plan.LONG.accMin = 0; var r2 = Plan.longPlan(n, rk, lv[0], lv[1]); Plan.LONG.accStep = g; Plan.LONG.accMin = 10; return r2; })();
          if (slow.peak >= lp.cap) lrBad.push(tag + ': faster rise not needed');
        }
      });
    });
  });
  ok(!lrBad.length, lrN + ' long-run plans: rises ≤ 10 % (faster ≤ max(10′, 20 %) only from 50′), peak ≤ cap, absorption walk 10–45′, taper 75 %, no long run in race week',
    lrBad.slice(0, 3).join(' | '));
  var lpH = Plan.longPlan(16, 'half', 'intermediate', 0), lpM = Plan.longPlan(16, 'marathon', 'intermediate', 0);
  ok(lpH.byK[3].dur === 120 && lpM.byK[4].dur === 210, 'Peak long run at J-21 (half 120′) and J-28 (marathon 210′)', lpH.byK[3].dur + ' / ' + lpM.byK[4].dur);
  // Built plans: same long runs, absorption weeks out of the load steps, walk in the time and load
  var bH = mk({ runs: 4, raceKey: 'half', weeks: 16, targetSec: 6000 });
  var bL = bH.weeks.map(function (w) { var l = w.sessions.filter(function (s) { return s.type === 'L'; })[0]; return l ? l.dur : 0; }).join(' ');
  ok(bL === seqOf(16, 'half').d.join(' '), 'Half, 4 runs, 16 weeks: the built plan keeps every long run', bL);
  var aw2 = bH.weeks.filter(function (w) { return w.assim; }), al = aw2.map(function (w) { return w.sessions.filter(function (s) { return s.type === 'L'; })[0]; });
  ok(aw2.length === 3 && al.every(function (s) { return s.assim && s.walk >= 10 && s.load === Math.round(s.dur * s.effort + s.walk * 2); }) &&
    aw2.every(function (w) { return w.total === w.sessions.reduce(function (a, s) { return a + s.dur + (s.walk || 0); }, 0); }),
    '… 3 absorption weeks: long run + walk, the walk counts in the week time and load (effort 2)', al.map(function (s) { return s.dur + '+' + s.walk; }).join(', '));
  ok(!Plan.check(bH, bH.inp).length && bH.long && bH.long.peak === 120 && bH.long.nAcc === 1,
    '… passes every check, peak 120′, faster rise noted', codes(Plan.check(bH, bH.inp)) + ' ' + JSON.stringify(bH.long));
  var bM = mk({ runs: 5, raceKey: 'marathon', weeks: 16, targetSec: 210 * 60 });
  var mPeak = weekK(bM, 4).sessions.filter(function (s) { return s.type === 'L'; })[0];
  ok(mPeak && mPeak.dur === 210 && !Plan.check(bM, bM.inp).length, 'Marathon, 5 runs, 16 weeks: 210′ at J-28 and every check passes', (mPeak && mPeak.dur) + ' ' + codes(Plan.check(bM, bM.inp)));
  var tightW = mk({ runs: 4, raceKey: 'marathon', weeks: 16, targetSec: 210 * 60 });
  var wk11 = tightW.weeks.filter(function (w) { return w.assim; }).pop();
  var tW = mk({ runs: 4, raceKey: 'marathon', weeks: 16, targetSec: 210 * 60, maxWeekly: wk11.total - 20 });
  var l11 = tW.weeks[wk11.index - 1].sessions.filter(function (s) { return s.type === 'L'; })[0];
  ok(l11.walk === wk11.sessions.filter(function (s) { return s.type === 'L'; })[0].walk - 20 && l11.dur === wk11.sessions.filter(function (s) { return s.type === 'L'; })[0].dur,
    'Max weekly time: the absorption walk is shortened first (never below 10′), the run stays', l11.dur + '+' + l11.walk);

  // Target weekly distance: easy and long runs at the middle of the easy range, reps at their pace, the rest easy
  var pK = mk({ runs: 5, raceKey: '10k', weeks: 12 }), kmBad = [];
  pK.weeks.forEach(function (w) {
    var sum = 0;
    w.sessions.forEach(function (s) {
      var km = Plan.sessionKm(s, pK.paces, '10k'), easy = (pK.paces.easyFast + pK.paces.easySlow) / 2;
      if ((s.type === 'E' || s.type === 'L') && Math.abs(km - s.dur * 60 / easy) > 0.01) kmBad.push('W' + w.index + ' ' + s.type);
      if (s.type === 'T' && Math.abs(km - (s.reps * s.repSec / s.pace.mid + (s.dur * 60 - s.reps * s.repSec) / easy)) > 0.01) kmBad.push('W' + w.index + ' T');
      if (s.type === 'PPG' && km) kmBad.push('PPG');
      if (s.type === 'RACE' && km !== 10) kmBad.push('race');
      sum += km;
    });
    if (Math.abs(w.km - Math.round(sum * 10) / 10) > 0.05) kmBad.push('W' + w.index + ' total ' + w.km + ' vs ' + sum.toFixed(1));
  });
  ok(!kmBad.length && pK.weeks.every(function (w) { return w.km > 0; }), 'Target weekly distance: easy/long runs at mid easy pace, reps at their pace, warm-up and recoveries easy, race = its distance, PPG 0',
    kmBad.slice(0, 3).join(' | ') || pK.weeks.map(function (w) { return w.km; }).join(' · ') + ' km');

  /* ---------- i18n ---------- */
  section('Languages');
  var missing = Object.keys(I18N.en).filter(function (k) { return !(k in I18N.fr); })
    .concat(Object.keys(I18N.fr).filter(function (k) { return !(k in I18N.en); }));
  ok(!missing.length, 'Every text exists in English and French', missing.join(', '));

  /* ---------- render ---------- */
  var out = document.getElementById('out'), html = '', cur = null, fails = 0;
  results.forEach(function (r) {
    if (!r.pass) fails++;
    if (r.group !== cur) { html += '<h3 class="sec group">' + r.group + '</h3>'; cur = r.group; }
    html += '<div class="test ' + (r.pass ? 'pass' : 'fail') + '"><span class="ico">' + (r.pass ? '✓' : '✗') + '</span><div>' +
      r.name.replace(/</g, '&lt;') + (r.info ? '<small>' + String(r.info).replace(/</g, '&lt;') + '</small>' : '') + '</div></div>';
  });
  out.innerHTML = html;
  document.getElementById('summary').innerHTML = '<div class="box ' + (fails ? 'alert' : 'ok') + '"><b>' +
    (results.length - fails) + ' / ' + results.length + ' checks passed</b>' + (fails ? ' — ' + fails + ' failing' : ' — all green') + '</div>';
  window.TEST_RESULTS = { total: results.length, fails: fails, failing: results.filter(function (r) { return !r.pass; }) };
})();
