'use strict';
/* core: utilities, state, persistence (browser + optional private cloud sync) */
const LU = { views: {}, actions: {} };

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const diffDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const dow = s => (parseD(s).getDay() + 6) % 7; // Monday = 0
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const fmtD = (s, o) => parseD(s).toLocaleDateString('en-GB', o || { weekday: 'short', day: 'numeric', month: 'short' });
const toMin = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toTime = m => { m = ((m % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const lastDays = (n, end = today()) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));

const LISTS = ['timetable', 'holidays', 'events', 'fbSchedule', 'football', 'recovery', 'fbRatings', 'gymPlan', 'exercises', 'workouts', 'body',
  'habits', 'homework', 'subjects', 'grades', 'exams', 'vocab', 'books', 'readLog', 'studyLog', 'notes', 'meals', 'savedMeals', 'shopping',
  'sleep', 'people', 'social', 'challenges', 'goals', 'journal', 'chat'];
const MAPS = ['profile', 'habitLog', 'mission', 'water', 'routines', 'routineLog'];
const SUBJECTS = ['Mathematik', 'Deutsch', 'Englisch', 'Biologie', 'Chemie', 'Physik', 'Geschichte', 'Geographie', 'Wirtschaft', 'Sport', 'Kunst', 'Musik', 'Informatik', 'Religion', 'Ethik'];

const defaults = () => {
  const s = {};
  LISTS.forEach(k => s[k] = []);
  MAPS.forEach(k => s[k] = {});
  s.subjects = SUBJECTS.map((name, i) => ({ id: 'sub' + i, name, wWritten: 50, weight: 1 }));
  s.profile = {
    name: '', setupDone: false, season: 'outdoor', travelMin: 20, homeworkTime: '14:30', foodPrefs: '', avoidFoods: '',
    wakeSchool: '06:30', bedSchool: '22:00', wakeWeekend: '08:30', bedWeekend: '23:00', wakeHoliday: '08:30', bedHoliday: '23:00', remind: false
  };
  s.routines = {
    morning: ['Drink a glass of water', 'Get ready', 'Eat breakfast'],
    evening: ['Put the phone away', 'Brush teeth', 'Wind down with a book'],
    prep: ['Pack school bag', 'Pack sports bag', 'Lay out clothes', 'Check tomorrow']
  };
  return s;
};

const Store = {
  state: defaults(), stamps: {}, cloud: null, status: 'This device only',
  PREFIX: 'levelup.v1',
  loadLocal() {
    try {
      const raw = localStorage.getItem(this.PREFIX);
      if (!raw) return;
      const { state, stamps } = JSON.parse(raw);
      this.apply(state); this.stamps = stamps || {};
    } catch (e) { this.status = 'Browser storage unavailable'; }
  },
  apply(data) {
    for (const k of [...LISTS, ...MAPS]) {
      if (data[k] === undefined) continue;
      this.state[k] = k === 'profile' || k === 'routines' ? { ...this.state[k], ...data[k] } : data[k];
    }
  },
  saveLocal() {
    try { localStorage.setItem(this.PREFIX, JSON.stringify({ state: this.state, stamps: this.stamps })); }
    catch (e) { if (!this.cloud) toast('Could not save on this device. Export a backup in Settings.'); }
  },
  save(...keys) {
    keys.forEach(k => this.stamps[k] = Date.now());
    this.saveLocal();
    keys.forEach(k => this.queue(k));
  },
  /* cloud: one private document per data key, split when large */
  pending: new Set(), busy: false, timer: null,
  queue(k) { if (!this.cloud) return; this.pending.add(k); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 700); },
  async flush() {
    if (this.busy || !this.cloud) return;
    this.busy = true;
    let k;
    try {
      while (this.pending.size) {
        k = this.pending.values().next().value;
        this.pending.delete(k);
        const json = JSON.stringify(this.state[k]);
        const parts = [];
        for (let i = 0; i < json.length; i += 50000) parts.push(json.slice(i, i + 50000));
        const at = this.stamps[k] || Date.now();
        for (let i = parts.length - 1; i >= 0; i--)
          await this.cloud.doc(i ? `${k}__${i}` : k).set({ json: parts[i], parts: parts.length, at });
      }
      this.status = 'Synced to your private storage';
    } catch (e) { if (k) this.pending.add(k); this.status = 'Sync failed. Your data is still on this device.'; }
    this.busy = false;
  },
  async connectCloud() {
    if (!window.claude?.use) return false;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return false;
    const col = db.collection('data/users/' + await user.id());
    const snap = await col.get();
    const docs = {};
    snap.docs.forEach(d => docs[d.id] = d.data());
    const newer = {}, push = [];
    for (const k of [...LISTS, ...MAPS]) {
      const head = docs[k];
      if (head && head.at > (this.stamps[k] || 0)) {
        let json = head.json, ok = true;
        for (let i = 1; i < head.parts; i++) { const p = docs[`${k}__${i}`]; if (!p || p.at !== head.at) { ok = false; break; } json += p.json; }
        if (ok) { newer[k] = JSON.parse(json); this.stamps[k] = head.at; }
      } else if (this.stamps[k] && (!head || head.at < this.stamps[k])) push.push(k);
    }
    this.apply(newer);
    this.cloud = col; this.status = 'Synced to your private storage';
    this.saveLocal();
    push.forEach(k => this.queue(k));
    return Object.keys(newer).length > 0;
  },
  async wipe() {
    this.pending.clear();
    if (this.cloud) { const snap = await this.cloud.get(); for (const d of snap.docs) await this.cloud.doc(d.id).delete(); }
    try { localStorage.removeItem(this.PREFIX); localStorage.removeItem('levelup.proxy'); localStorage.removeItem('levelup.token'); } catch (e) { }
    this.state = defaults(); this.stamps = {};
  }
};
const S = () => Store.state;
const byId = (list, id) => S()[list].find(x => x.id === id);
const upsert = (list, item) => {
  const a = S()[list], i = a.findIndex(x => x.id === item.id);
  if (i < 0) a.push({ ...item, id: item.id || uid() }); else a[i] = item;
  Store.save(list);
};
const remove = (list, id) => { S()[list] = S()[list].filter(x => x.id !== id); Store.save(list); };
