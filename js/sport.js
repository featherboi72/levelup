'use strict';
/* football, gym, recovery, nutrition, body */
const scale = (k, label) => ({ k, label, type: 'select', options: ['', 1, 2, 3, 4, 5].map(n => [n, n === '' ? 'Not rated' : n + ' / 5']) });
const SKILLS = ['Stamina', 'Speed', 'Acceleration', 'Shooting', 'Passing', 'Dribbling', 'First touch', 'Ball control', 'Tactical understanding', 'Strength', 'Agility'];
function fbFields(kind) {
  const match = kind === 'match' || kind === 'tournament';
  const f = [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'start', label: match ? 'Kick-off / start' : 'Start', type: 'time' }, { k: 'end', label: 'End', type: 'time' }];
  if (match) f.push({ k: 'arrive', label: 'Arrival time', type: 'time' });
  f.push({ k: 'location', label: 'Location' });
  if (kind === 'match') f.push({ k: 'matchType', label: 'Type', type: 'select', options: ['League match', 'Friendly', 'Indoor tournament game', 'Cup'] }, { k: 'tournamentId', label: 'Part of tournament', type: 'select', options: [['', 'No'], ...S().football.filter(x => x.kind === 'tournament').map(x => [x.id, `${x.opponent || 'Tournament'} · ${x.date}`])] });
  if (match) f.push({ k: 'opponent', label: kind === 'match' ? 'Opponent' : 'Tournament name (e.g. Hallenturnier)' }, { k: 'team', label: 'Your team' }, { k: 'result', label: 'Result', ph: '2:1' });
  else f.push({ k: 'focus', label: 'Training focus' });
  if (kind === 'indoor') f.push({ k: 'exercises', label: 'Indoor exercises', type: 'textarea' }, scale('control', 'Ball control'), scale('passing', 'Passing'), scale('dribbling', 'Dribbling'), scale('speed', 'Speed'), scale('agility', 'Agility'));
  f.push({ k: 'attended', label: 'Attendance', type: 'select', options: [['', 'Not yet'], ['Yes', 'I was there'], ['No', 'Missed']] }, scale('performance', 'My performance'), { k: 'notes', label: 'Notes', type: 'textarea' });
  return f;
}
function editFootball(id, preset = {}) {
  const item = id && byId('football', id), kind = item?.kind || preset.kind;
  editItem('football', id, FB_LABEL[kind].toLowerCase(), fbFields(kind), preset, () => refreshMission(),
    d => d.start && d.end && d.end <= d.start ? 'End must be after start.' : null);
}
LU.actions.fb = id => editFootball(id);
LU.actions.fbNew = kind => editFootball(null, { kind, date: today() });
LU.actions.fbLog = arg => {
  const [id, date] = arg.split('|'), f = byId('fbSchedule', id);
  editFootball(null, { kind: f.season, date, start: f.start, end: f.end, location: f.location, attended: 'Yes' });
};
LU.actions.fbSlot = id => editItem('fbSchedule', id, 'weekly training', [{ k: 'day', label: 'Day', type: 'select', options: DAYS.map((d, i) => [i, d]) }, { k: 'start', label: 'Start', type: 'time', req: true }, { k: 'end', label: 'End', type: 'time', req: true }, { k: 'location', label: 'Location' }, { k: 'season', label: 'Season', type: 'select', options: [['outdoor', 'Outdoor'], ['indoor', 'Indoor (Halle)']] }], { day: 1, start: '17:30', end: '19:00', season: S().profile.season }, () => refreshMission(), d => d.end <= d.start ? 'End must be after start.' : null);
LU.actions.season = s => { S().profile.season = s; Store.save('profile'); refreshMission(); render(); };
LU.actions.recovery = id => editItem('recovery', id, 'recovery check', [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'session', label: 'After', type: 'select', options: ['Football', 'Match', 'Gym', 'Other'] }, scale('energy', 'Energy'), scale('tired', 'Tiredness'), scale('soreness', 'Muscle soreness'), scale('performance', 'Performance'), scale('recovery', 'General recovery'), { k: 'pain', label: 'Any pain (not just soreness)? Where?' }], { date: today(), session: 'Football', energy: 3, tired: 3, soreness: 2 });
function recoveryAdvice() {
  const r = [...S().recovery].sort((a, b) => a.date.localeCompare(b.date)).pop();
  if (!r || diffDays(r.date, today()) > 2) return 'Log a recovery check after your next session to get a suggestion.';
  if (r.pain) return `You noted pain (${r.pain}). Stop exercises that hurt and tell a parent or coach. See a doctor if it is strong, swollen or does not get better.`;
  if (+r.soreness >= 4 || +r.tired >= 4) return 'You are quite sore or tired. Keep it light: walk, stretch gently, eat well and sleep early. Skip heavy leg work.';
  if (r.energy && +r.energy <= 2) return 'Low energy: eat a proper meal, drink water and consider an easier session.';
  return 'Recovery looks fine. Train as planned and keep your sleep time.';
}
function loadWarnings() {
  const out = [], next = lastDays(7, addDays(today(), 6));
  next.forEach(d => {
    const a = commitments(d), tomorrow = commitments(addDays(d, 1));
    const gym = a.find(c => c.cat === 'gym');
    if (gym && /leg|lower/i.test(gym.title) && tomorrow.some(c => c.cat === 'match')) out.push(`${fmtD(d)}: leg training the day before a match. Move it or go very light.`);
    if (gym && a.some(c => c.cat === 'match')) out.push(`${fmtD(d)}: gym on match day. Better to skip the gym.`);
  });
  if (next.every(d => commitments(d).some(c => ['gym', 'football', 'match'].includes(c.cat)))) out.push('Sport on every one of the next 7 days. Plan at least one full rest day.');
  return out;
}
const fbItem = f => row(`${FB_LABEL[f.kind]}${f.opponent ? ' · ' + esc(f.opponent) : ''}${f.result ? ` <b>${esc(f.result)}</b>` : ''}`, `${fmtD(f.date)} ${esc(f.start || '')} ${esc(f.location || '')}${f.focus ? ' · ' + esc(f.focus) : ''}${f.performance ? ' · performance ' + +f.performance + '/5' : ''}${f.attended === 'No' ? ' · missed' : ''}`, btn('Edit', 'fb', f.id, 'ghost'));
LU.views.football = () => {
  const tabs = ['Training', 'Matches', 'Development', 'Recovery'], tab = tabOf('football', tabs), season = S().profile.season;
  const all = [...S().football].sort((a, b) => b.date.localeCompare(a.date));
  let body;
  if (tab === 'Training') {
    const mine = all.filter(f => f.kind === season), att = mine.filter(f => f.attended);
    const open = lastDays(7).flatMap(d => S().fbSchedule.filter(f => f.season === season && +f.day === dow(d) && !mine.some(r => r.date === d && r.start === f.start)).map(f => ({ d, f })));
    body = `<div class="seg">${btn('☀️ Outdoor season', 'season', 'outdoor', season === 'outdoor' ? 'on' : '')}${btn('🏟 Indoor season', 'season', 'indoor', season === 'indoor' ? 'on' : '')}</div><div class="grid">
    ${card('Weekly times', S().fbSchedule.filter(f => f.season === season).map(f => row(`${DAYS[f.day]} ${esc(f.start)}–${esc(f.end)}`, esc(f.location), btn('Edit', 'fbSlot', f.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Weekly time', 'fbSlot', '', 'pri')}${btn('+ Single session', 'fbNew', season)}</div>`)}
    ${open.length ? card('Were you there?', open.map(({ d, f }) => row(`${fmtD(d)} ${esc(f.start)}`, FB_LABEL[season], btn('Log', 'fbLog', f.id + '|' + d))).join('')) : ''}
    ${card(season === 'indoor' ? 'Hallentraining log' : 'Training log', (att.length ? `<p class="small muted">Attendance: ${att.filter(f => f.attended === 'Yes').length} of ${att.length}</p>` : '') + (mine.slice(0, 15).map(fbItem).join('') || empty('No sessions logged yet.')))}
    ${season === 'indoor' ? card('Indoor technique (average of 5)', chart(['control', 'passing', 'dribbling', 'speed', 'agility'].map(k => avg(mine.filter(f => f[k]).map(f => +f[k]))), ['Control', 'Passing', 'Dribble', 'Speed', 'Agility'], { max: 5 })) : ''}</div>`;
  } else if (tab === 'Matches') {
    const tours = all.filter(f => f.kind === 'tournament'), singles = all.filter(f => f.kind === 'match' && !tours.some(x => x.id === f.tournamentId));
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Match', 'fbNew', 'match', 'pri')}${btn('+ Tournament', 'fbNew', 'tournament')}${btn('Add to Apple Calendar', 'icsExport', '', 'ghost')}</div><div class="grid">${tours.map(x => card(`Tournament · ${esc(x.opponent || fmtD(x.date))}`, fbItem(x) + all.filter(m => m.tournamentId === x.id).map(fbItem).join(''))).join('')}${card('Matches', singles.map(fbItem).join('') || empty('No matches yet.'))}</div>`;
  } else if (tab === 'Development') {
    const r = [...S().fbRatings].sort((a, b) => a.date.localeCompare(b.date)), cur = r[r.length - 1], first = r[0];
    const perf = all.filter(f => f.performance).slice(0, 12).reverse();
    body = `<div class="btns" style="margin:0 0 14px">${btn('Rate my skills', 'rateSkills', '', 'pri')}${btn('Football goals', 'go', 'growth')}</div><div class="grid">${card('Self-rating (1–10)', cur ? SKILLS.filter(k => cur[k]).map(k => { const d = first[k] ? cur[k] - first[k] : 0; return row(k, bar(cur[k] * 10), `<b>${+cur[k]}</b> <span class="small ${d > 0 ? 'ac' : 'muted'}">${d > 0 ? '+' + d : d || ''}</span>`); }).join('') : empty('Rate yourself once a month to see progress.'))}${card('Performance in sessions', chart(perf.map(f => +f.performance), perf.map(f => f.date.slice(8) + '.'), { max: 5, line: true }))}${r.length ? card('Ratings', r.map(x => row(fmtD(x.date), '', btn('Edit', 'rateSkills', x.id, 'ghost'))).join('')) : ''}</div>`;
  } else body = recoveryCard();
  return header('Football', season === 'indoor' ? 'Indoor season · Halle' : 'Outdoor season') + tabsUI('football', tabs, tab) + body;
};
const recoveryCard = () => `<div class="grid">${card('Suggestion', `<p>${esc(recoveryAdvice())}</p>${loadWarnings().map(w => `<p class="warn small">⚠ ${esc(w)}</p>`).join('')}<div class="btns">${btn('+ Recovery check', 'recovery', '', 'pri')}</div>`)}${card('Recent checks', [...S().recovery].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10).map(r => row(`${fmtD(r.date)} · ${esc(r.session)}`, `energy ${r.energy || '–'} · tired ${r.tired || '–'} · sore ${r.soreness || '–'}`, btn('Edit', 'recovery', r.id, 'ghost'))).join('') || empty('None yet.'))}</div>`;
LU.actions.rateSkills = id => editItem('fbRatings', id, 'skill rating', [{ k: 'date', label: 'Date', type: 'date', req: true }, ...SKILLS.map(k => ({ k, label: k + ' (1–10)', type: 'number', min: 1, max: 10, step: 1 }))], { ...S().fbRatings[S().fbRatings.length - 1], id: undefined, date: today() });

