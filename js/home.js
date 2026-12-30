'use strict';
/* dashboard, calendar, setup wizard */
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function todayProgress() {
  const t = today(), tasks = mission(t), habits = S().habits.filter(h => habitDue(h, t) && h.freq !== 'weekly');
  const total = tasks.length + habits.length;
  const done = tasks.filter(x => x.done).length + habits.filter(h => habitEntry(h, t)?.done).length;
  return { done, total, pct: total ? Math.round(done / total * 100) : 0 };
}
const planRows = date => dayPlan(date).map(p => row(esc(p.title), esc(p.detail || ''), p.eventId ? btn('Edit', 'event', p.eventId, 'ghost') : '', `<time>${p.start || 'All day'}</time>`)).join('');
function reminders() {
  const t = today(), out = [];
  [t, addDays(t, 1)].forEach(d => conflicts(d).forEach(([a, b]) => out.push(['Time conflict', `${fmtD(d)}: ${a.title} overlaps with ${b.title}`])));
  if (loadHours(t) >= 9) out.push(['Full day', 'Keep only the essentials today. Optional tasks can wait.']);
  S().homework.filter(h => !h.done && h.due < t).forEach(h => out.push(['Open homework', `${subName(h.subjectId)}: ${h.title}`]));
  S().people.filter(p => p.birthday).forEach(p => {
    let next = t.slice(0, 4) + p.birthday.slice(4);
    if (next < t) next = (+t.slice(0, 4) + 1) + p.birthday.slice(4);
    const n = diffDays(t, next);
    if (n <= 7) out.push(['Birthday', `${p.name} ${n === 0 ? 'today' : 'in ' + n + ' days'}`]);
  });
  if (commitments(addDays(t, 1)).some(c => c.cat === 'match')) out.push(['Match tomorrow', 'Pack your kit tonight and get to bed on time.']);
  if (parseD(t).getDay() === 0) out.push(['Sunday', 'Your weekly report is ready in the Coach.']);
  return out;
}

