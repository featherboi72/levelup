'use strict';
/* logic: calendar expansion, planner, grades, habits, mission, XP, iCalendar */

/* ---------- grades (German: 1 best, 6 worst) ---------- */
const GRADE_TYPES = ['Written exam', 'Oral participation', 'Homework', 'Project', 'Presentation', 'Quiz', 'Other'];
function parseGrade(v) {
  const t = String(v).trim().replace(',', '.');
  const m = t.match(/^([1-6])([+-])$/);
  const n = m ? +m[1] + (m[2] === '+' ? -0.3 : 0.3) : Number(t);
  if (t === '' || !isFinite(n) || n < 0.7 || n > 6) return null;
  return Math.round(n * 100) / 100;
}
const weightedAvg = list => { const w = list.reduce((a, g) => a + +g.weight, 0); return w ? list.reduce((a, g) => a + g.value * g.weight, 0) / w : null; };
function subjectAvg(sub, grades = S().grades) {
  const mine = grades.filter(g => g.subjectId === sub.id);
  const written = weightedAvg(mine.filter(g => g.type === 'Written exam'));
  const other = weightedAvg(mine.filter(g => g.type !== 'Written exam'));
  if (written == null) return other;
  if (other == null) return written;
  const w = sub.wWritten / 100;
  return written * w + other * (1 - w);
}
function gradeOverview() {
  const rows = S().subjects.map(s => ({ s, a: subjectAvg(s) })).filter(r => r.a != null);
  const w = rows.reduce((a, r) => a + +r.s.weight, 0);
  const overall = w ? rows.reduce((a, r) => a + r.a * r.s.weight, 0) / w : null;
  const sorted = [...rows].sort((a, b) => a.a - b.a);
  return { rows: sorted, overall, best: sorted[0], weakest: sorted.length > 1 ? sorted[sorted.length - 1] : null };
}
/* change in subject average caused by the latest grade; negative = improvement */
function gradeTrend(sub) {
  const mine = S().grades.filter(g => g.subjectId === sub.id).sort((a, b) => a.date.localeCompare(b.date));
  if (mine.length < 2) return 0;
  return subjectAvg(sub, mine) - subjectAvg(sub, mine.slice(0, -1));
}
const fmtG = n => n == null ? '–' : n.toFixed(2).replace('.', ',');
const subName = id => byId('subjects', id)?.name || 'Subject';

/* ---------- calendar ---------- */
function occursOn(e, date) {
  if (date < e.date || (e.exdates || []).includes(date)) return false;
  const span = e.endDate ? diffDays(e.date, e.endDate) : 0;
  const r = e.repeat || 'none';
  if (r === 'none') return diffDays(e.date, date) <= span;
  if (e.until && date > e.until) return false;
  const n = diffDays(e.date, date), a = parseD(e.date), b = parseD(date), iv = e.interval || 1;
  if (r === 'daily') return n % iv === 0 && (!e.count || n / iv < e.count);
  if (r === 'weekly' || r === 'biweekly') {
    const step = r === 'biweekly' ? 2 : iv;
    const days = e.byday?.length ? e.byday : [dow(e.date)];
    const inWeek = d => days.includes(dow(d)) && Math.floor((diffDays(e.date, d) + dow(e.date)) / 7) % step === 0;
    if (!inWeek(date)) return false;
    if (e.count) {
      let c = 0;
      for (let d = e.date; d <= date; d = addDays(d, 1)) if (inWeek(d)) c++;
      return c <= e.count;
    }
    return true;
  }
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (r === 'monthly') return a.getDate() === b.getDate() && months % iv === 0 && (!e.count || months / iv < e.count);
  if (r === 'yearly') return a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && (!e.count || months / 12 < e.count);
  return false;
}
const isHoliday = d => S().holidays.some(h => d >= h.from && d <= h.to);
const dayType = d => isHoliday(d) ? 'Holiday' : dow(d) > 4 ? 'Weekend' : S().timetable.some(t => +t.day === dow(d)) ? 'School' : 'Free';
const sleepPrefs = d => {
  const p = S().profile;
  const k = isHoliday(d) ? 'Holiday' : dow(d) > 4 ? 'Weekend' : 'School';
  return { wake: p['wake' + k], bed: p['bed' + k] };
};
const FB_LABEL = { outdoor: 'Football training', indoor: 'Hallentraining', match: 'Match', tournament: 'Tournament' };

