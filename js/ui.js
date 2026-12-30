'use strict';
/* ui: toast, modal forms, charts, file saving */
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}
const modalEl = () => document.getElementById('modal');
function closeModal() { modalEl().hidden = true; modalEl().innerHTML = ''; }
function openSheet(title, html) {
  modalEl().innerHTML = `<div class="sheet" role="dialog" aria-label="${esc(title)}"><header class="top"><h3>${esc(title)}</h3><button type="button" class="ghost" data-act="close">Close</button></header>${html}</div>`;
  modalEl().hidden = false;
}
function confirmBox(text, yes, label = 'Delete') {
  openSheet('Please confirm', `<p>${esc(text)}</p><div class="btns"><button class="pri" id="yes">${esc(label)}</button><button data-act="close">Cancel</button></div>`);
  document.getElementById('yes').onclick = e => { e.stopPropagation(); closeModal(); yes(); };
}
/* fields: {k,label,type,options,req,def,min,max,ph} */
function fieldHTML(f, v) {
  const id = 'f_' + f.k, val = v ?? f.def ?? '', req = f.req ? 'required' : '';
  if (f.type === 'select') return `<label for="${id}">${esc(f.label)}</label><select id="${id}" name="${f.k}">${f.options.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
  if (f.type === 'textarea') return `<label for="${id}">${esc(f.label)}</label><textarea id="${id}" name="${f.k}" placeholder="${esc(f.ph || '')}" ${req}>${esc(val)}</textarea>`;
  if (f.type === 'days') return `<label>${esc(f.label)}</label><div class="days">${DAYS.map((d, i) => `<label><input type="checkbox" name="${f.k}" value="${i}" ${(val || []).includes(i) ? 'checked' : ''}><span>${d.slice(0, 2)}</span></label>`).join('')}</div>`;
  const step = f.type === 'number' ? `step="${f.step || 'any'}" inputmode="decimal"` : '';
  return `<label for="${id}">${esc(f.label)}</label><input id="${id}" name="${f.k}" type="${f.type || 'text'}" value="${esc(val)}" placeholder="${esc(f.ph || '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${step} ${req}>`;
}
function readForm(form, fields) {
  const fd = new FormData(form), o = {};
  fields.forEach(f => {
    if (f.type === 'days') o[f.k] = fd.getAll(f.k).map(Number);
    else if (f.type === 'number') o[f.k] = fd.get(f.k) === '' ? '' : Number(fd.get(f.k));
    else o[f.k] = String(fd.get(f.k) ?? '').trim();
  });
  return o;
}
/* onSave returns an error string to keep the form open */
function openForm(title, fields, values, onSave, onDelete) {
  openSheet(title, `<form>${fields.map(f => fieldHTML(f, values[f.k])).join('')}<p class="bad small" id="err"></p><div class="btns"><button class="pri" type="submit">Save</button>${onDelete ? '<button type="button" class="del" id="del">Delete</button>' : ''}</div></form>`);
  modalEl().querySelector('form').onsubmit = ev => {
    ev.preventDefault();
    const data = readForm(ev.target, fields);
    const missing = fields.find(f => f.req && (data[f.k] === '' || data[f.k] == null));
    const err = missing ? missing.label + ' is required.' : onSave({ ...values, ...data });
    if (err) { document.getElementById('err').textContent = err; return; }
    if (modalEl().querySelector('form') === ev.target) closeModal();
    render(); toast('Saved');
  };
  if (onDelete) document.getElementById('del').onclick = e => { e.stopPropagation(); confirmBox('Delete this entry? This cannot be undone.', () => { onDelete(); render(); }); };
}
/* generic create / edit / delete for a list */
function editItem(list, id, title, fields, preset = {}, after, check) {
  const item = id ? byId(list, id) : null;
  openForm((item ? 'Edit ' : 'New ') + title, fields, item || preset, data => {
    const err = check?.(data); if (err) return err;
    data.id = data.id || uid();
    upsert(list, data); after?.(data);
  }, item ? () => { remove(list, id); after?.(null, id); } : null);
}

/* pick a matching navigation icon for a card title */
const CARD_ICONS = [[/mission|priorit|challenge|goal/i, 'growth'], [/football|halle|match|tournament|training|technique/i, 'football'], [/gym|workout|split|exercise|record|sport/i, 'gym'],
  [/sleep|evening|morning/i, 'sleep'], [/eat|meal|food|water|shopping|nutrition|suggest/i, 'nutrition'], [/exam|grade|subject|school|average|homework|study/i, 'school'],
  [/habit|pattern|completion|routine|prepare/i, 'habits'], [/read|learn|flash|knowledge|focus/i, 'learn'], [/plan|week|calendar|today|upcoming|reminder|times/i, 'calendar'], [/journal|mood|entries|grateful/i, 'journal']];
