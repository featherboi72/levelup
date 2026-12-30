'use strict';
/* school: grades, exams, homework, timetable; learning centre */
const subjectOpts = () => S().subjects.map(s => [s.id, s.name]);
LU.actions.subject = id => editItem('subjects', id, 'subject', [{ k: 'name', label: 'Name', req: true }, { k: 'wWritten', label: 'Weight of written exams in % (rest: oral and other)', type: 'number', min: 0, max: 100, req: true }, { k: 'weight', label: 'Weight in overall average (e.g. 2 for main subjects)', type: 'number', min: 0, max: 5, req: true }], { wWritten: 50, weight: 1 },
  (s, gone) => { if (!s) { S().grades = S().grades.filter(g => g.subjectId !== gone); S().exams = S().exams.filter(g => g.subjectId !== gone); S().homework = S().homework.filter(g => g.subjectId !== gone); Store.save('grades', 'exams', 'homework'); } });
LU.actions.grade = id => {
  const fields = [{ k: 'subjectId', label: 'Subject', type: 'select', options: subjectOpts() }, { k: 'type', label: 'Assessment', type: 'select', options: GRADE_TYPES },
    { k: 'value', label: 'Grade (1–6, e.g. 2, 2+, 3-, 2,5)', req: true }, { k: 'weight', label: 'Weight within its group (1 = normal, 2 = double)', type: 'number', min: 0.1, max: 10, req: true }, { k: 'date', label: 'Date', type: 'date', req: true }, { k: 'note', label: 'Note' }];
  editItem('grades', id, 'grade', fields, { type: 'Written exam', weight: 1, date: today(), subjectId: TAB.gradeSubject }, null, d => {
    const n = parseGrade(d.value); if (n == null) return 'Enter a German grade from 1 to 6, for example 2+ or 3,3.';
    if (!(d.weight > 0)) return 'Weight must be greater than 0.';
    d.value = n; TAB.gradeSubject = d.subjectId;
  });
};
LU.actions.exam = id => editItem('exams', id, 'exam', [{ k: 'subjectId', label: 'Subject', type: 'select', options: subjectOpts() }, { k: 'date', label: 'Exam date', type: 'date', req: true }, { k: 'topics', label: 'Topics (comma or line separated)', type: 'textarea' },
  { k: 'difficulty', label: 'Difficulty', type: 'select', options: [[1, '1 · easy'], [2, '2'], [3, '3 · medium'], [4, '4'], [5, '5 · very hard']] }, { k: 'prep', label: 'Preparation status %', type: 'number', min: 0, max: 100, req: true }, { k: 'notes', label: 'Personal notes', type: 'textarea' }],
  { difficulty: 3, prep: 0 }, (e, gone) => {
    if (e) planStudy(e); else { S().events = S().events.filter(x => x.examId !== gone || x.source !== 'auto'); Store.save('events'); }
    refreshMission();
  });
LU.actions.homework = id => editItem('homework', id, 'homework', [{ k: 'subjectId', label: 'Subject', type: 'select', options: subjectOpts() }, { k: 'title', label: 'Task', req: true }, { k: 'due', label: 'Due date', type: 'date', req: true }, { k: 'min', label: 'Estimated minutes', type: 'number', min: 5, max: 600 }], { due: addDays(today(), 1), min: 30 }, () => refreshMission());
LU.actions.hwDone = id => { const h = byId('homework', id); h.done = !h.done; h.doneDate = h.done ? today() : ''; Store.save('homework'); const m = mission().find(x => x.ref === id); if (m) { m.done = h.done; Store.save('mission'); } render(); };
LU.actions.lesson = id => editItem('timetable', id, 'lesson', [{ k: 'day', label: 'Day', type: 'select', options: DAYS.slice(0, 6).map((d, i) => [i, d]) }, { k: 'start', label: 'Start', type: 'time', req: true }, { k: 'end', label: 'End', type: 'time', req: true }, { k: 'subject', label: 'Subject or "School"', req: true }], { day: 0, start: '08:00', end: '13:00', subject: 'School' }, () => refreshMission(), d => d.end <= d.start ? 'End must be after start.' : null);

