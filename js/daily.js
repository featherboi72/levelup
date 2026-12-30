'use strict';
/* habits, sleep and routines, journal, growth / goals / relationships */
const HABIT_FIELDS = [
  { k: 'name', label: 'Habit', req: true },
  { k: 'type', label: 'Kind', type: 'select', options: [['good', 'Build (good habit)'], ['bad', 'Reduce (bad habit)']] },
  { k: 'freq', label: 'Schedule', type: 'select', options: [['daily', 'Every day'], ['days', 'Chosen weekdays'], ['weekly', 'Times per week']] },
  { k: 'days', label: 'Weekdays (for chosen weekdays)', type: 'days' },
  { k: 'target', label: 'Times per week (for weekly)', type: 'number', min: 1, max: 7 }
];
LU.actions.habit = id => editItem('habits', id, 'habit', HABIT_FIELDS, { type: 'good', freq: 'daily', target: 3, created: today() }, null,
  d => d.freq === 'days' && !d.days.length ? 'Pick at least one weekday.' : null);
LU.actions.habitIdea = arg => {
  const [type, name] = arg.split('|'), old = S().habits.find(h => h.name === name);
  if (old) return LU.actions.habit(old.id);
  upsert('habits', { id: uid(), name, type, freq: 'daily', days: [], target: 3, created: today() }); render();
};
function habitRow(h, d) {
  const e = habitEntry(h, d), s = streak(h);
  const info = `${s ? `🔥 ${s} ${h.freq === 'weekly' ? 'week' : 'day'}${s > 1 ? 's' : ''}` : 'A fresh start'}${e && !e.done ? ` · happened${e.trigger ? ' (' + esc(e.trigger) + ')' : ''}` : ''}`;
  if (h.type === 'bad') return row(esc(h.name), info, btn('It happened', 'slip', h.id, 'ghost'), check(e, 'habitDone', h.id, 'Avoided ' + h.name, e?.done ? 'on' : 'slip'));
  return row(esc(h.name), info, '', check(e?.done, 'habitDone', h.id, h.name), e?.done ? 'done' : '');
}
LU.actions.habitDone = id => { const h = byId('habits', id), d = today(); setHabit(h, d, habitEntry(h, d) ? null : { done: true }); render(); };
LU.actions.slip = id => {
  const h = byId('habits', id);
  openForm('What happened?', [
    { k: 'trigger', label: 'Main trigger', type: 'select', options: ['Bored', 'Tired', 'Stressed', 'Phone nearby', 'With others', 'Task felt too big', 'Other'] },
    { k: 'note', label: 'What would make it easier next time?', type: 'textarea' }
  ], habitEntry(h, today()) || {}, d => { setHabit(h, today(), { done: false, trigger: d.trigger, note: d.note }); setTimeout(() => toast('Noted. One moment does not undo your progress.'), 50); });
};
function habitPatterns() {
  const out = [], slips = [];
  Object.entries(S().habitLog).forEach(([d, m]) => Object.entries(m).forEach(([id, e]) => { if (!e.done && byId('habits', id)) slips.push({ d, ...e }); }));
  const top = arr => Object.entries(arr.reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1])[0];
  if (slips.length >= 3) {
    const t = top(slips.map(s => s.trigger || 'Other')), w = top(slips.map(s => DAYS[dow(s.d)]));
    out.push(`Most common trigger: ${t[0]} (${t[1]} of ${slips.length}).`, `${w[0]} is the day it happens most (${w[1]}×).`);
  }
  const now = lastDays(7), prev = lastDays(7, addDays(today(), -7));
  S().habits.forEach(h => {
    const a = habitRate(h, now), b = habitRate(h, prev);
    if (a != null && b != null && Math.abs(a - b) >= .2) out.push(`${h.name}: ${a > b ? 'up' : 'down'} from ${Math.round(b * 100)}% to ${Math.round(a * 100)}% compared with the week before.`);
  });
  return out;
}
const avgHabit = (days, type) => avg(S().habits.filter(h => !type || h.type === type).map(h => habitRate(h, days)).filter(v => v != null));
LU.views.habits = () => {
  const tabs = ['Today', 'History', 'Statistics'], tab = tabOf('habits', tabs), t = today();
  let body = '';
  if (!S().habits.length) body = card('', empty('No habits yet. Pick one or two to begin.') + `<div class="btns">${HABIT_IDEAS.good.slice(0, 6).map(n => btn(n, 'habitIdea', 'good|' + n)).join('')}${HABIT_IDEAS.bad.slice(0, 3).map(n => btn('Reduce: ' + n, 'habitIdea', 'bad|' + n)).join('')}</div>`);
  else if (tab === 'Today') body = `<div class="grid">${[['good', 'Build'], ['bad', 'Reduce · tick = avoided']].map(([type, title]) => card(title, S().habits.filter(h => h.type === type).map(h => habitDue(h, t) ? habitRow(h, t) : row(esc(h.name), 'Not scheduled today', btn('Edit', 'habit', h.id, 'ghost'))).join('') || empty('None'))).join('')}</div>`;
  else if (tab === 'History') body = `<div class="grid">${S().habits.map(h => { const r = habitRate(h, lastDays(30)); return card(esc(h.name), `<div class="heat">${lastDays(56).map(d => { const e = habitEntry(h, d); return `<span class="${e ? (e.done ? 'y' : 'n') : ''}" title="${fmtD(d)}"></span>`; }).join('')}</div><p class="small muted">Last 8 weeks · 30-day rate: ${r == null ? '–' : Math.round(r * 100) + '%'}</p><div class="btns">${btn('Edit habit', 'habit', h.id)}${btn('Toggle yesterday', 'yesterday', h.id, 'ghost')}</div>`); }).join('')}</div>`;
  else {
    const weeks = Array.from({ length: 6 }, (_, i) => lastDays(7, addDays(t, -7 * (5 - i))));
    const months = lastDays(30), good = avgHabit(months, 'good');
    body = `<div class="grid">${card('Completion per week (%)', chart(weeks.map(w => { const v = avgHabit(w); return v == null ? null : v * 100; }), ['-5w', '-4w', '-3w', '-2w', '-1w', 'now'], { max: 100 }))}${card('Last 30 days', `<div class="kpis">${kpi(good == null ? '–' : Math.round(good * 100) + '%', 'Good habits')}${kpi(Object.entries(S().habitLog).filter(([d]) => months.includes(d)).flatMap(([, m]) => Object.values(m)).filter(e => !e.done).length, 'Bad habit moments')}</div>`)}${card('Patterns and triggers', habitPatterns().map(x => row(esc(x))).join('') || empty('Patterns appear after a week or two of check-ins.'))}</div>`;
  }
  return header('Habits', 'Small and steady beats perfect.', btn('+ Habit', 'habit', '', 'pri')) + tabsUI('habits', tabs, tab) + body;
};
LU.actions.yesterday = id => {
  const h = byId('habits', id), d = addDays(today(), -1);
  if (d < h.created) h.created = d, Store.save('habits');
  setHabit(h, d, habitEntry(h, d)?.done ? null : { done: true }); toast(habitEntry(h, d) ? 'Yesterday marked done' : 'Yesterday cleared'); render();
};