/* consecutive days with every mission task done (today counts once it is complete) */
function fullDays() {
  const full = d => S().mission[d]?.length && S().mission[d].every(t => t.done);
  let n = full(today()) ? 1 : 0;
  for (let d = addDays(today(), -1); full(d); d = addDays(d, -1)) n++;
  return n;
}
const nowMin = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const inText = m => m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h${m % 60 ? ' ' + m % 60 + ' min' : ''}`;
let FULL_PLAN = false;
LU.actions.fullPlan = () => { FULL_PLAN = !FULL_PLAN; render(); };
LU.actions.openDay = d => { CAL.date = d; TAB.calendar = 'Day'; location.hash = 'calendar'; };
function timeline(date) {
  const now = nowMin(), all = dayPlan(date);
  const upcoming = all.filter(p => !p.start || p.title === 'Sleep' || toMin(p.end || p.start) >= now);
  const list = FULL_PLAN ? all : upcoming.slice(0, 5);
  return `<ol class="timeline">${list.map(p => {
    const past = p.title !== 'Sleep' && p.start && toMin(p.end || p.start) < now;
    const live = p.start && p.end && toMin(p.start) <= now && now < toMin(p.end);
    return `<li class="${past ? 'past' : ''} ${live ? 'live' : ''} ${p.fixed ? 'fixed' : ''}"><time>${esc(p.start || 'All day')}</time><div><b>${esc(p.title)}</b>${p.detail ? `<span>${esc(p.detail)}</span>` : ''}</div></li>`;
  }).join('')}</ol><div class="btns">${btn(FULL_PLAN ? 'Show less' : 'Show full day', 'fullPlan', '', 'ghost')}${btn('Calendar', 'go', 'calendar', 'ghost')}</div>`;
}
function nextUp() {
  const now = nowMin(), plan = dayPlan(today()).filter(p => p.start);
  const live = plan.find(p => p.end && toMin(p.start) <= now && now < toMin(p.end));
  const next = plan.find(p => toMin(p.start) > now);
  const p = live || next;
  if (!p) return ['Time to rest', 'Your day is done', 'Sleep well and start fresh tomorrow.'];
  return [live ? `Now · until ${p.end}` : `Next · ${inText(toMin(p.start) - now)}`, p.title, p.detail || `${p.start}${p.end ? ' – ' + p.end : ''}`];
}
const QUICK = [['Water', 'water', '1', 'drop'], ['Meal', 'meal', '', 'nutrition'], ['Sleep', 'sleep', '', 'sleep'], ['Journal', 'journal', '', 'journal'], ['Focus', 'go', 'learn', 'learn']];
const navIcon = id => icon(NAV.find(n => n[0] === id)[2]);

LU.views.home = () => {
  const t = today(), p = S().profile, pr = todayProgress(), lv = level(), tasks = mission(t), streakDays = fullDays();
  const done = tasks.filter(x => x.done).length, allDone = tasks.length && done === tasks.length;
  const [label, title, detail] = nextUp();
  const week = lastDays(7, addDays(t, 6));
  const exams = upcomingExams().slice(0, 3);
  const sport = week.flatMap(d => commitments(d).filter(c => ['football', 'match', 'gym'].includes(c.cat)).map(c => ({ ...c, d }))).slice(0, 4);
  const habits = S().habits.filter(h => habitDue(h, t));
  const goals = S().goals.filter(g => goalProgress(g) < 100).slice(0, 3);
  const got = achievements().filter(a => a.got).slice(-3);
  const lastSleep = [...S().sleep].sort((a, b) => b.date.localeCompare(a.date))[0];
  const rem = reminders();
  const missing = [!habits.length && ['Habits', 'habits'], !exams.length && ['Exams', 'school'], !sport.length && ['Sport times', 'football'], !goals.length && ['Goals', 'growth']].filter(Boolean);

  return `<div class="brand"><img src="icons/logo.svg" alt="" width="30" height="30"><b>LEVEL UP</b></div><header class="home-head"><div><p class="eyebrow">${fmtD(t, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${greeting()}${p.name ? ', ' + esc(p.name) : ''}</h1></div>
    <button type="button" class="avatar" data-act="go" data-arg="settings" aria-label="Settings">${esc(p.name ? p.name[0].toUpperCase() : 'LU')}</button></header>
  <section class="hero-card">
    <div class="hero">${ring(pr.pct)}<div class="grow"><p class="eyebrow">Today</p><h3>${pr.done} of ${pr.total} done</h3>
      <p class="small muted">Level ${lv.lvl} · ${lv.total} XP</p>${bar(lv.into / lv.need * 100)}</div></div>
    <div class="stats"><div><b>${streakDays}</b><span>full days in a row</span></div><div><b>${S().water[t] || 0}</b><span>glasses of water</span></div><div><b>${lastSleep ? sleepHours(lastSleep).toFixed(1) + 'h' : '–'}</b><span>last sleep</span></div></div>
  </section>
  <section class="next"><p class="eyebrow">${esc(label)}</p><h3>${esc(title)}</h3><p>${esc(detail)}</p></section>
  <nav class="quick" aria-label="Quick add">${QUICK.map(([name, act, arg, ic]) => `<button type="button" data-act="${act}" data-arg="${arg}"><i>${ic === 'drop' ? icon('M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z') : navIcon(ic)}</i>${name}</button>`).join('')}</nav>
  ${p.setupDone ? '' : `<section class="card setup"><h3>Make it yours</h3><p class="muted">Add your school, training and sleep times. It takes a few minutes and every step can be skipped.</p><div class="btns">${btn('Set up my week', 'go', 'setup', 'pri')}</div></section>`}
  <div class="grid">` +
    card("Today's mission", `<div class="mission-bar">${bar(tasks.length ? done / tasks.length * 100 : 0)}<span>${done}/${tasks.length}</span></div>` +
      (allDone ? `<div class="win"><b>All done. Great work!</b><span>Tomorrow you get a small step up.</span></div>` : '') +
      (tasks.length ? tasks.map(x => row(esc(x.text), x.medium ? '<span class="chip mid">Medium</span>' : '', btn('✕', 'taskDel', x.id, 'ghost x'), check(x.done, 'task', x.id, x.text), x.done ? 'done' : '')).join('') : empty('No tasks. Enjoy the day.')) +
      `<div class="btns">${btn('+ Add task', 'taskAdd')}${btn('Rebuild', 'taskRebuild', '', 'ghost')}</div>`) +
    card("Today's plan", timeline(t)) +
    (rem.length ? card('Reminders', rem.map(([a, b]) => row(`<b class="warn">${a}</b>`, esc(b))).join('')) : '') +
    card('This week', `<div class="week">${week.map(d => { const c = commitments(d); return `<button type="button" data-act="openDay" data-arg="${d}" class="${d === t ? 'today' : ''}" aria-label="${fmtD(d)}, ${c.length} entries"><span>${DAYS[dow(d)].slice(0, 2)}</span><b>${+d.slice(8)}</b><i>${c.slice(0, 3).map(x => `<em class="${esc(x.cat)}"></em>`).join('')}</i></button>`; }).join('')}</div>` +
      (sport.length ? sport.map(c => row(esc(c.title), `${fmtD(c.d)} ${esc(c.start || '')}`)).join('') : '')) +
    (habits.length ? card('Habits today', habits.map(h => habitRow(h, t)).join('')) : '') +
    (exams.length ? card('Upcoming exams', exams.map(e => row(esc(subName(e.subjectId)), `${fmtD(e.date)} · in ${diffDays(t, e.date)} days${bar(e.prep)}`, `<span class="chip">${+e.prep}%</span>`)).join('')) : '') +
    (goals.length ? card('Current goals', goals.map(g => row(esc(g.title), `${esc(g.cat)}${bar(goalProgress(g))}`)).join('')) : '') +
    (got.length ? card('Recent achievements', got.map(a => row(a.name, a.desc, '<span class="chip mid">Unlocked</span>')).join('')) : '') +
    (missing.length ? card('Add to your dashboard', `<p class="small muted">These appear here once you add something.</p><div class="btns">${missing.map(([n, r]) => btn('+ ' + n, 'go', r)).join('')}</div>`) : '') +
    `</div>`;
};
const findTask = id => mission().find(x => x.id === id);
LU.actions.task = id => {
  const t = findTask(id); if (!t) return render();
  t.done = !t.done;
  if (t.kind === 'homework' && t.ref) { const h = byId('homework', t.ref); if (h) { h.done = t.done; h.doneDate = t.done ? today() : ''; Store.save('homework'); } }
  Store.save('mission'); render();
  if (t.done && mission().every(x => x.done)) celebrate();
};
function celebrate() {
  navigator.vibrate?.(60);
  const box = document.createElement('div');
  box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * 60}ms;background:${['#c6f65c', '#5ce1c6', '#8ea8ff', '#fff'][i % 4]}"></i>`).join('');
  document.body.append(box); setTimeout(() => box.remove(), 2200);
}
LU.actions.taskDel = id => { S().mission[today()] = mission().filter(x => x.id !== id); Store.save('mission'); render(); };
LU.actions.taskAdd = () => openForm('Add task for today', [{ k: 'text', label: 'Task', req: true }], {}, d => {
  if (mission().length >= 7) return 'Seven tasks is the limit. Remove one first.';
  mission().push({ id: uid(), text: d.text, done: false }); Store.save('mission');
});
LU.actions.taskRebuild = () => { refreshMission(); render(); toast('Mission updated'); };
LU.actions.water = n => { const t = today(); S().water[t] = Math.max(0, (S().water[t] || 0) + +n); Store.save('water'); render(); };