/* ---------- gym ---------- */
const LIBRARY = { Chest: ['Bench press', 'Incline dumbbell press', 'Push-up'], Back: ['Pull-up', 'Lat pulldown', 'Seated row'], Legs: ['Squat', 'Goblet squat', 'Lunge', 'Romanian deadlift', 'Leg press', 'Calf raise'], Shoulders: ['Shoulder press', 'Lateral raise', 'Face pull'], Arms: ['Biceps curl', 'Triceps pushdown'], Core: ['Plank', 'Dead bug', 'Hanging knee raise'] };
const exerciseNames = () => [...Object.values(LIBRARY).flat(), ...S().exercises.map(e => e.name)];
LU.actions.gymDay = id => editItem('gymPlan', id, 'gym day', [{ k: 'day', label: 'Day', type: 'select', options: DAYS.map((d, i) => [i, d]) }, { k: 'name', label: 'Session (Push, Pull, Legs, Upper, Rest…)', req: true }, { k: 'time', label: 'Time', type: 'time' }, { k: 'duration', label: 'Minutes', type: 'number', min: 10, max: 240 }, { k: 'exercises', label: 'Planned exercises', type: 'textarea' }], { day: 0, time: '17:00', duration: 60 }, () => refreshMission());
LU.actions.exercise = id => editItem('exercises', id, 'exercise', [{ k: 'name', label: 'Name', req: true }, { k: 'group', label: 'Muscle group', type: 'select', options: Object.keys(LIBRARY) }], {});
LU.actions.workout = id => editItem('workouts', id, 'workout', [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'name', label: 'Name', req: true }, { k: 'notes', label: 'Notes', type: 'textarea' }], { date: today(), name: S().gymPlan.find(g => +g.day === dow(today()))?.name || 'Workout', sets: [] }, w => { if (w && !id) setTimeout(() => LU.actions.addSet(w.id)); });
LU.actions.addSet = wid => {
  const w = byId('workouts', wid), last = w.sets?.[w.sets.length - 1] || {};
  openForm('Add sets', [{ k: 'ex', label: 'Exercise', type: 'select', options: exerciseNames() }, { k: 'count', label: 'Sets', type: 'number', min: 1, max: 20, req: true }, { k: 'reps', label: 'Repetitions', type: 'number', min: 1, max: 200, req: true }, { k: 'weight', label: 'Weight in kg (0 = bodyweight)', type: 'number', min: 0, max: 500, req: true }],
    { ex: last.ex, count: 3, reps: last.reps || 10, weight: last.weight ?? 0 }, d => {
      if (!(d.count >= 1 && d.reps >= 1 && d.weight >= 0)) return 'Check the numbers.';
      w.sets = [...(w.sets || []), ...Array.from({ length: Math.min(20, d.count) }, () => ({ ex: d.ex, reps: d.reps, weight: d.weight }))];
      Store.save('workouts');
    });
};
LU.actions.delSet = arg => { const [wid, ex] = arg.split('|'), w = byId('workouts', wid); confirmBox(`Remove all ${ex} sets from this workout?`, () => { w.sets = w.sets.filter(s => s.ex !== ex); Store.save('workouts'); render(); }, 'Remove'); };
function records() {
  const best = {};
  [...S().workouts].sort((a, b) => a.date.localeCompare(b.date)).forEach(w => (w.sets || []).forEach(s => {
    const b = best[s.ex];
    if (!b || s.weight > b.weight || (s.weight === b.weight && s.reps > b.reps)) best[s.ex] = { ...s, date: w.date };
  }));
  return best;
}
const setSummary = w => Object.entries((w.sets || []).reduce((a, s) => ((a[s.ex] = a[s.ex] || []).push(`${s.reps}${s.weight ? '×' + s.weight + 'kg' : ''}`), a), {}));
LU.views.gym = () => {
  const tabs = ['Workouts', 'Plan', 'Records', 'Recovery'], tab = tabOf('gym', tabs);
  let body;
  if (tab === 'Workouts') {
    const list = [...S().workouts].sort((a, b) => b.date.localeCompare(a.date));
    body = `<div class="btns" style="margin:0 0 14px">${btn('Start workout', 'workout', '', 'pri')}</div>${loadWarnings().map(w => `<p class="warn small">⚠ ${esc(w)}</p>`).join('')}<div class="grid">${list.slice(0, 20).map(w => card(`${fmtD(w.date)} · ${esc(w.name)}`, setSummary(w).map(([ex, s]) => row(esc(ex), esc(s.join(', ')), btn('✕', 'delSet', w.id + '|' + ex, 'ghost'))).join('') + `<div class="btns">${btn('+ Sets', 'addSet', w.id, 'pri')}${btn('Edit', 'workout', w.id)}</div>`)).join('') || card('', empty('No workouts logged yet.'))}</div>`;
  } else if (tab === 'Plan') {
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Gym day', 'gymDay', '', 'pri')}${S().gymPlan.length ? '' : btn('Use example split', 'split')}${btn('+ Exercise', 'exercise')}</div><div class="grid">${card('Weekly split', DAYS.map((d, i) => { const g = S().gymPlan.filter(x => +x.day === i); return g.length ? g.map(x => row(`${d} · ${esc(x.name)}`, `${esc(x.time || '')} ${esc(x.exercises || '')}`, btn('Edit', 'gymDay', x.id, 'ghost'))).join('') : row(d, 'Rest'); }).join(''))}${card('Exercise library', Object.entries(LIBRARY).map(([g, l]) => row(g, l.join(', '))).join('') + S().exercises.map(e => row(esc(e.name), esc(e.group), btn('Edit', 'exercise', e.id, 'ghost'))).join(''))}</div><p class="small muted">Learn technique with a coach or trainer before adding weight.</p>`;
  } else if (tab === 'Records') {
    const r = Object.entries(records()), w = [...S().workouts].sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
    body = `<div class="grid">${card('Personal records', r.map(([ex, s]) => row(esc(ex), fmtD(s.date), `<b>${s.weight ? +s.weight + ' kg × ' : ''}${+s.reps}${s.weight ? '' : ' reps'}</b>`)).join('') || empty('Records appear after your first workout.'))}${card('Sets per workout', chart(w.map(x => x.sets?.length || 0), w.map(x => x.date.slice(8) + '.')))}${card('Goals', `<p class="muted small">Set fitness goals with milestones.</p><div class="btns">${btn('Fitness goals', 'go', 'growth')}${btn('Bodyweight', 'go', 'body')}</div>`)}</div>`;
  } else body = recoveryCard();
  return header('Gym', 'Train around football, and rest on purpose.') + tabsUI('gym', tabs, tab) + body;
};
LU.actions.split = () => {
  ['Push', 'Pull', 'Legs', 'Rest', 'Upper body', 'Lower body', 'Rest'].forEach((name, day) => S().gymPlan.push({ id: uid(), day, name, time: name === 'Rest' ? '' : '17:00', duration: 60, exercises: '' }));
  Store.save('gymPlan'); refreshMission(); render(); toast('Example added. Adjust it around your football days.');
};