function cardTitle(title) {
  const hit = CARD_ICONS.find(([re]) => re.test(title.replace(/<[^>]*>/g, '')));
  return `<h2>${hit ? `<span class="hi">${icon(NAV.find(n => n[0] === hit[1])[2])}</span>` : ''}<span>${title}</span></h2>`;
}
const card = (title, body, cls = '') => `<section class="card ${cls}">${title ? cardTitle(title) : ''}${body}</section>`;
const empty = t => `<p class="empty">${t}</p>`;
const header = (title, sub = '', right = '') => `<header class="top"><div><h1>${title}</h1>${sub ? `<div class="muted">${sub}</div>` : ''}</div>${right}</header>`;
const btn = (label, act, arg = '', cls = '') => `<button type="button" class="${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
const bar = p => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, +p || 0))}%"></i></div>`;
const kpi = (v, l) => `<div class="kpi"><b>${v}</b><span class="small muted">${l}</span></div>`;
const row = (main, sub = '', right = '', left = '', cls = '') => `<div class="row ${cls}">${left}<div class="grow">${main}${sub ? `<div class="small muted">${sub}</div>` : ''}</div>${right}</div>`;
const check = (on, act, arg, label, cls = 'on') => `<button type="button" class="check ${on ? cls : ''}" data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${!!on}" aria-label="${esc(label)}"><i>${on ? (cls === 'slip' ? '!' : '✓') : ''}</i></button>`;
const tabsUI = (view, opts, cur) => `<div class="seg">${opts.map(o => btn(o, 'tab', view + '|' + o, o === cur ? 'on' : '')).join('')}</div>`;
const TAB = {};
const tabOf = (view, opts) => TAB[view] || opts[0];

function ring(pct) {
  const c = 2 * Math.PI * 42;
  return `<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="${pct}% done today"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--s2)" stroke-width="10"/>${pct ? `<circle cx="50" cy="50" r="42" fill="none" stroke="var(--ac)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" transform="rotate(-90 50 50)"/>` : ''}<text x="50" y="57" text-anchor="middle" fill="var(--tx)" font-size="21" font-weight="700">${pct}%</text></svg>`;
}
/* values may contain null (no data) */
function chart(values, labels, { max, fmt = v => Math.round(v * 10) / 10, line = false } = {}) {
  const nums = values.filter(v => v != null);
  if (!nums.length) return empty('No data yet. It appears here once you log something.');
  const W = 320, H = 130, top = 18, base = H - 16, m = max || Math.max(...nums) || 1;
  const step = W / Math.max(values.length, 5), y = v => base - (v / m) * (base - top);
  const every = Math.ceil(values.length / 12);
  let out = '';
  if (line) {
    const pts = values.map((v, i) => v == null ? null : [i * step + step / 2, y(v)]).filter(Boolean);
    out += `<polyline fill="none" stroke="var(--ac)" stroke-width="2.5" points="${pts.map(p => p.join(',')).join(' ')}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="var(--ac)"/>`).join('');
  } else values.forEach((v, i) => { if (v != null) out += `<rect x="${i * step + step * .18}" y="${y(v)}" width="${step * .64}" height="${Math.max(2, base - y(v))}" rx="3" fill="var(--ac)"/>`; });
  values.forEach((v, i) => {
    if (i % every === 0) out += `<text x="${i * step + step / 2}" y="${H - 3}" text-anchor="middle">${esc(labels[i])}</text>`;
    if (v != null && values.length <= 8) out += `<text x="${i * step + step / 2}" y="${y(v) - 5}" text-anchor="middle">${esc(fmt(v))}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${out}</svg>`;
}

/* save a file: inside Claude via the downloads capability, elsewhere via share sheet or link */
async function saveFile(filename, data, mime) {
  try {
    if (window.claude?.use) {
      const dl = await claude.use('downloads');
      if (dl) { await dl.save({ filename, data }); return; }
    } else {
      const blob = new Blob([data], { type: mime });
      const file = new File([blob], filename, { type: mime });
      if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.append(a); a.click(); a.remove();
      return;
    }
  } catch (e) { if (e?.name === 'AbortError' || e?.code === 'declined') return; }
  openSheet(filename, `<p class="muted small">Saving a file is not available here. Copy the text and save it as <b>${esc(filename)}</b>.</p><textarea id="out" rows="8" readonly>${esc(data)}</textarea><div class="btns">${btn('Copy', 'copyOut', '', 'pri')}</div>`);
}
LU.actions.copyOut = () => navigator.clipboard?.writeText(document.getElementById('out').value).then(() => toast('Copied'), () => toast('Select the text and copy it'));
LU.actions.close = closeModal;
LU.actions.tab = arg => { const [v, t] = arg.split('|'); TAB[v] = t; render(); };
LU.actions.go = arg => { closeModal(); location.hash = arg; };
function pickFile(accept, cb) {
  const i = document.createElement('input');
  i.type = 'file'; if (accept) i.accept = accept;
  i.onchange = () => i.files[0]?.text().then(cb, () => toast('Could not read that file'));
  i.click();
}