/* ---------- calendar ---------- */
const CAL = { date: null };
const EVENT_FIELDS = [
  { k: 'title', label: 'Title', req: true },
  { k: 'cat', label: 'Type', type: 'select', options: ['school', 'homework', 'study', 'exam', 'football', 'match', 'gym', 'meal', 'sleep', 'family', 'goal', 'free', 'other'] },
  { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'start', label: 'Start (empty = all day)', type: 'time' }, { k: 'end', label: 'End', type: 'time' },
  { k: 'repeat', label: 'Repeats', type: 'select', options: ['none', 'daily', 'weekly', 'biweekly', 'monthly', 'yearly'] },
  { k: 'until', label: 'Repeat until (optional)', type: 'date' }, { k: 'location', label: 'Location' }, { k: 'notes', label: 'Notes', type: 'textarea' }
];
LU.actions.event = id => editItem('events', id, 'event', EVENT_FIELDS, { date: CAL.date || today(), cat: 'other', repeat: 'none' }, () => refreshMission(), d => {
  if (d.start && !d.end) d.end = toTime(toMin(d.start) + 60);
  if (d.start && d.end <= d.start) return 'End must be after start.';
  d.allDay = !d.start;
  if (d.endDate && (d.endDate < d.date || d.repeat !== 'none')) delete d.endDate;
  d.source = d.source === 'auto' ? 'app' : d.source || 'app'; // an edited study session becomes yours
});
LU.actions.calPick = d => { CAL.date = d; render(); };
LU.actions.calMove = n => {
  const mode = tabOf('calendar', ['Day', 'Week', 'Month']), d = parseD(CAL.date);
  if (mode === 'Month') { d.setDate(1); d.setMonth(d.getMonth() + +n); CAL.date = ymd(d); }
  else CAL.date = addDays(CAL.date, +n * (mode === 'Week' ? 7 : 1));
  render();
};
LU.views.calendar = () => {
  CAL.date = CAL.date || today();
  const d = CAL.date, mode = tabOf('calendar', ['Day', 'Week', 'Month']);
  let body = '';
  if (mode === 'Month') {
    const first = d.slice(0, 8) + '01', start = addDays(first, -dow(first));
    body = card(fmtD(d, { month: 'long', year: 'numeric' }), `<div class="cal">${DAYS.map(x => `<span class="small muted">${x}</span>`).join('')}${Array.from({ length: 42 }, (_, i) => {
      const x = addDays(start, i);
      return `<button type="button" data-act="calPick" data-arg="${x}" class="${x === d ? 'sel' : ''} ${x === today() ? 'today' : ''} ${x.slice(0, 7) !== d.slice(0, 7) ? 'muted' : ''}" aria-label="${fmtD(x)}">${+x.slice(8)}${commitments(x).length ? '<span class="dot"></span>' : ''}</button>`;
    }).join('')}</div>`);
  }
  const clash = conflicts(d);
  const dayCard = card(`${fmtD(d)} · ${dayType(d)} day`, (clash.length ? clash.map(([a, b]) => `<p class="warn small">⚠ ${esc(a.title)} overlaps with ${esc(b.title)}</p>`).join('') : '') + planRows(d));
  if (mode === 'Day') body = dayCard;
  else if (mode === 'Month') body = `<div class="grid">${body}${dayCard}</div>`;
  else {
    const mon = addDays(d, -dow(d));
    body = `<div class="grid">${lastDays(7, addDays(mon, 6)).map(x => card(`${fmtD(x)}${x === today() ? ' · today' : ''}`, commitments(x).map(c => row(esc(c.title), esc(c.detail), c.eventId ? btn('Edit', 'event', c.eventId, 'ghost') : '', `<time>${c.start || 'All day'}</time>`)).join('') || empty('Free'))).join('')}</div>`;
  }
  return header('Calendar', '', `<div class="btns">${btn('‹', 'calMove', -1)}${btn('Today', 'calPick', today())}${btn('›', 'calMove', 1)}${btn('+ Event', 'event', '', 'pri')}</div>`) +
    tabsUI('calendar', ['Day', 'Week', 'Month'], mode) + body + '<br>' +
    card('Apple Calendar', `<p class="small muted">A web app cannot read or change the iPhone calendar by itself. These tools move events across, and you approve every change.</p><div class="btns">${btn('Import .ics file', 'icsImport')}${btn('Paste from Shortcuts', 'icsPaste')}${btn('Send to Apple Calendar', 'icsExport', '', 'pri')}${S().events.some(e => e.source === 'ics') ? btn('Remove imported', 'icsClear', '', 'del') : ''}</div>`);
};
function importEvents(list) {
  let added = 0, updated = 0;
  list.forEach(e => {
    if (e.uid?.endsWith('@levelup')) return; // our own export coming back
    const old = S().events.find(x => x.source === 'ics' && (e.uid ? x.uid === e.uid && (e.repeat !== 'none' || x.date === e.date) : x.title === e.title && x.date === e.date && x.start === e.start));
    if (old) { Object.assign(old, e); updated++; return; }
    const cat = /turnier|spiel\b|match/i.test(e.title) ? 'match' : /hallen|training|fu(ß|ss)ball/i.test(e.title) ? 'football' : /klausur|schulaufgabe|klassenarbeit|prüfung|exam/i.test(e.title) ? 'exam' : 'other';
    S().events.push({ ...e, id: uid(), source: 'ics', cat }); added++;
  });
  Store.save('events'); refreshMission(); render();
  toast(`${added} events added, ${updated} updated. Your own entries were not changed.`);
}
LU.actions.icsImport = () => pickFile('.ics,text/calendar', txt => { const l = parseICS(txt); l.length ? importEvents(l) : toast('No events found in that file'); });
LU.actions.icsPaste = () => openForm('Paste calendar events', [{ k: 'text', label: 'One per line: Title | 2027-01-12 17:30 | 2027-01-12 19:00 (or paste .ics text)', type: 'textarea', req: true }], {}, ({ text }) => {
  let list = [];
  if (text.includes('BEGIN:VEVENT')) list = parseICS(text);
  else list = text.split('\n').map(l => {
    const [title, a, b] = l.split('|').map(x => x?.trim());
    const m = a?.match(/^(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d))?/), n = b?.match(/(\d\d:\d\d)/);
    return title && m ? { title, date: m[1], start: m[2] || '', end: m[2] ? n?.[1] || toTime(toMin(m[2]) + 60) : '', allDay: !m[2], repeat: 'none' } : null;
  }).filter(Boolean);
  if (!list.length) return 'No events recognised. Check the format.';
  setTimeout(() => importEvents(list));
});
LU.actions.icsClear = () => confirmBox('Remove all imported events from LEVEL UP? Apple Calendar is not affected.', () => { S().events = S().events.filter(e => e.source !== 'ics'); Store.save('events'); render(); }, 'Remove');
function exportable() {
  const t = today(), end = addDays(t, 60), out = [];
  S().events.filter(e => e.source !== 'ics' && (e.date >= t || (e.repeat !== 'none' && (!e.until || e.until >= t)))).forEach(e => out.push({ ev: e, label: `${e.title} · ${fmtD(e.date)}${e.repeat !== 'none' ? ' · ' + e.repeat : ''}` }));
  S().exams.filter(x => x.date >= t).forEach(x => out.push({ ev: { id: x.id, title: 'Exam ' + subName(x.subjectId), date: x.date }, label: `Exam ${subName(x.subjectId)} · ${fmtD(x.date)}` }));
  S().football.filter(f => f.date >= t && !f.tournamentId).forEach(f => out.push({ ev: { id: f.id, title: FB_LABEL[f.kind] + (f.opponent ? ' · ' + f.opponent : ''), date: f.date, start: f.arrive || f.start, end: f.end, location: f.location, alarm: 60 }, label: `${FB_LABEL[f.kind]} · ${fmtD(f.date)}` }));
  const weekly = (list, mk) => list.forEach(x => { let d = t; while (dow(d) !== +x.day) d = addDays(d, 1); const ev = mk(x, d); out.push({ ev, label: `${ev.title} · every ${DAYS[x.day]}` }); });
  weekly(S().fbSchedule.filter(f => f.season === S().profile.season), (f, d) => ({ id: f.id, title: FB_LABEL[f.season], date: d, start: f.start, end: f.end, location: f.location, repeat: 'weekly', until: end, alarm: 60 }));
  weekly(S().gymPlan.filter(g => g.time && !/^rest/i.test(g.name)), (g, d) => ({ id: g.id, title: 'Gym · ' + g.name, date: d, start: g.time, end: toTime(toMin(g.time) + (+g.duration || 60)), repeat: 'weekly', until: end }));
  return out;
}
LU.actions.icsExport = () => {
  const items = exportable();
  if (!items.length) return toast('Nothing to send yet. Add an event, training or exam first.');
  openSheet('Send to Apple Calendar', `<p class="small muted">Choose events. Open the saved .ics file on your iPhone and add the events. Weekly sport entries run for 60 days. Check for duplicates if you send the same events again.</p>${items.map((x, i) => `<div class="row"><input type="checkbox" id="x${i}" value="${i}" checked><label class="grow" for="x${i}" style="margin:0">${esc(x.label)}</label></div>`).join('')}<div class="btns">${btn('Create file', 'icsGo', '', 'pri')}</div>`);
};
LU.actions.icsGo = () => {
  const items = exportable(), pick = [...modalEl().querySelectorAll('input:checked')].map(i => items[+i.value].ev);
  if (!pick.length) return toast('Select at least one event');
  closeModal(); saveFile('levelup.ics', buildICS(pick), 'text/calendar');
};

