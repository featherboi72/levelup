'use strict';
/* coach (rules + AI), statistics, settings */
function briefing() {
  const t = today(), c = commitments(t), ex = upcomingExams().sort((a, b) => examPriority(b) - examPriority(a))[0];
  const study = S().events.filter(e => e.cat === 'study' && occursOn(e, t));
  const sport = c.filter(x => ['football', 'match', 'gym'].includes(x.cat));
  const pri = mission(t).filter(x => !x.done).slice(0, 3);
  const prep = [];
  if (sport.length) prep.push(`Pack your sports bag and a bottle, leave about ${+S().profile.travelMin + 10} minutes before the start, eat something light 1–2 hours before.`);
  if (conflicts(t).length) prep.push('Two things overlap today. Decide which one moves.');
  if (loadHours(t) >= 9) prep.push('Very full day: postpone optional tasks.');
  const meals = SLOTS.map(s => [s, suggestion(s)]).filter(x => x[1]).map(([s, i]) => `${s}: ${i[0]}`);
  return [
    ['What you have today', c.map(x => `${x.start || 'All day'} ${x.title}`).join('\n') || 'No fixed commitments.'],
    ['Three priorities', pri.map((x, i) => `${i + 1}. ${x.text}`).join('\n') || 'Everything is done.'],
    ['Study', study.map(e => `${e.start} ${e.title}`).join('\n') || (ex ? `${subName(ex.subjectId)} · exam in ${diffDays(t, ex.date)} days` : 'No exam pressure. A 10-minute learning challenge is enough.')],
    ['Eat', meals.join('\n') || 'Regular meals and water.'],
    ['Sport', sport.map(x => `${x.title} ${x.start}`).join('\n') || 'No football or gym. Rest counts.'],
    ['Prepare', prep.join('\n') || 'Check tomorrow this evening and pack your bag.'],
    ['Sleep', `Be in bed by ${sleepPrefs(t).bed}. Put the phone away 45 minutes before.`]
  ];
}
function periodStats(days) {
  const set = new Set(days), inP = l => S()[l].filter(x => set.has(x.date));
  const tasks = days.flatMap(d => S().mission[d] || []), fb = inP('football').filter(f => f.attended);
  const grades = inP('grades'), sl = sleepStats(days);
  const slips = days.flatMap(d => Object.values(S().habitLog[d] || {})).filter(e => !e.done).length;
  const rate = avgHabit(days, 'good');
  const firstUse = Object.keys(S().mission).sort()[0] || today();
  const gymPlanned = days.filter(d => d >= firstUse && d <= today() && S().gymPlan.some(g => +g.day === dow(d) && !/^rest/i.test(g.name))).length;
  return {
    productivity: tasks.length ? Math.round(tasks.filter(t => t.done).length / tasks.length * 100) : null,
    habits: rate == null ? null : Math.round(rate * 100), slips,
    sleepH: sl ? +sl.hours.toFixed(1) : null, sleepSpread: sl?.spread ?? null,
    grades: grades.map(g => `${subName(g.subjectId)} ${fmtG(g.value)} (${g.type})`),
    studyH: +(inP('studyLog').reduce((a, s) => a + +s.min, 0) / 60).toFixed(1),
    football: fb.filter(f => f.attended === 'Yes').length, footballTotal: fb.length,
    gym: inP('workouts').filter(w => w.sets?.length).length, gymPlanned,
    pages: inP('readLog').reduce((a, r) => a + +r.pages, 0),
    homework: S().homework.filter(h => h.done && set.has(h.doneDate)).length,
    meals: inP('meals').length, mealDays: new Set(inP('meals').map(m => m.date)).size,
    fruitVegDays: new Set(inP('meals').filter(m => m.fruit === 'Yes' || m.veg === 'Yes').map(m => m.date)).size,
    moments: inP('social').length,
    goalsDone: S().goals.filter(g => goalProgress(g) >= 100).length, goals: S().goals.length
  };
}
const show = (v, u = '') => v == null ? '–' : v + u;
function weeklyReport() {
  const s = periodStats(lastDays(7)), p = periodStats(lastDays(7, addDays(today(), -7))), o = gradeOverview();
  const delta = (a, b, u = '') => a == null || b == null ? '' : ` (week before: ${b}${u})`;
  const weak = [];
  const ex = upcomingExams()[0];
  if (ex && diffDays(today(), ex.date) <= 14) weak.push(['Exam', `Prepare ${subName(ex.subjectId)} (exam ${fmtD(ex.date)}).`]);
  if (S().homework.some(h => !h.done && h.due < today())) weak.push(['Homework', 'Clear the open homework first.']);
  if (s.sleepH != null && s.sleepH < 8) weak.push(['Sleep', `Average ${s.sleepH} h. Go to bed 20 minutes earlier on school nights.`]);
  if (o.weakest && o.weakest.a >= 3) weak.push(['School', `Give ${o.weakest.s.name} two short study sessions.`]);
  if (s.habits != null && s.habits < 60) weak.push(['Habits', 'Keep your two most important habits and pause the rest.']);
  if (s.slips >= 4) weak.push(['Distractions', habitPatterns()[0] || 'Put the phone in another room while studying.']);
  const wins = [s.homework && `${s.homework} homework tasks finished`, s.football && `${s.football} football sessions`, s.gym && `${s.gym} workouts`, s.studyH && `${s.studyH} h of study`, s.pages && `${s.pages} pages read`, s.moments && `${s.moments} moments with people`].filter(Boolean);
  const next = weak.map(w => w[1]).concat(['Keep one routine going every day.', 'Plan one activity with family or friends.', 'Protect your bedtime.']).slice(0, 3);
  return [
    ['School progress', `Overall average ${fmtG(o.overall)}. Homework done: ${s.homework}. Study: ${s.studyH} h.`],
    ['Grade developments', s.grades.join(', ') || 'No new grades.'],
    ['Habits', `Good habits ${show(s.habits, '%')}${delta(s.habits, p.habits, '%')}`],
    ['Bad habit trend', `${s.slips} moments (week before: ${p.slips})`],
    ['Football', `${s.football} sessions attended${delta(s.football, p.football)}`],
    ['Gym', `${s.gym} workouts logged, ${s.gymPlanned} planned`],
    ['Sleep', s.sleepH == null ? 'Not logged.' : `${s.sleepH} h average, bedtime ±${s.sleepSpread} min`],
    ['Nutrition', `${s.meals} meals logged; fruit or vegetables on ${s.fruitVegDays} days`],
    ['Achievements', wins.join(', ') || 'Log a few things and your wins show up here.'],
    ['Needs attention', weak.map(w => `${w[0]}: ${w[1]}`).join('\n') || 'Nothing stands out in the logged data.'],
    ['Three priorities for next week', next.map((x, i) => `${i + 1}. ${x}`).join('\n')]
  ];
}