/* all fixed commitments of a day, from every module */
function commitments(date) {
  const out = [];
  if (!isHoliday(date)) {
    const lessons = S().timetable.filter(t => +t.day === dow(date)).sort((a, b) => a.start.localeCompare(b.start));
    if (lessons.length) out.push({ title: 'School', cat: 'school', start: lessons[0].start, end: lessons.map(l => l.end).sort().pop(), detail: lessons.map(l => l.subject).join(', ') });
  }
  S().events.filter(e => occursOn(e, date)).forEach(e => out.push({ title: e.title, cat: e.cat, start: e.allDay ? '' : e.start, end: e.allDay ? '' : e.end, detail: e.location || '', eventId: e.id }));
  const records = S().football.filter(f => f.date === date);
  records.filter(f => f.attended !== 'No').forEach(f => out.push({ title: (FB_LABEL[f.kind] || 'Football') + (f.opponent ? ' · ' + f.opponent : ''), cat: f.kind === 'match' || f.kind === 'tournament' ? 'match' : 'football', start: f.arrive || f.start || '', end: f.end || (f.start ? toTime(toMin(f.start) + 90) : ''), detail: f.location || '', fbId: f.id, tour: f.tournamentId }));
  S().fbSchedule.filter(f => +f.day === dow(date) && f.season === S().profile.season).forEach(f => {
    if (!records.some(r => r.kind === f.season && r.start === f.start))
      out.push({ title: FB_LABEL[f.season], cat: 'football', start: f.start, end: f.end, detail: f.location || '' });
  });
  S().gymPlan.filter(g => +g.day === dow(date) && g.name && !/^rest/i.test(g.name)).forEach(g =>
    out.push({ title: 'Gym · ' + g.name, cat: 'gym', start: g.time || '', end: g.time ? toTime(toMin(g.time) + (+g.duration || 60)) : '', detail: g.exercises || '' }));
  return out.sort((a, b) => (a.start || '').localeCompare(b.start || ''));
}
function conflicts(date) {
  const t = commitments(date).filter(c => c.start && c.end), out = [];
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) {
    const a = t[i], b = t[j];
    if ((a.fbId && b.tour === a.fbId) || (b.fbId && a.tour === b.fbId)) continue; // game inside its tournament
    if (toMin(b.start) < toMin(a.end) && toMin(a.start) < toMin(b.end)) out.push([a, b]);
  }
  return out;
}

/* full day plan: commitments plus routines, meals, homework and recovery */
function dayPlan(date) {
  const p = S().profile, fixed = commitments(date), { wake, bed } = sleepPrefs(date);
  const plan = fixed.map(c => ({ ...c, fixed: true }));
  const busy = fixed.filter(c => c.start && c.end).map(c => [toMin(c.start), toMin(c.end)]);
  const sporty = fixed.filter(c => ['football', 'match', 'gym'].includes(c.cat) && c.start && !c.tour);
  sporty.forEach(c => busy.push([toMin(c.start) - 30 - +p.travelMin, toMin(c.start)]));
  const bedMin = toMin(bed) <= toMin(wake) ? 1440 + toMin(bed) : toMin(bed);
  const add = (title, min, len, detail = '', exact = false) => {
    let t = exact ? min : null;
    if (!exact) for (let x = min; x + len <= bedMin; x += 15) if (!busy.some(([a, b]) => x < b && a < x + len)) { t = x; break; }
    if (t == null) return;
    busy.push([t, t + len]);
    plan.push({ title, start: toTime(t), end: toTime(t + len), detail });
  };
  const w = toMin(wake);
  add('Wake up', w, 15, '', true);
  add('Morning routine', w + 15, 30, '', true);
  add('Breakfast', w + 45, 20);
  sporty.forEach(c => {
    add('Prepare and travel', toMin(c.start) - 30 - +p.travelMin, 30 + +p.travelMin, c.title, true);
    if (c.end) add('Recovery: eat, drink, shower', toMin(c.end) + +p.travelMin, 30);
  });
  const school = fixed.find(c => c.cat === 'school');
  add('Lunch', school ? Math.max(toMin(school.end), 720) : 750, 30);
  const hw = S().homework.filter(h => !h.done && h.due >= date && diffDays(date, h.due) <= 2);
  if (hw.length) add('Homework', toMin(p.homeworkTime), Math.min(90, hw.reduce((a, h) => a + (+h.min || 30), 0)), hw.map(h => `${subName(h.subjectId)}: ${h.title}`).join(' · '));
  add('Dinner', 1140, 40);
  add('Free time', 1170, 60);
  add('Prepare for tomorrow', bedMin - 45, 20);
  plan.push({ title: 'Sleep', start: bed, end: '', cat: 'sleep', last: true });
  const key = x => x.last ? 3000 : x.start ? toMin(x.start) : -1;
  return plan.sort((a, b) => key(a) - key(b));
}
const loadHours = date => commitments(date).filter(c => c.start && c.end && !c.tour).reduce((a, c) => a + Math.max(0, toMin(c.end) - toMin(c.start)), 0) / 60;

