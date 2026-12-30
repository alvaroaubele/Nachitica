import * as L from './logic.js';
import * as A from './art.js';
import { strings } from './i18n.js';
import { question } from './questions.js';
import { play, speak } from './sound.js';
import { load, save, today, KEY } from './store.js';

const root = document.getElementById('app');
const overlay = document.getElementById('overlay');
const toastBox = document.getElementById('toast');
const loaded = load();
let state = loaded.state;
let world = null;
const ui = { tab: 'quests', unlocked: false, brush: undefined, editing: null, day: today() };
let T = strings(state.lang);

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kid = () => state.kids.find((k) => k.id === state.activeKid) || state.kids[0];
const img = (src, cls = 'px') => `<img class="${cls}" src="${src}" alt="">`;
const icon = (name, cls) => img(A.iconUri(name), cls);
const btn = (action, label, { id = '', cls = '', disabled = false, aria = '' } = {}) =>
  `<button type="button" class="btn ${cls}" data-a="${action}" data-id="${esc(id)}"${disabled ? ' disabled' : ''}${aria ? ` aria-label="${esc(aria)}"` : ''}>${label}</button>`;
const coins = (n) => `<span class="amount" title="${T.points}">${icon('gem', 'mini')}${n}</span>`;
const soles = (n) => `<span class="amount" title="${T.soles}">${icon('sol', 'mini')}${T.money(n)}</span>`;
const blockList = (blocks) => Object.entries(blocks).map(([b, c]) => `<span class="amount">${img(A.cubeUri(b), 'mini')}${c}</span>`).join('');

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
  if (!save(state)) toast(T.saveFailed);
  render();
}

function newDay(announce = true) {
  ui.day = today();
  for (const k of state.kids) {
    const report = L.rollover(k, ui.day);
    if (announce && k === kid() && report.hearts) {
      toast(`${icon('heartEmpty', 'mini')} ${T.missed(report.missed, report.hearts)} ${report.knockedOut ? T.knockedOut : T.newDay}`);
    }
  }
}

