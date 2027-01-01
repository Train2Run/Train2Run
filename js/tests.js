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
      level: o.level || 'intermediate', tier: o.tier, longRun: o.longRun || null, // F33: tier 1–5 (else the level: 1 / 3 / 5)
      weeklyMin: o.weeklyMin === undefined ? null : o.weeklyMin,
      eIndex: o.eIndex === undefined ? null : o.eIndex, eSource: o.eSource || (o.eIndex === undefined ? '' : 'test'), etests: o.etests || []
    };
    var plan = Plan.build(inp);
    plan.inp = inp;
    return plan;
  }
  function weekK(plan, k) { return plan.weeks[plan.weeks.length - 1 - k]; }
  /** Longest weekly time out of race week (the max weekly time doesn't apply to race week). */
  function maxTotal(plan) { return Math.max.apply(null, plan.weeks.filter(function (w) { return w.phase !== 'race'; }).map(function (w) { return w.total; })); }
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
  // Half (option A / B); 5k and 10k have their own templates (F31, below)
  ['2', '3', '4', '5', '6A', '6B', '7A', '7B'].forEach(function (key) {
    var runs = +key[0], option = key[1] || 'A';
    var plan = mk({ runs: runs, option: option, raceKey: 'half', targetSec: 6000 });
    var tpl = Plan.TEMPLATES[key];
    var wk = weekK(plan, 5), good = true, msg = []; // half, 16 weeks: a specific week with the X-session (W-4 / W-3: race pace)
    var start = Plan.toDate(wk.start);
    for (var o = 0; o < 7; o++) {
      var d = Plan.addDays(start, o), s = on(wk, d), want = tpl.seq[Plan.weekday(d)];
      // Tempo formats follow the weekly rotation (section B3); other formats follow the template
      var gotT = s ? s.type + (s.fmt && s.type !== 'T' ? ' ' + s.fmt : '') : '-';
      var wantT = want ? want[0] + (want[1] && want[0] !== 'T' ? ' ' + want[1] : '') : '-';
      if (gotT !== wantT) { good = false; msg.push(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][Plan.weekday(d)] + ': ' + gotT + ' ≠ ' + wantT); }
    }
    ok(good, key + ' runs (half): full-volume week matches the template day by day', msg.join('; '));
    var issues = Plan.check(plan, plan.inp);
    ok(!issues.length, key + ' runs (half): whole plan passes the plan checks', codes(issues));
  });
  // F31: 5k and 10k, general phase: 2 runs = tempo + easy run, 6–7 runs = three tempos whatever the option
  var shortTplBad = [];
  [['2T', 2], ['3', 3], ['4', 4], ['5', 5], ['6A', 6], ['7A', 7]].forEach(function (c) {
    ['5k', '10k'].forEach(function (rk) {
      ['A', 'B'].forEach(function (op) {
        var plan = mk({ runs: c[1], option: op, raceKey: rk, targetSec: rk === '5k' ? 1260 : 2700 }), wk = weekK(plan, 8);
        if (Plan.templateKey(c[1], op, rk) !== c[0]) shortTplBad.push(rk + ' ' + c[1] + op + ': template ' + Plan.templateKey(c[1], op, rk));
        var start = Plan.toDate(wk.start);
        for (var o = 0; o < 7; o++) {
          var d = Plan.addDays(start, o), s = on(wk, d), want = Plan.TEMPLATES[c[0]].seq[Plan.weekday(d)];
          if ((s ? s.type : '-') !== (want ? want[0] : '-')) shortTplBad.push(rk + ' ' + c[1] + op + ' day ' + o + ': ' + (s ? s.type : '-'));
        }
        if (Plan.check(plan, plan.inp).length) shortTplBad.push(rk + ' ' + c[1] + op + ': ' + codes(Plan.check(plan, plan.inp)));
      });
    });
  });
  ok(!shortTplBad.length, '5k / 10k general weeks: 2 runs tempo + easy run, 3–5 runs as before, 6–7 runs three tempos (option B ignored); every check passes',
    shortTplBad.slice(0, 4).join(' | '));
  var p6b = mk({ runs: 6, option: 'B', raceKey: 'half', targetSec: 6000 }), w6b = weekK(p6b, 5);
  ok(on(w6b, Plan.addDays(Plan.toDate(w6b.start), 5)).type === 'X' && on(w6b, Plan.addDays(Plan.toDate(w6b.start), 6)).type === 'L' &&
    !on(weekK(p6b, 2), Plan.toDate(weekK(p6b, 2).start)), '6 B: X on Saturday, then long run and Monday rest');
  var p7 = mk({ runs: 7, option: 'B' });
  ok(on(weekK(p7, 3), Plan.toDate(weekK(p7, 3).start)).type === 'E', '7 runs: Monday becomes an easy run');
  // X-sessions in the specific phase only; general and taper weeks keep three tempo sessions (option B = option A there)
  var xBad = [], xSpec = 0, xTgt = { '5k': 21 * 60, '10k': 45 * 60, half: 100 * 60, marathon: 210 * 60 };
  ['6', '7'].forEach(function (r) {
    ['half', 'marathon'].forEach(function (rk) { // 5k / 10k: no option B (F31)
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
  ok(!xBad.length && xSpec > 0, 'Option B (half, marathon): X-sessions in the specific phase only; general weeks are the same as option A (three tempo sessions)', xBad.slice(0, 4).join(' | '));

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
  // 5k / 10k without an endurance index (F31): the X-sessions of W-2 and W-1 from the table, intermediate
  var p10 = rpCheck('10k', [[3, 3000, 120], [6, 1000, 90]]);
  ok(Plan.weekday(Plan.toDate(weekK(p10, 2).sessions.filter(function (s) { return s.type === 'RP'; })[0].date)) === 5, '10k: race-pace session on Saturday (D-15, D-8)');
  var rw = weekK(p10, 0);
  var d4 = on(rw, Plan.addDays(D, -4)), d2 = on(rw, Plan.addDays(D, -2)), d1 = on(rw, Plan.addDays(D, -1)), d0 = on(rw, D);
  ok(d4 && d4.fmt === '2x8' && d2 && d2.fmt === '2x5' && d1 && d1.type === 'SPR' && d0 && d0.type === 'RACE',
    'Race week: 2 × 8′ at D-4, 2 × 5′ at D-2, sprints at D-1, race at D');
  ok(runsOf(rw).every(function (s) { return ['E', 'SPR', 'RACE'].indexOf(s.type) >= 0 || s === d4 || s === d2; }), 'Race week: nothing else harder than easy');
  ok(rw.total - d0.dur < weekK(p10, 3).total * 0.6, 'Race week: clearly less volume than a normal week',
    (rw.total - d0.dur) + ' vs ' + weekK(p10, 3).total + ' min');
  rpCheck('5k', [[5, 1000, 180], [3, 1000, 180]]);
  var ph = rpCheck('half', [[3, 3000, 120], [2, 3000, 120]]);
  rpCheck('marathon', [[3, 5000, 90], [2, 5000, 90]]);
  var L2 = weekK(ph, 2).sessions.filter(function (s) { return s.type === 'L'; })[0];
  var L1 = weekK(ph, 1).sessions.filter(function (s) { return s.type === 'L'; })[0];
  ok(L1 && L2 && L1.dur === Math.max(60, Math.round(L2.dur * 0.75 / 5) * 5), 'Half: W-1 long run = 75 % of W-2 (taper), rounded to 5′', L1.dur + ' vs ' + L2.dur);
  var tw1 = weekK(ph, 1).sessions.filter(function (s) { return s.type === 'T' && !s.pm && !s.adapted; });
  ok(weekK(ph, 1).phase === 'taper' && tw1.length && tw1.every(function (s) {
    var want = Math.max(1, Math.round(Plan.TPEAK[3].half * 0.75 * 60 / s.repSec));
    return s.reps === (s.cat === 'vs' ? Math.min(want, Plan.VS_MAX[3]) : want);
  }), 'Half: W-1 is a taper week, tempo = 75 % of the peak minutes (40′ → 30′)', tw1.map(function (s) { return s.cat + ' ' + s.reps; }).join(', '));
  var p4 = rpCheck('10k', [[3, 3000, 120], [6, 1000, 90]], 4);
  ok(Plan.weekday(Plan.toDate(weekK(p4, 2).sessions.filter(function (s) { return s.type === 'RP'; })[0].date)) === 4,
    '10k at 4 runs: race pace replaces the last threshold before the long run (Friday)');
  [p10, ph, p4].forEach(function (pl) {
    ok(!Plan.check(pl, pl.inp).some(function (i) { return i.code === 'racePaceTooEarly'; }), pl.raceKey + ' ' + pl.runs + ' runs: no race-pace work before W-2');
  });
  // Half and marathon, option B: the X-sessions of W-4 and W-3 at race pace; option A and 5 runs keep their tempos there
  var rpX = { half: [[4, 1500, 120], [3, 2500, 120]], marathon: [[3, 3000, 90], [3, 4000, 90]] }, rpXBad = [];
  var rpXT = { half: 100 * 60, marathon: 210 * 60 };
  ['half', 'marathon'].forEach(function (rk) {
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
  ok(!rpXBad.length, 'Option B (half, marathon): W-4 / W-3 at race pace on the X-session day — half 4 × 1.5 / 3 × 2.5 km (rec 2′), marathon 3 × 3 / 3 × 4 km (rec 1′30); not in option A or 5 runs; every check passes',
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
  // Very long reps run at the pace of the tier's long reps (tiers 1–5: 12′, 10′, 8′, 9′, 10′)
  var vlBad = [], vlN = 0;
  [[1, 720], [2, 600], [3, 480], [4, 540], [5, 600]].forEach(function (lv) {
    ['half', 'marathon'].forEach(function (rk) {
      var pl = mk({ raceKey: rk, weeks: 16, tier: lv[0], targetSec: rk === 'half' ? 6000 : 14400 });
      pl.weeks.forEach(function (w) { w.sessions.forEach(function (s) {
        if (s.cat !== 'vl') return;
        vlN++;
        var l = Calc.tempoPace(w.lt2, lv[1]);
        if (s.paceSec !== lv[1] || Math.abs(s.pace.mid - l.mid) > 0.5 || Math.abs(s.pace.slow - l.slow) > 0.5) vlBad.push(lv[0] + ' ' + rk + ' W' + w.index);
      }); });
    });
  });
  ok(!vlBad.length && vlN > 10, 'Very long reps (15′ half, 20′ marathon) at the pace of the long reps of the tier', vlBad.join(', '));
  // Minutes per session never fall below the shortest session of the last normal week (absorption, taper, lightened
  // sessions and capped very short reps aside), and the last specific week is well above the first week
  var progBad = [];
  [['10k', 4, 3], ['half', 5, 1], ['marathon', 6, 5], ['5k', 3, 3], ['marathon', 5, 3], ['half', 6, 5], ['10k', 5, 2], ['half', 5, 4], ['marathon', 4, 2], ['5k', 5, 4]].forEach(function (c) {
    var pl = mk({ raceKey: c[0], runs: c[1], option: 'A', tier: c[2], weeks: c[0] === 'marathon' ? 18 : 16, targetSec: { '5k': 1260, '10k': 2700, half: 6000, marathon: 14400 }[c[0]] });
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
  ok(!progBad.length, 'Tempo minutes per session: never more than 1′ under last week (its shortest session, at most its target), and climb to the peak (10k, half, marathon, 5k; 5 tiers)', progBad.join('; '));
  // Peaks by tier and race: marathon tier 3 42′ (e.g. 7 × 6′); tiers 2 and 4 halfway, rounded down
  var tpk = [1, 2, 3, 4, 5].map(function (t) { return ['5k', '10k', 'half', 'marathon'].map(function (rk) { return Plan.TPEAK[t][rk]; }).join('/'); });
  ok(tpk.join(' ') === '22/25/28/30 26/30/34/36 30/35/40/42 35/40/45/48 40/45/50/55' && [1, 2, 3, 4, 5].map(function (t) { return Plan.TSTART[t] + '/' + Plan.VS_MAX[t]; }).join(' ') === '13/28 15/32 17/36 22/40 27/44',
    'Tempo peaks: 5k / 10k / half / marathon — tier 1 22 / 25 / 28 / 30′, 2 26 / 30 / 34 / 36′, 3 30 / 35 / 40 / 42′, 4 35 / 40 / 45 / 48′, 5 40 / 45 / 50 / 55′; start 13 / 15 / 17 / 22 / 27′; 45″/15″ max 28 / 32 / 36 / 40 / 44',
    tpk.join(' '));
  ok(Plan.tierOf('beginner') === 1 && Plan.tierOf('intermediate') === 3 && Plan.tierOf('advanced') === 5 && Plan.tierOf(4) === 4 && Plan.tierOf(undefined) === 3 &&
    JSON.stringify(mk({ level: 'advanced' }).weeks) === JSON.stringify(mk({ tier: 5 }).weeks) && JSON.stringify(mk({ level: 'beginner', raceKey: 'half', targetSec: 6000 }).weeks) === JSON.stringify(mk({ tier: 1, raceKey: 'half', targetSec: 6000 }).weeks),
    'Plans made before F33: Beginner = tier 1, Intermediate = tier 3, Advanced = tier 5 (same plan)');
  var lvBad = [];
  [[1, 12, 15], [2, 15, 20], [3, 15, 20], [4, 18, 27], [5, 25, 30]].forEach(function (lv) {
    var pl = mk({ runs: 4, tier: lv[0] });
    pl.weeks.slice(0, 2).forEach(function (w) {
      w.sessions.forEach(function (s) { if (s.type === 'T' && !s.adapted && (s.thresholdMin < lv[1] || s.thresholdMin > lv[2])) lvBad.push(lv[0] + ' W' + w.index + ' ' + s.cat + ' ' + s.thresholdMin); });
    });
  });
  ok(!lvBad.length, 'First weeks at threshold per session: tier 1 12–15′, 2 15–20′, 3 15–20′, 4 18–27′, 5 25–30′', lvBad.join(', '));
  // 10k in 16 weeks: target minutes from the first week (k = 15, 17′) to the last specific week (k = 1, 35′);
  // each session within one rep of it, one rep fewer in an absorption week
  var pAs = mk({ runs: 4 }), asBad = [], nAs = 0;
  pAs.weeks.forEach(function (w) {
    w.sessions.forEach(function (s) {
      if (s.type !== 'T' || !s.cat || s.adapted || w.phase === 'race') return;
      if (s.cat === 'vs' && s.reps >= Plan.VS_MAX[3] - (w.assim ? 1 : 0)) return; // capped very short reps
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
  // F31 known limit: 5k / 10k at 2–3 runs under a max time far below the plan. The quality sessions are at
  // their floor (tempo at its fewest reps, X-session at 2 race-pace reps), so a week may stay over the max
  // time or rise over 10 %; the app then warns ("nothing left to lighten" / over your max time).
  function atFloor(w) {
    return w && w.sessions.some(function (s) {
      return (s.type === 'RP' && s.reps === 2 && !s.tail) || (s.type === 'T' && s.cat && s.reps <= (s.minReps || 1));
    });
  }
  function xFloorOnly(p, is) {
    var warned = function (code) { return p.warnings.filter(function (w) { return w.code === code; }); };
    var weekOf = function (n) { return p.weeks.filter(function (x) { return x.index === n; })[0]; };
    var spikes = warned('loadSpike'), over = warned('overMax');
    return p.inp.runs <= 3 && Plan.isShort(p.inp.raceKey) && p.inp.maxWeekly < 1000 && is.length &&
      is.every(function (i) {
        if (i.code === 'overMax') return over.some(function (w) { return w.week === i.week; }) && atFloor(weekOf(i.week));
        return (i.code === 'loadSpike' || i.code === 'acwr') && spikes.length;
      }) &&
      spikes.every(function (sp) { return atFloor(weekOf(sp.week)); });
  }
  var sweepN = 0, sweepBad = [], otherBad = [], adaptedPlans = 0, worstStep = 0, floorN = 0;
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
                o.maxWeekly = maxTotal(probe) - 40;
              }
              var p = mk(o);
              if (p.error) return;
              sweepN++;
              var label = r + op + ' ' + rk + ' ' + wk + 'w ppg' + pp + (tight ? ' max' + o.maxWeekly : '');
              var is = Plan.check(p, p.inp);
              var load = is.filter(function (i) { return LOADCODES.indexOf(i.code) >= 0; });
              var other = is.filter(function (i) { return LOADCODES.indexOf(i.code) < 0; });
              // Load limits: only for plans the app builds (not below the shortest preparation, e.g. a half in 6 weeks)
              var floored = load.length && xFloorOnly(p, is);
              if (load.length && wk >= Plan.MIN_WEEKS[rk]) { if (floored) floorN++; else sweepBad.push(label + ': ' + codes(load)); }
              if (other.length && !floored) otherBad.push(label + ': ' + codes(other));
              if (p.weeks.some(function (w) { return w.sessions.some(function (s) { return s.adapted; }); })) adaptedPlans++;
              if (!floored && wk >= Plan.MIN_WEEKS[rk]) worstStep = Math.max(worstStep, p.loadStats.maxStep);
            });
          });
        });
      });
    });
  });
  ok(!sweepBad.length, sweepN + ' plans (all run counts, distances, 3–24 weeks, PPG, tight max time) keep the load under control (those the app builds: not below the shortest preparation)',
    sweepBad.length ? sweepBad.slice(0, 3).join(' | ') : 'biggest weekly rise +' + Math.round(worstStep * 100) + ' %, ' + adaptedPlans + ' plans with lightened sessions' +
    (floorN ? '; ' + floorN + ' with the known 5k / 10k limit (2–3 runs, very tight max time: sessions at their fewest reps, the app warns — see F31)' : ''));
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
  var sOpt = { raceKey: '10k', dplus: 0, vdot: vd, weeks: 12, runs: 4, level: 'intermediate', refKey: '10k', races: 1, ag: 60 };
  function prob(target, o) { return Calc.success(Object.assign({}, sOpt, o || {}, { targetSec: target })); }
  var base = prob(2700);
  ok(Math.abs(prob(base.projected).probability - 0.5) < 1e-6 && prob(base.projected).pct === 50, 'Target = median (the potential) → 50%', prob(base.projected).pct + '%');
  ok(prob(base.projected * 1.06).pct >= 95, '10k: target 6% slower → 95% or more', prob(base.projected * 1.06).pct + '%');
  ok(prob(base.projected * 0.90).pct <= 5, 'Target 10% faster → 5% or less', prob(base.projected * 0.90).pct + '%');
  var g2 = Calc.gainPct('intermediate', 2, 4), g100 = Calc.gainPct('intermediate', 100, 4);
  ok(g2 > 0 && g2 < 1.5 && g100 <= 6 + 1e-9 && g100 > 5.9, 'Gain: small but real after 2 weeks, never above the cap (intermediate 6%)', g2.toFixed(2) + '% / ' + g100.toFixed(2) + '%');
  ok(Math.abs(Calc.gainPct('intermediate', 8, 4) - 6 * (1 - Math.exp(-1))) < 1e-9 && Math.abs(Calc.gainPct('beginner', 12, 4) - 8.39) < 0.01,
    'Gain curve: intermediate 8 weeks ≈ 3.8%, beginner 12 weeks ≈ 8.4% (report calibration)',
    Calc.gainPct('intermediate', 8, 4).toFixed(2) + '% / ' + Calc.gainPct('beginner', 12, 4).toFixed(2) + '%');
  // F34: race-day noise by distance and experience of the distance, not by the load tier
  var dsd = Calc.daySd;
  ok(dsd('5k', 0, 3) === 1.5 && dsd('5k', 1, 1) === 2.5 && dsd('5k', 2, 0) === 3.5 && dsd('10k', 0, 3) === 1.5 && dsd('10k', 1, 1) === 2 &&
    dsd('10k', 2, 0) === 2.5 && dsd('half', 0, 3) === 2.4 && dsd('half', 1, 1) === 3 && dsd('half', 2, 0) === 3.9 &&
    dsd('marathon', 0, 3) === 3 && dsd('marathon', 1, 1) === 4 && dsd('marathon', 2, 1) === 6 && dsd('marathon', 2, 0) === 6.4,
    'Race-day noise (F34): 5k 1.5 / 2.5 / 3.5 %, 10k 1.5 / 2 / 2.5 %, half 2.4 / 3 / 3.9 %, marathon 3 / 4 / 6 % (experienced / between / novice), first marathon 6.4 %');
  var dx = Calc.distExp;
  ok(dx(0, 70) === 2 && dx(3, 45) === 2 && dx(3, 65) === 0 && dx(3, 64) === 1 && dx(1, 70) === 1 && dx(3, null) === 1 && dx(undefined, 60) === 2,
    'Experience of the distance: novice with no race on it or under 50 % age-graded, experienced with 3 or more and 65 % or more');
  ok(['beginner', 'intermediate', 'advanced'].every(function (l) { return prob(2700, { level: l }).parts.day === 2; }) &&
    prob(2700, { races: 3, ag: 70 }).parts.day === 1.5 && prob(2700, { races: 0 }).parts.day === 2.5,
    'The load tier no longer widens or narrows the race-day noise; the experience of the distance does');
  var p5 = prob(2700, { refKey: '5k' }).parts, pG = prob(2700, { weeks: 1, runs: 2 }).parts, pG16 = prob(2700, { weeks: 16 });
  ok(prob(2700).parts.proj === 0 && Math.abs(p5.proj - 1.5 * Math.log(2)) < 1e-9 && pG.gain === 0.85 &&
    Math.abs(pG16.parts.gain - 50 * (1 - pG16.raw / pG16.today)) < 1e-9,
    'Spread: + 1.5 % × |ln(race ÷ reference)| from another distance, + half of the time the gain saves (at least 0.85 %), in quadrature',
    '5k → 10k ' + p5.proj.toFixed(2) + ' %, gain 16 weeks ' + pG16.parts.gain.toFixed(2) + ' %');
  function mar(o) { return Calc.success(Object.assign({ raceKey: 'marathon', targetSec: 4 * 3600, dplus: 0, vdot: vd, weeks: 16, runs: 4,
    level: 'intermediate', refKey: '10k', races: 1, ag: 60, planKm: 50, longKm: 33 }, o || {})); }
  function bk(o) { var r = mar(o); return Math.round(r.bias * 100) + '/' + r.k; }
  var bks = [bk({ planKm: 40 }), bk({ planKm: 50 }), bk({ planKm: 75 }), bk({ planKm: 75, longKm: 25 }), bk({ races: 0 }), bk({ races: 0, planKm: 40 }),
    bk({ races: 0, planKm: 75 }), bk({ refKey: 'marathon' }), bk({ planKm: null })].join(' ');
  ok(bks === '6/1.5 4/1.3 2/1.3 4/1.3 6/1.5 8/1.5 4/1.5 0/1.3 6/1.5',
    'Marathon bias / slow side by planned km (W-10…W-3): < 45 km +6 % ×1.5, 45–70 km +4 % ×1.3, ≥ 70 km with a 30 km long run +2 % ×1.3; first marathon +2 points (8 % at most) ×1.5; from a marathon 0 ×1.3', bks);
  var mm = mar(), mR = mar({ refKey: 'marathon' });
  ok(Math.abs(mm.projected / mm.raw - Math.exp(0.04)) < 1e-9 && Math.abs(mar({ targetSec: mm.projected }).probability - 0.5) < 1e-6 && mR.parts.proj === 0,
    'Marathon: the median (the potential shown) is the projection × e^b and has exactly 50 %; from a marathon no distance jump',
    Calc.fmtTime(mm.raw) + ' → ' + Calc.fmtTime(mm.projected));
  var p10 = prob(2700), up = mm.range[1] - mm.projected, down = mm.projected - mm.range[0];
  ok(Math.abs(mar({ targetSec: mm.safe }).probability - 0.8) < 1e-4 && Math.abs(mar({ targetSec: mm.range[0] }).probability - 0.1) < 1e-4 &&
    Math.abs(mar({ targetSec: mm.range[1] }).probability - 0.9) < 1e-4 &&
    Math.log(mm.range[1] / mm.projected) > 1.1 * Math.log(mm.projected / mm.range[0]) &&
    Math.abs(Math.log(p10.range[1] / p10.projected) - Math.log(p10.projected / p10.range[0])) < 1e-9,
    'Safe target = 80 % chance, range = 10–90 %; the marathon range leans slow, the 10k one is symmetric',
    'marathon −' + Math.round(down / 60) + ' / +' + Math.round(up / 60) + ' min');
  var mono2 = true, pPrev = -1, jump = 0;
  for (var tq = 0.85; tq <= 1.2; tq += 0.0005) {
    var pq = mar({ targetSec: mm.raw * tq }).probability;
    if (pq < pPrev) mono2 = false;
    if (pPrev >= 0) jump = Math.max(jump, pq - pPrev);
    pPrev = pq;
  }
  ok(mono2 && jump < 0.01, 'The chance only grows as the target gets slower, without a jump where the two sides meet', 'largest step ' + (jump * 100).toFixed(2) + ' %');
  ok(Math.round(Calc.success({ raceKey: 'half', targetSec: 6600, vdot: vd, weeks: 12, runs: 4, level: 'intermediate', refKey: '5k', races: 1, ag: 60, planKm: 25 }).bias * 100) === 1 &&
    Calc.success({ raceKey: 'half', targetSec: 6600, vdot: vd, weeks: 12, runs: 4, level: 'intermediate', refKey: '5k', races: 1, ag: 60, planKm: 35 }).bias === 0 &&
    Calc.success({ raceKey: 'half', targetSec: 6600, vdot: vd, weeks: 12, runs: 4, level: 'intermediate', refKey: '10k', races: 1, ag: 60, planKm: 25 }).bias === 0 &&
    prob(2700).bias === 0 && prob(2700).k === 1,
    'Half: +1 % only from a 5k with under 30 km a week planned; 5k and 10k: no bias, symmetric');
  var sp = Calc.shownPct;
  ok([[0.001, 5], [0.074, 5], [0.076, 10], [0.5, 50], [0.62, 60], [0.63, 65], [0.97, 95], [1, 95]].every(function (x) { return sp(x[0]) === x[1]; }),
    'Chance shown rounded to 5 %, from "5 % or less" to "95 % or more"');
  // The report's examples (step 2 only: the gain still follows the tier's old row)
  var v50 = vdotOf('10k', '50:00'), v45 = vdotOf('10k', '45:00');
  function ex(o) { return Calc.success(Object.assign({ raceKey: 'marathon', dplus: 0, vdot: v50, weeks: 18, runs: 4, level: 'intermediate', refKey: '10k', ag: Calc.ageGrade(v50, 35, 'M'), planKm: 50, longKm: 33 }, o)).pct; }
  var exs = [ex({ races: 0, targetSec: 14400 }), ex({ races: 0, targetSec: 13500 }), ex({ races: 1, targetSec: 14400 }), ex({ races: 1, targetSec: 13500 }),
    Calc.success({ raceKey: '10k', targetSec: 2520, vdot: v45, weeks: 16, runs: 4, level: 'advanced', refKey: '10k', races: 3, ag: Calc.ageGrade(v45, 40, 'M') }).pct].join(' ');
  ok(exs === '60 35 80 40 5', 'Examples: first marathon (10k 50:00, 18 weeks, 4 runs, ~50 km a week) under 4:00 60 %, 3:45 35 %; with 1–2 marathons done 80 %, 40 %; 10k 45:00 → 42:00 at tier 4: 5 % or less', exs);
  // F35: room to progress — cap from the age-graded % × years of running, τ by years, runs factor relative to the habit
  var gr = Calc.gainRoom, near = function (a, b) { return Math.abs(a - b) < 1e-9; };
  function capOf(o) { var r = gr(Object.assign({ years: 1, runs: 4 }, o)); return r ? Math.round(r.cap * 100) / 100 + '/' + r.tau : 'null'; }
  var caps = [capOf({ ag: 50 }), capOf({ ag: 60, years: 3 }), capOf({ ag: 75 }), capOf({ ag: 30 }), capOf({ ag: 100 }), capOf({ ag: 50, years: 2 }),
    capOf({ ag: 50, years: 4 }), capOf({ ag: 50, years: 5 }), capOf({ ag: 50, years: 5, structured: 'no' }), capOf({ ag: 50, years: 1, structured: 'no' }),
    capOf({ vdot: 33 }), capOf({ vdot: 60 }), capOf({ vdot: 20 }), capOf({ ag: 50, years: '' })].join(' ');
  ok(caps === '10.5/10 6.21/8 2.5/10 13/10 1.5/10 10.5/10 7.35/7 6.3/6 8.92/6 10.5/10 12/10 2.5/10 13/10 null',
    'Gain cap (F35): 10.5 − 0.32 × (age-graded % − 50), 1.5–13 %; × 1 / 1 / 0.85 / 0.7 / 0.6 by years (τ 10 / 10 / 8 / 7 / 6 weeks), at least × 0.85 without a structured plan before; without a sex 12 − 0.36 × (VDOT − 33), 2.5–13 %; no years → none', caps);
  function fOf(o) { return Math.round(gr(Object.assign({ ag: 60, years: 3 }, o)).f * 1000) / 1000; }
  var fs = [fOf({ runs: 4 }), fOf({ runs: 2 }), fOf({ runs: 7 }), fOf({ runs: 4, runsNow: '3' }), fOf({ runs: 4, runsNow: '5' }), fOf({ runs: 7, runsNow: '2' }),
    fOf({ runs: 2, runsNow: '7' }), fOf({ runs: 4, runsNow: '3', ag: 72 }), fOf({ runs: 4, runsNow: '4' })].join(' ');
  ok(fs === '1 0.806 1.095 1.085 0.953 1.25 0.6 1 1',
    'Runs factor: T(plan) ÷ √T(runs now) within 0.6–1.25 (no answer: as many as the plan), 1.0 at most from 70 % age-graded', fs);
  var rB = gr({ ag: 60, years: 3, runs: 4 });
  ok(near(Calc.gainPct(rB, 16, 4), rB.cap * (1 - Math.exp(-2)) * rB.f) &&
    ['beginner', 'intermediate', 'advanced'].every(function (l) { return prob(2520, { room: rB, level: l, weeks: 16 }).pct === prob(2520, { room: rB, weeks: 16 }).pct; }),
    'Gain = cap × (1 − e^(−weeks / τ)) × runs factor; the load tier no longer changes it');
  var mono3 = true;
  [40, 45, 50, 55, 60, 65, 70, 75, 80].reduce(function (prev, a) { var c = gr({ ag: a, years: 3, runs: 4 }).cap; if (c > prev) mono3 = false; return c; }, 99);
  [1, 2, 3, 4, 5].reduce(function (prev, y) { var c = gr({ ag: 55, years: y, runs: 4 }).cap; if (c > prev) mono3 = false; return c; }, 99);
  [4, 8, 12, 16, 24].reduce(function (prev, w) { var g = Calc.gainPct(rB, w, 4); if (g < prev) mono3 = false; return g; }, 0);
  ok(mono3, 'A faster age-graded time or more years never raise the cap; a longer plan never lowers the gain');
  var v45m = vdotOf('10k', '45:00'), ag45m = Calc.ageGrade(v45m, 32, 'M');
  function ten(o) { return Calc.success({ raceKey: '10k', targetSec: 2520, dplus: 0, vdot: v45m, weeks: 16, runs: 4, refKey: '10k', races: 1, ag: ag45m,
    room: gr(Object.assign({ ag: ag45m, vdot: v45m, runs: 4 }, o)) }).pct; }
  var v50m = vdotOf('10k', '50:00'), ag50m = Calc.ageGrade(v50m, 35, 'M'), room50 = gr({ ag: ag50m, years: 3, runs: 4, runsNow: '4' });
  function mar3(o) { return Calc.success(Object.assign({ raceKey: 'marathon', targetSec: 14400, dplus: 0, vdot: v50m, weeks: 18, runs: 4, refKey: '10k', ag: ag50m,
    races: 0, planKm: 41, longKm: 30, room: room50 }, o)).pct; }
  var ex3 = [ten({ years: 1, runsNow: '3' }), ten({ years: 3, runsNow: '4' }), ten({ years: 5, runsNow: '5' }), ten({ years: 5, runsNow: '4', structured: 'no' }),
    mar3({}), mar3({ targetSec: 13500 }), mar3({ races: 1, planKm: 55 })].join(' ');
  ok(ex3 === '30 20 10 25 60 30 85',
    'Report examples: 10k 45:00 → 42:00 (man, 32, 16 weeks, 4 runs): under a year, 3 runs now 30 %; 1–2 years 20 %; 6 years + on 5 runs 10 %; 6 years + never structured 25 %; first marathon from a 10k in 50:00 (1–2 years, 18 weeks, 41 km a week) under 4:00 60 %, 3:45 30 %; with 1–2 marathons and 55 km a week 85 %', ex3);
  ok([[40, 'beginner'], [54.9, 'beginner'], [55, 'intermediate'], [69.9, 'intermediate'], [70, 'advanced'], [85, 'advanced']]
    .every(function (x) { return Calc.hrLevel(x[0]) === x[1]; }), 'Estimated LT1 / LT2 HR row from the age-graded %: under 55 % 77 / 84 %, 55–69 % 80 / 87 %, 70 % and more 82 / 89 %');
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

  /* ---------- Which result: paces from the best VDOT, chance from the closest race ---------- */
  section('Reference result');
  var two = { t10k: '45:00', thalf: '1:42:00' };
  var b10 = Calc.bestResult(two, '10k'), bM = Calc.bestResult(two, 'marathon'), b5 = Calc.bestResult(two, '5k');
  ok(b10.used.key === '10k' && bM.used.key === '10k' && b5.used.key === '10k' && Calc.paces(b10.used.vdot).lt2 === Calc.paces(bM.used.vdot).lt2,
    "Same races, any goal: the paces come from the best VDOT (10k 45:00 → 45.3 rather than half 1:42:00 → 44.1): LT2 4'37 for a 10k or a marathon plan",
    Calc.fmtPace(Calc.paces(bM.used.vdot).lt2) + ' (half alone: ' + Calc.fmtPace(Calc.paces(Calc.results({ thalf: '1:42:00' })[0].vdot).lt2) + ')');
  ok(b10.near.key === '10k' && bM.near.key === 'half' && b5.near.key === '10k',
    'The chance starts from the race closest to the goal: half for a marathon, 10k for a 10k or a 5k');
  var hillyBest = Calc.bestResult({ t10k: '45:00', d10k: '200', t5k: '21:30' }, '5k');
  ok(hillyBest.used.key === '10k' && hillyBest.near.key === '5k', 'A hilly race counts at its flat-equivalent VDOT when picking the best');
  var withTest = Calc.bestResult({ t10k: '50:00', cooper: '3200' }, '5k'), testOnly = Calc.bestResult({ cooper: '3200', halfCooper: '1500' }, 'half');
  ok(withTest.used.key === '10k' && withTest.near.key === '10k' && withTest.all.length === 2 &&
    testOnly.used.vdot === Math.max(testOnly.all[0].vdot, testOnly.all[1].vdot) && testOnly.near.key === 'cooper',
    'Cooper and half-Cooper count only without a race (still listed for comparison); with tests only, the best of them and the closest',
    'Cooper 3200 m → VDOT ' + withTest.all.filter(function (r) { return r.key === 'cooper'; })[0].vdot.toFixed(1) + ' vs 10k 50:00 → ' + withTest.used.vdot.toFixed(1));
  var DT = '2026-12-16', oldFast = Calc.bestResult({ t10k: '42:00', m10k: '2025-06', thalf: '1:42:00', mhalf: '2026-11' }, '10k', DT),
    sixM = Calc.bestResult({ t10k: '42:00', m10k: '2026-06', thalf: '1:42:00', mhalf: '2026-11' }, '10k', DT),
    noMonth = Calc.bestResult({ t10k: '42:00', m10k: 'old', thalf: '1:42:00' }, '10k', DT),
    allOld = Calc.bestResult({ t10k: '42:00', m10k: 'old', thalf: '1:42:00', mhalf: '2025-01' }, '10k', DT);
  ok(oldFast.used.key === 'half' && oldFast.skipped.length === 1 && oldFast.skipped[0].key === '10k' && oldFast.near.key === '10k' &&
    sixM.used.key === '10k' && !sixM.skipped.length && noMonth.used.key === 'half' && allOld.used.key === '10k' && !allOld.skipped.length,
    'A race over 6 months old doesn’t set the paces when a more recent one is entered (month not said = recent; exactly 6 months still counts); with only old races, the best of them');

  // Chance from several races: the runner's own slope mixed with the typical one, the months of the races
  var TD = '2026-12-16', ma = Calc.monthsAgo, rs = Calc.refSd;
  ok(ma('2026-12', TD) === 0 && ma('2026-10', TD) === 2 && ma('2025-12', TD) === 12 && ma('old', TD) === 24 && ma('', TD) === null &&
    rs(null) === 0 && rs(2) === 0 && rs(4) === 1 && rs(8) === 3 && rs(24) === 3,
    'Race months: months to today; uncertainty 0 up to 2 months, then +0.5 % a month, 3 % at most ("older" = 24 months, not said = recent)');
  function cr(p, k) { return Calc.chanceRef(Calc.results(p), k, TD); }
  var c1 = cr({ thalf: '1:42:00' }, 'marathon'), c1o = cr({ thalf: '1:42:00', mhalf: '2026-06' }, 'marathon');
  ok(c1.n === 1 && Math.abs(c1.sec - Calc.predictSec(42195, Calc.results({ thalf: '1:42:00' })[0].vdot)) < 1e-6 &&
    Math.abs(c1.parts.proj - 1.5 * Math.log(2)) < 1e-6 && c1.parts.ref === 0 && c1o.parts.ref === 2 && !c1o.old && cr({ thalf: '1:42:00', mhalf: '2026-05' }, 'marathon').old,
    'One race: as before (VDOT prediction, jump 1.5 % × |ln|), + its age (6 months → +2 %); over 6 months → the "old races" alert');
  var cA = cr({ t10k: '45:00', thalf: '1:42:00' }, 'marathon'), cT = cr({ t10k: '45:00', thalf: '1:39:44' }, 'marathon'),
    cI = cr({ t5k: '21:30', thalf: '1:42:00' }, '10k'), c3 = cr({ t5k: '21:30', t10k: '45:00', thalf: '1:42:00' }, 'marathon'),
    cC = cr({ t10k: '45:00', thalf: '1:50:00' }, 'marathon'), cO = cr({ t10k: '45:00', thalf: '1:42:00', mhalf: '2025-10' }, 'marathon');
  var F = Calc.fmtTime;
  ok(cA.n === 2 && Math.abs(cA.lambda - 0.41) < 0.01 && Math.abs(cI.lambda - 0.69) < 0.01 && c3.lambda > cA.lambda && cO.lambda < cA.lambda,
    'Own-slope share τ² ÷ (τ² + its variance), τ = 0.04: 10k + half 41 %, 5k + half 69 %, more with 3 races, less with an old race',
    [cA, cI, c3, cO].map(function (c) { return Math.round(c.lambda * 100) + ' %'; }).join(' / '));
  ok(F(cA.sec) === '3:32:33' && F(cT.sec) === '3:28:00' && F(cI.sec) === '45:28' && F(c3.sec) === '3:32:24',
    'Line through the races with the mixed slope: 10k 45:00 + half 1:42:00 → marathon 3:32:33 (half alone 3:31:48); consistent races 3:28:00; 5k 21:30 + half 1:42:00 → 10k 45:28 (5k alone 44:35)',
    [cA, cT, cI, c3].map(function (c) { return F(c.sec); }).join(' / '));
  ok(cI.interp && !cA.interp && Math.abs(cI.parts.proj - 0.5 * 1.5 * Math.log(2)) < 1e-6 && Math.abs(cA.parts.proj - 0.8 * 1.5 * Math.log(2)) < 1e-6 &&
    Math.abs(cA.parts.mix - 50 * Math.abs(Math.log(1 + cA.gap))) < 1e-9 && !cA.alert && cC.alert && cO.parts.ref > 0,
    'Spread: jump × 0.5 between the races, × 0.8 beyond; + half the gap to the typical slope; alert over 6 % (10k 45:00 + half 1:50:00: ' + (cC.gap * 100).toFixed(1) + ' %); + the races’ age');
  var sBase = Calc.success({ raceKey: 'marathon', targetSec: 13500, vdot: cA.vdot, weeks: 16, runs: 4, level: 'intermediate', refDist: cA.refDist, races: 1, ag: 60, planKm: 50, longKm: 30 }),
    sMix = Calc.success({ raceKey: 'marathon', targetSec: 13500, vdot: cA.vdot, weeks: 16, runs: 4, level: 'intermediate', refDist: cA.refDist, races: 1, ag: 60, planKm: 50, longKm: 30,
      projSd: cA.parts.proj, refSd: 2, mixSd: cA.parts.mix });
  ok(Math.abs(sMix.sd * 100 - Math.sqrt(Math.pow(sMix.parts.day, 2) + Math.pow(cA.parts.proj, 2) + Math.pow(sMix.parts.gain, 2) + 4 + Math.pow(cA.parts.mix, 2))) < 1e-9 &&
    sBase.parts.ref === 0 && sBase.parts.mix === 0 && Math.abs(Calc.predictSec(42195, cA.vdot) - cA.sec) < 1,
    'The chance adds the jump, age and disagreement terms in quadrature; the combined time goes in as its VDOT');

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
  ok(!dBad.length && pmGen.every(function (n) { return n === 1; }) && Plan.DOUBLES_MAX === 1,
    'Double threshold (6B, 2 days asked): 1 day a week at most (F33); evening tempo on tempo days only, never in race week or on X/race-pace days, paces on the tempo curve',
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
  ok(!dSweep.length, dN + ' plans with 1–3 double days asked (1 kept; 3–7 runs, all distances) pass every check', dSweep.slice(0, 3).join(' | '));
  ok(!mk({ runs: 6, doubles: 0 }).weeks.some(function (w) { return w.sessions.some(function (s) { return s.pm; }); }), 'No double days unless asked');

  // F19 other week rotations
  var ALL7 = [true, true, true, true, true, true, true];
  var rotBad = [], rotInfo = [];
  ['2', '2T', '3', '4', '5', '6A', '6B', '7A', '7B'].forEach(function (key) {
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
  // F32: planned load per minute × real minutes × 1.25^(RPE − expected effort)
  function actWant(s, r, d) { return Math.round(s.load / Plan.totalMin(s) * (d || Plan.totalMin(s)) * Math.pow(1.25, r - Plan.effortRef(s))); }
  var sT = allF.filter(function (s) { return s.type === 'T'; })[0], fbT = {}; fbT[Track.sid(sT)] = { done: true, rpe: String(sT.effort) };
  ok(Track.actualLoad(fb, s1) === actWant(s1, 5) && Track.actualLoad(fb, s2) === actWant(s2, 4, 30) && Track.actualLoad(fb, s3) === null &&
    Track.actualLoad(fbT, sT) === sT.load,
    'Actual load (F32) = planned load per minute × real minutes (planned by default) × 1.25 per RPE point above the expected effort; done as planned at the target effort = planned load; none without RPE',
    s1.type + ' ' + s1.dur + '′ planned ' + s1.load + ', RPE 5 → ' + Track.actualLoad(fb, s1) + ' · ' + s2.type + ' 30′ RPE 4 → ' + Track.actualLoad(fb, s2));
  var ser = Track.series(pF, fb), sumP = 0;
  ok(ser.every(function (x, i) { sumP += pF.weeks[i].load; return x.planned === pF.weeks[i].load && x.cumPlanned === sumP; }) &&
    ser[ser.length - 1].cumActual === actWant(s1, 5) + actWant(s2, 4, 30) && ser[0].done === 3,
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

  // F50: how was it?
  var runsF = allF.filter(function (s) { return Plan.isRun(s.type); }), r1 = runsF[0], r2 = runsF[1], r3 = runsF[2];
  function yes() { return true; }
  function no() { return false; }
  function oneFb(s, v) { var f = {}; f[Track.sid(s)] = v; return f; }
  ok(Track.toAsk(pF, {}, r1.date, no) === null && Track.toAsk(pF, {}, r1.date, yes) === r1,
    'F50: a session is asked about only once it is over, never while it is still to come', r1.date);
  ok(Track.toAsk(pF, {}, r3.date, yes) === r3 && Track.toAsk(pF, oneFb(r3, { done: true, rpe: '5' }), r3.date, yes) === null,
    'F50: only the latest session is asked about; once it is answered, no older one comes back');
  ok(Track.toAsk(pF, oneFb(r2, { skipped: true }), r2.date, yes) === null && !Track.isDone(oneFb(r2, { skipped: true }), r2) &&
    Track.actualLoad(oneFb(r2, { skipped: true }), r2) === null, 'F50: "Not done" is an answer: no question again, not done, no load');
  var lastRun = runsF[runsF.length - 1];
  ok(Track.toAsk(pF, {}, Plan.iso(Plan.addDays(Plan.toDate(lastRun.date), 8)), yes) === null, 'F50: no question more than 7 days after the session');
  var skipNext = rate([[firstT, firstT.effort + 2]]); skipNext[Track.sid(nextHard)] = { skipped: true };
  var aSkip = Track.advice(pF, skipNext);
  ok(aSkip && aSkip.session !== nextHard, 'F50: the advice never targets a session marked as not done');
  ok([[6, 4, 'easier'], [6, 5, 'ok'], [6, 6, 'ok'], [6, 7, 'harder'], [6, 8, 'much']].every(function (x) { return Track.reaction({ type: 'T', effort: x[0] }, x[1]) === x[2]; }) &&
    Track.reaction({ type: 'RACE', effort: 10 }, 10) === 'race', 'F50: one reaction per answer, praising the planned effort, not the hardest');

  // F51: the week's recap
  function runsIn(w) { return w.sessions.filter(function (s) { return Plan.isRun(s.type); }); }
  function asPlanned(list, add) { return rate(list.map(function (s) { return [s, Math.min(10, s.effort + (add || 0))]; })); }
  var wkR = pF.weeks[1], ruR = runsIn(wkR), lastR = ruR[ruR.length - 1], monR = Plan.iso(Plan.addDays(Plan.toDate(wkR.end), 1));
  var rOk = Track.recap(pF, asPlanned(ruR), lastR.date);
  ok(rOk && rOk.week === wkR && rOk.next === pF.weeks[2] && rOk.say === 'ok' && rOk.done === ruR.length && Math.abs(rOk.actual / rOk.planned - 1) < 0.03 && rOk.planned === wkR.load,
    'F51: the recap comes as soon as the last run of the week is rated; done as planned = planned load (ratings are whole numbers: within 3 %)', rOk && rOk.say + ' ' + rOk.actual + '/' + rOk.planned);
  ok(Track.recap(pF, asPlanned(ruR.slice(0, -1)), lastR.date) === null && !Track.weekOver(wkR, asPlanned(ruR.slice(0, -1)), lastR.date),
    'F51: no recap while the last run of the week has no answer');
  var rMon = Track.recap(pF, asPlanned(ruR.slice(0, -1)), monR);
  ok(rMon && rMon.week === wkR && rMon.say === 'open', 'F51: on the Monday after, the recap comes anyway and says a run has no answer', rMon && rMon.say);
  ok(Track.recap(pF, asPlanned(ruR.concat([runsIn(pF.weeks[2])[0]])), monR) === null, 'F51: the recap goes once a run of the next week has an answer');
  var fbLess = asPlanned(ruR.slice(1)); fbLess[Track.sid(ruR[0])] = { skipped: true };
  var rLess = Track.recap(pF, fbLess, lastR.date), rOver = Track.recap(pF, asPlanned(ruR, 2), lastR.date), rUnder = Track.recap(pF, asPlanned(ruR, -2), lastR.date);
  ok(rLess && rLess.say === 'less' && rLess.skipped === 1 && rOver && rOver.say === 'over' && rUnder && rUnder.say === 'under',
    'F51: one run not done, a week heavier or lighter than planned: one sentence each', [rLess, rOver, rUnder].map(function (x) { return x && x.say; }).join(' / '));
  var fbTick = asPlanned(ruR.slice(1)); fbTick[Track.sid(ruR[0])] = { done: true };
  var rTick = Track.recap(pF, fbTick, lastR.date), rNone = Track.recap(pF, {}, monR);
  ok(rTick && rTick.say === 'full' && !rTick.known && rNone && rNone.say === 'none', 'F51: a run done but not rated: no load total; nothing answered: nothing to say');
  ok(Track.recap(pF, asPlanned(runsIn(pF.weeks[pF.weeks.length - 1])), pF.raceDate) === null, 'F51: no recap for the race week');
  ok(Track.checkIns(pF).every(function (x) { return pF.weeks.some(function (w) { return w.end === x.id && w.index === x.week; }); }), 'F51: each check-in belongs to a week of the plan (it shows in its recap)');

  // F52: after the race
  ok(Track.raceResult(2678, 2700, 2820).say === 'hit' && Track.raceResult(2700, 2700, 2820).say === 'hit' && Track.raceResult(2732, 2700, 2820).say === 'near' &&
    Track.raceResult(2732, 2700, 2820).gap === 32 && Track.raceResult(2732, 2700, 2820).gain === 88 && Track.raceResult(2860, 2700, 2820).say === 'done' &&
    Track.raceResult(2732, 2700, null).say === 'done' && Track.raceResult(13265, 13200, 12973).say === 'near' && Track.raceResult(13800, 13200, 12973).say === 'done',
    'F52: race time against the target and the start of the plan: reached, near (faster than at the start, or just over an easy target), finished');
  ok(Track.REST_WEEKS['5k'] === 1 && Track.REST_WEEKS['10k'] === 1 && Track.REST_WEEKS.half === 2 && Track.REST_WEEKS.marathon === 3, 'F52: easy weeks before the next plan: 1 (5k, 10k), 2 (half), 3 (marathon)');
  var norm = pF.weeks.filter(function (w) { return w.phase === 'general' || w.phase === 'specific'; }).slice(-4), normRuns = [], normKm = 0;
  norm.forEach(function (w) { runsIn(w).forEach(function (s) { normRuns.push(s); normKm += s.km; }); });
  var vAll = Track.recentVolume(pF, asPlanned(normRuns)), fbHalf = asPlanned(normRuns); delete fbHalf[Track.sid(normRuns[0])];
  ok(vAll && vAll.km === Math.round(normKm / 4) && vAll.longMin === Math.round(Math.max.apply(null, normRuns.map(Plan.runMin))) && Track.recentVolume(pF, fbHalf).km === vAll.km,
    'F52: km a week and longest run from the last 4 weeks before the taper; a run without an answer does not lower them', vAll && vAll.km + ' km, ' + vAll.longMin + ' min');
  var fbOut = {}; normRuns.forEach(function (s, i) { fbOut[Track.sid(s)] = i % 2 ? { skipped: true } : { done: true, rpe: '5' }; });
  ok(Track.recentVolume(pF, {}) === null && Track.recentVolume(pF, fbOut).km < vAll.km, 'F52: runs not done lower the km a week; too few answers: nothing filled in');
  function prof(t10, m10) { return { t10k: t10, d10k: '', m10k: m10 }; }
  var pa = prof('47:00', '2026-11'), pb = prof('47:00', '2026-11'), pc2 = prof('47:00', '2026-06'), pd = prof('', '');
  ok(Calc.addRace(pa, '10k', '45:32', '', '2027-03-28') && pa.t10k === '45:32' && pa.m10k === '2027-03' && !Calc.addRace(pb, '10k', '47:40', '', '2027-03-28') && pb.t10k === '47:00' &&
    Calc.addRace(pc2, '10k', '47:40', '', '2027-03-28') && pc2.t10k === '47:40' && Calc.addRace(pd, '10k', '47:40', '', '2027-03-28') && pd.t10k === '47:40',
    'F52: the race time goes into the profile, unless a faster one of less than 6 months is there');
  var raceF = allF.filter(function (s) { return s.type === 'RACE'; })[0], fbRace = {}; fbRace[Track.sid(raceF)] = { done: true };
  ok(Track.actualLoad(fbRace, raceF) === raceF.load && Track.advice(pF, fbRace) === null, 'F52: a race done without an effort keeps its planned load and gives no advice');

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
  var xf = { reps: 5, dist: 1000, tail: 3, effort: 8 };
  ok(ef({ type: 'RP', reps: 5, repDist: 1000, tail: { reps: 3 }, xFull: xf }) === 8 && ef({ type: 'RP', reps: 4, repDist: 1000, tail: { reps: 3 }, xFull: xf }) === 7 &&
    ef({ type: 'RP', reps: 5, repDist: 1000, tail: { reps: 2 }, xFull: xf }) === 7 && ef({ type: 'RP', reps: 5, repDist: 1000, xFull: xf }) === 7 &&
    ef({ type: 'RP', reps: 3, repDist: 2500, xFull: { reps: 3, dist: 3000, tail: 0, effort: 7 } }) === 6 && ef({ type: 'RP', reps: 2, repDist: 3000 }) === null,
    'X-session at race pace (5k / 10k, F31): table effort when full, 1 lower when lighter (fewer reps, fewer 300 m, shorter reps); half / marathon race pace unchanged');
  var effBad = [], effSeen = {};
  [['5k', 20 * 60], ['10k', 45 * 60], ['half', 100 * 60], ['marathon', 210 * 60]].forEach(function (r) {
    [[3, 'A'], [4, 'A'], [5, 'A'], [6, 'B']].forEach(function (c) {
      var p = mk({ raceKey: r[0], targetSec: r[1], runs: c[0], option: c[1], vdot: vdotOf('10k', '45:00') });
      p.weeks.forEach(function (w) {
        w.sessions.forEach(function (s) {
          var want = s.type === 'E' ? (s.dur <= 40 ? 2 : 3) : s.type === 'L' ? (s.dur > 75 ? 5 : 4) :
            s.type === 'T' ? 6 : s.type === 'X' ? (s.reps >= 20 ? 8 : 7) : s.type === 'RP' ? (r[0] === '5k' ? 8 : 7) - (s.xFull && s.adapted ? 1 : 0) : s.effort;
          effSeen[s.type + s.effort] = 1;
          if (s.effort !== want || (s.type === 'PPG' ? s.load !== 0 : !(s.load > 0))) effBad.push(r[0] + ' ' + s.date + ' ' + s.type + ' ' + s.dur + '′ → ' + s.effort + ' load ' + s.load);
        });
      });
    });
  });
  ok(!effBad.length, 'Every session of 16 plans has the right target effort; every run has a load, PPG none (F32: not running load)',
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
  var pA = mk({ runs: 6, option: 'B', raceKey: 'half', targetSec: 6000 });
  var aw = pA.weeks.filter(function (w) { return w.phase === 'specific' && !w.assim && !w.sessions.some(function (s) { return s.type === 'RP'; }); })[0];
  var xS = aw.sessions.filter(function (s) { return s.type === 'X'; })[0], tS = aw.sessions.filter(function (s) { return s.type === 'T'; })[0];
  var eS = aw.sessions.filter(function (s) { return s.type === 'E'; })[0];
  var rpW = pA.weeks.filter(function (w) { return w.sessions.some(function (s) { return s.type === 'RP'; }); })[0], rpS = rpW.sessions.filter(function (s) { return s.type === 'RP'; })[0];
  // n = what the advice shows for the session as the runner sees it (after load control)
  var adj = [{ sid: Track.sid(xS), tip: 'X', n: Math.round(xS.reps * 2 / 3) }, { sid: Track.sid(tS), tip: 'T' }, { sid: Track.sid(eS), tip: 'drop' },
    { sid: Track.sid(rpS), tip: 'RP', n: rpS.reps - 1 }];
  var pA2 = mk({ runs: 6, option: 'B', raceKey: 'half', targetSec: 6000, adjust: adj });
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
    ['half', 'marathon'].forEach(function (rk) { // 5k / 10k: see F31 (hilly 10k, W-5)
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
  var hx = mk({ runs: 6, option: 'B', raceKey: 'half', targetSec: 6000, dplus: 160 }).weeks.filter(function (w) { return w.phase === 'specific'; }).map(function (w) {
    var x = w.sessions.filter(function (s) { return s.type === 'X'; })[0]; return x ? x.reps + '×' + x.repSec / 60 + '′' : '-';
  });
  ok(hN === 4 && !hBad.length, 'Hilly race (half, marathon, 6–7 runs, option B): X-session in 2′ climbs (10 × 2′, lighter 8 / 6 × 2′ under load control) with the same time uphill as the 1′ hills; every check passes',
    hBad.slice(0, 3).join(' | ') || 'half D+ 160 m: ' + hx.join(' '));
  var a6 = mk({ runs: 6, option: 'A', dplus: 120 }), f6 = mk({ runs: 6, option: 'A' });
  ok(a6.weeks.every(function (w, i) { return sig(w) === sig(f6.weeks[i]); }), 'Plans without an X-session (option A, 2–5 runs) do not change with D+');

  /* ---------- F31. Endurance index ---------- */
  section('F31. Endurance index');
  function olsIndex(pts) {
    var xs = pts.map(function (p) { return Math.log(p[0]); }), ys = pts.map(function (p) { return Math.log(p[1]); }), n = xs.length;
    var mx = xs.reduce(function (a, x) { return a + x; }, 0) / n, my = ys.reduce(function (a, y) { return a + y; }, 0) / n, sxx = 0, sxy = 0;
    for (var i = 0; i < n; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (ys[i] - my); }
    return 100 * (2 - sxy / sxx);
  }
  var eT = Calc.testIndex(1000, 3400), eR = Calc.rawIndex([{ dist: 10000, sec: 2850 }, { dist: 5000, sec: 1320 }]);
  var e3pts = [[5000, 1200], [10000, 2520], [21097.5, 5580]];
  var e3raw = Calc.rawIndex(e3pts.map(function (p) { return { dist: p[0], sec: p[1] }; }));
  ok(eT.index === 87 && Math.round(eR) === 89 && Math.abs(e3raw - olsIndex(e3pts)) < 1e-9,
    'Index = round(100 × (2 − k)), k = least-squares slope of ln(time) on ln(distance): 3′ 1000 m + 12′ 3400 m → 87, 5k 22:00 + 10k 47:30 → 89, 3 races → the regression',
    eT.index + ' / ' + eR.toFixed(2) + ' / ' + e3raw.toFixed(2));
  ok(Calc.testIndex(3400, 1000).error === 'order' && Calc.testIndex(1000, 4100).error === 'incoherent' && Calc.testIndex(40, 100).error === 'range' &&
    Calc.testIndex('', 3000) === null, 'Test errors: 12′ not longer than 3′, index over 100 (inconsistent), unlikely distances; nothing typed → no index');
  // A typical runner (VDOT model) scores about 91 on the test: that is the scale
  var typ = [35, 45, 55].map(function (v) {
    var d3 = 3 * 60000 / Calc.paceAt(v, Calc.pctMax(3)), d12 = 12 * 60000 / Calc.paceAt(v, Calc.pctMax(12));
    return Calc.testIndex(d3, d12).raw;
  });
  ok(typ.every(function (x) { return Math.abs(x - Calc.E_TEST) <= 1; }), 'A typical runner (VDOT 35 / 45 / 55) scores about 91 on the 3′ + 12′ test',
    typ.map(function (x) { return x.toFixed(1); }).join(' / '));
  // Races brought onto the test scale: index − typical index for the same races + 91
  var p45v = Calc.paces(vdotOf('10k', '45:00'));
  var julie = Calc.raceIndex({ t5k: Calc.fmtTime(p45v.predicted['5k']), t10k: Calc.fmtTime(p45v.predicted['10k']) });
  var marc = Calc.raceIndex({ t5k: Calc.fmtTime(p45v.predicted['5k']), t10k: '46:26' });
  ok(julie.index === 91 && Math.abs(julie.raw - 95) < 1 && marc.index >= 86 && marc.index <= 88 && Calc.eProfile(marc.index) === 'powerful',
    'Races recalibrated: a typical 5k + 10k (index ≈ 95) → 91; same 5k with a 10k 1′13 slower → about 87, powerful',
    'typical ' + julie.raw.toFixed(1) + ' → ' + julie.index + ', slower 10k ' + marc.raw.toFixed(1) + ' → ' + marc.index);
  // 5–10 m of D+ per km: used at its flat-equivalent time (same D+ rule as the paces), index marked approximate
  var flat10 = Calc.results({ t10k: '45:13', d10k: '60' })[0].flatSec;
  var apprR = Calc.raceIndex({ t5k: '21:49', t10k: '45:13', d10k: '60' }), sameFlat = Calc.raceIndex({ t5k: '21:49', t10k: Calc.fmtTime(flat10) });
  var hillyR = Calc.raceIndex({ t5k: '21:49', t10k: '45:13', d10k: '100' }), badR = Calc.raceIndex({ t5k: '25:00', t10k: '45:00' });
  var flatR = Calc.raceIndex({ t5k: '21:49', t10k: '45:13', d10k: '49' });
  ok(apprR.source === 'racesApprox' && apprR.approx && Math.abs(apprR.index - sameFlat.index) <= 1 && flatR.source === 'races' && !flatR.approx &&
    hillyR.error === 'hilly' && hillyR.hilly.length === 1 && hillyR.hilly[0].key === '10k' && hillyR.hilly[0].dplus === 100 &&
    badR.error === 'incoherent' && Calc.raceIndex({ t5k: '21:49' }) === null,
    'Races: at least two; under 5 m of D+ per km exact, 5–10 m/km at their flat-equivalent time and marked approximate, 10 m/km or more not used (named so the app can say why); a 10k faster per km than the 5k is inconsistent',
    '10k 45:13 D+ 60 m → index ' + apprR.index + ' (approximate) · flat 10k ' + Calc.fmtTime(flat10) + ' → ' + sameFlat.index);
  var eBoth = Calc.endurance({ e3: '1000', e12: '3400', t5k: '21:49', t10k: '46:26' }), eRaces = Calc.endurance({ e3: '3400', e12: '1000', t5k: '21:49', t10k: '46:26' });
  ok(eBoth.source === 'test' && eBoth.index === 87 && eRaces.source === 'races' && Calc.endurance({}).index === null &&
    Calc.eProfile(89) === 'enduring' && Calc.eProfile(88) === 'powerful' && Calc.eProfile(null) === '',
    'The test comes first, else the races; 89 and above = enduring, below = powerful');

  // Plans: enduring → the X-session table every specific week; powerful or no index → W-2 and W-1 only
  var LV = [1, 2, 3, 4, 5], xtBad = [], xtN = 0, xtAdapted = 0;
  ['5k', '10k'].forEach(function (rk) {
    LV.forEach(function (lv) {
      [[92, 'enduring'], [85, 'powerful'], [null, '']].forEach(function (pr) {
        [4, 6].forEach(function (runs) {
          var pl = mk({ raceKey: rk, tier: lv, runs: runs, eIndex: pr[0], targetSec: rk === '5k' ? 1260 : 2700 }), tag = rk + ' tier ' + lv + ' ' + runs + ' ' + (pr[1] || 'none');
          var tailPace = Calc.predictSec(1500, Calc.vdot(Calc.DIST[rk], pl.inp.targetSec / 60)) / 1.5;
          pl.weeks.forEach(function (w) {
            var rp = w.sessions.filter(function (s) { return s.type === 'RP'; }), row = Plan.X_SHORT[rk][w.k];
            var want = w.phase === 'specific' && row && (w.k <= 2 || pr[1] === 'enduring');
            if (!want) { if (rp.length) xtBad.push(tag + ' W-' + w.k + ': unexpected X'); return; }
            xtN++;
            var r = Plan.xShort(rk, w.k, lv), s = rp[0];
            if (rp.length !== 1) { xtBad.push(tag + ' W-' + w.k + ': ' + rp.length + ' X'); return; }
            if (s.adapted) xtAdapted++;
            if (s.effort !== (rk === '5k' ? 8 : 7) - (s.adapted ? 1 : 0) || !(s.load > 0)) xtBad.push(tag + ' W-' + w.k + ': effort ' + s.effort);
            if (s.repDist !== r.dist || s.rec !== r.rec || (s.adapted ? s.reps > r.reps : s.reps !== r.reps) || Math.abs(s.pace.mid - pl.racePace) > 0.01) xtBad.push(tag + ' W-' + w.k + ': ' + s.reps + '×' + s.repDist + ' r' + s.rec);
            // The load control may drop some of the 300 m (first) or race-pace reps: marked as lightened
            if (s.tail ? !r.tail || (s.adapted ? s.tail.reps > r.tail.reps : s.tail.reps !== r.tail.reps) || Math.abs(s.tail.pace - tailPace) > 0.01 || s.tail.rec !== 60
              : r.tail && !s.adapted) xtBad.push(tag + ' W-' + w.k + ': tail');
          });
          var is = Plan.check(pl, pl.inp);
          if (is.length) xtBad.push(tag + ': ' + codes(is));
        });
      });
    });
  });
  ok(!xtBad.length && xtN > 100, 'X-sessions from the table by tier (5k: 800 m, 1000 m, 1000 m + 300 m at 1500 m pace, fewer 1000 m · 10k: 1 / 1.5 / 2 / 3 / 1 km): enduring every specific week, powerful and no index W-2 and W-1 only; effort 8 (5k) / 7 (10k); every check passes',
    xtBad.slice(0, 4).join(' | ') || xtN + ' X-sessions, ' + xtAdapted + ' lightened by the load control');
  // F33: tiers 2 and 4 take the column below, with the reps halfway to the column above, rounded down
  var xMid = [];
  ['5k', '10k'].forEach(function (rk) {
    Object.keys(Plan.X_SHORT[rk]).forEach(function (k) {
      var row = Plan.X_SHORT[rk][k];
      [[2, 0], [4, 1]].forEach(function (c) {
        var x = Plan.xShort(rk, +k, c[0]), lo = row[c[1]], hi = row[c[1] + 1];
        if (x.reps !== Math.floor((lo.reps + hi.reps) / 2) || x.dist !== lo.dist || x.rec !== lo.rec || (x.tail ? x.tail.reps : 0) !== (lo.tail ? lo.tail.reps : 0)) xMid.push(rk + ' W-' + k + ' tier ' + c[0]);
      });
      if (Plan.xShort(rk, +k, 1) !== row[0] || Plan.xShort(rk, +k, 3) !== row[1] || Plan.xShort(rk, +k, 5) !== row[2]) xMid.push(rk + ' W-' + k + ' odd tiers');
    });
  });
  var x10 = Plan.xShort('10k', 5, 4), x5 = Plan.xShort('5k', 2, 4);
  ok(!xMid.length && x10.reps === 7 && Plan.xShort('10k', 5, 2).reps === 5 && x5.reps === 5 && x5.tail.reps === 3,
    'X-sessions of tiers 2 and 4: the column below, reps halfway to the one above, rounded down (10k W-5: 5 / 5 / 6 / 7 / 8 × 1 km; 5k W-2 tier 4: 5 × 1 km + 3 × 300 m)', xMid.join(', '));
  // Enduring at 2 and 3 runs: the X-session replaces the only tempo of the week
  var oneT = [];
  ['5k', '10k'].forEach(function (rk) {
    [2, 3].forEach(function (runs) {
      var pl = mk({ raceKey: rk, runs: runs, eIndex: 92, targetSec: rk === '5k' ? 1260 : 2700 });
      pl.weeks.forEach(function (w) {
        if (w.phase !== 'specific') return;
        var nT = w.sessions.filter(function (s) { return s.type === 'T'; }).length, nX = w.sessions.filter(function (s) { return s.type === 'RP'; }).length;
        if (nT || nX !== 1) oneT.push(rk + ' ' + runs + ' W-' + w.k + ': ' + nT + ' T, ' + nX + ' X');
      });
      if (Plan.check(pl, pl.inp).length) oneT.push(rk + ' ' + runs + ': ' + codes(Plan.check(pl, pl.inp)));
    });
  });
  ok(!oneT.length, 'Enduring, 2 and 3 runs: an X-session every specific week instead of the only tempo', oneT.slice(0, 4).join(' | '));
  // Powerful: longer and longer tempos through the specific phase (up to +15 % at W-1); the rest as without an index
  var rampBad = [], rampInfo = [];
  ['5k', '10k'].forEach(function (rk) {
    LV.forEach(function (lv) {
      var tg = rk === '5k' ? 1260 : 2700, pw = mk({ raceKey: rk, tier: lv, runs: 5, eIndex: 85, targetSec: tg }), pn = mk({ raceKey: rk, tier: lv, runs: 5, targetSec: tg });
      var sumW = 0, sumN = 0;
      pw.weeks.forEach(function (w, i) {
        var wn = pn.weeks[i];
        if (w.phase !== 'specific') { if (sig(w) !== sig(wn)) rampBad.push(rk + ' ' + lv + ' W' + w.index + ' (' + w.phase + ') differs'); return; }
        var tm = function (x) { return x.sessions.filter(function (s) { return s.type === 'T' && !s.pm; }).reduce(function (a, s) { return a + s.thresholdMin; }, 0); };
        if (tm(w) < tm(wn)) rampBad.push(rk + ' ' + lv + ' W-' + w.k + ': ' + tm(w) + '′ < ' + tm(wn) + '′');
        sumW += tm(w); sumN += tm(wn);
      });
      var ratio = sumW / sumN;
      // Whole reps (12′ for beginners) round the +15 % target: the realised rise is smaller for long reps
      if (ratio <= 1.01 || ratio > 1.16) rampBad.push(rk + ' ' + lv + ': ×' + ratio.toFixed(2));
      rampInfo.push(rk + ' t' + lv + ' ×' + ratio.toFixed(2));
      if (Plan.check(pw, pw.inp).length) rampBad.push(rk + ' ' + lv + ': ' + codes(Plan.check(pw, pw.inp)));
    });
  });
  ok(!rampBad.length, 'Powerful: tempo minutes up in the specific phase (+15 % at W-1, equal steps), never below the plan without an index; other weeks unchanged',
    rampBad.slice(0, 4).join(' | ') || 'specific-phase tempo minutes ' + rampInfo.join(', '));
  // Option B ignored for 5k / 10k; half and marathon plans don't change with the index
  var obA = mk({ raceKey: '10k', runs: 6, option: 'A', eIndex: 92 }), obB = mk({ raceKey: '10k', runs: 6, option: 'B', eIndex: 92 });
  var hN0 = mk({ raceKey: 'half', targetSec: 6000, runs: 6, option: 'B' }), hN1 = mk({ raceKey: 'half', targetSec: 6000, runs: 6, option: 'B', eIndex: 80 });
  ok(obA.weeks.every(function (w, i) { return sig(w) === sig(obB.weeks[i]); }) && hN0.weeks.every(function (w, i) { return sig(w) === sig(hN1.weeks[i]); }) &&
    hN1.endurance.index === 80 && !hN1.endurance.applies && obA.endurance.applies && obA.endurance.profile === 'enduring',
    '5k / 10k: option B ignored (the index decides); half and marathon: same plan with or without an index (index kept for display)');
  // A new 3′ + 12′ test during the plan: its profile from the Monday after, earlier weeks unchanged
  var etDate = weekK(mk({ raceKey: '10k' }), 7).start; // a Monday 7 weeks before race week
  etDate = Plan.iso(Plan.addDays(Plan.toDate(etDate), 2));
  var pPow = mk({ raceKey: '10k', eIndex: 85 }), pUp = mk({ raceKey: '10k', eIndex: 85, etests: [{ date: etDate, index: 93 }] });
  var etFrom = Plan.weekAfter(etDate), etBad = [];
  pUp.weeks.forEach(function (w, i) {
    if (w.start < etFrom) { if (sig(w) !== sig(pPow.weeks[i])) etBad.push('W' + w.index + ' changed'); return; }
    if (w.eProfile !== 'enduring') etBad.push('W' + w.index + ' ' + w.eProfile);
    if (w.phase === 'specific' && !w.sessions.some(function (s) { return s.type === 'RP'; })) etBad.push('W-' + w.k + ' no X');
  });
  ok(!etBad.length && !Plan.check(pUp, pUp.inp).length, 'New test during the plan (powerful 85 → 93): enduring from the Monday after, X every specific week; earlier weeks unchanged',
    etBad.slice(0, 3).join(' | ') || codes(Plan.check(pUp, pUp.inp)));
  // Hilly 10k, enduring: W-5 in long climbs (10 × 2′), as before
  var pHl = mk({ raceKey: '10k', runs: 4, eIndex: 92, dplus: 80 }), hl5 = weekK(pHl, 5).sessions.filter(function (s) { return s.type === 'X'; })[0];
  ok(hl5 && hl5.repSec === 120 && hl5.reps >= 8 && !Plan.check(pHl, pHl.inp).length, 'Hilly 10k, enduring: W-5 X-session in 2′ climbs', hl5 ? hl5.reps + ' × 2′' : 'none');
  // A lighter X-session counts 1 effort point lower: applied advice (one rep fewer) and load control
  var pXa = mk({ raceKey: '10k', runs: 4 }), xa = weekK(pXa, 1).sessions.filter(function (s) { return s.type === 'RP'; })[0];
  var pXa2 = mk({ raceKey: '10k', runs: 4, adjust: [{ sid: Track.sid(xa), tip: 'RP', n: xa.reps - 1 }] }), xa2 = Track.find(pXa2, Track.sid(xa));
  var pXt = mk({ raceKey: '5k', runs: 2, level: 'intermediate', weeks: 8, eIndex: 92, maxWeekly: 75 });
  var xLight = [];
  pXt.weeks.forEach(function (w) { w.sessions.forEach(function (s) { if (s.type === 'RP' && s.adapted) xLight.push(s.reps + '×' + s.repDist + (s.tail ? '+' + s.tail.reps : '') + ' e' + s.effort); }); });
  ok(xa.effort === 7 && xa2 && xa2.adjusted && xa2.reps === xa.reps - 1 && xa2.effort === 6 && xa2.load < xa.load && !Plan.check(pXa2, pXa2.inp).length &&
    xLight.length && xLight.every(function (x) { return / e7$/.test(x); }),
    'Lighter X-session (5k / 10k) = 1 effort point lower: 10k W-1 with one rep fewer (advice) 7 → 6; 5k sessions lightened by the load control 8 → 7',
    xa.reps + ' × 1 km e' + xa.effort + ' → ' + (xa2 ? xa2.reps + ' e' + xa2.effort : '?') + ' | 5k 2 runs, max 1 h 15: ' + xLight.join(', '));
  // Every 5k / 10k plan, every run count, profile and level, 6–24 weeks, with or without a tight max time: every check passes
  var eSweep = [], eN = 0, eFloor = [];
  ['5k', '10k'].forEach(function (rk) {
    [2, 3, 4, 5, 6, 7].forEach(function (r) {
      [null, 92, 85].forEach(function (ei) {
        [6, 8, 16, 24].forEach(function (wk) {
          [1, 2, 3, 4, 5].forEach(function (lv) {
            [false, true].forEach(function (tight) {
              var o = { raceKey: rk, runs: r, eIndex: ei, weeks: wk, tier: lv, targetSec: TGT[rk], ppg: 1, ppgDouble: true };
              // Tight = 40′ under the longest week, but not under the week template's minimum (below it the app asks for one run fewer)
              if (tight) o.maxWeekly = Math.max(maxTotal(mk(o)) - 40, Plan.TEMPLATES[Plan.templateKey(r, 'A', rk)].range[0]);
              var p = mk(o);
              if (p.error) return;
              eN++;
              var is = Plan.check(p, p.inp), load = is.filter(function (i) { return LOADCODES.indexOf(i.code) >= 0; });
              var tag = rk + ' ' + r + ' runs ' + (ei || 'none') + ' ' + wk + 'w tier ' + lv + (tight ? ' max' + o.maxWeekly : '');
              if (xFloorOnly(p, is)) eFloor.push(tag);
              else if (is.length) eSweep.push(tag + ': ' + codes(is));
            });
          });
        });
      });
    });
  });
  ok(!eSweep.length, eN + ' 5k / 10k plans (2–7 runs, enduring / powerful / no index, 6–24 weeks, 5 tiers, with and without a tight max time) pass every check, load control included',
    eSweep.slice(0, 3).join(' | ') || (eFloor.length ? 'except ' + eFloor.length + ' with the known limit below' : ''));
  ok(eFloor.every(function (t) { return / [23] runs /.test(t) && / max\d+$/.test(t); }),
    'Known limit, 2–3 runs only and only under a max time 40′ below the plan: tempo and X-session already at their fewest reps (the X-session already 1 effort point lower), so a week may stay over the max time or, rarely, rise over 10 % — the app warns',
    eFloor.length + ' of ' + eN + ' plans' + (eFloor.length ? ', e.g. ' + eFloor.slice(0, 2).join(' | ') : ''));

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
  var rain13 = Outfit.build(13, false, 'easy', { code: 61, rain: 80 }), dry13 = Outfit.build(13, false, 'easy', { code: 3, rain: 10 }),
    rain21 = Outfit.build(21, false, 'easy', { code: 61, rain: 80 }), likely13 = Outfit.build(13, false, 'easy', { code: 3, rain: 50 }),
    race4 = Outfit.build(4, false, 'race', { code: 63, rain: 90 }), race3 = Outfit.build(3, false, 'race', { code: 63, rain: 90 });
  ok(rain13.groups.top.join() === 'shortSleeve,windbreaker' && dry13.groups.top.join() === 'shortSleeve' && rain21.groups.top.indexOf('windbreaker') < 0 &&
    likely13.groups.top.indexOf('windbreaker') >= 0 && race4.groups.top.indexOf('windbreaker') < 0 && race3.groups.top.indexOf('windbreaker') >= 0 &&
    Outfit.tips(rain13.groups, { apparent: 13, code: 61, rain: 80, wind: 5 }, 'easy').indexOf('rain') >= 0,
    'Rain (shared Dress2Run rule): light rain at 13 °C adds a windbreaker and the cap tip; dry, or 21 °C → none; 50 % chance counts; race: only at 3 °C or less',
    rain13.groups.top.join() + ' | ' + race4.groups.top.join() + ' | ' + race3.groups.top.join());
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
  // The walk adds a little load (5 km/h ≈ 0.2 × an easy minute): more than the run alone, less than running those minutes
  var noWalk = function (s) { return bH.weeks.filter(function (w) { return !w.assim; }).map(function (w) { return w.sessions.filter(function (x) { return x.type === 'L' && x.dur === s.dur && !x.walk; })[0]; }).filter(Boolean)[0]; };
  ok(aw2.length === 3 && al.every(function (s) { var r = noWalk(s); return s.assim && s.walk >= 10 && (!r || (s.load > r.load && s.load < r.load * (s.dur + s.walk) / s.dur)); }) &&
    aw2.every(function (w) { return w.total === w.sessions.reduce(function (a, s) { return a + s.dur + (s.walk || 0); }, 0); }),
    '… 3 absorption weeks: long run + walk, the walk counts in the week time and a little in the load', al.map(function (s) { return s.dur + '+' + s.walk + ' → ' + s.load; }).join(', '));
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
      if (s.type === 'RACE' && Math.abs(km - (10 + 25 * 60 / easy)) > 0.01) kmBad.push('race ' + km);
      sum += km;
    });
    if (Math.abs(w.km - Math.round(sum * 10) / 10) > 0.05) kmBad.push('W' + w.index + ' total ' + w.km + ' vs ' + sum.toFixed(1));
  });
  ok(!kmBad.length && pK.weeks.every(function (w) { return w.km > 0; }), 'Target weekly distance: easy/long runs at mid easy pace, reps at their pace, warm-up and recoveries easy, race = its distance + 25′ easy around it, PPG 0',
    kmBad.slice(0, 3).join(' | ') || pK.weeks.map(function (w) { return w.km; }).join(' · ') + ' km');

  /* ---------- F32. Training load ---------- */
  section('F32. Training load');
  var vd45 = vdotOf('10k', '45:00'), pc45 = Calc.paces(vd45);
  function xIn(p) { return (Calc.vo2(60000 / p) - 3.5) / (vd45 - 3.5); }
  function wB(x) { return x * 0.64 * Math.exp(1.92 * x); }
  function LA(s) { return Plan.loadAt(s, pc45); }
  function qS(type, reps, sec, rec, pace) {
    var sub = 20 + reps * sec / 60 + (reps - 1) * rec / 60;
    return { type: type, reps: reps, repSec: sec, rec: rec, pace: { mid: pace, ref: pace }, dur: Math.round(sub + (sub < 50 ? 8 : 5)) };
  }
  var xe45 = xIn((pc45.easyFast + pc45.easySlow) / 2), e60 = LA({ type: 'E', dur: 60 });
  ok(e60 === Math.round(60 * wB(xe45)) && Math.abs(wB(xIn(pc45.lt2)) / wB(xe45) - 2.8) < 0.1,
    'A minute weighs x · 0.64 · e^(1.92 x), x = its pace as a share of the VO2 reserve (Banister): 60′ easy for a 45:00 10k runner ≈ 64, a minute at LT2 ≈ 2.8 easy minutes',
    '60′ easy ' + e60 + ' · LT2 minute ×' + (wB(xIn(pc45.lt2)) / wB(xe45)).toFixed(2));
  var jumpBad = [];
  for (var dE = 20; dE < 90; dE += 5) { var rE = LA({ type: 'E', dur: dE + 5 }) / LA({ type: 'E', dur: dE }), tE = (dE + 5) / dE; if (rE < tE - 0.02 || rE > tE * 1.03) jumpBad.push('E ' + dE + '→' + (dE + 5) + ' ×' + rE.toFixed(3)); }
  for (var dL = 45; dL < 210; dL += 5) { var rL = LA({ type: 'L', dur: dL + 5 }) / LA({ type: 'L', dur: dL }), tL = (dL + 5) / dL; if (rL < tL - 0.02 || rL > tL * 1.04) jumpBad.push('L ' + dL + '→' + (dL + 5) + ' ×' + rL.toFixed(3)); }
  ok(!jumpBad.length, 'No jumps: easy runs (20–90′) and long runs (45–210′) gain load in step with their minutes',
    jumpBad.slice(0, 3).join(' | ') || 'easy 40′ ' + LA({ type: 'E', dur: 40 }) + ' → 45′ ' + LA({ type: 'E', dur: 45 }) + ' · long 75′ ' + LA({ type: 'L', dur: 75 }) + ' → 80′ ' + LA({ type: 'L', dur: 80 }));
  var l210 = LA({ type: 'L', dur: 210 }) / (3.5 * LA({ type: 'L', dur: 60 }));
  ok(l210 > 1.25 && l210 < 1.29, 'Each minute past the 60th weighs a little more: a 210′ long run ≈ +27 % on 3.5 × 60′', '×' + l210.toFixed(3));
  var tLong = qS('T', 2, 480, 120, Calc.tempoPace(pc45.lt2, 480).mid), tShort = qS('T', 24, 45, 15, Calc.tempoPace(pc45.lt2, 45).mid), rp61 = qS('RP', 6, 270, 90, 270);
  var perMin = function (s) { return LA(s) / s.dur; };
  ok(e60 / 60 < perMin(tLong) && perMin(tLong) * 1.25 < perMin(tShort) && perMin(tShort) < perMin(rp61),
    'Intense minutes weigh more, per minute: easy < tempo 2 × 8′ < tempo 24 × 45″ (15″ recoveries keep the heart rate up) < 6 × 1 km at 10k pace',
    [e60 / 60, perMin(tLong), perMin(tShort), perMin(rp61)].map(function (v) { return v.toFixed(2); }).join(' < '));
  var race10 = { type: 'RACE', dur: 45, pace: { mid: 270 }, around: { warm: 15, cool: 10 } }, raceBare = { type: 'RACE', dur: 45, pace: { mid: 270 } };
  var rp33 = qS('RP', 3, 810, 120, 270), tTempo = qS('T', 5, 360, 90, Calc.tempoPace(pc45.lt2, 360).mid);
  var drift = LA(raceBare) / (45 * wB(xIn(270)));
  ok(LA(race10) > 1.1 * LA(rp33) && drift > 1.1 && Plan.totalMin(race10) === 70,
    'Race (A + B): 25′ warm-up and cool-down count, and a continuous effort drifts towards the maximum by the finish — a 10k race weighs more than 3 × 3 km at 10k pace',
    'race ' + LA(race10) + ' (bare ' + LA(raceBare) + ', drift ×' + drift.toFixed(2) + ') vs 3 × 3 km ' + LA(rp33) + ' · tempo 5 × 6′ ' + LA(tTempo));
  var pR = mk({ raceKey: '10k', runs: 4, eIndex: 92, ppg: 2 }), rk2 = weekK(pR, 2).sessions.filter(function (s) { return s.type === 'RP'; })[0];
  var raceS = weekK(pR, 0).sessions.filter(function (s) { return s.type === 'RACE'; })[0];
  ok(raceS && rk2 && raceS.load > rk2.load && raceS.around && pR.weeks.every(function (w) { return w.sessions.every(function (s) { return s.type !== 'PPG' || s.load === 0; }); }) && !Plan.check(pR, pR.inp).length,
    'Built 10k plan: the race outweighs the W-2 X-session, PPG adds no running load, every check passes',
    (raceS ? 'race ' + raceS.load : '') + (rk2 ? ' vs ' + rk2.reps + ' × ' + rk2.repDist + ' m ' + rk2.load : '') + ' ' + codes(Plan.check(pR, pR.inp)));
  var tAdj = Track.sessions(pR).filter(function (s) { return s.type === 'T'; })[0];
  var pRs = mk({ raceKey: '10k', runs: 4, eIndex: 92, ppg: 2, adjust: [{ sid: Track.sid(tAdj), tip: 'T' }] }), tAdj2 = Track.find(pRs, Track.sid(tAdj));
  ok(tAdj2 && tAdj2.slowEnd && tAdj2.load < tAdj.load, 'Advice applied (tempo at the slow end of its range): a slower pace is a lighter load', tAdj.load + ' → ' + (tAdj2 && tAdj2.load));
  ok(Plan.effortRef({ type: 'E', dur: 40 }) < Plan.effortRef({ type: 'E', dur: 45 }) && Plan.effortFor({ type: 'E', dur: 40 }) === 2 && Plan.effortFor({ type: 'E', dur: 45 }) === 3 &&
    Plan.effortRef({ type: 'L', dur: 75 }) < Plan.effortRef({ type: 'L', dur: 80 }) && Plan.effortRef({ type: 'L', dur: 120 }) === 5 && Plan.effortRef({ type: 'E', dur: 30 }) === 2,
    'Expected effort for the actual load: continuous with the duration (easy 2 → 3, long 4 → 5), shown rounded as before');

  /* ---------- F33. Load tier ---------- */
  section('F33. Load tier');
  var v45 = vdotOf('10k', '45:00'), agM40 = Calc.ageGrade(v45, 40, 'M'), agF62 = Calc.ageGrade(vdotOf('10k', '58:00'), 62, 'F');
  ok(Math.abs(agM40 - 1663 / Calc.predictSec(10000, v45) * 100) < 1e-9 && Math.round(agM40) === 62 && Math.round(agF62) === 69 &&
    Math.abs(Calc.ageGrade(v45, 25, 'M') - Calc.ageGrade(v45, '', 'M')) < 1e-9 && Math.abs(Calc.ageGrade(v45, 95, 'F') - Calc.ageGrade(v45, 90, 'F')) < 1e-9 &&
    Calc.ageGrade(v45, 40, '') === null && Math.abs(Calc.ageGrade(v45, 42.5, 'M') - (Calc.ageGrade(v45, 40, 'M') + Calc.ageGrade(v45, 45, 'M')) / 2) < 1e-9,
    'Age-graded % (WMA 10 km): man of 40 at 45:00 → 62 %, woman of 62 at 58:00 → 69 %; open standard under 30 or without age, 90 above; linear between the 5-year values; none without sex',
    Math.round(agM40 * 10) / 10 + ' / ' + Math.round(agF62 * 10) / 10);
  var pc45 = Calc.paces(v45);
  ok(Math.abs(Calc.weekMinOf(35, v45) - 35 * (pc45.easyFast + pc45.easySlow) / 2 / 60) < 1e-9, 'Weekly km → weekly running time at the middle of the easy pace range', Math.round(Calc.weekMinOf(35, v45)) + ' min for 35 km');
  var TA = Calc.TIER.a, noteOk = [TA.vol, TA.long, TA.ag].every(function (a) {
    return a.every(function (x, i) { return Math.abs(Calc.tierNote(x, a) - (i + 1)) < 1e-9; }) && Calc.tierNote(a[0] - 10, a) === 1 && Calc.tierNote(a[4] + 50, a) === 5;
  });
  var jump = 0;
  for (var xm = 0; xm <= 420; xm += 0.5) jump = Math.max(jump, Math.abs(Calc.loadTier({ weekMin: xm + 0.5, longMin: 60, years: 3, ag: 56 }).score - Calc.loadTier({ weekMin: xm, longMin: 60, years: 3, ag: 56 }).score));
  ok(noteOk && jump < 0.01 && Math.abs(Calc.tierNote(150, TA.vol) - 2.5) < 1e-9 && Calc.TIER.w.vol + Calc.TIER.w.long + Calc.TIER.w.years + Calc.TIER.w.ag === 1,
    'Notes 1–5, linear between the anchors (volume 1 / 2 / 3 / 4.5 / 6 h, long run 30 / 45 / 60 / 80 / 100′, age-graded 40 / 48 / 56 / 64 / 72 %): no jump; weights 30 / 25 / 25 / 20 %',
    'largest score step for +30 s of weekly time: ' + jump.toFixed(4));
  // The examples of the proposal (reports/Niveau coureur et chances de réussite.md, step 1)
  var TX = [[105, 45, 1, 42, false, 1.5, 2], [163, 70, 2, 50, false, 2.6, 3], [193, 75, 4, 62, false, 3.6, 4], [193, 75, 4, 62, true, 3.6, 3],
    [75, 40, 5, 68, false, 2.9, 3], [210, 90, 5, 65, false, 4.2, 4], [338, 110, 5, 72, false, 4.9, 5]];
  var txGot = TX.map(function (x) { var r = Calc.loadTier({ weekMin: x[0], longMin: x[1], years: x[2], ag: x[3], injury: x[4] }); return Math.round(r.score * 10) / 10 + '→' + r.tier; });
  ok(txGot.join(' ') === TX.map(function (x) { return x[5] + '→' + x[6]; }).join(' '),
    'Examples: 4 months 15 km → tier 2; 9 months 25 km → 3; 4 years 35 km, 10k 45:00 → 4 (3 with an injury); back after 10 years → 3; woman of 62 → 4; 70 km → 5', txGot.join(' '));
  var cap1 = Calc.loadTier({ weekMin: 400, longMin: 120, years: 2, ag: 75 }), capInj = Calc.loadTier({ weekMin: 400, longMin: 120, years: 1, ag: 75, injury: true });
  var low = Calc.loadTier({ weekMin: 0, longMin: 0, years: 1, ag: 30, injury: true });
  ok(cap1.tier === 3 && cap1.capped && capInj.tier === 2 && capInj.injured && low.tier === 1 && Calc.loadTier({ weekMin: 400, longMin: 120, years: 3, ag: 75 }).tier === 5,
    'Under a year of running: tier 3 at most (then one lower with an injury); never below tier 1', cap1.tier + ' / ' + capInj.tier + ' / ' + low.tier);
  ok(Calc.pickTier(3, '') === 3 && Calc.pickTier(3, 1) === 1 && Calc.pickTier(3, 4) === 4 && Calc.pickTier(3, 5) === 4 && Calc.pickTier(5, 5) === 5 &&
    [1, 2, 3, 4, 5].map(Calc.tierLevel).join(' ') === 'beginner beginner intermediate advanced advanced',
    'The runner picks any lower tier, or one above at most; gain, spread and HR thresholds use tiers 1–2 / 3 / 4–5 as beginner / intermediate / advanced');
  ok(Calc.doublesOk(5, 360, 6, false) && !Calc.doublesOk(5, 359, 6, false) && !Calc.doublesOk(4, 500, 7, false) && !Calc.doublesOk(5, 500, 5, false) && !Calc.doublesOk(5, 500, 6, true),
    'Double threshold offered only at tier 5, with ≥ 6 h a week now, a plan of ≥ 6 runs and no recent injury');
  // Plan side: week-1 tempo minutes ≤ 10 % of the current weekly time; warning when week 1 runs > 30 % above it
  var t1 = function (p) { return p.weeks[0].sessions.filter(function (s) { return s.type === 'T'; }).map(function (s) { return s.thresholdMin + '/' + s.repSec / 60; }); };
  var pCur = mk({ tier: 3, weeklyMin: 90 }), pFree = mk({ tier: 3 }), pBig = mk({ tier: 3, weeklyMin: 400 });
  var curOk = pCur.weeks[0].sessions.filter(function (s) { return s.type === 'T'; }).every(function (s) { return s.thresholdMin <= 9 + s.repSec / 60 / 2 + 0.01; });
  ok(curOk && JSON.stringify(pBig.weeks) === JSON.stringify(pFree.weeks) && JSON.stringify(t1(pCur)) !== JSON.stringify(t1(pFree)) && !Plan.check(pCur, pCur.inp).length,
    'Week-1 tempo at most 10 % of the current weekly time (1 h 30 → 9′, within half a rep); a large volume changes nothing (17′); every check passes',
    t1(pCur).join(', ') + ' vs ' + t1(pFree).join(', '));
  var above = function (p) { return p.warnings.filter(function (w) { return w.code === 'aboveCurrent'; })[0]; };
  var aw = above(mk({ runs: 4, weeklyMin: 60 })), aw2r = above(mk({ runs: 2, raceKey: '10k', weeklyMin: 40 }));
  ok(aw && aw.runs === 4 && aw.run > 78 && aw.cur === 60 && aw2r && aw2r.runs === 2 && !above(mk({ runs: 4, weeklyMin: 150 })) && !above(mk({ runs: 4, weeklyMin: 220 })) && !above(mk({ runs: 4 })),
    'Week 1 more than 30 % above the current weekly time even with 30′ easy runs (F36): a warning (one run fewer, or go gradually at 2 runs); none when the plan fits or when the volume is unknown',
    aw ? 'week 1 ' + aw.run + ' min (' + aw.runs + ' runs) vs ' + aw.cur : 'none');

  /* ---------- F36: quality capped by tier, easy runs by tier, start near the current volume ---------- */
  section('F36 Start near the current volume');
  var cq = Plan.capQuality, six = Plan.TEMPLATES['6A'].seq;
  var typesOf = function (m) { return m.map(function (x) { return x ? x[0] : '-'; }).join(''); };
  ok(typesOf(cq(six, 2).map) === '-TEEETL' && typesOf(cq(six, 3).map) === '-TETETL' && typesOf(cq(Plan.TEMPLATES['6B'].seq, 2).map) === '-TEEEXL' &&
    typesOf(cq(Plan.TEMPLATES['2T'].seq, 2).map) === typesOf(Plan.TEMPLATES['2T'].seq),
    'Quality days: 2 at most at tiers 1–2, 3 above; the day closest before the long run stays (race pace), then the furthest from it');
  var nT = function (p, i) { return p.weeks[i].sessions.filter(function (s) { return Plan.isQ(s.type); }).length; };
  var t2six = mk({ runs: 6, tier: 2 }), t3six = mk({ runs: 6, tier: 3 }), t1seven = mk({ runs: 7, tier: 1 });
  ok(nT(t2six, 0) === 2 && nT(t3six, 0) === 3 && nT(t1seven, 0) === 2 && !Plan.check(t2six, t2six.inp).length && !Plan.check(t1seven, t1seven.inp).length,
    '6 runs: 2 quality sessions at tier 2, 3 at tier 3; 7 runs at tier 1: 2; the plans pass every check');
  var eOf = function (p, i) { return p.weeks[i].sessions.filter(function (s) { return s.type === 'E'; }).map(function (s) { return s.dur; }); };
  var e1 = mk({ runs: 5, tier: 1 }), e2 = mk({ runs: 5, tier: 2 }), e3 = mk({ runs: 5, tier: 3 });
  ok(eOf(e1, 0)[0] === 30 && eOf(e2, 0)[0] === 35 && eOf(e3, 0)[0] === 45 && Math.max.apply(null, eOf(e1, 11)) === 45 && Math.max.apply(null, eOf(e2, 11)) === 50 && Math.max.apply(null, eOf(e3, 11)) === 60,
    'Easy runs by tier: 30 → 45′ (tier 1), 35 → 50′ (tier 2), 45 → 60′ (tiers 3–5), through the general phase',
    [e1, e2, e3].map(function (p) { return eOf(p, 0)[0] + '→' + Math.max.apply(null, eOf(p, 11)); }).join(' / '));
  var v45 = vdotOf('10k', '45:00'), c20 = Calc.weekMinOf(20, v45), c35 = Calc.weekMinOf(35, v45);
  var w1of = function (p) { return p.weeks.filter(function (w) { return w.phase !== 'race'; })[0]; };
  var r46 = mk({ runs: 6, tier: 4, weeks: 8, weeklyMin: c35, longRun: 75 }), r25 = mk({ runs: 5, tier: 2, weeks: 8, weeklyMin: c20, longRun: 45 }),
    r26 = mk({ runs: 6, tier: 2, weeks: 8, weeklyMin: c20, longRun: 45 }), r43 = mk({ runs: 3, tier: 4, weeks: 8, weeklyMin: c35, longRun: 75 });
  var nQ = function (p) { return p.weeks.map(function (w) { return w.sessions.filter(function (s) { return Plan.isQ(s.type); }).length; }).join(''); };
  var allRuns = function (p, n) { return p.weeks.every(function (w) { return w.phase === 'race' || w.runs === n; }) && !p.weeks.some(function (w) { return w.levelUp; }); };
  var warned = function (p) { return p.warnings.some(function (w) { return w.code === 'aboveCurrent'; }); };
  ok(allRuns(r46, 6) && nQ(r46).charAt(0) === '3' && r46.ramp && r46.ramp.eStart < 45 && allRuns(r25, 5) && r25.ramp.eStart === 30 && warned(r25) && allRuns(r26, 6) && nQ(r26).charAt(0) === '2' &&
    !r43.ramp && !warned(r43) && !Plan.check(r46, r46.inp).length && !Plan.check(r25, r25.inp).length && !Plan.check(r26, r26.inp).length,
    'The plan runs the chosen number of runs from week 1 (no run fewer, no tempo turned into an easy run); week 1 over 1.3 × the current volume: only shorter easy runs (down to 30′), else the warning; a plan that fits is unchanged',
    [r46, r25, r26].map(function (p) { var w = w1of(p); return w.runs + ' runs ' + Math.round(w.runMin) + '′ E' + p.ramp.eStart + (warned(p) ? ' ⚠' : ''); }).join(' / ') + ' (cap ' + Math.round(1.3 * c35) + ' / ' + Math.round(1.3 * c20) + '′)');
  // More runs never give fewer threshold minutes
  var workOf = function (p) { return p.weeks.reduce(function (a, w) { return a + w.workMin; }, 0); }, monoBad = [];
  [8, 16].forEach(function (wk) {
    [1, 2, 3, 4, 5].forEach(function (tr) {
      [20, 35, 50].forEach(function (km) {
        var cm = Calc.weekMinOf(km, v45), ws = [3, 4, 5, 6, 7].map(function (r) { return workOf(mk({ runs: r, tier: tr, weeks: wk, weeklyMin: cm, longRun: km > 20 ? 75 : 45 })); });
        if (!ws.every(function (x, i) { return !i || x >= ws[i - 1] - 5; })) monoBad.push(wk + 'w tier ' + tr + ' ' + km + ' km: ' + ws.map(Math.round).join(' / '));
      });
    });
  });
  ok(!monoBad.length, 'More runs a week never give fewer threshold minutes (3 → 7 runs, 30 plans from 20, 35 and 50 km a week)', monoBad.join(' | '));
  // A level-up on an absorption week keeps the +10 % on the week before (it used to lift every limit for 2 weeks)
  var luA = mk({ runs: 5, tier: 3, weeks: 8, levelUps: [{ from: Plan.iso(Plan.addDays(D, -7 * 4 - 6)), prev: { runs: 4, option: 'A', avail: [true, true, true, true, true, true, true], rotation: 0 } }] });
  var wA = luA.weeks.filter(function (w) { return w.levelUp; })[0], wB = luA.weeks[wA.index - 2];
  ok(wA.assim && wA.load <= wB.load * 1.1 + 1e-6 && luA.weeks[wA.index].load <= wB.load * 1.1 * 1.1 + 1e-6,
    'One more run on an absorption week: still at most +10 % on the week before, and the week after too',
    Math.round(wB.load) + ' → ' + Math.round(wA.load) + ' → ' + Math.round(luA.weeks[wA.index].load));
  var assimOk = [1, 2, 3, 4, 5].every(function (tr) {
    return [3, 4, 5, 6].every(function (r) {
      return [8, 12, 16].every(function (wk) {
        var p = mk({ runs: r, tier: tr, weeks: wk, weeklyMin: c20, longRun: 45 }), prev = null, okA = true;
        p.weeks.forEach(function (w) { if (w.phase === 'race' || w.firstDay !== w.start) return; if (w.assim && prev !== null && w.load > prev * 1.1 + 1e-6) okA = false; if (!w.assim) prev = w.load; });
        return okA && !Plan.check(p, p.inp).length;
      });
    });
  });
  ok(assimOk, 'An absorption week is at most 10 % heavier than the week before (it used to spring back after a level-up week: +24 %); 60 plans from 20 km a week pass every check');
  ok([1, 2, 3, 4, 5].map(function (t) { return Plan.longPlan(16, 'half', t, 0).start; }).join(' ') === '45 50 60 60 60' && Plan.longPlan(16, 'half', 2, 70).start === 70,
    'First long run without a recent one: 45 / 50 / 60 / 60 / 60′ by tier; with one, the recent long run');

  /* ---------- F37: same version on every device ---------- */
  section('F37 Version stamp');
  var vs = Array.prototype.map.call(document.querySelectorAll('script[src^="js/"], link[href^="style.css"]'), function (el) {
    var m = /[?&]v=([^&]+)/.exec(el.getAttribute('src') || el.getAttribute('href')); return m ? m[1] : '';
  });
  ok(vs.length >= 7 && vs.every(function (x) { return x && x === vs[0]; }),
    'Every css / js file of this page carries the same ?v= stamp (index.html: the same, and APP_RELEASE in app.js)', vs[0] + ' × ' + vs.length);

  /* ---------- F48: contact, privacy, usage counts ---------- */
  section('F48 Settings and privacy');
  var cf = window.T2R_CONFIG || {};
  ok(!!String(cf.publisher || '').trim(), 'config.js names the person responsible for the data (Privacy)', cf.publisher);
  ok([cf.contactUrl, cf.statsUrl].every(function (u) { return u === '' || /^https:\/\/[^\s]+$/.test(u); }) && cf.statsLocal === false,
    'Contact and count addresses are empty (feature off) or start with https://; visits on this computer are not counted');
  ok(!/@/.test(JSON.stringify(cf)), 'No email address in config.js');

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