/* ---------- sleep and routines ---------- */
const SLEEP_FIELDS = [
  { k: 'date', label: 'Morning of', type: 'date', req: true }, { k: 'bed', label: 'Went to bed', type: 'time', req: true }, { k: 'wake', label: 'Woke up', type: 'time', req: true },
  { k: 'quality', label: 'Sleep quality', type: 'select', options: [5, 4, 3, 2, 1].map(n => [n, n + ' / 5']) },
  { k: 'energy', label: 'Energy today', type: 'select', options: [5, 4, 3, 2, 1].map(n => [n, n + ' / 5']) }
];
LU.actions.sleep = id => editItem('sleep', id, 'sleep entry', SLEEP_FIELDS, { date: today(), bed: S().profile.bedSchool, wake: S().profile.wakeSchool, quality: 3, energy: 3 });
LU.actions.routine = arg => {
  const t = today(); S().routineLog[t] = S().routineLog[t] || {};
  S().routineLog[t][arg] = !S().routineLog[t][arg]; Store.save('routineLog'); render();
};
/* routines are kept per day type: School, Weekend, Holiday */
const routineKind = () => TAB.routine || (isHoliday(today()) ? 'Holiday' : dow(today()) > 4 ? 'Weekend' : 'School');
const routineKey = k => routineKind() === 'School' ? k : k + routineKind();
const routineItems = k => S().routines[routineKey(k)] || S().routines[k];
LU.actions.routineEdit = k => openForm(`Edit ${routineKind().toLowerCase()} routine`, [{ k: 'items', label: 'One step per line', type: 'textarea' }], { items: routineItems(k).join('\n') }, d => { S().routines[routineKey(k)] = d.items.split('\n').map(x => x.trim()).filter(Boolean); Store.save('routines'); });
LU.actions.holiday = id => editItem('holidays', id, 'holiday', [{ k: 'name', label: 'Name', req: true }, { k: 'from', label: 'From', type: 'date', req: true }, { k: 'to', label: 'To', type: 'date', req: true }], {}, () => refreshMission(), d => d.to < d.from ? '"To" is before "From".' : null);
LU.views.sleep = () => {
  const days = lastDays(7), st = sleepStats(lastDays(14)), t = today();
  const list = [...S().sleep].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const rt = (k, title) => card(title, routineItems(k).map((x, i) => { const key = routineKey(k) + i; return row(esc(x), '', '', check(S().routineLog[t]?.[key], 'routine', key, x), S().routineLog[t]?.[key] ? 'done' : ''); }).join('') + `<div class="btns">${btn('Edit steps', 'routineEdit', k, 'ghost')}</div>`);
  return header('Sleep', `Tonight: bed at ${esc(sleepPrefs(t).bed)}. Start winding down 45 minutes earlier.`, btn('+ Log sleep', 'sleep', '', 'pri')) + `<div class="grid">` +
    card('Hours, last 7 days', chart(days.map(d => { const s = S().sleep.find(x => x.date === d); return s ? sleepHours(s) : null; }), days.map(d => DAYS[dow(d)]), { max: 12 }) + (st ? `<div class="kpis">${kpi(st.hours.toFixed(1) + ' h', 'Average (14 days)')}${kpi('±' + st.spread + ' min', 'Bedtime consistency')}</div>` : '') + '<p class="small muted">Teenagers usually need 8–10 hours, adults 7–9.</p>') +
    card('Entries', list.map(s => row(`${fmtD(s.date)} · ${sleepHours(s).toFixed(1)} h`, `${esc(s.bed)}–${esc(s.wake)} · quality ${+s.quality}/5 · energy ${+s.energy}/5`, btn('Edit', 'sleep', s.id, 'ghost'))).join('') || empty('No sleep logged yet.')) +
    `</div><br><div class="seg">${['School', 'Weekend', 'Holiday'].map(k => btn(k + ' routine', 'tab', 'routine|' + k, routineKind() === k ? 'on' : '')).join('')}</div><div class="grid">` +
    rt('morning', 'Morning routine') + rt('evening', 'Evening routine') + rt('prep', 'Prepare for tomorrow') +
    card('Times and holidays', `${['School', 'Weekend', 'Holiday'].map(k => row(k, `Bed ${esc(S().profile['bed' + k])} · up ${esc(S().profile['wake' + k])}`)).join('')}${S().holidays.map(h => row(esc(h.name), `${fmtD(h.from)} – ${fmtD(h.to)}`, btn('Edit', 'holiday', h.id, 'ghost'))).join('')}<div class="btns">${btn('Edit times', 'prefs')}${btn('+ Holidays', 'holiday')}</div>`) +
    card('Apple Health', `<p class="small muted">Websites cannot read Apple Health. Enter sleep here; automatic import needs a native iPhone app.</p>`) + `</div>`;
};