// ---------- views ----------
function hud(k) {
  const lv = L.levelInfo(k.xp);
  const hearts = Array.from({ length: L.MAX_HP }, (_, i) => icon(i < k.hp ? 'heart' : 'heartEmpty', 'heart')).join('');
  return `<header class="hud panel">
    <button type="button" class="avatar" data-a="tab" data-id="hero" aria-label="${T.myHero}">${img(A.heroUri(k.skin, k.gear.includes('crown')))}${k.pet ? img(A.petUri(k.pet), 'px pet') : ''}</button>
    <div class="stats">
      <div class="who"><strong>${esc(k.name)}</strong><span>${T.level(lv.level)}</span><span class="wallet">${soles(k.soles)}${coins(k.coins)}</span></div>
      <div class="hearts" role="img" aria-label="${T.hearts(k.hp, L.MAX_HP)}">${hearts}</div>
      <div class="xp" role="progressbar" aria-label="${T.xp}" aria-valuenow="${lv.into}" aria-valuemax="${lv.need}"><i style="width:${(100 * lv.into) / lv.need}%"></i><b>${lv.into} / ${lv.need} XP</b></div>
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
  let sub = t.bad ? T.costsHeart : `${'★'.repeat(t.effort)} ${T.reward(effort.coins)}`;
  if (t.type === 'daily') { const s = L.streak(k, t, day); if (s > 1) sub += ` · ${T.streak(s)}`; }
  if (t.type === 'habit') sub += ` · ${T.today(entries.length, t.maxPerDay)}`;
  if (pending) sub += ` · ${T.waiting}`;
  const done = t.type !== 'habit' && !can;
  const action = can
    ? btn('do', t.type === 'habit' ? (t.bad ? '−' : '+') : '', { id: t.id, cls: `check ${t.bad ? 'bad' : 'good'}`, aria: T.done(t.title) })
    : done ? `<span class="check box ${pending ? 'wait' : 'done'}">${pending ? '…' : '✔'}</span>` : `<span class="check box done">MAX</span>`;
  const undoable = doneEntry && !t.bad && (t.type !== 'todo' || doneEntry.day === day);
  return `<li class="quest ${done ? (pending ? 'is-wait' : 'is-done') : ''}">
    ${icon(t.icon, 'qicon')}
    <div class="qtext"><strong>${esc(t.title)}</strong><small>${sub}</small></div>
    ${undoable ? btn('undo', '↩', { id: doneEntry.id, cls: 'small', aria: T.undo }) : ''}
    ${btn('say', icon('speaker', 'mini'), { id: t.id, cls: 'small', aria: T.readAloud(question(t, state.lang)) })}
    ${action}
  </li>`;
}

function questsView(k) {
  const sections = [
    [T.daily, k.tasks.filter((t) => L.isScheduled(t, ui.day)), T.noDaily],
    [T.special, k.tasks.filter((t) => t.type === 'habit' || (t.type === 'todo' && (!t.doneDay || t.doneDay === ui.day || k.log.some((e) => e.taskId === t.id && e.status === 'pending')))), T.noSpecial],
  ];
  return `${k.restMode ? `<p class="panel note">${T.restOn}</p>` : ''}${sections.map(([name, list, empty]) =>
    `<section class="panel"><h2>${name}</h2><ul class="quests">${list.map((t) => quest(k, t)).join('') || `<li class="empty">${empty}</li>`}</ul></section>`).join('')}`;
}

// The world itself is drawn behind the page; this is only its heads-up display.
function worldView(k) {
  return `<div class="playbar">${btn('tab', '✕', { id: 'quests', cls: 'small', aria: T.exit })}<span class="playhint">${world ? (window.matchMedia('(hover: hover) and (pointer: fine)').matches ? T.keyHelp : T.buildHelp) : T.no3d}</span>${btn('home', '⌂', { cls: 'small', aria: T.goHome })}</div>
    <div class="hotbar dock">
      ${L.BLOCKS.map((b) => btn('brush', `${img(A.cubeUri(b))}<span>${k.blocks[b]}</span>`, { id: b, cls: `slot ${ui.brush === b ? 'on' : ''}`, aria: `${T.block[b]}: ${k.blocks[b]}` })).join('')}
      ${btn('brush', `${icon('pickaxe')}<span>${T.take}</span>`, { id: '', cls: `slot ${ui.brush === null ? 'on' : ''}`, aria: T.takeAria })}
    </div>`;
}

// One crystal per daily mission of today.
function missions(k) {
  return k.tasks.filter((t) => L.isScheduled(t, ui.day)).map((t) => {
    const entry = L.entriesFor(k, t.id, ui.day)[0];
    return { id: t.id, icon: t.icon, state: !entry ? 'todo' : entry.status === 'pending' ? 'wait' : 'done' };
  });
}

function askMission(id) {
  const t = kid().tasks.find((x) => x.id === id);
  if (!t) return;
  const text = question(t, state.lang);
  const can = L.canComplete(kid(), t, ui.day);
  speak(can ? text : T.alreadyDone, T.speech);
  modal(`${icon(t.icon, 'huge')}<h2>${esc(can ? text : T.alreadyDone)}</h2><div class="row">${can ? btn('answer', T.yesDid, { id, cls: 'good' }) + btn('close', T.notYet) : btn('close', T.yay, { cls: 'good' })}</div>`);
}

function shopView(k) {
  const card = (art, title, hint, price, button) => `<li class="card">${art}<strong>${esc(title)}</strong><small>${hint}</small><div class="price">${price}</div>${button}</li>`;
  return `<section class="panel"><h2>${T.chest}</h2><p>${T.chestHelp}</p><ul class="cards">
    ${k.rewards.map((r) => card(icon(r.icon, 'big'), r.title, '', coins(r.cost), btn('redeem', T.get, { id: r.id, cls: 'good', disabled: k.coins < r.cost }))).join('') || `<li class="empty">${T.noPrizes}</li>`}
    </ul>${k.tickets.length ? `<h3>${T.waitingForYou}</h3><ul class="tickets">${k.tickets.map((t) => `<li>${icon(t.icon, 'mini')} ${esc(t.title)}</li>`).join('')}</ul>` : ''}</section>
  <section class="panel"><h2>${T.crafting}</h2><ul class="cards">
    ${Object.entries(L.GEAR).map(([id, g]) => card(icon(g.icon, 'big'), T.gear[id][0], T.gear[id][1], blockList(g.cost),
      k.gear.includes(id) ? `<span class="owned">${T.yoursTick}</span>` : btn('craft', T.craft, { id, cls: 'good', disabled: Object.entries(g.cost).some(([b, c]) => k.blocks[b] < c) }))).join('')}
    ${card(icon('potion', 'big'), T.potion, T.potionHint, coins(L.POTION_COST), btn('potion', T.drink, { cls: 'good', disabled: k.hp >= L.MAX_HP || k.coins < L.POTION_COST }))}
  </ul></section>
  <section class="panel"><h2>${T.nest}</h2><ul class="cards">
    ${Object.entries(L.PETS).map(([id, p]) => {
      const owned = k.pets.includes(id);
      return card(img(A.petUri(id), `px big ${owned ? '' : 'shadow'}`), T.pet[id], '', owned ? '' : coins(p.cost),
        k.pet === id ? `<span class="owned">${T.withYou}</span>` : btn('adopt', owned ? T.choose : T.adopt, { id, cls: 'good', disabled: !owned && k.coins < p.cost }));
    }).join('')}
  </ul></section>`;
}

function heroView(k) {
  const done = k.log.filter((e) => e.status === 'approved' && e.grant?.xp > 0);
  const best = Math.max(0, ...k.tasks.filter((t) => t.type === 'daily').map((t) => L.streak(k, t, ui.day)));
  return `<section class="panel center"><h2>${esc(k.name)}</h2>
    ${img(A.heroUri(k.skin, k.gear.includes('crown')), 'px huge')}
    <div class="row">${A.SKINS.map((_, i) => btn('skin', img(A.heroUri(i, false)), { id: i, cls: `slot ${k.skin === i ? 'on' : ''}`, aria: T.outfit(i + 1) })).join('')}</div>
    <dl class="facts"><div><dt>${T.questsDone}</dt><dd>${done.length}</dd></div><div><dt>${T.bestStreak}</dt><dd>${best}</dd></div><div><dt>${T.pets}</dt><dd>${k.pets.length}/${Object.keys(L.PETS).length}</dd></div></dl>
    <h3>${T.myGear}</h3><p>${k.gear.map((g) => `${icon(L.GEAR[g].icon, 'mini')} ${T.gear[g][0]}`).join(' · ') || T.noGear}</p>
  </section>`;
}

function taskForm(k) {
  const t = k.tasks.find((x) => x.id === ui.editing);
  const v = t || { type: 'daily', title: '', icon: 'star', effort: 1, days: [0, 1, 2, 3, 4, 5, 6], maxPerDay: 3, bad: false };
  const opt = (value, label, current) => `<option value="${value}"${String(current) === String(value) ? ' selected' : ''}>${label}</option>`;
  return `<form data-form="task" class="form">
    <h3>${t ? T.editQuest : T.newQuest}</h3>
    <label>${T.name}<input name="title" maxlength="60" required value="${esc(v.title)}"></label>
    <label>${T.kind}<select name="type">${opt('daily', T.optDaily, v.type)}${opt('habit', T.optHabit, v.type)}${opt('todo', T.optTodo, v.type)}</select></label>
    <label>${T.effort}<select name="effort">${Object.entries(L.LEVELS_OF_EFFORT).map(([n, e]) => opt(n, `${T[`effort${n}`]}: ${T.reward(e.coins)}`, v.effort)).join('')}</select></label>
    <label>${T.askLabel}<input name="ask" maxlength="100" value="${esc(v.ask || '')}" placeholder="${esc(v.title ? question({ ...v, ask: '' }, state.lang) : T.askHint)}"></label>
    <fieldset data-for="daily"><legend>${T.days}</legend>${T.dayNames.map((d, i) => `<label class="chip"><input type="checkbox" name="days" value="${i}"${v.days.includes(i) ? ' checked' : ''}>${d}</label>`).join('')}</fieldset>
    <fieldset data-for="habit"><legend>${T.habitOptions}</legend><label>${T.perDay}<input name="maxPerDay" type="number" min="1" max="10" value="${v.maxPerDay}"></label><label class="chip"><input type="checkbox" name="bad"${v.bad ? ' checked' : ''}>${T.badHabit}</label></fieldset>
    <fieldset><legend>${T.picture}</legend>${A.ICON_CHOICES.map((n) => `<label class="pick"><input type="radio" name="icon" value="${n}" aria-label="${n}"${v.icon === n ? ' checked' : ''}>${icon(n)}</label>`).join('')}</fieldset>
    <div class="row"><button class="btn good">${t ? T.save : T.add}</button>${t ? btn('cancel-edit', T.cancel) : ''}</div>
  </form>`;
}

function parentView(k) {
  if (!ui.unlocked) return `<section class="panel center"><h2>${T.onlyGrownups}</h2>${icon('lock', 'big')}<p>${btn('unlock', T.enterPin, { cls: 'good' })}</p></section>`;
  const pending = state.kids.flatMap((o) => o.log.filter((e) => e.status === 'pending').map((e) => [o, e]));
  const tickets = state.kids.flatMap((o) => o.tickets.map((t) => [o, t]));
  const bad = k.log.filter((e) => e.day === ui.day && k.tasks.some((t) => t.id === e.taskId && t.bad));
  const rows = (list, empty) => `<ul class="quests">${list.join('') || `<li class="empty">${empty}</li>`}</ul>`;
  const row = (art, title, sub, actions) => `<li class="quest">${art}<div class="qtext"><strong>${esc(title)}</strong><small>${sub}</small></div>${actions}</li>`;
  return `<section class="panel"><h2>${T.toApprove(pending.length)}</h2>
    ${rows(pending.map(([o, e]) => row(icon(e.icon, 'qicon'), e.title, `${esc(o.name)} · ${e.day}`, btn('approve', T.yes, { id: `${o.id}|${e.id}`, cls: 'good' }) + btn('reject', T.no, { id: `${o.id}|${e.id}`, cls: 'bad' }))), T.nothingWaiting)}
    ${pending.length > 1 ? btn('approve-all', T.approveAll, { cls: 'good' }) : ''}
    <h3>${T.toHandOver}</h3>
    ${rows(tickets.map(([o, t]) => row(icon(t.icon, 'qicon'), t.title, `${esc(o.name)} · ${T.pointCount(t.cost)}`, btn('give', T.given, { id: `${o.id}|${t.id}`, cls: 'good' }) + btn('refund', T.refund, { id: `${o.id}|${t.id}` }))), T.noTickets)}
    <h3>${T.moneyTitle}</h3>
    ${rows(state.kids.map((o) => row(icon('sol', 'qicon'), o.name, T.money(o.soles), o.soles ? btn('pay-soles', T.paySoles, { id: o.id }) : '')), '')}
    ${bad.length ? `<h3>${T.lostToday}</h3>${rows(bad.map((e) => row(icon(e.icon, 'qicon'), e.title, esc(k.name), btn('undo', T.undo, { id: e.id }))), '')}` : ''}
  </section>
  <section class="panel"><h2>${T.questsOf(esc(k.name))}</h2>
    ${rows(k.tasks.map((t) => row(icon(t.icon, 'qicon'), t.title, `${{ daily: T.kindDaily, habit: T.kindHabit, todo: T.kindTodo }[t.type]}${t.type === 'daily' ? ` · ${t.days.map((d) => T.dayNames[d]).join(' ')}` : ''}${t.doneDay ? ` · ${T.isDone}` : ''}`, btn('edit', T.edit, { id: t.id }) + btn('del-task', '✕', { id: t.id, cls: 'bad', aria: T.delete(t.title) }))), T.noQuests)}
    ${taskForm(k)}
  </section>
  <section class="panel"><h2>${T.prizesOf(esc(k.name))}</h2>
    ${rows(k.rewards.map((r) => row(icon(r.icon, 'qicon'), r.title, T.pointCount(r.cost), btn('del-reward', '✕', { id: r.id, cls: 'bad', aria: T.delete(r.title) }))), T.noRewards)}
    <form data-form="reward" class="form"><label>${T.prize}<input name="title" maxlength="60" required></label><label>${T.price}<input name="cost" type="number" min="1" max="100000" value="50" required></label>
      <label>${T.picture}<select name="icon">${['ticket', 'food', 'screen', 'tree', 'star', 'book', 'music', 'paw', 'box'].map((n) => `<option>${n}</option>`).join('')}</select></label><button class="btn good">${T.addPrize}</button></form>
  </section>
  <section class="panel"><h2>${T.settings}</h2>
    <p class="row">${btn('toggle', `${T.approval}: ${state.approval ? T.on : T.off}`, { id: 'approval' })}${btn('toggle', `${T.sound}: ${state.sound ? T.on : T.off}`, { id: 'sound' })}${btn('rest', `${T.restMode(esc(k.name))}: ${k.restMode ? T.on : T.off}`)}${btn('lang', T.language)}</p>
    <form data-form="kid" class="form"><label>${T.addChild}<input name="name" maxlength="20" required></label><button class="btn good">${T.addChildBtn}</button></form>
    <form data-form="pin" class="form"><label>${T.newPin}<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label><button class="btn">${T.changePin}</button></form>
    <p class="row">${btn('export', T.saveBackup)}<label class="btn">${T.loadBackup}<input type="file" accept="application/json,.json" data-import hidden></label>${state.kids.length > 1 ? btn('del-kid', T.removeKid(esc(k.name)), { cls: 'bad' }) : ''}${btn('lock', T.lock, { cls: 'good' })}</p>
  </section>`;
}

function setupView() {
  return `<section class="panel setup center">${icon('cube', 'huge')}<h1>Nachitica</h1><p>${T.tagline}</p>
    <form data-form="setup" class="form"><label>${T.childName}<input name="name" maxlength="20" required autocomplete="off"></label>
    <label>${T.parentPin}<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label>
    <button class="btn good">${T.start}</button></form>
    <p>${btn('lang', T.language, { cls: 'small' })}</p></section>`;
}

function render() {
  const playing = ui.tab === 'world' && Boolean(kid());
  document.body.classList.toggle('playing', playing);
  T = strings(state.lang);
  document.documentElement.lang = state.lang;
  const k = kid();
  if (!k) { root.innerHTML = setupView(); return; }
  if (ui.brush === undefined) ui.brush = 'grass';
  state.activeKid = k.id;
  const views = { quests: questsView, world: worldView, shop: shopView, hero: heroView, parent: parentView };
  const waiting = state.kids.reduce((n, o) => n + o.tickets.length + o.log.filter((e) => e.status === 'pending').length, 0);
  const tabs = [['quests', 'scroll', T.quests], ['world', 'cube', T.world], ['shop', 'chest', T.shop], ['hero', 'star', T.hero], ['parent', 'lock', T.grownups]];
  root.innerHTML = playing ? `${hud(k)}${worldView(k)}` : `${hud(k)}<div class="window">${btn('tab', `${icon('cube', 'mini')} ${T.enterWorld}`, { id: 'world', cls: 'good' })}</div><main>${views[ui.tab](k)}</main><nav class="tabs">${tabs.map(([id, art, label]) =>
    btn('tab', `${icon(art)}<span>${label}</span>${id === 'parent' && waiting ? `<em>${waiting}</em>` : ''}`, { id, cls: ui.tab === id ? 'on' : '' })).join('')}</nav>`;
  const dock = root.querySelector('.dock');
  if (dock) document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`);
  world?.update(k, { missions: missions(k), play: playing, selected: ui.brush });
  root.querySelector('[data-form="task"] select[name="type"]')?.dispatchEvent(new Event('change', { bubbles: true }));
}