/* ---------- study planner ---------- */
function planStudy(exam) {
  const t0 = today();
  S().events = S().events.filter(e => !(e.source === 'auto' && e.examId === exam.id && e.date >= t0));
  const left = diffDays(t0, exam.date);
  if (left > 0 && +exam.prep < 100) {
    const want = Math.max(1, Math.round((+exam.difficulty + 1) * (1 - exam.prep / 100 * 0.6)));
    const topics = String(exam.topics || '').split(/[,\n]/).map(t => t.trim()).filter(Boolean);
    const window = lastDays(Math.min(left, 14), addDays(exam.date, -1)).reverse();
    const scored = window.map((d, i) => ({ d, score: loadHours(d) * 2 + i * 0.6 + S().events.filter(e => e.source === 'auto' && e.date === d).length * 5 }))
      .sort((a, b) => a.score - b.score).slice(0, want).sort((a, b) => a.d.localeCompare(b.d));
    scored.forEach(({ d }, i) => {
      const len = +exam.difficulty >= 4 ? 45 : 30;
      const busy = commitments(d).filter(c => c.start && c.end).map(c => [toMin(c.start) - 30, toMin(c.end) + 30]);
      let t = toMin(isHoliday(d) || dow(d) > 4 ? '10:30' : '15:30');
      if (d === t0) { const n = new Date(); t = Math.max(t, Math.ceil((n.getHours() * 60 + n.getMinutes() + 15) / 15) * 15); }
      while (t < 1260 && busy.some(([a, b]) => t < b && a < t + len)) t += 15;
      if (t >= 1260) return;
      S().events.push({ id: uid(), source: 'auto', examId: exam.id, cat: 'study', date: d, start: toTime(t), end: toTime(t + len), repeat: 'none', title: `Study ${subName(exam.subjectId)}${topics.length ? ': ' + topics[i % topics.length] : ''}` });
    });
  }
  Store.save('events');
}
const upcomingExams = () => S().exams.filter(e => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
const examPriority = e => (+e.difficulty) * (1 - e.prep / 130) / Math.max(1, diffDays(today(), e.date));

/* ---------- habits ---------- */
const habitDue = (h, d) => h.freq === 'days' ? (h.days || []).includes(dow(d)) : true;
const habitEntry = (h, d) => S().habitLog[d]?.[h.id];
function setHabit(h, d, entry) {
  const log = S().habitLog;
  log[d] = log[d] || {};
  if (entry) log[d][h.id] = entry; else delete log[d][h.id];
  Store.save('habitLog');
}
function streak(h) {
  let n = 0, d = today();
  if (h.freq === 'weekly') {
    let start = addDays(d, -dow(d));
    for (let i = 0; i < 104; i++, start = addDays(start, -7)) {
      const c = lastDays(7, addDays(start, 6)).filter(x => habitEntry(h, x)?.done).length;
      if (c >= (+h.target || 1)) n++; else if (i) break;
    }
    return n;
  }
  if (!habitEntry(h, d)) d = addDays(d, -1); // today is still open
  for (let i = 0; i < 730; i++, d = addDays(d, -1)) {
    if (!habitDue(h, d)) continue;
    if (habitEntry(h, d)?.done) n++; else break;
  }
  return n;
}
/* rate over the days since the habit was created; done = completed (or avoided); today only counts once logged */
function habitRate(h, days) {
  const valid = days.filter(d => d <= today() && d >= (h.created || d) && habitDue(h, d) && (d < today() || habitEntry(h, d)));
  if (!valid.length) return null;
  const done = valid.filter(d => habitEntry(h, d)?.done).length;
  if (h.freq === 'weekly') return Math.min(1, done / Math.max(1, (+h.target || 1) * valid.length / 7));
  return done / valid.length;
}

/* ---------- daily mission: 3–7 tasks, fewer on busy days ---------- */
const CHALLENGES = [
  ['Psychology', 'Look up the spacing effect and explain it to someone', 10], ['Science', 'Find out why the sky is blue and write 3 sentences', 10],
  ['History', 'Read about one event from this week in history', 10], ['Geography', 'Learn 5 capitals you do not know yet', 10],
  ['Technology', 'Find out how your phone knows where it is', 10], ['Programming', 'Write one tiny program or finish one coding exercise', 20],
  ['Finance', 'Learn how compound interest works and calculate one example', 15], ['Economics', 'Explain supply and demand with a supermarket example', 10],
  ['Philosophy', 'Think about: what makes a promise worth keeping?', 10], ['Communication', 'Ask someone an open question and listen without interrupting', 10],
  ['Critical thinking', 'Check one claim you saw online using two sources', 15], ['General knowledge', 'Watch or read one short explainer on a new topic', 10],
  ['Languages', 'Learn 5 new English words and use each in a sentence', 10]
];
const challengeFor = d => CHALLENGES[Math.floor(parseD(d) / 864e5) % CHALLENGES.length];
/* how many medium tasks today: 1 after a fully completed day, 2 after two or more in a row */
function mediumCount(date) {
  let n = 0;
  for (let d = addDays(date, -1); n < 2; d = addDays(d, -1)) {
    const tasks = S().mission[d];
    if (!tasks?.length || !tasks.every(t => t.done)) break;
    n++;
  }
  return n;
}
/* tasks are small on purpose; a few become medium after a complete day, never on a very full one */
function buildMission(date) {
  const load = loadHours(date);
  const max = load >= 9 ? 3 : load >= 7 ? 4 : 5;
  const tasks = [];
  const add = (text, kind, ref, medium) => { if (tasks.length < max) tasks.push({ id: uid(), text, kind, ref, medium, lvl: medium ? 2 : 1, done: false, auto: true }); };
  S().homework.filter(h => !h.done && diffDays(date, h.due) <= 2).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 2)
    .forEach(h => add(`Homework ${subName(h.subjectId)}: ${h.title}`, 'homework', h.id));
  const ex = upcomingExams().filter(e => diffDays(date, e.date) > 0 && diffDays(date, e.date) <= 14).sort((a, b) => examPriority(b) - examPriority(a))[0];
  if (ex) add(`Study ${subName(ex.subjectId)} for 10 minutes (exam ${fmtD(ex.date)})`, 'study');
  commitments(date).filter(c => ['football', 'match', 'gym'].includes(c.cat) && !c.tour).slice(0, 2).forEach(c => add(`${c.title}${c.start ? ' at ' + c.start : ''}`, 'sport'));
  add('Drink a glass of water after school or lunch', 'water');
  const [topic, text, min] = challengeFor(date);
  if (load < 8) add(`${topic}: ${text} (${Math.min(min, 10)} min)`, 'learn');
  S().goals.filter(g => g.horizon === 'Daily' && goalProgress(g) < 100).forEach(g => add(g.title, 'goal'));
  if (load < 7) add('Read 3 pages', 'read');
  add('Pack your bag for tomorrow', 'prep');
  if (tasks.length < 3) add('Help someone at home with one small thing', 'family');

  const want = load >= 9 ? 0 : mediumCount(date);
  const harder = {
    study: () => `Study ${subName(ex.subjectId)} for 25 minutes (exam ${fmtD(ex.date)})`,
    read: () => 'Read 10 pages', learn: () => `${topic}: ${text}, then write 3 sentences about it (20 min)`,
    prep: () => 'Tidy your desk and pack your bag for tomorrow (15 min)'
  };
  let made = 0;
  for (const kind of ['study', 'learn', 'read', 'prep']) {
    const t = tasks.find(x => x.kind === kind);
    if (made < want && t) { Object.assign(t, { text: harder[kind](), medium: true, lvl: 2 }); made++; }
  }
  // a full list may hold only one task that can grow, so add another medium one
  for (const text of ['Tidy your room for 20 minutes', 'Help at home for 20 minutes']) {
    if (made < want && tasks.length < 7) { tasks.push({ id: uid(), text, kind: 'extra', medium: true, lvl: 2, done: false, auto: true }); made++; }
  }
  return tasks;
}
/* stored once per day; before setup it is only kept in memory */
function mission(date = today()) {
  if (date === today() && S().mission[date]?.some(t => t.auto && !t.lvl)) refreshMission(); // list made by an older version
  if (!S().mission[date]) { S().mission[date] = buildMission(date); if (S().profile.setupDone) Store.save('mission'); }
  return S().mission[date];
}
/* after the schedule changes: keep finished and own tasks, refresh the rest */
function refreshMission() {
  const t = today(), keep = (S().mission[t] || []).filter(x => x.done || !x.auto);
  const fresh = buildMission(t).filter(n => !keep.some(k => k.text === n.text || (n.ref && k.ref === n.ref)));
  S().mission[t] = keep.concat(fresh).slice(0, Math.max(keep.length, buildMission(t).length));
  Store.save('mission');
}

