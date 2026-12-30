import * as L from './logic.js';
import * as A from './art.js';
import { play, speak } from './sound.js';
import { load, save, today, KEY } from './store.js';

const root = document.getElementById('app');
const overlay = document.getElementById('overlay');
const toastBox = document.getElementById('toast');
const loaded = load();
let state = loaded.state;
const ui = { tab: 'quests', unlocked: false, brush: null, editing: null, day: today() };
const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kid = () => state.kids.find((k) => k.id === state.activeKid) || state.kids[0];
const img = (src, cls = 'px') => `<img class="${cls}" src="${src}" alt="">`;
const icon = (name, cls) => img(A.iconUri(name), cls);
const btn = (action, label, { id = '', cls = '', disabled = false, aria = '' } = {}) =>
  `<button type="button" class="btn ${cls}" data-a="${action}" data-id="${esc(id)}"${disabled ? ' disabled' : ''}${aria ? ` aria-label="${esc(aria)}"` : ''}>${label}</button>`;
const coins = (n) => `<span class="amount">${icon('coin', 'mini')}${n}</span>`;
const blockList = (blocks) => Object.entries(blocks).map(([b, c]) => `<span class="amount">${img(A.blockUri(b), 'mini')}${c}</span>`).join('');

function toast(html) {
  const el = document.createElement('div');
  el.className = 'toast panel';
  el.innerHTML = html;
  toastBox.append(el);
  while (toastBox.children.length > 2) toastBox.firstChild.remove();
  setTimeout(() => el.remove(), 2500);
}

function modal(html) {
  overlay.innerHTML = `<div class="modal panel" role="dialog" aria-modal="true">${html}</div>`;
  overlay.hidden = false;
  overlay.querySelector('input, button')?.focus();
}
const closeModal = () => { overlay.hidden = true; overlay.innerHTML = ''; };

function commit() {
  if (!save(state)) toast('Could not save!');
  render();
}

function newDay(announce = true) {
  ui.day = today();
  for (const k of state.kids) {
    const report = L.rollover(k, ui.day);
    if (announce && k === kid() && report.hearts) {
      toast(`${icon('heartEmpty', 'mini')} ${report.missed} quest${report.missed > 1 ? 's' : ''} missed: −${report.hearts} heart${report.hearts > 1 ? 's' : ''}. ${report.knockedOut ? 'You were knocked out and dropped some coins.' : 'Today is a new day!'}`);
    }
  }
}

// ---------- views ----------
function hud(k) {
  const lv = L.levelInfo(k.xp);
  const hearts = Array.from({ length: L.MAX_HP }, (_, i) => icon(i < k.hp ? 'heart' : 'heartEmpty', 'heart')).join('');
  return `<header class="hud panel">
    <button type="button" class="avatar" data-a="tab" data-id="hero" aria-label="My hero">${img(A.heroUri(k.skin, k.gear.includes('crown')))}${k.pet ? img(A.petUri(k.pet), 'px pet') : ''}</button>
    <div class="stats">
      <div class="who"><strong>${esc(k.name)}</strong><span>Level ${lv.level}</span>${coins(k.coins)}</div>
      <div class="hearts" role="img" aria-label="${k.hp} of ${L.MAX_HP} hearts">${hearts}</div>
      <div class="xp" role="progressbar" aria-label="Experience" aria-valuenow="${lv.into}" aria-valuemax="${lv.need}"><i style="width:${(100 * lv.into) / lv.need}%"></i><b>${lv.into} / ${lv.need} XP</b></div>
    </div>
  </header>${state.kids.length > 1 ? `<nav class="kids">${state.kids.map((o) => btn('kid', esc(o.name), { id: o.id, cls: o === k ? 'on' : '' })).join('')}</nav>` : ''}`;
}