LU.views.school = () => {
  const tabs = ['Overview', 'Grades', 'Exams', 'Homework', 'Timetable'], tab = tabOf('school', tabs), t = today(), o = gradeOverview();
  const exams = upcomingExams();
  const examRow = e => row(`<b>${esc(subName(e.subjectId))}</b> <span class="chip">difficulty ${+e.difficulty}</span>`, `${fmtD(e.date)} · in ${diffDays(t, e.date)} days${e.topics ? ' · ' + esc(e.topics) : ''}${bar(e.prep)}${+e.prep}% prepared`, btn('Edit', 'exam', e.id, 'ghost'));
  let body;
  if (tab === 'Overview') {
    const hist = [...S().grades].sort((a, b) => a.date.localeCompare(b.date)).slice(-12);
    body = `<div class="grid">${card('Overall average', `<div class="big">${fmtG(o.overall)}</div><p class="small muted">German scale: 1 is best, 6 is lowest.</p><div class="kpis">${kpi(o.best ? fmtG(o.best.a) : '–', o.best ? 'Best: ' + esc(o.best.s.name) : 'Best subject')}${kpi(o.weakest ? fmtG(o.weakest.a) : '–', o.weakest ? 'Weakest: ' + esc(o.weakest.s.name) : 'Weakest subject')}</div><div class="btns">${btn('+ Grade', 'grade', '', 'pri')}</div>`)}
    ${card('Subject averages', o.rows.map(({ s, a }) => { const tr = gradeTrend(s); return row(esc(s.name), tr < -.005 ? '<span class="ac">▲ improved with the latest grade</span>' : tr > .005 ? '<span class="warn">▼ declined with the latest grade</span>' : '', `<b>${fmtG(a)}</b>`); }).join('') || empty('Add a grade to see averages.'))}
    ${card('Grade history (higher bar = better)', chart(hist.map(g => 7 - g.value), hist.map(g => subName(g.subjectId).slice(0, 3)), { max: 6, fmt: v => String(Math.round((7 - v) * 10) / 10).replace('.', ',') }))}
    ${card('Upcoming exams', exams.slice(0, 4).map(examRow).join('') || empty('No exams planned.') + btn('+ Exam', 'exam'))}</div>`;
  } else if (tab === 'Grades') {
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Grade', 'grade', '', 'pri')}${btn('+ Subject', 'subject')}</div><div class="grid">${S().subjects.map(s => { const g = S().grades.filter(x => x.subjectId === s.id).sort((a, b) => b.date.localeCompare(a.date)); return card(esc(s.name), row(`<b class="big" style="font-size:24px">${fmtG(subjectAvg(s))}</b>`, `Written ${+s.wWritten}% · other ${100 - s.wWritten}% · overall weight ${+s.weight}`, btn('Settings', 'subject', s.id, 'ghost')) + g.map(x => row(`${fmtG(x.value)} · ${esc(x.type)}`, `${fmtD(x.date)} · weight ${+x.weight}${x.note ? ' · ' + esc(x.note) : ''}`, btn('Edit', 'grade', x.id, 'ghost'))).join('')); }).join('')}</div>`;
  } else if (tab === 'Exams') {
    const past = S().exams.filter(e => e.date < t);
    const sessions = S().events.filter(e => e.source === 'auto' && e.date >= t).sort((a, b) => a.date.localeCompare(b.date));
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Exam', 'exam', '', 'pri')}</div><div class="grid">${card('Upcoming', exams.map(examRow).join('') || empty('No exams planned.'))}${card('Planned study sessions', sessions.slice(0, 20).map(e => row(esc(e.title), `${fmtD(e.date)} · ${esc(e.start)}–${esc(e.end)}`, btn('Edit', 'event', e.id, 'ghost'))).join('') || empty('Sessions are planned automatically when you add an exam.'))}${past.length ? card('Past', past.map(e => row(esc(subName(e.subjectId)), fmtD(e.date), btn('Edit', 'exam', e.id, 'ghost'))).join('')) : ''}</div>`;
  } else if (tab === 'Homework') {
    const list = [...S().homework].sort((a, b) => !!a.done - !!b.done || a.due.localeCompare(b.due));
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Homework', 'homework', '', 'pri')}</div>${card('', list.slice(0, 40).map(h => row(`${esc(subName(h.subjectId))}: ${esc(h.title)}`, `due ${fmtD(h.due)}${!h.done && h.due < t ? ' · <span class="warn">still open</span>' : ''}`, btn('Edit', 'homework', h.id, 'ghost'), check(h.done, 'hwDone', h.id, h.title), h.done ? 'done' : '')).join('') || empty('No homework. Nice.'))}`;
  } else {
    body = `<div class="btns" style="margin:0 0 14px">${btn('+ Lesson', 'lesson', '', 'pri')}${btn('+ Holidays', 'holiday')}</div><div class="grid">${DAYS.slice(0, 5).map((d, i) => card(d, S().timetable.filter(l => +l.day === i).sort((a, b) => a.start.localeCompare(b.start)).map(l => row(esc(l.subject), '', btn('Edit', 'lesson', l.id, 'ghost'), `<time>${esc(l.start)}<br>${esc(l.end)}</time>`)).join('') || empty('No lessons'))).join('')}</div>`;
  }
  return header('School', 'Grades 1–6, exams and study plan') + tabsUI('school', tabs, tab) + body;
};