/* ---------- setup wizard ---------- */
let STEP = 0;
const HABIT_IDEAS = { good: ['Reading', 'Studying', 'Gym', 'Football', 'Drinking water', 'Sleeping on time', 'Waking up on time', 'Learning new things', 'Eating healthy', 'Keeping my room clean', 'Time with family', 'Socializing', 'Practicing skills', 'Journaling', 'Being productive'], bad: ['Excessive phone use', 'Social media', 'Procrastination', 'Excessive gaming', 'Staying up too late', 'Avoiding homework', 'Skipping workouts', 'Unnecessary distractions'] };
const listOf = (items, text, act) => items.map(x => row(text(x), '', btn('Edit', act, x.id, 'ghost'))).join('');
const STEPS = [
  ['About you', () => `<p>Only what you enter is used. Everything can be changed later.</p>${row(S().profile.name ? esc(S().profile.name) : 'Name, sleep times, travel time', '', btn('Edit', 'prefs', '', 'pri'))}`],
  ['School timetable', () => listOf(S().timetable.slice().sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)), l => `${DAYS[l.day]} ${esc(l.start)}–${esc(l.end)} · ${esc(l.subject)}`, 'lesson') + btn('+ Lesson or school day', 'lesson', '', 'pri') + '<p class="small muted">One block per day (08:00–13:00) is enough to start.</p>'],
  ['Subjects', () => listOf(S().subjects, s => esc(s.name), 'subject') + btn('+ Subject', 'subject', '', 'pri')],
  ['Football training', () => listOf(S().fbSchedule, f => `${DAYS[f.day]} ${esc(f.start)} · ${FB_LABEL[f.season]}`, 'fbSlot') + btn('+ Training time', 'fbSlot', '', 'pri')],
  ['Matches and tournaments', () => listOf(S().football.filter(f => f.date >= today()), f => `${fmtD(f.date)} · ${FB_LABEL[f.kind]} ${esc(f.opponent || '')}`, 'fb') + `<div class="btns">${btn('+ Match', 'fbNew', 'match', 'pri')}${btn('+ Tournament', 'fbNew', 'tournament')}</div>`],
  ['Gym schedule', () => listOf(S().gymPlan.slice().sort((a, b) => a.day - b.day), g => `${DAYS[g.day]} · ${esc(g.name)} ${esc(g.time || '')}`, 'gymDay') + btn('+ Gym day', 'gymDay', '', 'pri')],
  ['Habits', () => '<p class="small muted">Start small. Three habits are plenty.</p>' + Object.entries(HABIT_IDEAS).map(([type, ideas]) => `<h2 style="margin-top:14px">${type === 'good' ? 'Build' : 'Reduce'}</h2><div class="btns">${ideas.map(n => btn(esc(n), 'habitIdea', type + '|' + n, S().habits.some(h => h.name === n) ? 'pri' : '')).join('')}</div>`).join('') + `<div class="btns">${btn('+ Own habit', 'habit')}</div>`],
  ['Goals', () => listOf(S().goals, g => esc(g.title), 'goal') + btn('+ Goal', 'goal', '', 'pri')],
  ['Calendar', () => `<p>Import your Apple Calendar as an .ics file, or add events by hand later.</p><div class="btns">${btn('Import .ics file', 'icsImport')}${btn('Paste from Shortcuts', 'icsPaste')}</div>`],
  ['Nutrition', () => row(esc(S().profile.foodPrefs || 'Food you like, food you avoid'), esc(S().profile.avoidFoods), btn('Edit', 'foodPrefs', '', 'pri'))]
];
LU.views.setup = () => header('Set up', `Step ${STEP + 1} of ${STEPS.length}`) + bar((STEP + 1) / STEPS.length * 100) +
  card(STEPS[STEP][0], STEPS[STEP][1]()) + `<div class="btns">${STEP ? btn('Back', 'step', -1) : ''}${btn(STEP === STEPS.length - 1 ? 'Finish' : 'Next / skip', 'step', 1, 'pri')}${btn('Close setup', 'finishSetup', '', 'ghost')}</div>`;