/* ---------- journal ---------- */
const JQ = [['day', 'How was my day?'], ['did', 'What did I accomplish?'], ['learned', 'What did I learn?'], ['wrong', 'What went wrong?'], ['grateful', 'What am I grateful for?'], ['improve', 'What could I improve tomorrow?']];
const MOODS = [[5, '😄 Great'], [4, '🙂 Good'], [3, '😐 Okay'], [2, '😕 Low'], [1, '😞 Hard']];
const JOURNAL_FIELDS = [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'mood', label: 'How was my mood?', type: 'select', options: MOODS }, { k: 'energy', label: 'How was my energy?', type: 'select', options: [5, 4, 3, 2, 1].map(n => [n, n + ' / 5']) },
  ...JQ.map(([k, label]) => ({ k, label, type: 'textarea' })), { k: 'private', label: 'Private notes', type: 'textarea' }];
LU.actions.journal = id => {
  const existing = id || S().journal.find(j => j.date === today())?.id;
  editItem('journal', existing, 'journal entry', JOURNAL_FIELDS, { date: today(), mood: 3, energy: 3 });
};
LU.views.journal = () => {
  const list = [...S().journal].sort((a, b) => b.date.localeCompare(a.date)), days = lastDays(14);
  const week = list.filter(j => lastDays(7).includes(j.date));
  return header('Journal', 'Private. For you, not for points.', btn('Write today', 'journal', '', 'pri')) + `<div class="grid">` +
    card('Mood, last 14 days', chart(days.map(d => +list.find(j => j.date === d)?.mood || null), days.map(d => d.slice(8)), { max: 5, line: true, fmt: v => v })) +
    card('This week', ['grateful', 'learned', 'improve'].map(k => { const items = week.filter(j => j[k]); return `<p class="small muted" style="margin-top:8px">${{ grateful: 'Grateful for', learned: 'Learned', improve: 'To improve' }[k]}</p>${items.map(j => `<p>• ${esc(j[k])}</p>`).join('') || '<p class="muted">–</p>'}`; }).join('')) +
    card('Entries', list.slice(0, 30).map(j => row(`${fmtD(j.date)} ${MOODS.find(m => m[0] == j.mood)?.[1].split(' ')[0] || ''}`, esc((j.day || j.did || '').slice(0, 90)), btn('Open', 'journal', j.id, 'ghost'))).join('') || empty('Nothing written yet.'), 'wide') + `</div>`;
};