// ---------- actions ----------
function celebrate(r) {
  play(r.levelUp ? 'level' : 'done', state.sound);
  toast(`<strong>${T.complete}</strong><span>${soles(r.soles)}${coins(`+${r.coins}`)}${blockList(r.blocks)}</span>`);
  if (r.levelUp) modal(`${icon('star', 'huge')}<h2>${T.levelUp(r.levelUp)}</h2><p>${T.heartsFull}</p>${btn('close', T.yay, { cls: 'good' })}`);
}

const askPin = () => modal(`<h2>${T.pinTitle}</h2><form data-form="unlock" class="form"><label>${T.pin}<input name="pin" type="password" inputmode="numeric" maxlength="4" required autocomplete="off"></label><div class="row"><button class="btn good">${T.open}</button>${btn('close', T.cancel)}</div></form>`);

const pair = (id) => { const [k, e] = id.split('|'); return [state.kids.find((o) => o.id === k), e]; };
const parentOnly = new Set(['approve', 'reject', 'approve-all', 'give', 'refund', 'edit', 'cancel-edit', 'del-task', 'del-reward', 'toggle', 'rest', 'export', 'del-kid', 'lock', 'pay-soles']);

const actions = {
  tab(id) { ui.tab = id; ui.editing = null; if (id !== 'parent') ui.unlocked = false; render(); window.scrollTo(0, 0); },
  kid(id) { state.activeKid = id; ui.editing = null; commit(); },
  close() { closeModal(); },
  do(id) {
    const r = L.complete(kid(), id, ui.day, state.approval);
    if (!r.ok) return;
    if (r.hurt) { play('hurt', state.sound); toast(r.knockedOut ? T.knockedOut : T.hurt); }
    else if (r.pending) { play('done', state.sound); toast(`<strong>${T.complete}</strong><span>${T.checkIt}</span>`); }
    else celebrate(r.reward);
    commit();
  },
  undo(id) {
    const r = L.undo(kid(), id);
    if (!r.ok) { play('no', state.sound); if (r.reason === 'spent') toast(T.alreadySpent); return; }
    commit();
  },
  say(id) { const t = kid().tasks.find((x) => x.id === id); if (t) speak(question(t, state.lang), T.speech); },
  brush(id) { ui.brush = id || null; render(); },
  home() { world?.home(); },
  answer(id) { closeModal(); actions.do(id); },
  redeem(id) { if (L.redeem(kid(), id, ui.day).ok) { play('coin', state.sound); toast(T.yours); commit(); } },
  craft(id) { if (L.craft(kid(), id).ok) { play('level', state.sound); toast(T.crafted(T.gear[id][0])); commit(); } },
  potion() { if (L.drinkPotion(kid()).ok) { play('coin', state.sound); commit(); } },
  adopt(id) { if (L.adopt(kid(), id).ok) { play('coin', state.sound); toast(T.adopted(T.pet[id])); commit(); } },
  skin(id) { kid().skin = Number(id); commit(); },
  unlock() { askPin(); },
  lock() { ui.unlocked = false; ui.editing = null; render(); },
  approve(id) { const [k, e] = pair(id); const r = k && L.approve(k, e); if (r?.ok) { play('coin', state.sound); if (r.reward.levelUp) toast(`${esc(k.name)}: ${T.levelUp(r.reward.levelUp)}`); commit(); } },
  reject(id) { const [k, e] = pair(id); if (k && L.reject(k, e).ok) commit(); },
  'approve-all'() { for (const k of state.kids) for (const e of k.log.filter((x) => x.status === 'pending')) L.approve(k, e.id); play('coin', state.sound); commit(); },
  give(id) { const [k, t] = pair(id); if (k && L.settleTicket(k, t, true).ok) commit(); },
  refund(id) { const [k, t] = pair(id); if (k && L.settleTicket(k, t, false).ok) commit(); },
  'pay-soles'(id) { const k = state.kids.find((o) => o.id === id); if (k?.soles && confirm(T.confirmPay(k.name, k.soles))) { L.paySoles(k); commit(); } },
  lang() { state.lang = state.lang === 'es' ? 'en' : 'es'; if (state.kids.length) commit(); else render(); },
  edit(id) { ui.editing = id; render(); root.querySelector('[data-form="task"]').scrollIntoView(); },
  'cancel-edit'() { ui.editing = null; render(); },
  'del-task'(id) { const k = kid(); if (!confirm(T.confirmQuest)) return; k.tasks = k.tasks.filter((t) => t.id !== id); ui.editing = null; commit(); },
  'del-reward'(id) { const k = kid(); if (!confirm(T.confirmPrize)) return; k.rewards = k.rewards.filter((r) => r.id !== id); commit(); },
  'del-kid'() { if (!confirm(T.confirmKid(kid().name))) return; state.kids = state.kids.filter((k) => k !== kid()); state.activeKid = state.kids[0].id; commit(); },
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
    const k = L.createKid(data.get('name'), today(), true, state.lang);
    state.pin = data.get('pin');
    state.kids.push(k);
    state.activeKid = k.id;
    navigator.storage?.persist?.();
  },
  unlock(data) {
    if (data.get('pin') !== state.pin) { play('no', state.sound); toast(T.wrongPin); return false; }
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
    toast(T.questSaved);
  },
  reward(data) { kid().rewards.push({ id: L.newId(), title: data.get('title').trim().slice(0, 60) || T.prize, icon: data.get('icon'), cost: Math.max(1, Math.trunc(Number(data.get('cost'))) || 50) }); },
  kid(data) { const k = L.createKid(data.get('name'), today(), true, state.lang); state.kids.push(k); state.activeKid = k.id; },
  pin(data) { state.pin = data.get('pin'); toast(T.pinChanged); },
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
      if (!confirm(T.confirmImport)) { el.value = ''; return; }
      next.pin ||= state.pin;
      state = next;
      newDay(false);
      commit();
      toast(T.backupLoaded);
    } catch {
      toast(T.badBackup);
    }
  }
});