/* ---------- AI ---------- */
const AI = { sample: null, busy: false, checked: false };
function localGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
const aiReady = () => !!AI.sample || (!window.claude && !!localGet('levelup.proxy'));
/* what the coach may see: journal texts, people and body data are never included */
function aiContext() {
  const o = gradeOverview();
  return JSON.stringify({
    today: today(), weekday: DAYS[dow(today())], season: S().profile.season,
    schedule: lastDays(4, addDays(today(), 3)).map(d => ({ d, items: commitments(d).map(c => `${c.start} ${c.title}`) })),
    mission: mission().map(t => ({ t: t.text, done: t.done })),
    exams: upcomingExams().slice(0, 6).map(e => ({ subject: subName(e.subjectId), date: e.date, difficulty: e.difficulty, prepared: e.prep, topics: e.topics })),
    homework: S().homework.filter(h => !h.done).map(h => ({ subject: subName(h.subjectId), task: h.title, due: h.due })),
    grades: { overall: o.overall, subjects: o.rows.map(r => ({ n: r.s.name, avg: +r.a.toFixed(2) })) },
    habits: S().habits.map(h => ({ n: h.name, type: h.type, streak: streak(h), rate14: habitRate(h, lastDays(14)) })),
    last7: periodStats(lastDays(7)), goals: S().goals.map(g => ({ t: g.title, progress: goalProgress(g) })),
    food: { likes: S().profile.foodPrefs, avoids: S().profile.avoidFoods }
  });
}
const AI_RULES = `You are the coach inside LEVEL UP, a life app used by a student in Germany who may be a teenager. Use only the DATA given; if something is not in it, say it is not logged. Never invent grades, events or numbers. German grades: 1 is best, 6 is worst. Be encouraging, concrete and brief (under 180 words), suggest at most 3 actions of 5-30 minutes, respect rest and free time, never shame. No calorie targets, diets, weight-loss advice or supplements. For pain or injury, advise telling a parent, coach or doctor. If the user seems to be in serious distress, tell them to talk to a trusted adult, call 116 111 (Nummer gegen Kummer) or 112 in an emergency. Reply in the user's language. Plain text.`;
async function askAI(history) {
  const msgs = history.slice(-8).map(m => ({ role: m.role, content: m.content }));
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  const system = AI_RULES + '\nDATA: ' + aiContext();
  if (AI.sample) {
    msgs[0] = { role: 'user', content: system + '\n\nQUESTION: ' + msgs[0].content };
    return (await AI.sample(msgs, { modelTier: 'default', cache: false })).text;
  }
  const res = await fetch(localGet('levelup.proxy'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App-Token': localGet('levelup.token') }, body: JSON.stringify({ system, messages: msgs }) });
  if (!res.ok) throw new Error('server ' + res.status);
  return (await res.json()).text;
}
async function sendChat(text) {
  if (AI.busy || !text) return;
  AI.busy = true;
  S().chat.push({ role: 'user', content: text }); S().chat = S().chat.slice(-30); Store.save('chat'); render();
  try { const answer = await askAI(S().chat); S().chat.push({ role: 'assistant', content: answer }); Store.save('chat'); }
  catch (e) {
    S().chat.pop(); Store.save('chat');
    toast({ not_granted: 'AI access was not allowed. The briefing and report still work.', rate_limited: 'Usage limit reached. Try again later.' }[e?.code] || 'The AI could not answer right now. Try again later.');
  }
  AI.busy = false; render();
}
LU.actions.ask = q => sendChat(q);
LU.actions.send = () => sendChat(document.getElementById('q').value.trim());
LU.actions.chatClear = () => { S().chat = []; Store.save('chat'); render(); };
LU.actions.evening = () => {
  const t = today(), old = S().journal.find(j => j.date === t);
  const done = mission().filter(x => x.done).map(x => x.text).join(', '), missed = mission().filter(x => !x.done).map(x => x.text).join(', ');
  openForm('Evening review', [{ k: 'did', label: 'What did I accomplish?', type: 'textarea' }, { k: 'wrong', label: 'What did I miss?', type: 'textarea' }, { k: 'learned', label: 'What did I learn?', type: 'textarea' }, JOURNAL_FIELDS[2], { k: 'improve', label: 'What should I improve tomorrow?', type: 'textarea' }],
    { energy: 3, ...old, did: old?.did || done, wrong: old?.wrong || missed }, d => upsert('journal', { mood: 3, ...old, ...d, id: old?.id || uid(), date: t }));
};
LU.views.coach = () => {
  const tabs = ['Morning', 'Evening', 'Weekly', 'Chat'], tab = tabOf('coach', tabs);
  const blocks = l => `<div class="grid">${l.map(([h, b]) => card(h, `<p style="white-space:pre-line">${esc(b)}</p>`)).join('')}</div>`;
  let body;
  if (tab === 'Morning') body = blocks(briefing());
  else if (tab === 'Evening') body = card('Evening review', `<p>Five short questions. Your answers go into your private journal.</p><p class="small muted">${todayProgress().done} of ${todayProgress().total} done today.</p><div class="btns">${btn('Start review', 'evening', '', 'pri')}</div>`);
  else if (tab === 'Weekly') body = `<p class="small muted">Last 7 days, from your entries only.</p><br>` + blocks(weeklyReport());
  else if (!aiReady()) body = card('AI not connected', `<p>${window.claude && !AI.checked ? 'Connecting…' : 'The AI chat needs setup. Opened on claude.ai while signed in, it connects by itself. In the standalone app, add your own server in Settings.'}</p><p class="small muted">Briefings, weekly reports, planning and suggestions work without AI. They are rule-based.</p><div class="btns">${btn('Settings', 'go', 'settings')}</div>`);
  else body = card('AI coach', `<p class="small muted">Each question sends your schedule, school, habit, goal and food preference data. Journal text, people and body data stay out.</p>${S().chat.map(m => `<div class="msg ${m.role === 'user' ? 'user' : ''}">${esc(m.content)}</div>`).join('')}${AI.busy ? '<p class="muted">Thinking…</p>' : ''}<div class="btns">${['Plan my afternoon', 'What should I study first?', 'Where am I improving?'].map(q => btn(q, 'ask', q)).join('')}</div><label for="q">Your question</label><textarea id="q"></textarea><div class="btns">${btn('Send', 'send', '', 'pri')}${S().chat.length ? btn('Clear chat', 'chatClear', '', 'ghost') : ''}</div>`);
  return header('Coach', aiReady() ? 'Rule-based reports plus AI chat' : 'Rule-based reports') + tabsUI('coach', tabs, tab) + body;
};

/* ---------- statistics ---------- */
LU.views.stats = () => {
  const tabs = ['Week', 'Month', 'Year'], tab = tabOf('stats', tabs), t = today();
  let buckets, labels;
  if (tab === 'Week') { buckets = lastDays(7).map(d => [d]); labels = lastDays(7).map(d => DAYS[dow(d)]); }
  else if (tab === 'Month') { buckets = Array.from({ length: 5 }, (_, i) => lastDays(7, addDays(t, -7 * (4 - i)))); labels = ['-4w', '-3w', '-2w', '-1w', 'now']; }
  else {
    buckets = []; labels = [];
    for (let i = 11; i >= 0; i--) {
      const d = parseD(t); d.setDate(1); d.setMonth(d.getMonth() - i);
      const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      buckets.push(Array.from({ length: n }, (_, k) => `${ymd(d).slice(0, 8)}${pad(k + 1)}`).filter(x => x <= t));
      labels.push(d.toLocaleDateString('en-GB', { month: 'narrow' }));
    }
  }
  const st = buckets.map(periodStats), all = periodStats(buckets.flat()), xp = xpByDay();
  const g = (title, key, opts, zeroIsEmpty = true) => card(title, chart(st.map(s => zeroIsEmpty && !s[key] ? null : s[key]), labels, opts));
  const o = gradeOverview();
  return header('Statistics', 'Only your real entries') + tabsUI('stats', tabs, tab) + `<div class="kpis">${kpi(show(all.productivity, '%'), 'Mission done')}${kpi(show(all.habits, '%'), 'Good habits')}${kpi(all.studyH + ' h', 'Study')}${kpi(all.pages, 'Pages')}${kpi(all.footballTotal ? all.football + '/' + all.footballTotal : '–', 'Football attendance')}${kpi(all.gym + '/' + all.gymPlanned, 'Gym done/planned')}${kpi(show(all.sleepH, ' h'), 'Sleep')}${kpi(all.goalsDone + '/' + all.goals, 'Goals done')}${kpi(fmtG(o.overall), 'School average')}</div><br><div class="grid">` +
    g('Daily productivity (%)', 'productivity', { max: 100 }, false) + g('Habit completion (%)', 'habits', { max: 100 }, false) + g('Bad habit frequency', 'slips') +
    g('Sleep (hours)', 'sleepH', { max: 12 }) + g('Bedtime spread (min, lower is steadier)', 'sleepSpread', {}, false) + g('Study hours', 'studyH') + g('Football sessions', 'football') + g('Gym workouts', 'gym') + g('Pages read', 'pages') + g('Days with meals logged', 'mealDays') +
    card('XP earned', chart(buckets.map(b => b.reduce((a, d) => a + (xp[d] || 0), 0) || null), labels)) +
    card('Subject averages (higher bar = better)', chart(o.rows.map(r => 7 - r.a), o.rows.map(r => r.s.name.slice(0, 3)), { max: 6, fmt: v => fmtG(7 - v) })) + `</div>`;
};

/* ---------- settings ---------- */
LU.views.settings = () => header('Settings') + `<div class="grid">` +
  card('Profile and routine', `<div class="btns">${btn('Sleep and times', 'prefs')}${btn('Food preferences', 'foodPrefs')}${btn('Run setup again', 'go', 'setup')}</div>`) +
  card('Your data', `<p class="small muted">${esc(Store.status)}. ${Store.cloud ? 'Stored in your private area of this page, plus a copy in this browser.' : 'Stored only in this browser. Removing website data deletes it, so export a backup regularly.'}</p><div class="btns">${btn('Export backup', 'backup', '', 'pri')}${btn('Import backup', 'restore')}${btn('Delete all data', 'wipe', '', 'del')}</div>`) +
  card('Reminders', `<p class="small muted">For reliable iPhone alerts, send events to Apple Calendar with reminders. In-app alerts only work while the installed app is open.</p><div class="btns">${btn(S().profile.remind ? 'Turn off in-app alerts' : 'Turn on in-app alerts', 'notify')}${btn('Send to Apple Calendar', 'icsExport', '', 'pri')}</div>`) +
  card('Add to Home Screen', `<p class="small muted">Open LEVEL UP in Safari, tap Share, then “Add to Home Screen”.</p>`) +
  card('AI coach', `<p class="small muted">${window.claude ? (AI.sample ? 'AI is available through Claude. Nothing to set up.' : 'AI is not available in this view.') : 'Optional: the address of your own server (server/ai-proxy.js). The API key stays on that server.'}</p>${window.claude ? '' : `<div class="btns">${btn('Server settings', 'proxy')}</div>`}`) + `</div>`;
LU.actions.proxy = () => openForm('AI server', [{ k: 'url', label: 'Server URL (https://…)', type: 'url' }, { k: 'token', label: 'App token', type: 'password' }], { url: localGet('levelup.proxy'), token: localGet('levelup.token') }, d => {
  if (d.url && !d.url.startsWith('https://')) return 'The address must start with https://';
  try { localStorage.setItem('levelup.proxy', d.url); localStorage.setItem('levelup.token', d.token); } catch (e) { return 'This browser blocks storage.'; }
});
LU.actions.backup = () => saveFile(`levelup-backup-${today()}.json`, JSON.stringify({ app: 'levelup', version: 1, state: S() }), 'application/json');
LU.actions.restore = () => pickFile('.json,application/json', txt => {
  let data; try { data = JSON.parse(txt); } catch (e) { return toast('This is not a valid backup file'); }
  if (data?.app !== 'levelup' || !data.state) return toast('This is not a LEVEL UP backup');
  const bad = LISTS.some(k => data.state[k] !== undefined && !(Array.isArray(data.state[k]) && data.state[k].every(x => x && typeof x === 'object')))
    || MAPS.some(k => data.state[k] !== undefined && (typeof data.state[k] !== 'object' || data.state[k] === null));
  if (bad) return toast('The backup file is damaged');
  confirmBox('Replace the current data with this backup?', () => { Store.apply(data.state); Store.save(...LISTS, ...MAPS); render(); toast('Backup restored'); }, 'Replace');
});
LU.actions.wipe = () => confirmBox('Delete ALL your LEVEL UP data on this device and in private storage? Export a backup first if unsure.', async () => {
  try { await Store.wipe(); toast('All data deleted'); } catch (e) { toast('Could not delete everything. Check your connection and retry.'); }
  location.hash = 'home'; render();
});
LU.actions.notify = async () => {
  if (S().profile.remind) { S().profile.remind = false; Store.save('profile'); return render(); }
  if (!('Notification' in window) || window.claude) return toast('Notifications are not available here. Use the Apple Calendar reminders.');
  if (await Notification.requestPermission() !== 'granted') return toast('Permission not granted');
  S().profile.remind = true; Store.save('profile'); render();
};