LU.actions.step = n => { if (STEP + +n >= STEPS.length) return LU.actions.finishSetup(); STEP = Math.max(0, STEP + +n); render(); scrollTo(0, 0); };
LU.actions.finishSetup = () => {
  S().profile.setupDone = true;
  Store.save('profile'); refreshMission(); STEP = 0; location.hash = 'home';
};
LU.actions.prefs = () => openForm('About you', [
  { k: 'name', label: 'Your first name' },
  { k: 'wakeSchool', label: 'Wake up on school days', type: 'time', req: true }, { k: 'bedSchool', label: 'Bedtime on school nights', type: 'time', req: true },
  { k: 'wakeWeekend', label: 'Wake up at weekends', type: 'time', req: true }, { k: 'bedWeekend', label: 'Bedtime at weekends', type: 'time', req: true },
  { k: 'wakeHoliday', label: 'Wake up in holidays', type: 'time', req: true }, { k: 'bedHoliday', label: 'Bedtime in holidays', type: 'time', req: true },
  { k: 'homeworkTime', label: 'Preferred homework time', type: 'time', req: true },
  { k: 'travelMin', label: 'Travel time to training (minutes)', type: 'number', min: 0, max: 180 }
], S().profile, d => { S().profile = d; Store.save('profile'); });
LU.actions.foodPrefs = () => openForm('Nutrition preferences', [{ k: 'foodPrefs', label: 'Foods you like', type: 'textarea' }, { k: 'avoidFoods', label: 'Foods you do not eat, in German or English, comma separated', type: 'textarea' }], S().profile, d => { S().profile = d; Store.save('profile'); });