/* ---------- goals ---------- */
const milestones = g => String(g.milestones || '').split('\n').map(t => t.trim()).filter(Boolean);
function goalProgress(g) {
  const m = milestones(g);
  return m.length ? Math.round((g.doneMs || []).filter(x => m.includes(x)).length / m.length * 100) : +g.progress || 0;
}

/* ---------- XP: derived from real entries, capped per day to avoid rewarding overwork ---------- */
const DAY_CAP = 120;
function xpByDay() {
  const x = {}, add = (d, n) => { if (d && d <= today()) x[d] = (x[d] || 0) + n; };
  Object.entries(S().mission).forEach(([d, t]) => t.forEach(i => i.done && add(d, 15)));
  Object.entries(S().habitLog).forEach(([d, h]) => Object.values(h).forEach(e => e.done && add(d, 10)));
  S().homework.forEach(h => h.done && add(h.doneDate, 20));
  S().studyLog.forEach(s => add(s.date, Math.min(40, Math.round(s.min / 2))));
  S().readLog.forEach(r => add(r.date, Math.min(20, +r.pages)));
  S().football.forEach(f => f.attended === 'Yes' && add(f.date, 30));
  S().workouts.forEach(w => w.sets?.length && add(w.date, 30));
  S().social.forEach(s => add(s.date, 10));
  S().challenges.forEach(c => add(c.date, 10));
  Object.keys(x).forEach(d => x[d] = Math.min(DAY_CAP, x[d]));
  return x;
}
function level() {
  const total = Object.values(xpByDay()).reduce((a, b) => a + b, 0);
  let lvl = 1, need = 200, rest = total;
  while (rest >= need) { rest -= need; lvl++; need += 50; }
  return { total, lvl, into: rest, need };
}
function achievements() {
  const count = (a, f = () => true) => a.filter(f).length;
  const habitDone = Object.values(S().habitLog).flatMap(Object.values).filter(e => e.done).length;
  return [
    ['First step', 'Complete one mission task', Object.values(S().mission).flat().filter(t => t.done).length, 1],
    ['Consistent', '25 habit check-ins', habitDone, 25], ['Habit builder', '100 habit check-ins', habitDone, 100],
    ['Homework hero', 'Finish 10 homework tasks', count(S().homework, h => h.done), 10],
    ['Deep focus', '10 hours of logged study', Math.floor(S().studyLog.reduce((a, s) => a + +s.min, 0) / 60), 10],
    ['Bookworm', 'Read 300 pages', S().readLog.reduce((a, r) => a + +r.pages, 0), 300],
    ['Team player', 'Attend 10 football sessions', count(S().football, f => f.attended === 'Yes'), 10],
    ['Strong start', 'Log 10 workouts', count(S().workouts, w => w.sets?.length), 10],
    ['Good company', '10 moments with family or friends', count(S().social), 10],
    ['Reflective', '7 journal entries', count(S().journal), 7]
  ].map(([name, desc, have, need]) => ({ name, desc, have: Math.min(have, need), need, got: have >= need }));
}