function quest(k, t) {
  const day = ui.day;
  const entries = L.entriesFor(k, t.id, day);
  const doneEntry = t.type === 'todo' ? k.log.find((e) => e.taskId === t.id && e.day === t.doneDay && e.status !== 'rejected') : entries.at(-1);
  const pending = k.log.some((e) => e.taskId === t.id && e.status === 'pending' && (t.type !== 'daily' || e.day === day));
  const can = L.canComplete(k, t, day);
  const effort = L.LEVELS_OF_EFFORT[t.effort];
  let sub = t.bad ? 'Costs 1 heart' : `${'★'.repeat(t.effort)} ${effort.xp} XP`;
  if (t.type === 'daily') { const s = L.streak(k, t, day); if (s > 1) sub += ` · ${s} in a row!`; }
  if (t.type === 'habit') sub += ` · ${entries.length}/${t.maxPerDay} today`;
  if (pending) sub += ' · waiting for a grown-up';
  const done = t.type !== 'habit' && !can;
  const action = can
    ? btn('do', t.type === 'habit' ? (t.bad ? '−' : '+') : '', { id: t.id, cls: `check ${t.bad ? 'bad' : 'good'}`, aria: `Done: ${t.title}` })
    : done ? `<span class="check box ${pending ? 'wait' : 'done'}">${pending ? '…' : '✔'}</span>` : `<span class="check box done">MAX</span>`;
  const undoable = doneEntry && !t.bad && (t.type !== 'todo' || doneEntry.day === day);
  return `<li class="quest ${done ? (pending ? 'is-wait' : 'is-done') : ''}">
    ${icon(t.icon, 'qicon')}
    <div class="qtext"><strong>${esc(t.title)}</strong><small>${sub}</small></div>
    ${undoable ? btn('undo', 'Undo', { id: doneEntry.id, cls: 'small' }) : ''}
    ${btn('say', icon('speaker', 'mini'), { id: t.id, cls: 'small', aria: `Read aloud: ${t.title}` })}
    ${action}
  </li>`;
}

function questsView(k) {
  const sections = [
    ['Today', k.tasks.filter((t) => L.isScheduled(t, ui.day)), 'No daily quests today.'],
    ['Habits', k.tasks.filter((t) => t.type === 'habit'), 'No habits yet.'],
    ['Missions', k.tasks.filter((t) => t.type === 'todo' && (!t.doneDay || t.doneDay === ui.day || k.log.some((e) => e.taskId === t.id && e.status === 'pending'))), 'All missions done!'],
  ];
  return `${k.restMode ? '<p class="panel note">Rest mode is on. Missed quests cost no hearts.</p>' : ''}${sections.map(([name, list, empty]) =>
    `<section class="panel"><h2>${name}</h2><ul class="quests">${list.map((t) => quest(k, t)).join('') || `<li class="empty">${empty}</li>`}</ul></section>`).join('')}`;
}

function worldView(k) {
  return `<section class="panel"><h2>My World</h2>
    <p>Pick a block, then tap the sky to build. Finish quests to get more blocks.</p>
    <div class="world">${k.world.map((b, i) => `<button type="button" class="cell" data-a="cell" data-id="${i}" aria-label="Column ${(i % L.WORLD_W) + 1}, row ${Math.floor(i / L.WORLD_W) + 1}: ${b || 'empty'}"${b ? ` style="background-image:url('${A.blockUri(b)}')"` : ''}></button>`).join('')}</div>
    <div class="ground" style="background-image:url('${A.blockUri('grass')}')">${k.pets.map((p) => img(A.petUri(p), 'px critter')).join('')}${img(A.heroUri(k.skin, k.gear.includes('crown')), 'px critter')}</div>
    <div class="hotbar">
      ${L.BLOCKS.map((b) => btn('brush', `${img(A.blockUri(b))}<span>${k.blocks[b]}</span>`, { id: b, cls: `slot ${ui.brush === b ? 'on' : ''}`, aria: `${b}: ${k.blocks[b]}` })).join('')}
      ${btn('brush', `${icon('pickaxe')}<span>take</span>`, { id: '', cls: `slot ${ui.brush === null ? 'on' : ''}`, aria: 'Pick up blocks' })}
    </div>
  </section>`;
}

