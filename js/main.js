'use strict';
/* navigation, event handling, startup */
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const NAV = [
  ['home', 'Home', 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z'],
  ['calendar', 'Calendar', 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5'],
  ['habits', 'Habits', 'M20 12a8 8 0 11-8-8M8 12l3 3 9-9'],
  ['school', 'School', 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5'],
  ['learn', 'Learning', 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14'],
  ['football', 'Football', 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8l4 3-1.5 4.5h-5L8 11z'],
  ['gym', 'Gym', 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12'],
  ['nutrition', 'Nutrition', 'M12 8c-6-4-10 2-7 8 2 5 5 5 7 3 2 2 5 2 7-3 3-6-1-12-7-8zM12 8c0-3 1-4 3-5'],
  ['sleep', 'Sleep', 'M20 14A8 8 0 1110 4a7 7 0 0010 10z'],
  ['body', 'Body', 'M12 3a2 2 0 100 4 2 2 0 000-4zM5 9h14M12 9v6l-3 6M12 15l3 6'],
  ['growth', 'Growth', 'M4 19l5-6 4 3 7-9M15 7h5v5'],
  ['journal', 'Journal', 'M6 3h12v18H6zM9 8h6M9 12h6'],
  ['coach', 'AI Coach', 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'],
  ['stats', 'Statistics', 'M5 20v-8M12 20V4M19 20v-11'],
  ['settings', 'Settings', 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4']
];
const MAIN = ['home', 'calendar', 'habits', 'school'];
const route = () => { const r = location.hash.slice(1); return Object.hasOwn(LU.views, r) ? r : 'home'; };
function render() {
  const r = route(), view = document.getElementById('view');
  view.innerHTML = LU.views[r]();
  if (view.dataset.route !== r) { view.dataset.route = r; view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
  const b = ([id, name, d]) => `<button type="button" data-act="go" data-arg="${id}" class="${r === id ? 'on' : ''}" ${r === id ? 'aria-current="page"' : ''}>${icon(d)}<span>${name}</span></button>`;
  document.getElementById('side').innerHTML = '<div class="brand"><img src="icons/logo.svg" alt="" width="30" height="30"><b>LEVEL UP</b></div>' + NAV.map(b).join('');
  document.getElementById('tabs').innerHTML = NAV.filter(n => MAIN.includes(n[0])).map(b).join('') +
    `<button type="button" data-act="more" class="${MAIN.includes(r) ? '' : 'on'}">${icon('M5 12h.01M12 12h.01M19 12h.01')}<span>More</span></button>`;
}
const GROUPS = [['Sport and health', ['football', 'gym', 'nutrition', 'sleep', 'body']], ['Mind and growth', ['learn', 'growth', 'journal']], ['Insights', ['coach', 'stats', 'settings']]];
LU.actions.more = () => openSheet('All areas', GROUPS.map(([name, ids]) => `<h2>${name}</h2><div class="more">${NAV.filter(n => ids.includes(n[0])).map(([id, label, d]) => `<button type="button" data-act="go" data-arg="${id}">${icon(d)}<span>${label}</span></button>`).join('')}</div>`).join(''));

document.addEventListener('click', e => {
  if (e.target === modalEl()) return closeModal();
  const el = e.target.closest('[data-act]');
  if (el) LU.actions[el.dataset.act]?.(el.dataset.arg, el);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
addEventListener('hashchange', () => { closeModal(); render(); scrollTo(0, 0); });
addEventListener('pagehide', () => Store.flush());

/* in-app alerts 15 minutes before commitments, while the app is open */
const alerted = new Set();
let day = today();
setInterval(() => {
  if (today() !== day) { day = today(); if (modalEl().hidden) render(); }
  if (!S().profile.remind || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
  commitments(today()).filter(c => c.start).forEach(c => {
    const d = toMin(c.start) - m, key = today() + c.title + c.start;
    if (d > 0 && d <= 15 && !alerted.has(key)) {
      alerted.add(key);
      navigator.serviceWorker?.ready.then(r => r.showNotification('LEVEL UP', { body: `${c.title} at ${c.start}`, icon: 'icons/icon-192.png' })).catch(() => { });
    }
  });
}, 30000);

(async function start() {
  Store.loadLocal();
  if (window.claude?.use) {
    /* wait for private storage before showing the app, so an empty device does not overwrite it */
    const sync = Store.connectCloud().catch(() => { Store.status = 'Private storage could not be reached. Saving on this device.'; return false; });
    const first = await Promise.race([sync, new Promise(r => setTimeout(r, 8000, 'slow'))]);
    if (first === 'slow') sync.then(changed => { if (changed && modalEl().hidden) render(); });
    claude.use('sample').then(s => { AI.sample = s; AI.checked = true; if (['coach', 'settings'].includes(route())) render(); }, () => { AI.checked = true; });
  } else {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
      navigator.serviceWorker.register('sw.js').catch(() => { });
    }
    navigator.storage?.persist?.();
  }
  render();
})();