/* ---------- nutrition ---------- */
const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
/* name, slot, days, ingredients */
const IDEAS = [
  ['Oats with banana and yoghurt', 'Breakfast', 'school,football,gym,tournament', 'Haferflocken, Banane, Joghurt, Milch, Nüsse'],
  ['Wholegrain bread with egg and tomato', 'Breakfast', 'school,rest,recovery,gym', 'Vollkornbrot, Eier, Tomaten'],
  ['Quark bowl with berries', 'Breakfast', 'school,gym,rest', 'Magerquark, TK-Beeren, Haferflocken, Honig'],
  ['Lunchbox: cheese roll, carrots, apple', 'Lunch', 'school', 'Vollkornbrötchen, Käse, Karotten, Gurke, Äpfel'],
  ['Lunchbox: pasta salad with vegetables', 'Lunch', 'school,tournament', 'Nudeln, Paprika, Mais, Mozzarella, Olivenöl'],
  ['Rice with chicken and vegetables', 'Lunch', 'football,gym,rest,recovery', 'Reis, Hähnchenbrust, TK-Gemüse'],
  ['Rice with chickpeas and vegetables', 'Lunch', 'football,gym,rest,recovery', 'Reis, Kichererbsen, TK-Gemüse'],
  ['Banana and jam sandwich (1–2 h before)', 'Snack', 'football,tournament', 'Bananen, Toastbrot, Marmelade'],
  ['Cocoa milk or yoghurt with fruit (after training)', 'Snack', 'football,gym,recovery', 'Milch, Kakao, Joghurt, Obst'],
  ['Nuts, apple and water', 'Snack', 'school,rest,recovery', 'Nüsse, Äpfel, Mineralwasser'],
  ['Tournament pack: rolls, bananas, rice cakes', 'Snack', 'tournament', 'Brötchen, Bananen, Reiswaffeln, Mineralwasser'],
  ['Pasta with tomato and lentil sauce', 'Dinner', 'football,tournament,gym,school', 'Nudeln, Passata, rote Linsen, Zwiebeln'],
  ['Potatoes, herb quark and cucumber salad', 'Dinner', 'rest,recovery,school', 'Kartoffeln, Kräuterquark, Gurke'],
  ['Vegetable omelette with bread', 'Dinner', 'recovery,gym,rest', 'Eier, Paprika, Spinat, Vollkornbrot'],
  ['Falafel wraps', 'Dinner', 'school,gym,football', 'Wraps, Falafel, Salat, Joghurt'],
  ['Chicken wraps', 'Dinner', 'school,gym,football', 'Wraps, Hähnchenbrust, Salat, Joghurt']
];
function foodDay(d = today()) {
  const c = commitments(d);
  if (c.some(x => /tournament|turnier/i.test(x.title))) return 'tournament';
  if (c.some(x => x.cat === 'football' || x.cat === 'match')) return 'football';
  if (c.some(x => x.cat === 'gym')) return 'gym';
  if (c.some(x => x.cat === 'school')) return 'school';
  if (commitments(addDays(d, -1)).some(x => x.cat === 'match')) return 'recovery';
  return 'rest';
}
const FOOD_TIP = { football: 'Football day: enough energy and carbohydrates (bread, pasta, rice, fruit) and steady drinking.', tournament: 'Tournament day: pack easy snacks, eat small amounts between games and keep drinking.', gym: 'Gym day: balanced meals with a protein source in each.', school: 'School day: a real breakfast and a packed lunch help you focus.', recovery: 'Recovery day: regular meals, fruit, vegetables, protein and sleep.', rest: 'Rest day: regular meals and plenty of variety.' };
const avoided = () => S().profile.avoidFoods.toLowerCase().split(/[,\n]/).map(x => x.trim()).filter(x => x.length > 2);
function ideasFor(type) {
  const no = avoided();
  return IDEAS.filter(i => i[2].split(',').includes(type) && !no.some(n => (i[0] + ' ' + i[3]).toLowerCase().includes(n)));
}
const suggestion = (slot, d = today()) => { const l = ideasFor(foodDay(d)).filter(i => i[1] === slot); return l.length ? l[Math.floor(parseD(d) / 864e5) % l.length] : null; };
const MEAL_FIELDS = [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'slot', label: 'Meal', type: 'select', options: SLOTS }, { k: 'name', label: 'What did you eat?', req: true },
  { k: 'fruit', label: 'Fruit', type: 'select', options: ['No', 'Yes'] }, { k: 'veg', label: 'Vegetables', type: 'select', options: ['No', 'Yes'] },
  { k: 'protein', label: 'Protein in g (optional, from the label)', type: 'number', min: 0 }, { k: 'carbs', label: 'Carbohydrates in g (optional)', type: 'number', min: 0 }, { k: 'fat', label: 'Fat in g (optional)', type: 'number', min: 0 }];