function shopView(k) {
  const card = (art, title, hint, price, button) => `<li class="card">${art}<strong>${esc(title)}</strong><small>${hint}</small><div class="price">${price}</div>${button}</li>`;
  return `<section class="panel"><h2>Treasure chest</h2><p>Real-life prizes. A grown-up hands them over.</p><ul class="cards">
    ${k.rewards.map((r) => card(icon(r.icon, 'big'), r.title, '', coins(r.cost), btn('redeem', 'Get it', { id: r.id, cls: 'good', disabled: k.coins < r.cost }))).join('') || '<li class="empty">Ask a grown-up to add prizes.</li>'}
    </ul>${k.tickets.length ? `<h3>Waiting for you</h3><ul class="tickets">${k.tickets.map((t) => `<li>${icon(t.icon, 'mini')} ${esc(t.title)}</li>`).join('')}</ul>` : ''}</section>
  <section class="panel"><h2>Crafting table</h2><ul class="cards">
    ${Object.entries(L.GEAR).map(([id, g]) => card(icon(g.icon, 'big'), g.name, g.hint, blockList(g.cost),
      k.gear.includes(id) ? '<span class="owned">✔ Yours</span>' : btn('craft', 'Craft', { id, cls: 'good', disabled: Object.entries(g.cost).some(([b, c]) => k.blocks[b] < c) }))).join('')}
    ${card(icon('potion', 'big'), 'Heart Potion', 'Fill all your hearts', coins(L.POTION_COST), btn('potion', 'Drink', { cls: 'good', disabled: k.hp >= L.MAX_HP || k.coins < L.POTION_COST }))}
  </ul></section>
  <section class="panel"><h2>Pet nest</h2><ul class="cards">
    ${Object.entries(L.PETS).map(([id, p]) => {
      const owned = k.pets.includes(id);
      return card(img(A.petUri(id), `px big ${owned ? '' : 'shadow'}`), p.name, '', owned ? '' : coins(p.cost),
        k.pet === id ? '<span class="owned">✔ With you</span>' : btn('adopt', owned ? 'Choose' : 'Adopt', { id, cls: 'good', disabled: !owned && k.coins < p.cost }));
    }).join('')}
  </ul></section>`;
}

function heroView(k) {
  const done = k.log.filter((e) => e.status === 'approved' && e.grant?.xp > 0);
  const best = Math.max(0, ...k.tasks.filter((t) => t.type === 'daily').map((t) => L.streak(k, t, ui.day)));
  return `<section class="panel center"><h2>${esc(k.name)}</h2>
    ${img(A.heroUri(k.skin, k.gear.includes('crown')), 'px huge')}
    <div class="row">${A.SKINS.map((_, i) => btn('skin', img(A.heroUri(i, false)), { id: i, cls: `slot ${k.skin === i ? 'on' : ''}`, aria: `Outfit ${i + 1}` })).join('')}</div>
    <dl class="facts"><div><dt>Quests done</dt><dd>${done.length}</dd></div><div><dt>Best streak</dt><dd>${best}</dd></div><div><dt>Pets</dt><dd>${k.pets.length}/${Object.keys(L.PETS).length}</dd></div></dl>
    <h3>My gear</h3><p>${k.gear.map((g) => `${icon(L.GEAR[g].icon, 'mini')} ${L.GEAR[g].name}`).join(' · ') || 'Nothing yet. Visit the crafting table!'}</p>
  </section>`;
}