/* ---------- learning centre ---------- */
const TOPICS = ['Psychology', 'Science', 'History', 'Geography', 'Technology', 'Programming', 'Finance', 'Economics', 'Philosophy', 'Communication', 'Critical thinking', 'General knowledge', 'Languages', 'School'];
const POMO = { end: 0, left: 0, min: 20, topic: 'School', timer: null };
const logStudy = (topic, min) => upsert('studyLog', { id: uid(), date: today(), topic, min });
const clock = () => { const s = POMO.end ? Math.max(0, Math.round((POMO.end - Date.now()) / 1000)) : POMO.left || POMO.min * 60; return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
function tick() {
  const el = document.getElementById('clock'); if (el) el.textContent = clock();
  if (POMO.end && Date.now() >= POMO.end) {
    clearInterval(POMO.timer); POMO.end = 0; POMO.left = 0; logStudy(POMO.topic, POMO.min);
    toast(`${POMO.min} minutes logged. Take a short break.`); navigator.vibrate?.(300); render();
  }
}
function startClock(sec) { POMO.end = Date.now() + sec * 1000; clearInterval(POMO.timer); POMO.timer = setInterval(tick, 500); render(); }
LU.actions.pomo = min => { POMO.min = +min; POMO.left = 0; POMO.topic = document.getElementById('ptopic').value; startClock(POMO.min * 60); };
LU.actions.pomoPause = () => { if (POMO.end) { POMO.left = Math.max(1, Math.round((POMO.end - Date.now()) / 1000)); POMO.end = 0; clearInterval(POMO.timer); render(); } else startClock(POMO.left); };
LU.actions.pomoStop = () => { clearInterval(POMO.timer); POMO.end = POMO.left = 0; render(); };
LU.actions.study = id => editItem('studyLog', id, 'study session', [{ k: 'date', label: 'Date', type: 'date', req: true }, { k: 'topic', label: 'Topic', type: 'select', options: TOPICS }, { k: 'min', label: 'Minutes', type: 'number', min: 1, max: 480, req: true }], { date: today(), min: 20, topic: 'School' });
LU.actions.vocab = id => editItem('vocab', id, 'flashcard', [{ k: 'front', label: 'Front (word or question)', req: true }, { k: 'back', label: 'Back (meaning or answer)', req: true }, { k: 'deck', label: 'Deck', ph: 'Englisch' }], { box: 1, due: today(), deck: TAB.deck || '' }, d => { if (d) TAB.deck = d.deck; });
const dueCards = () => S().vocab.filter(v => (v.due || today()) <= today());
LU.actions.review = () => {
  const v = dueCards()[0];
  if (!v) { closeModal(); render(); return toast(S().vocab.length ? 'All cards reviewed for today' : 'Add a card first'); }
  openSheet(`Review · ${dueCards().length} left`, `<p class="small muted">${esc(v.deck)}</p><div class="big" style="margin:24px 0;text-align:center">${esc(v.front)}</div><div id="ans" hidden><p class="ac" style="text-align:center;font-size:22px">${esc(v.back)}</p><div class="btns">${btn('Not yet', 'rate', v.id + '|0')}${btn('I knew it', 'rate', v.id + '|1', 'pri')}</div></div><div class="btns">${btn('Show answer', 'reveal', '', 'pri')}</div>`);
};
LU.actions.reveal = (_, el) => { document.getElementById('ans').hidden = false; el.parentElement.remove(); };
LU.actions.rate = arg => {
  const [id, ok] = arg.split('|'), v = byId('vocab', id);
  v.box = +ok ? Math.min(5, (v.box || 1) + 1) : 1;
  v.due = addDays(today(), +ok ? [0, 1, 2, 4, 9, 21][v.box] : 1);
  Store.save('vocab'); LU.actions.review();
};
LU.actions.book = id => editItem('books', id, 'book', [{ k: 'title', label: 'Title', req: true }, { k: 'total', label: 'Total pages', type: 'number', min: 1 }, { k: 'page', label: 'Current page', type: 'number', min: 0 }], { page: 0 });
LU.actions.pages = id => openForm('Log reading', [{ k: 'pages', label: 'Pages read today', type: 'number', min: 1, max: 2000, req: true }], { pages: 10 }, d => {
  const b = byId('books', id); if (!(d.pages > 0)) return 'Enter at least 1 page.';
  b.page = (+b.page || 0) + d.pages; if (b.total) b.page = Math.min(b.page, b.total);
  Store.save('books'); upsert('readLog', { id: uid(), date: today(), bookId: id, pages: d.pages });
});
LU.actions.note = id => editItem('notes', id, 'note', [{ k: 'title', label: 'Title', req: true }, { k: 'topic', label: 'Topic', type: 'select', options: TOPICS }, { k: 'body', label: 'What did you learn?', type: 'textarea' }], { date: today(), topic: 'General knowledge' });
LU.views.learn = () => {
  const [topic, text, min] = challengeFor(today()), week = lastDays(7);
  const perDay = week.map(d => S().studyLog.filter(s => s.date === d).reduce((a, s) => a + +s.min, 0));
  const running = POMO.end || POMO.left;
  return header('Learning', 'Small sessions, 5–20 minutes') + `<div class="grid">` +
    card("Today's challenge", `<p><span class="chip">${topic}</span> <span class="chip">${min} min</span></p><p style="margin-top:8px">${text}</p><div class="btns">${btn('Done, log it', 'challengeDone', '', 'pri')}</div>`) +
    card('Focus timer', `<div class="big" id="clock" style="text-align:center;font-size:56px">${clock()}</div><label for="ptopic">Topic</label><select id="ptopic">${TOPICS.map(x => `<option ${x === POMO.topic ? 'selected' : ''}>${x}</option>`).join('')}</select><div class="btns">${running ? btn(POMO.end ? 'Pause' : 'Resume', 'pomoPause', '', 'pri') + btn('Stop', 'pomoStop') : [5, 15, 20, 25].map(m => btn(m + ' min', 'pomo', m, m === 20 ? 'pri' : '')).join('')}</div>`) +
    card('Study minutes, last 7 days', chart(perDay.map(v => v || null), week.map(d => DAYS[dow(d)])) + [...S().studyLog].reverse().slice(0, 4).map(s => row(`${esc(s.topic)} · ${+s.min} min`, fmtD(s.date), btn('Edit', 'study', s.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Session', 'study')}</div>`) +
    card('Flashcards and vocabulary', `<div class="kpis">${kpi(dueCards().length, 'Due today')}${kpi(S().vocab.length, 'Cards')}</div><div class="btns">${btn('Review', 'review', '', 'pri')}${btn('+ Card', 'vocab')}</div>${[...S().vocab].reverse().slice(0, 6).map(v => row(esc(v.front), esc(v.back), btn('Edit', 'vocab', v.id, 'ghost'))).join('')}`) +
    card('Reading', S().books.map(b => row(esc(b.title), `page ${+b.page || 0}${b.total ? ' of ' + +b.total + bar(b.page / b.total * 100) : ''}`, btn('+ Pages', 'pages', b.id) + btn('Edit', 'book', b.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Book', 'book')}</div>`) +
    card('Knowledge journal', [...S().notes].reverse().slice(0, 10).map(n => row(esc(n.title), `${esc(n.topic)} · ${esc((n.body || '').slice(0, 80))}`, btn('Open', 'note', n.id, 'ghost'))).join('') + `<div class="btns">${btn('+ Note', 'note')}${btn('Learning goals', 'go', 'growth', 'ghost')}</div>`) + `</div>`;
};
LU.actions.challengeDone = () => { const [topic, , min] = challengeFor(today()); logStudy(topic, min); toast('Logged. 1% smarter.'); render(); };