LU.actions.meal = id => editItem('meals', id, 'meal', MEAL_FIELDS, { date: today(), slot: 'Lunch' });
LU.actions.mealFrom = key => { const saved = byId('savedMeals', key), i = IDEAS.find(x => x[0] === key); editItem('meals', null, 'meal', MEAL_FIELDS, { date: today(), slot: saved?.slot || i?.[1], name: saved?.name || i?.[0] }); };
LU.actions.savedMeal = id => editItem('savedMeals', id, 'saved meal', [{ k: 'name', label: 'Meal or favourite food', req: true }, { k: 'slot', label: 'Meal', type: 'select', options: SLOTS }, { k: 'ingredients', label: 'Ingredients (comma separated)', type: 'textarea' }], { slot: 'Dinner' });
function addShopping(text) {
  const have = new Set(S().shopping.filter(s => !s.done).map(s => s.item.toLowerCase()));
  let n = 0;
  String(text).split(/[,\n]/).map(x => x.trim()).filter(Boolean).forEach(item => { if (!have.has(item.toLowerCase())) { have.add(item.toLowerCase()); S().shopping.push({ id: uid(), item, done: false }); n++; } });
  Store.save('shopping'); render(); toast(n + ' items added to your shopping list');
}
LU.actions.shopIdea = key => addShopping(IDEAS.find(x => x[0] === key)?.[3] || byId('savedMeals', key)?.ingredients || '');
LU.actions.shopAdd = () => openForm('Add to shopping list', [{ k: 'items', label: 'Items (comma separated)', req: true }], {}, d => { setTimeout(() => addShopping(d.items)); });
LU.actions.shopTick = id => { const s = byId('shopping', id); s.done = !s.done; Store.save('shopping'); render(); };
LU.actions.shopClear = () => { S().shopping = S().shopping.filter(s => !s.done); Store.save('shopping'); render(); };
LU.views.nutrition = () => {
  const tabs = ['Today', 'Ideas', 'Shopping', 'Saved'], tab = tabOf('nutrition', tabs), t = today(), type = foodDay(t), meals = S().meals.filter(m => m.date === t);
  const idea = i => row(esc(i[0]), `${i[1]} · ${esc(i[3])}`, btn('Ate it', 'mealFrom', i[0], 'ghost') + btn('🛒', 'shopIdea', i[0], 'ghost'));
  let body;
  if (tab === 'Today') {
    const sum = k => meals.reduce((a, m) => a + (+m[k] || 0), 0);
    body = `<div class="grid">${card('Suggested today', `<p class="small muted">${FOOD_TIP[type]}</p>` + (SLOTS.map(s => suggestion(s)).filter(Boolean).map(idea).join('') || empty('No matching idea. Check your avoided foods.')))}
    ${card('Eaten today', meals.map(m => row(esc(m.name), `${esc(m.slot)}${m.fruit === 'Yes' ? ' · fruit' : ''}${m.veg === 'Yes' ? ' · vegetables' : ''}`, btn('Edit', 'meal', m.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Meal', 'meal', '', 'pri')}</div>`)}
    ${card('Water and variety', `<div class="kpis">${kpi(S().water[t] || 0, 'Glasses')}${kpi(meals.filter(m => m.fruit === 'Yes').length, 'With fruit')}${kpi(meals.filter(m => m.veg === 'Yes').length, 'With vegetables')}</div><div class="btns">${btn('+ Glass', 'water', 1, 'pri')}${btn('− Glass', 'water', -1)}</div>${sum('protein') + sum('carbs') + sum('fat') ? `<p class="small muted">Entered: protein ${sum('protein')} g · carbs ${sum('carbs')} g · fat ${sum('fat')} g</p>` : ''}`)}</div>`;
  } else if (tab === 'Ideas') {
    const names = { school: 'School days', football: 'Football days', tournament: 'Tournament days', gym: 'Gym days', rest: 'Rest days', recovery: 'Recovery days' };
    body = `<p class="small muted">Basic ingredients you can find at Aldi, Lidl, Rewe or Edeka. If you have an allergy, always check the label.</p><br><div class="grid">${Object.entries(names).map(([k, n]) => card(n, ideasFor(k).map(idea).join(''))).join('')}</div>`;
  } else if (tab === 'Shopping') {
    body = card('Shopping list', S().shopping.map(s => row(esc(s.item), '', '', check(s.done, 'shopTick', s.id, s.item), s.done ? 'done' : '')).join('') || empty('Tap 🛒 on a meal idea, or add items.')) + `<div class="btns">${btn('+ Items', 'shopAdd', '', 'pri')}${btn('Clear ticked', 'shopClear')}</div>`;
  } else body = card('Saved meals and favourites', S().savedMeals.map(m => row(esc(m.name), `${esc(m.slot)} ${esc(m.ingredients || '')}`, btn('Ate it', 'mealFrom', m.id, 'ghost') + btn('🛒', 'shopIdea', m.id, 'ghost') + btn('Edit', 'savedMeal', m.id, 'ghost'))).join('') || empty('Nothing saved yet.')) + `<div class="btns">${btn('+ Save a meal', 'savedMeal', '', 'pri')}${btn('Preferences', 'foodPrefs')}${btn('Body tracker', 'go', 'body')}</div>`;
  return header('Nutrition', 'Fuel for energy, growth and recovery. No diets.') + tabsUI('nutrition', tabs, tab) + body;
};

/* ---------- body (optional) ---------- */
LU.actions.body = id => editItem('body', id, 'measurement', [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'weight', label: 'Weight (kg)', type: 'number', min: 20, max: 300 }, { k: 'height', label: 'Height (cm)', type: 'number', min: 80, max: 250 }, scale('energy', 'Energy'), { k: 'measure', label: 'Other measurements (optional)' }, { k: 'note', label: 'Strength or fitness progress', type: 'textarea' }], { date: today() });
LU.views.body = () => {
  const list = [...S().body].sort((a, b) => a.date.localeCompare(b.date));
  const series = k => { const l = list.filter(x => x[k]).slice(-12); return chart(l.map(x => +x[k]), l.map(x => fmtD(x.date, { day: 'numeric', month: 'numeric' })), { line: true }); };
  return header('Body', 'Optional and private. No targets while you are growing.', btn('+ Entry', 'body', '', 'pri')) + `<div class="grid">${card('Weight (kg)', series('weight'))}${card('Height (cm)', series('height'))}${card('History', [...list].reverse().map(x => row(fmtD(x.date), [x.weight && +x.weight + ' kg', x.height && +x.height + ' cm', esc(x.measure), esc(x.note)].filter(Boolean).join(' · '), btn('Edit', 'body', x.id, 'ghost'))).join('') || empty('No entries. Use this only if it helps you.'), 'wide')}</div>`;
};