function taskForm(k) {
  const t = k.tasks.find((x) => x.id === ui.editing);
  const v = t || { type: 'daily', title: '', icon: 'star', effort: 1, days: [0, 1, 2, 3, 4, 5, 6], maxPerDay: 3, bad: false };
  const opt = (value, label, current) => `<option value="${value}"${String(current) === String(value) ? ' selected' : ''}>${label}</option>`;
  return `<form data-form="task" class="form">
    <h3>${t ? 'Edit quest' : 'New quest'}</h3>
    <label>Name<input name="title" maxlength="60" required value="${esc(v.title)}"></label>
    <label>Kind<select name="type">${opt('daily', 'Daily (on set days)', v.type)}${opt('habit', 'Habit (any time)', v.type)}${opt('todo', 'Mission (once)', v.type)}</select></label>
    <label>Effort<select name="effort">${Object.entries(L.LEVELS_OF_EFFORT).map(([n, e]) => opt(n, `${e.label}: ${e.xp} XP, ${e.coins} coins`, v.effort)).join('')}</select></label>
    <fieldset data-for="daily"><legend>Days</legend>${DAY_NAMES.map((d, i) => `<label class="chip"><input type="checkbox" name="days" value="${i}"${v.days.includes(i) ? ' checked' : ''}>${d}</label>`).join('')}</fieldset>
    <fieldset data-for="habit"><legend>Habit options</legend><label>Times per day<input name="maxPerDay" type="number" min="1" max="10" value="${v.maxPerDay}"></label><label class="chip"><input type="checkbox" name="bad"${v.bad ? ' checked' : ''}>Habit to stop (costs a heart)</label></fieldset>
    <fieldset><legend>Picture</legend>${A.ICON_CHOICES.map((n) => `<label class="pick"><input type="radio" name="icon" value="${n}" aria-label="${n}"${v.icon === n ? ' checked' : ''}>${icon(n)}</label>`).join('')}</fieldset>
    <div class="row"><button class="btn good">${t ? 'Save quest' : 'Add quest'}</button>${t ? btn('cancel-edit', 'Cancel') : ''}</div>
  </form>`;
}