/* ---------- sleep ---------- */
const sleepHours = s => ((toMin(s.wake) - toMin(s.bed) + 1440) % 1440) / 60;
function sleepStats(days) {
  const l = S().sleep.filter(s => days.includes(s.date));
  if (!l.length) return null;
  const beds = l.map(s => (toMin(s.bed) + 720) % 1440), m = avg(beds);
  return { n: l.length, hours: avg(l.map(sleepHours)), spread: Math.round(Math.sqrt(avg(beds.map(b => (b - m) ** 2)))) };
}

/* ---------- iCalendar (Apple Calendar .ics) ---------- */
function icsDate(v) {
  const m = v.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?/);
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: '' };
  const d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
  return { date: ymd(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
function parseICS(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const un = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  const out = [], overrides = [];
  let cur = null, depth = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { cur = { exdates: [] }; depth = 0; continue; }
    if (!cur) continue;
    if (line.startsWith('BEGIN:')) { depth++; continue; }
    if (depth) { if (line.startsWith('END:')) depth--; continue; }
    if (line === 'END:VEVENT') {
      if (cur.override) overrides.push(cur);
      if (cur.date && !cur.cancelled) out.push(cur);
      cur = null; continue;
    }
    const i = line.indexOf(':');
    if (i < 0) continue;
    const key = line.slice(0, i).split(';')[0], val = line.slice(i + 1);
    if (key === 'SUMMARY') cur.title = un(val);
    else if (key === 'LOCATION') cur.location = un(val);
    else if (key === 'UID') cur.uid = val;
    else if (key === 'STATUS' && val === 'CANCELLED') cur.cancelled = true;
    else if (key === 'DTSTART') { const d = icsDate(val); if (d) { cur.date = d.date; cur.start = d.time; cur.allDay = !d.time; } }
    else if (key === 'DTEND') { const d = icsDate(val); if (d) { cur.end = d.time; cur.endDate = d.time ? d.date : addDays(d.date, -1); } }
    else if (key === 'EXDATE') val.split(',').forEach(v => { const d = icsDate(v); if (d) cur.exdates.push(d.date); });
    else if (key === 'RECURRENCE-ID') cur.override = icsDate(val)?.date;
    else if (key === 'RRULE') {
      const r = Object.fromEntries(val.split(';').map(x => x.split('=')));
      cur.repeat = (r.FREQ || '').toLowerCase();
      if (r.INTERVAL) cur.interval = +r.INTERVAL;
      if (r.COUNT) cur.count = +r.COUNT;
      if (r.UNTIL) cur.until = icsDate(r.UNTIL)?.date;
      if (r.BYDAY && cur.repeat === 'weekly') cur.byday = r.BYDAY.split(',').map(x => ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(x.slice(-2)));
    }
  }
  overrides.forEach(o => out.filter(e => e.uid === o.uid && !e.override).forEach(e => e.exdates.push(o.override)));
  return out.map(({ override, cancelled, ...e }) => {
    if (e.endDate && e.endDate <= e.date) delete e.endDate;
    if (e.repeat && e.repeat !== 'none') delete e.endDate;
    return { ...e, title: e.title || 'Event', repeat: e.repeat || 'none' };
  });
}
function buildICS(events) {
  const q = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const dt = (d, t) => d.replace(/-/g, '') + 'T' + t.replace(':', '') + '00';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LevelUp//EN', 'CALSCALE:GREGORIAN'];
  events.forEach(e => {
    L.push('BEGIN:VEVENT', 'UID:' + (e.uid || e.id + '@levelup'), 'DTSTAMP:' + stamp, 'SUMMARY:' + q(e.title));
    if (e.allDay || !e.start) L.push('DTSTART;VALUE=DATE:' + e.date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDays(e.endDate || e.date, 1).replace(/-/g, ''));
    else {
      const end = e.end || toTime(toMin(e.start) + 60);
      L.push('DTSTART:' + dt(e.date, e.start), 'DTEND:' + dt(end < e.start ? addDays(e.date, 1) : e.date, end));
    }
    if (e.repeat && e.repeat !== 'none') {
      const f = e.repeat === 'biweekly' ? 'WEEKLY;INTERVAL=2' : e.repeat.toUpperCase();
      L.push('RRULE:FREQ=' + f + (e.until ? ';UNTIL=' + e.until.replace(/-/g, '') + (e.start ? 'T235959' : '') : ''));
    }
    if (e.location) L.push('LOCATION:' + q(e.location));
    if (e.start) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + q(e.title), 'TRIGGER:-PT' + (e.alarm || 30) + 'M', 'END:VALARM');
    L.push('END:VEVENT');
  });
  L.push('END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}