window.addEventListener('resize', () => {
  const dock = root.querySelector('.dock');
  if (dock) document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`);
});
window.addEventListener('storage', (event) => { if (event.key === KEY) { state = load().state; render(); } });
const tick = () => { if (ui.day !== today()) { newDay(); commit(); } };
setInterval(tick, 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ui.unlocked) { ui.unlocked = false; ui.editing = null; render(); }
  else tick();
});

for (const b of ['dirt', 'grass', 'stone']) document.body.style.setProperty(`--tex-${b}`, `url("${A.blockUri(b)}")`);
newDay();
if (state.kids.length) save(state);
render();

// The 3D world loads after the menus, so they work even where WebGL does not.
import('./world3d.js').then(({ createWorld }) => {
  world = createWorld(document.getElementById('world'), document.getElementById('controls'), {
    onBlock(x, y, z, block) {
      if (L.setVoxel(kid(), x, y, z, block).ok) { play('place', state.sound); commit(); } else if (block) { play('no', state.sound); toast(T.noBlocks); }
    },
    onFixed() { toast(T.onlyYours); },
    onMission: askMission,
  });
  window.nachiticaWorld = world;
  document.body.classList.add('has3d');
  render();
}).catch((error) => console.warn('3D world unavailable:', error.message));
if (loaded.warning) toast(T[loaded.warning]);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