function parentView(k) {
  if (!ui.unlocked) return `<section class="panel center"><h2>Grown-ups only</h2>${icon('lock', 'big')}<p>${btn('unlock', 'Enter PIN', { cls: 'good' })}</p></section>`;
  const pending = state.kids.flatMap((o) => o.log.filter((e) => e.status === 'pending').map((e) => [o, e]));
  const tickets = state.kids.flatMap((o) => o.tickets.map((t) => [o, t]));
  const bad = k.log.filter((e) => e.day === ui.day && k.tasks.some((t) => t.id === e.taskId && t.bad));
  const rows = (list, empty) => `<ul class="quests">${list.join('') || `<li class="empty">${empty}</li>`}</ul>`;
  const row = (art, title, sub, actions) => `<li class="quest">${art}<div class="qtext"><strong>${esc(title)}</strong><small>${sub}</small></div>${actions}</li>`;
  return `<section class="panel"><h2>To approve (${pending.length})</h2>
    ${rows(pending.map(([o, e]) => row(icon(e.icon, 'qicon'), e.title, `${esc(o.name)} · ${e.day}`, btn('approve', 'Yes', { id: `${o.id}|${e.id}`, cls: 'good' }) + btn('reject', 'No', { id: `${o.id}|${e.id}`, cls: 'bad' }))), 'Nothing waiting.')}
    ${pending.length > 1 ? btn('approve-all', 'Approve all', { cls: 'good' }) : ''}
    <h3>Prizes to hand over</h3>
    ${rows(tickets.map(([o, t]) => row(icon(t.icon, 'qicon'), t.title, `${esc(o.name)} · ${t.cost} coins`, btn('give', 'Given', { id: `${o.id}|${t.id}`, cls: 'good' }) + btn('refund', 'Refund', { id: `${o.id}|${t.id}` }))), 'No prizes waiting.')}
    ${bad.length ? `<h3>Hearts lost today</h3>${rows(bad.map((e) => row(icon(e.icon, 'qicon'), e.title, esc(k.name), btn('undo', 'Undo', { id: e.id }))), '')}` : ''}
  </section>
  <section class="panel"><h2>${esc(k.name)}'s quests</h2>
    ${rows(k.tasks.map((t) => row(icon(t.icon, 'qicon'), t.title, `${t.type === 'todo' ? 'mission' : t.type}${t.type === 'daily' ? ` · ${t.days.map((d) => DAY_NAMES[d]).join(' ')}` : ''}${t.doneDay ? ' · done' : ''}`, btn('edit', 'Edit', { id: t.id }) + btn('del-task', '✕', { id: t.id, cls: 'bad', aria: `Delete ${t.title}` }))), 'No quests yet.')}
    ${taskForm(k)}
  </section>
  <section class="panel"><h2>${esc(k.name)}'s prizes</h2>
    ${rows(k.rewards.map((r) => row(icon(r.icon, 'qicon'), r.title, `${r.cost} coins`, btn('del-reward', '✕', { id: r.id, cls: 'bad', aria: `Delete ${r.title}` }))), 'No prizes yet.')}
    <form data-form="reward" class="form"><label>Prize<input name="title" maxlength="60" required></label><label>Price in coins<input name="cost" type="number" min="1" max="100000" value="50" required></label>
      <label>Picture<select name="icon">${['food', 'screen', 'tree', 'star', 'book', 'music', 'paw', 'box'].map((n) => `<option>${n}</option>`).join('')}</select></label><button class="btn good">Add prize</button></form>
  </section>
  <section class="panel"><h2>Settings</h2>
    <p class="row">${btn('toggle', `Approval needed: ${state.approval ? 'ON' : 'OFF'}`, { id: 'approval' })}${btn('toggle', `Sound: ${state.sound ? 'ON' : 'OFF'}`, { id: 'sound' })}${btn('rest', `${esc(k.name)} rest mode: ${k.restMode ? 'ON' : 'OFF'}`)}</p>
    <form data-form="kid" class="form"><label>Add another child<input name="name" maxlength="20" required></label><button class="btn good">Add child</button></form>
    <form data-form="pin" class="form"><label>New PIN (4 digits)<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label><button class="btn">Change PIN</button></form>
    <p class="row">${btn('export', 'Save backup')}<label class="btn">Load backup<input type="file" accept="application/json,.json" data-import hidden></label>${state.kids.length > 1 ? btn('del-kid', `Remove ${esc(k.name)}`, { cls: 'bad' }) : ''}${btn('lock', 'Lock', { cls: 'good' })}</p>
  </section>`;
}

function setupView() {
  return `<section class="panel setup center">${icon('cube', 'huge')}<h1>Nachitica</h1><p>Do quests. Earn blocks. Build your world.</p>
    <form data-form="setup" class="form"><label>Child's name<input name="name" maxlength="20" required autocomplete="off"></label>
    <label>Grown-up PIN (4 digits)<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label>
    <button class="btn good">Start the adventure</button></form></section>`;
}