/* ---------- growth, goals, relationships ---------- */
const GOAL_CATS = ['School', 'Football', 'Fitness', 'Personal', 'Social', 'Family', 'Financial', 'Knowledge', 'Lifestyle', 'Discipline', 'Confidence', 'Intelligence', 'Emotional intelligence', 'Communication', 'Creativity', 'Independence', 'Responsibility', 'Critical thinking', 'Financial knowledge', 'Time management'];
const GOAL_FIELDS = [{ k: 'title', label: 'Goal', req: true }, { k: 'cat', label: 'Category', type: 'select', options: GOAL_CATS },
  { k: 'horizon', label: 'Time frame', type: 'select', options: ['Daily', 'Weekly', 'Monthly', 'Yearly', 'Long-term'] }, { k: 'deadline', label: 'Deadline', type: 'date' },
  { k: 'milestones', label: 'Milestones (one per line)', type: 'textarea' }, { k: 'progress', label: 'Progress % (used without milestones)', type: 'number', min: 0, max: 100 }, { k: 'notes', label: 'Notes', type: 'textarea' }];
LU.actions.goal = id => editItem('goals', id, 'goal', GOAL_FIELDS, { cat: 'Personal', horizon: 'Monthly', progress: 0 });
LU.actions.milestone = arg => {
  const [id, i] = arg.split('|'), g = byId('goals', id), m = milestones(g)[+i];
  g.doneMs = (g.doneMs || []).includes(m) ? g.doneMs.filter(x => x !== m) : [...(g.doneMs || []), m];
  Store.save('goals'); render();
};
const PERSON_FIELDS = [{ k: 'name', label: 'Name', req: true }, { k: 'rel', label: 'Relationship', type: 'select', options: ['Family', 'Friend', 'Teammate', 'Other'] }, { k: 'birthday', label: 'Birthday', type: 'date' }, { k: 'notes', label: 'Important dates and notes', type: 'textarea' }];
LU.actions.person = id => editItem('people', id, 'person', PERSON_FIELDS, { rel: 'Friend' });
LU.actions.social = id => editItem('social', id, 'moment', [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'kind', label: 'With', type: 'select', options: ['Family', 'Friends', 'Helping at home', 'Meeting someone new'] }, { k: 'activity', label: 'What did you do?', req: true }, { k: 'reflection', label: 'Reflection', type: 'textarea' }], { date: today(), kind: 'Family' });
const SOCIAL = [['Communication', 'Explain something you know to someone in two minutes'], ['Confidence', 'Say your opinion once in class'], ['Listening', 'In one conversation, ask two follow-up questions'], ['Conversation', 'Start a chat with someone you rarely talk to'], ['Meeting people', 'Learn one new thing about a teammate or classmate'], ['Expressing yourself', 'Tell someone something you appreciate about them']];
const socialFor = d => SOCIAL[Math.floor(parseD(d) / 864e5) % SOCIAL.length];
LU.actions.socialDone = () => { upsert('challenges', { id: uid(), date: today(), text: socialFor(today())[1] }); toast('Nice work'); render(); };
LU.views.growth = () => {
  const tabs = ['Goals', 'Relationships', 'Achievements'], tab = tabOf('growth', tabs);
  let body = '';
  if (tab === 'Goals') {
    const cats = [...new Set(S().goals.map(g => g.cat))];
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Goal', 'goal', '', 'pri')}</div><div class="grid">${cats.map(c => card(esc(c), S().goals.filter(g => g.cat === c).map(g => row(`<b>${esc(g.title)}</b>`, `${esc(g.horizon)}${g.deadline ? ' · by ' + fmtD(g.deadline) : ''} · ${goalProgress(g)}%${bar(goalProgress(g))}`, btn('Edit', 'goal', g.id, 'ghost')) + milestones(g).map((m, i) => { const on = (g.doneMs || []).includes(m); return row(esc(m), '', '', check(on, 'milestone', g.id + '|' + i, m), on ? 'done' : ''); }).join('')).join(''))).join('') || card('', empty('Add one goal you care about. Break it into small milestones.'))}</div>`;
  } else if (tab === 'Relationships') {
    const [skill, text] = socialFor(today()), done = S().challenges.some(c => c.date === today());
    body = `<div class="grid">${card("Today's social challenge", `<p><span class="chip">${skill}</span></p><p style="margin-top:8px">${text}</p><div class="btns">${done ? '<span class="ac">✓ Done today</span>' : btn('I did it', 'socialDone', '', 'pri')}</div>`)}${card('Family and friends', S().people.map(p => row(esc(p.name), `${esc(p.rel)}${p.birthday ? ' · 🎂 ' + fmtD(p.birthday, { day: 'numeric', month: 'long' }) : ''}`, btn('Edit', 'person', p.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Person', 'person')}</div>`)}${card('Moments together', [...S().social].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15).map(s => row(esc(s.activity), `${fmtD(s.date)} · ${esc(s.kind)}`, btn('Edit', 'social', s.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Moment', 'social')}</div>`)}</div>`;
  } else body = `<div class="grid">${achievements().map(a => card('', `<h3>${a.got ? '🏅 ' : ''}${a.name}</h3><p class="small muted">${a.desc}</p>${bar(a.have / a.need * 100)}<p class="small muted">${a.have} / ${a.need}</p>`)).join('')}</div>`;
  return header('Personal growth', '1% better, in the areas that matter to you.') + tabsUI('growth', tabs, tab) + body;
};