function render() {
  const k = kid();
  if (!k) { root.innerHTML = setupView(); return; }
  state.activeKid = k.id;
  const views = { quests: questsView, world: worldView, shop: shopView, hero: heroView, parent: parentView };
  const waiting = state.kids.reduce((n, o) => n + o.tickets.length + o.log.filter((e) => e.status === 'pending').length, 0);
  const tabs = [['quests', 'scroll', 'Quests'], ['world', 'cube', 'World'], ['shop', 'chest', 'Shop'], ['hero', 'star', 'Hero'], ['parent', 'lock', 'Grown-ups']];
  root.innerHTML = `${hud(k)}<main>${views[ui.tab](k)}</main><nav class="tabs">${tabs.map(([id, art, label]) =>
    btn('tab', `${icon(art)}<span>${label}</span>${id === 'parent' && waiting ? `<em>${waiting}</em>` : ''}`, { id, cls: ui.tab === id ? 'on' : '' })).join('')}</nav>`;
  root.querySelector('[data-form="task"] select[name="type"]')?.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---------- actions ----------
function celebrate(r) {
  play(r.levelUp ? 'level' : 'done', state.sound);
  toast(`+${r.xp} XP ${coins(`+${r.coins}`)} ${blockList(r.blocks)}`);
  if (r.levelUp) modal(`${icon('star', 'huge')}<h2>Level ${r.levelUp}!</h2><p>Your hearts are full again.</p>${btn('close', 'Yay!', { cls: 'good' })}`);
}

const askPin = () => modal(`<h2>Grown-up PIN</h2><form data-form="unlock" class="form"><label>PIN<input name="pin" type="password" inputmode="numeric" maxlength="4" required autocomplete="off"></label><div class="row"><button class="btn good">Open</button>${btn('close', 'Cancel')}</div></form>`);

const pair = (id) => { const [k, e] = id.split('|'); return [state.kids.find((o) => o.id === k), e]; };
const parentOnly = new Set(['approve', 'reject', 'approve-all', 'give', 'refund', 'edit', 'cancel-edit', 'del-task', 'del-reward', 'toggle', 'rest', 'export', 'del-kid', 'lock']);

const actions = {
  tab(id) { ui.tab = id; ui.editing = null; if (id !== 'parent') ui.unlocked = false; render(); window.scrollTo(0, 0); },
  kid(id) { state.activeKid = id; ui.editing = null; commit(); },
  close() { closeModal(); },
  do(id) {
    const r = L.complete(kid(), id, ui.day, state.approval);
    if (!r.ok) return;
    if (r.hurt) { play('hurt', state.sound); toast(r.knockedOut ? 'Knocked out! You dropped some coins, and your hearts are full again.' : '−1 heart. You can do better next time!'); }
    else if (r.pending) { play('done', state.sound); toast('Nice! Ask a grown-up to check it.'); }
    else celebrate(r.reward);
    commit();
  },
  undo(id) {
    const r = L.undo(kid(), id);
    if (!r.ok) { play('no', state.sound); if (r.reason === 'spent') toast('You already used that loot. Pick up blocks first.'); return; }
    commit();
  },
  say(id) { const t = kid().tasks.find((x) => x.id === id); if (t) speak(t.title); },
  brush(id) { ui.brush = id || null; render(); },
  cell(id) { if (L.setCell(kid(), Number(id), ui.brush).ok) { play('place', state.sound); commit(); } },
  redeem(id) { if (L.redeem(kid(), id, ui.day).ok) { play('coin', state.sound); toast('Yours! Show a grown-up.'); commit(); } },
  craft(id) { if (L.craft(kid(), id).ok) { play('level', state.sound); toast(`You crafted the ${L.GEAR[id].name}!`); commit(); } },
  potion() { if (L.drinkPotion(kid()).ok) { play('coin', state.sound); commit(); } },
  adopt(id) { if (L.adopt(kid(), id).ok) { play('coin', state.sound); toast(`${L.PETS[id].name} is with you!`); commit(); } },
  skin(id) { kid().skin = Number(id); commit(); },
  unlock() { askPin(); },
  lock() { ui.unlocked = false; ui.editing = null; render(); },
  approve(id) { const [k, e] = pair(id); const r = k && L.approve(k, e); if (r?.ok) { play('coin', state.sound); if (r.reward.levelUp) toast(`${esc(k.name)} reached level ${r.reward.levelUp}!`); commit(); } },
  reject(id) { const [k, e] = pair(id); if (k && L.reject(k, e).ok) commit(); },
  'approve-all'() { for (const k of state.kids) for (const e of k.log.filter((x) => x.status === 'pending')) L.approve(k, e.id); play('coin', state.sound); commit(); },
  give(id) { const [k, t] = pair(id); if (k && L.settleTicket(k, t, true).ok) commit(); },
  refund(id) { const [k, t] = pair(id); if (k && L.settleTicket(k, t, false).ok) commit(); },
  edit(id) { ui.editing = id; render(); root.querySelector('[data-form="task"]').scrollIntoView(); },
  'cancel-edit'() { ui.editing = null; render(); },
  'del-task'(id) { const k = kid(); if (!confirm('Delete this quest?')) return; k.tasks = k.tasks.filter((t) => t.id !== id); ui.editing = null; commit(); },
  'del-reward'(id) { const k = kid(); if (!confirm('Delete this prize?')) return; k.rewards = k.rewards.filter((r) => r.id !== id); commit(); },
  'del-kid'() { if (!confirm(`Remove ${kid().name} and all their progress?`)) return; state.kids = state.kids.filter((k) => k !== kid()); state.activeKid = state.kids[0].id; commit(); },
  toggle(key) { if (key === 'approval' || key === 'sound') { state[key] = !state[key]; commit(); } },
  rest() { newDay(false); kid().restMode = !kid().restMode; commit(); },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    a.download = `nachitica-backup-${ui.day}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

const forms = {
  setup(data) {
    const k = L.createKid(data.get('name'), today());
    state.pin = data.get('pin');
    state.kids.push(k);
    state.activeKid = k.id;
    navigator.storage?.persist?.();
  },
  unlock(data) {
    if (data.get('pin') !== state.pin) { play('no', state.sound); toast('Wrong PIN'); return false; }
    ui.unlocked = true;
    closeModal();
  },
  task(data) {
    const k = kid();
    const old = k.tasks.find((t) => t.id === ui.editing);
    const task = L.createTask({ ...old, ...Object.fromEntries(data), days: data.getAll('days').map(Number), bad: data.has('bad') }, ui.day);
    if (old) k.tasks[k.tasks.indexOf(old)] = task;
    else k.tasks.push(task);
    ui.editing = null;
    toast('Quest saved');
  },
  reward(data) { kid().rewards.push({ id: L.newId(), title: data.get('title').trim().slice(0, 60) || 'Prize', icon: data.get('icon'), cost: Math.max(1, Math.trunc(Number(data.get('cost'))) || 50) }); },
  kid(data) { const k = L.createKid(data.get('name'), today()); state.kids.push(k); state.activeKid = k.id; },
  pin(data) { state.pin = data.get('pin'); toast('PIN changed'); },
};

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const name = el.dataset.a;
  if (parentOnly.has(name) && !ui.unlocked) return;
  // A tap that lands after midnight must count for the new day.
  if (ui.day !== today()) { newDay(); commit(); return; }
  actions[name]?.(el.dataset.id);
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = event.target.dataset.form;
  if (!['setup', 'unlock'].includes(name) && !ui.unlocked) return;
  if (name === 'setup' && state.kids.length) return;
  if (forms[name](new FormData(event.target)) !== false) commit();
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (el.matches('[data-form="task"] select[name="type"]')) {
    el.form.querySelectorAll('[data-for]').forEach((f) => { f.hidden = f.dataset.for !== el.value; });
  }
  if (el.matches('[data-import]') && el.files[0] && ui.unlocked) {
    try {
      const next = L.restoreState(JSON.parse(await el.files[0].text()), today());
      if (!confirm('Replace everything on this device with the backup?')) { el.value = ''; return; }
      next.pin ||= state.pin;
      state = next;
      newDay(false);
      commit();
      toast('Backup loaded');
    } catch {
      toast('That file is not a Nachitica backup.');
    }
  }
});

window.addEventListener('storage', (event) => { if (event.key === KEY) { state = load().state; render(); } });
const tick = () => { if (ui.day !== today()) { newDay(); commit(); } };
setInterval(tick, 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ui.unlocked) { ui.unlocked = false; ui.editing = null; render(); }
  else tick();
});

document.body.style.setProperty('--dirt', `url("${A.blockUri('dirt')}")`);
newDay();
if (state.kids.length) save(state);
render();
if (loaded.warning) toast(loaded.warning);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
