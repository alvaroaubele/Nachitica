import * as L from './logic.js';
import * as A from './art.js';
import * as fx from './fx.js';
import { strings } from './i18n.js';
import { question } from './questions.js';
import { play, speak } from './sound.js';
import { load, save, today, KEY } from './store.js';

const root = document.getElementById('app');
const overlay = document.getElementById('overlay');
const toastBox = document.getElementById('toast');
const controls = document.getElementById('controls');
const loaded = load();
let state = loaded.state;
let world = null;
let T = strings(state.lang);
const ui = {
  tab: 'quests', adult: false, adultTab: 'today', day: today(),
  brush: null, slots: [], edits: [], held: 0, pin: '',
  setup: { step: 1, name: '', picks: [0, 1, 2] },
};

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const kid = () => state.kids.find((k) => k.id === state.activeKid) || state.kids[0];
const img = (src, cls = '') => `<img class="${cls}" src="${src}" alt="">`;
const icon = (name, cls) => img(A.iconUri(name), cls);
const btn = (action, label, { id = '', cls = '', disabled = false, aria = '', pressed } = {}) =>
  `<button type="button" class="btn ${cls}" data-a="${action}" data-id="${esc(id)}"${disabled ? ' disabled' : ''}${aria ? ` aria-label="${esc(aria)}"` : ''}${pressed === undefined ? '' : ` aria-pressed="${pressed}"`}>${label}</button>`;
const bar = (part, whole, label) => `<div class="bar" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuenow="${Math.min(part, whole)}" aria-valuemax="${whole}"><i style="width:${Math.min(100, (100 * part) / whole)}%"></i></div>`;
const blockList = (blocks) => Object.entries(blocks).map(([b, n]) => `<span class="amount">${img(A.cubeUri(b))}${n}</span>`).join('');
const points = (n) => `<span class="amount">${icon('gem')}${n}</span>`;
const hasMouse = window.matchMedia('(hover: hover) and (pointer: fine)');
const niceDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(state.lang === 'en' ? 'en' : 'es', { weekday: 'long', day: 'numeric', month: 'short' });

// ---------- messages and dialogs ----------
function toast(html, undo) {
  if (undo) toastBox.replaceChildren(); // only the latest action can be undone
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${html}</span>`;
  if (undo) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn plain', textContent: T.undo });
    b.addEventListener('click', () => { el.remove(); undo(); commit(); });
    el.append(b);
  }
  for (const old of [...toastBox.children]) if (old.innerHTML === el.innerHTML) old.remove();
  toastBox.append(el);
  while (toastBox.children.length > 2) toastBox.firstChild.remove();
  // Re-opening lifts the messages above an open dialog.
  if (toastBox.showPopover) { if (toastBox.matches(':popover-open')) toastBox.hidePopover(); toastBox.showPopover(); }
  setTimeout(() => el.remove(), undo ? 8000 : 3200);
}

let afterClose = null;
function modal(html, { cls = '', onClose = null, locked = false } = {}) {
  afterClose = onClose;
  overlay.className = cls;
  overlay.dataset.locked = locked;
  overlay.innerHTML = html;
  overlay.querySelector('h2')?.setAttribute('id', 'dialog-title');
  overlay.setAttribute('aria-labelledby', 'dialog-title');
  if (!overlay.open) overlay.showModal();
  (overlay.querySelector('[autofocus]') || overlay.querySelector('input:not([type="radio"]), .btn.go') || overlay).focus();
}
const closeModal = () => { if (overlay.open) overlay.close(); };
overlay.addEventListener('close', () => { const next = afterClose; afterClose = null; overlay.innerHTML = ''; next?.(); });
overlay.addEventListener('click', (e) => { if (e.target === overlay && overlay.dataset.locked !== 'true') closeModal(); });

function commit() {
  if (!save(state)) toast(T.saveFailed);
  render();
}

function newDay(announce = true) {
  ui.day = today();
  for (const k of state.kids) {
    const { missed } = L.rollover(k, ui.day);
    if (announce && k === kid() && missed) toast(T.freshStart);
  }
}

// ---------- the child's screens ----------
const dailies = (k) => k.tasks.filter((t) => L.isScheduled(t, ui.day));
const waitingFor = (o) => o.log.filter((e) => e.status === 'pending');

function header(k) {
  const waiting = state.kids.reduce((n, o) => n + o.tickets.length + waitingFor(o).length, 0);
  const money = T.money(Math.max(0, k.soles - ui.held));
  return `<header class="top">
    <button type="button" class="who" data-a="tab" data-id="hero" aria-label="${esc(`${k.name}, ${T.level(L.levelInfo(k.xp).level)}`)}">${img(A.heroUri(k.skin, k.gear.includes('crown')))}<strong>${esc(k.name)}</strong></button>
    <button type="button" class="purse" data-a="tab" data-id="shop" aria-label="${esc(T.balance(money))}">${icon('sol')}<b>${money}</b></button>
    <button type="button" class="parents" data-a="adult" data-id="">${icon('lock')}<span>${T.grownups}</span>${waiting ? `<em>${waiting}</em>` : ''}</button>
  </header>${state.kids.length > 1 ? `<nav class="kids">${state.kids.map((o) => btn('kid', `${img(A.heroUri(o.skin, false))}${esc(o.name)}`, { id: o.id, pressed: o === k })).join('')}</nav>` : ''}`;
}

function quest(k, t) {
  const entries = L.entriesFor(k, t.id, ui.day);
  const status = L.status(k, t, ui.day);
  const waiting = k.log.some((e) => e.taskId === t.id && e.status === 'pending' && (t.type !== 'daily' || e.day === ui.day));
  const last = k.log.filter((e) => e.taskId === t.id && e.status !== 'rejected' && (e.day === ui.day || e.status === 'pending')).at(-1);
  const ready = status === 'todo' || status === 'again';
  const note = status === 'again' ? T.stAgain : waiting ? T.stWait : status === 'done' ? T.stDone : t.type === 'habit' && t.maxPerDay > 1 ? T.times(entries.length, t.maxPerDay) : '';
  const right = ready ? btn('do', T.did, { id: t.id, cls: 'go check', aria: T.done(t.title) })
    : `<span class="state check ${status}">${icon(status === 'pending' ? 'clock' : 'check')}</span>`;
  return `<li class="quest is-${status}" data-task="${esc(t.id)}">
    <button type="button" class="say" data-a="say" data-id="${esc(t.id)}" aria-label="${esc(T.readAloud(question(t, state.lang)))}">
      <span class="tile">${icon(t.icon)}<i>${icon('speaker')}</i></span>
      <span class="qtext"><strong>${esc(t.title)}</strong>${note ? `<small>${note}</small>` : ''}</span>
    </button>
    ${last && last.status === 'pending' ? btn('undo', icon('undo'), { id: last.id, cls: 'plain square', aria: `${T.undo}: ${t.title}` }) : ''}
    ${right}
  </li>`;
}

const weekDots = (k) => {
  const days = L.week(k, ui.day);
  return `<ol class="week" aria-label="${esc(`${T.week}: ${T.weekDays(days.filter((d) => d.done).length)}`)}">${days.map((d) => `<li class="${d.done ? 'on' : ''} ${d.today ? 'now' : ''}" aria-hidden="true">${T.dayNames[L.weekday(d.day)]}</li>`).join('')}</ol>`;
};

function questsView(k) {
  const list = dailies(k);
  const done = list.filter((t) => !L.canComplete(k, t, ui.day)).length;
  const extra = k.tasks.filter((t) => !t.bad && (t.type === 'habit' || (t.type === 'todo' && (!t.doneDay || t.doneDay === ui.day || k.log.some((e) => e.taskId === t.id && e.status === 'pending')))));
  const pay = waitingFor(k).length;
  return `<section class="sheet today">
    <div class="line"><h1>${T.today}</h1>${list.length ? `<b class="count">${T.progress(done, list.length)}</b>` : ''}${pay ? `<span class="ghost">${icon('sol')}${T.toReview(T.money(pay))}</span>` : ''}</div>
    ${list.length ? `<div class="steps" aria-hidden="true">${list.map((_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div>` : ''}
    ${k.restMode ? `<p class="soft">${T.restOn}</p>` : list.length && done === list.length ? `<p class="cheer">${T.allDone}</p>` : list.length ? '' : `<p class="soft">${T.noneToday}</p>`}
    <ul class="quests">${list.map((t) => quest(k, t)).join('')}</ul>
    ${extra.length ? `<h2>${T.special}</h2><ul class="quests">${extra.map((t) => quest(k, t)).join('')}</ul>` : ''}
  </section>`;
}

function shopView(k) {
  const card = (art, title, hint, price, button) => `<li class="card">${art}<strong>${esc(title)}</strong>${hint ? `<small>${hint}</small>` : ''}${price ? `<div class="price">${price}</div>` : ''}${button}</li>`;
  const goal = (cost) => (k.coins >= cost ? '' : `${bar(k.coins, cost, T.missing(cost - k.coins))}<small>${T.missing(cost - k.coins)}</small>`);
  const paid = k.payments.at(-1);
  return `<section class="sheet">
    <div class="piggy">${icon('sol')}<div><h1>${T.piggy}</h1><small>${paid ? T.lastPaid(T.money(paid.amount), niceDay(paid.day)) : T.piggyHelp}</small></div><b>${T.money(k.soles)}</b></div>
    <div class="line"><h2>${T.prizes}</h2><span class="tag">${icon('gem')}${T.youHave(k.coins)}</span></div>
    <ul class="cards">${k.rewards.map((r) => card(icon(r.icon), r.title, '', points(r.cost), goal(r.cost) || btn('redeem', T.get, { id: r.id, cls: 'go' }))).join('') || `<li class="soft">${T.noPrizes}</li>`}</ul>
    ${k.tickets.length ? `<h3>${T.waitingForYou}</h3><ul class="tickets">${k.tickets.map((t) => `<li>${icon(t.icon)}${esc(t.title)}</li>`).join('')}</ul>` : ''}
    <h2>${T.workshop}</h2>
    <ul class="cards">${Object.entries(L.GEAR).map(([id, g]) => card(icon(g.icon), T.gear[id][0], T.gear[id][1], k.gear.includes(id) ? '' : blockList(g.cost),
      k.gear.includes(id) ? `<span class="owned">${T.yoursTick}</span>` : btn('craft', T.craft, { id, cls: 'go', disabled: Object.entries(g.cost).some(([b, n]) => k.blocks[b] < n) }))).join('')}</ul>
    <h2>${T.nest}</h2>
    <ul class="cards">${Object.entries(L.PETS).map(([id, p]) => {
      const owned = k.pets.includes(id);
      return card(img(A.petUri(id), owned ? '' : 'shadow'), T.pet[id], '', owned ? '' : points(p.cost),
        k.pet === id ? `<span class="owned">${T.withYou}</span>` : owned ? btn('adopt', T.choose, { id, cls: 'plain' }) : goal(p.cost) || btn('adopt', T.adopt, { id, cls: 'go' }));
    }).join('')}</ul>
  </section>`;
}

function heroView(k) {
  const lv = L.levelInfo(k.xp);
  const done = k.log.filter((e) => e.status === 'approved' && e.grant).length;
  return `<section class="sheet center">
    <div class="portrait">${img(A.heroUri(k.skin, k.gear.includes('crown')))}${k.pet ? img(A.petUri(k.pet), 'friend') : ''}</div>
    <h1>${esc(k.name)}</h1>
    <div class="level"><b>${T.level(lv.level)}</b>${bar(lv.into, lv.need, T.xp)}</div>
    <h2>${T.week}</h2>${weekDots(k)}
    <dl class="facts"><div><dt>${T.questsDone}</dt><dd>${done}</dd></div><div><dt>${T.friends}</dt><dd>${k.pets.length}/${Object.keys(L.PETS).length}</dd></div></dl>
    <h2>${T.outfits}</h2>
    <div class="row">${A.SKINS.map((_, i) => btn('skin', img(A.heroUri(i, false)), { id: i, cls: 'pickme', aria: T.outfit(i + 1), pressed: k.skin === i })).join('')}</div>
    <h2>${T.myGear}</h2><div class="row">${k.gear.map((g) => `<span class="tag">${icon(L.GEAR[g].icon)}${T.gear[g][0]}</span>`).join('') || `<p class="soft">${T.noGear}</p>`}</div>
  </section>`;
}

// ---------- the world's controls ----------
const HINTS = ['look', 'walk', 'tap'];
const HINT_KEY = 'nachitica.hints';
let hintsDone = (() => { try { return Number(localStorage.getItem(HINT_KEY)) || 0; } catch { return 0; } })();
function hintHtml() {
  const name = HINTS[hintsDone];
  return name ? T.hint[name === 'walk' && hasMouse.matches ? 'walkKeys' : name] : '';
}
function hint(name) {
  if (HINTS[hintsDone] !== name) return;
  hintsDone++;
  try { localStorage.setItem(HINT_KEY, hintsDone); } catch { /* storage unavailable */ }
  const el = root.querySelector('.hint');
  if (el) { el.textContent = hintHtml(); el.hidden = !hintHtml(); }
}

// Sideways phones keep room for a thumb on each side of the bar.
const slotCount = () => (window.innerHeight <= 500 ? Math.max(3, Math.min(8, Math.floor((window.innerWidth - 250) / 61) - 2)) : window.innerWidth < 700 ? 4 : 8);
function chooseSlots(k) {
  ui.slots = [...L.BLOCKS].sort((a, b) => k.blocks[b] - k.blocks[a]).slice(0, slotCount());
  ui.brush = ui.slots[0];
  ui.edits = [];
}
const blockButton = (k, b) => btn('brush', `${img(A.cubeUri(b))}<b>${k.blocks[b]}</b>`, { id: b, cls: `slot ${k.blocks[b] ? '' : 'none'}`, aria: `${T.block[b]}: ${k.blocks[b]}`, pressed: ui.brush === b });
const dockHtml = (k) => `${btn('brush', `${icon('pickaxe')}<b>${T.take}</b>`, { id: '', cls: 'slot tool', aria: T.takeAria, pressed: ui.brush === null })}${ui.slots.map((b) => blockButton(k, b)).join('')}${btn('more', `<span class="dots"></span><b>${T.more}</b>`, { cls: 'slot tool', aria: T.allBlocks })}`;

const worldView = (k) => `<div class="playbar">${btn('tab', icon('close'), { id: 'quests', cls: 'square', aria: T.exit })}<p class="hint" role="status"${world && hintHtml() ? '' : world ? ' hidden' : ''}>${world ? hintHtml() : T.no3d}</p>${btn('unbuild', icon('undo'), { cls: 'square', aria: T.undoBlock, disabled: !ui.edits.length })}${btn('home', icon('home'), { cls: 'square', aria: T.goHome })}</div><div class="dock">${dockHtml(k)}</div>`;

// One crystal per daily mission of today.
const missions = (k) => dailies(k).map((t) => {
  const status = L.status(k, t, ui.day);
  return { id: t.id, icon: t.icon, state: status === 'pending' ? 'wait' : status === 'done' ? 'done' : 'todo' };
});

function askMission(id) {
  const t = kid().tasks.find((x) => x.id === id);
  if (!t) return;
  hint('tap');
  const can = L.canComplete(kid(), t, ui.day);
  const text = can ? question(t, state.lang) : T.alreadyDone;
  speak(text, T.speech);
  modal(`${icon(t.icon, 'hero-icon')}<h2>${esc(text)}</h2>${btn('hear', `${icon('speaker')}${T.listen}`, { id: text, cls: 'plain' })}<div class="row">${can ? btn('answer', T.yesDid, { id, cls: 'go big' }) + btn('close', T.notYet, { cls: 'plain' }) : btn('close', T.yay, { cls: 'go big' })}</div>`, { cls: 'card-dialog' });
}

// The child's own moment: what a grown-up approved since they last looked.
function reveal() {
  const k = kid();
  if (!k || ui.adult || overlay.open) return;
  const got = L.unseen(k);
  if (!got.count) return;
  ui.held = Math.min(got.soles, k.soles);
  L.markSeen(k);
  commit();
  play(got.level ? 'level' : 'reward', state.sound);
  modal(`<p class="kicker">${T.reveal}</p><h2>${T.revealHelp(got.count)}</h2>
    <div class="gifts">${Object.entries(got.blocks).map(([b, n], i) => `<span style="--i:${i}">${img(A.cubeUri(b))}<b>×${n}</b></span>`).join('')}</div><p>${T.newBlock}</p>
    ${got.level ? `<p class="cheer">${T.levelUp(got.level)}</p>` : ''}
    <p class="sum"><span class="tag">${icon('sol')}${T.money(got.soles)}</span><span class="tag">${icon('gem')}${T.pointCount(got.coins)}</span></p>
    ${btn('close', T.yay, { cls: 'go big' })}`, { cls: 'card-dialog reveal', onClose: () => land(got.soles) });
}
function land(amount) {
  const k = kid();
  const from = Math.max(0, k.soles - ui.held);
  ui.held = 0;
  const purse = root.querySelector('.purse');
  if (!purse) { render(); return; }
  fx.fly(Array(Math.min(amount, 5)).fill(A.iconUri('sol')), document.body, purse, () => {
    play('coin', state.sound);
    fx.countUp(root.querySelector('.purse b'), from, k.soles, T.money);
    lastHtml = '';
  });
}

// ---------- the grown-ups' screens ----------
const row = (art, title, sub, actions) => `<li class="item">${art}<div class="qtext"><strong>${esc(title)}</strong>${sub ? `<small>${sub}</small>` : ''}</div>${actions}</li>`;

function adultToday() {
  const many = state.kids.length > 1;
  const pending = state.kids.flatMap((o) => waitingFor(o).map((e) => [o, e]));
  const tickets = state.kids.flatMap((o) => o.tickets.map((t) => [o, t]));
  return `<section><h2>${T.toApprove}</h2>${pending.length ? `<ul class="items">${pending.map(([o, e]) => row(icon(e.icon), e.title, `${many ? `${esc(o.name)} · ` : ''}${e.day === ui.day ? T.today : niceDay(e.day)}`,
    btn('reject', T.notYet, { id: `${o.id}|${e.id}`, cls: 'plain', aria: T.rejectOne(e.title) }) + btn('approve', icon('check'), { id: `${o.id}|${e.id}`, cls: 'yes square', aria: T.approveOne(e.title) }))).join('')}</ul>` : `<p class="soft">${T.nothingWaiting}</p>`}</section>
  ${tickets.length ? `<section><h2>${T.toHandOver}</h2><ul class="items">${tickets.map(([o, t]) => row(icon(t.icon), t.title, `${many ? `${esc(o.name)} · ` : ''}${T.pointCount(t.cost)}`,
    btn('refund', T.refund, { id: `${o.id}|${t.id}`, cls: 'plain' }) + btn('give', T.given, { id: `${o.id}|${t.id}`, cls: 'yes' }))).join('')}</ul></section>` : ''}
  <section><h2>${T.moneyTitle}</h2>${state.kids.map((o) => `<div class="owe"><div><small>${esc(o.soles ? T.youOwe(o.name) : T.nothingOwed(o.name))}</small><b>${T.money(o.soles)}</b></div>${o.soles ? btn('pay-soles', T.pay(T.money(o.soles)), { id: o.id, cls: 'yes' }) : ''}</div>
    ${o.payments.length ? `<details><summary>${T.payments}</summary><ul class="history">${o.payments.slice(-12).reverse().map((p) => `<li><span>${niceDay(p.day)}</span><b>${T.money(p.amount)}</b></li>`).join('')}</ul></details>` : ''}`).join('')}</section>
  ${pending.length > 1 ? `<div class="sticky">${btn('approve-all', `${T.approveAll(pending.length)}<small>${T.money(pending.length)}</small>`, { cls: 'yes big' })}</div>` : ''}`;
}

function adultPlan(k) {
  const kind = { daily: T.kindDaily, habit: T.kindHabit, todo: T.kindTodo };
  return `<section><div class="line"><h2>${T.missions}</h2>${btn('edit', `+ ${T.addQuest}`, { cls: 'yes' })}</div>
    <p class="soft">${T.weekMax(T.money(L.weeklyMax(k.tasks)))}</p>
    <ul class="items">${k.tasks.map((t) => row(icon(t.icon), t.title, t.bad ? T.retired : `${kind[t.type]}${t.type === 'daily' && t.days.length < 7 ? ` · ${t.days.map((d) => T.dayNames[d]).join(' ')}` : ''}${t.doneDay ? ` · ${T.isDone}` : ''}`, btn('edit', T.edit, { id: t.id, cls: 'plain', aria: T.editX(t.title) }))).join('') || `<li class="soft">${T.noQuests}</li>`}</ul></section>
  <section><div class="line"><h2>${T.rewards}</h2>${btn('edit-prize', `+ ${T.addPrize}`, { cls: 'yes' })}</div>
    <ul class="items">${k.rewards.map((r) => row(icon(r.icon), r.title, T.pointCount(r.cost), btn('edit-prize', T.edit, { id: r.id, cls: 'plain', aria: T.editX(r.title) }))).join('') || `<li class="soft">${T.noRewards}</li>`}</ul></section>`;
}

function adultSettings(k) {
  const toggle = (action, id, label, on, note = '') => `<button type="button" class="switch" role="switch" aria-checked="${on}" data-a="${action}" data-id="${id}"><span>${label}${note ? `<small>${note}</small>` : ''}</span><i></i></button>`;
  return `<section>${toggle('toggle', 'approval', T.approval, state.approval, state.approval ? '' : T.approvalOff)}${toggle('toggle', 'sound', T.sound, state.sound)}${toggle('rest', '', esc(T.restMode(k.name)), k.restMode)}
    <div class="owe"><span>${T.language}</span>${btn('lang', T.languageName, { cls: 'plain', aria: `${T.language}: ${T.languageName}` })}</div></section>
  <section><h2>${T.backup}</h2><p class="soft">${T.backupHelp}</p><div class="row left">${btn('export', T.saveBackup, { cls: 'yes' })}<label class="btn plain">${T.loadBackup}<input type="file" accept="application/json,.json" data-import class="unseen"></label></div></section>
  <section><form data-form="kid" class="inline"><label>${T.addChild}<input name="name" maxlength="20" required autocomplete="off"></label><button class="btn yes">${T.add}</button></form>
    <form data-form="pin" class="inline"><label>${T.newPin}<input name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label><button class="btn yes">${T.changePin}</button></form>
    ${state.kids.length > 1 ? btn('del-kid', esc(T.removeKid(k.name)), { cls: 'danger' }) : ''}</section>`;
}

function adultView(k) {
  const tabs = [['today', T.tabToday], ['plan', T.tabPlan], ['settings', T.tabSettings]];
  const next = state.kids.find((o) => L.unseen(o).count) || k;
  return `<div class="adult-room"><header class="adult-top"><h1>${T.grownups}</h1>${btn('handback', esc(T.handBack(next.name)), { id: next.id, cls: 'go' })}</header>
    <nav class="segments" aria-label="${T.menu}">${tabs.map(([id, label]) => `<button type="button" data-a="adult-tab" data-id="${id}"${ui.adultTab === id ? ' aria-current="page"' : ''}>${label}</button>`).join('')}</nav>
    ${ui.adultTab !== 'today' && state.kids.length > 1 ? `<nav class="kids">${state.kids.map((o) => btn('kid', esc(o.name), { id: o.id, pressed: o === k })).join('')}</nav>` : ''}
    <main>${{ today: adultToday, plan: adultPlan, settings: adultSettings }[ui.adultTab](k)}</main></div>`;
}

const option = (value, label, current) => `<option value="${value}"${String(current) === String(value) ? ' selected' : ''}>${label}</option>`;
const pictures = (names, current) => `<fieldset class="pictures"><legend>${T.picture}</legend>${names.map((n) => `<label><input type="radio" name="icon" value="${n}" aria-label="${n}"${current === n ? ' checked' : ''}>${icon(n)}</label>`).join('')}</fieldset>`;
const sheetEnd = (action, id) => `<div class="row">${btn('close', T.cancel, { cls: 'plain' })}<button class="btn yes">${T.save}</button></div>${id ? btn(action, T.delete, { id, cls: 'danger' }) : ''}`;

function taskSheet(id) {
  const t = kid().tasks.find((x) => x.id === id);
  const v = t || { type: 'daily', title: '', icon: 'star', effort: 1, days: [0, 1, 2, 3, 4, 5, 6], maxPerDay: 3 };
  modal(`<form data-form="task" data-edit="${esc(id)}"><h2>${t ? T.editQuest : T.addQuest}</h2>
    <label>${T.name}<input name="title" maxlength="60" required autocomplete="off" value="${esc(v.title)}"></label>
    ${pictures(A.ICON_CHOICES, v.icon)}
    <label>${T.kind}<select name="type">${option('daily', T.optDaily, v.type)}${option('habit', T.optHabit, v.type)}${option('todo', T.optTodo, v.type)}</select></label>
    <fieldset data-for="daily" class="chips"><legend>${T.days}</legend>${[1, 2, 3, 4, 5, 6, 0].map((i) => `<label><input type="checkbox" name="days" value="${i}"${v.days.includes(i) ? ' checked' : ''}><span>${T.dayNames[i]}</span></label>`).join('')}</fieldset>
    <label data-for="habit">${T.perDay}<input name="maxPerDay" type="number" min="1" max="10" value="${v.maxPerDay}"></label>
    <details><summary>${T.moreOptions}</summary>
      <label>${T.effort}<select name="effort">${Object.entries(L.LEVELS_OF_EFFORT).map(([n, e]) => option(n, `${T[`effort${n}`]}: ${T.pointCount(e.coins)}`, v.effort)).join('')}</select></label>
      <label>${T.askLabel}<input name="ask" maxlength="100" autocomplete="off" value="${esc(v.ask || '')}" placeholder="${esc(v.title ? question({ ...v, ask: '' }, state.lang) : T.askHint)}"></label></details>
    ${sheetEnd('del-task', t ? id : '')}</form>`, { cls: 'form-dialog', locked: true });
  showFields(overlay.querySelector('form'));
}
const showFields = (form) => form.querySelectorAll('[data-for]').forEach((f) => { f.hidden = f.dataset.for !== form.elements.type.value; });

function prizeSheet(id) {
  const r = kid().rewards.find((x) => x.id === id);
  modal(`<form data-form="reward" data-edit="${esc(id)}"><h2>${r ? T.editPrize : T.addPrize}</h2>
    <label>${T.name}<input name="title" maxlength="60" required autocomplete="off" value="${esc(r?.title || '')}"></label>
    <label>${T.price}<input name="cost" type="number" min="1" max="100000" value="${r?.cost || 50}" required></label>
    ${pictures(['ticket', 'food', 'screen', 'tree', 'star', 'book', 'music', 'paw', 'box'], r?.icon || 'ticket')}
    ${sheetEnd('del-reward', r ? id : '')}</form>`, { cls: 'form-dialog', locked: true });
}

// ---------- PIN ----------
function askPin() {
  ui.pin = '';
  modal(`<p class="kicker">${T.pinHelp}</p><h2>${T.pinTitle}</h2><div class="dots4" role="status" aria-label="0/4">${'<i></i>'.repeat(4)}</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => btn('key', n, { id: n })).join('')}${btn('close', icon('close'), { cls: 'plain', aria: T.close })}${btn('key', 0, { id: 0 })}${btn('key', icon('undo'), { id: 'erase', cls: 'plain', aria: T.erase })}</div>`, { cls: 'card-dialog keypad' });
}
function pressKey(key) {
  ui.pin = key === 'erase' ? ui.pin.slice(0, -1) : (ui.pin + key).slice(0, 4);
  play('tap', state.sound);
  const dots = overlay.querySelector('.dots4');
  dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < ui.pin.length));
  dots.setAttribute('aria-label', `${ui.pin.length}/4`);
  if (ui.pin.length < 4) return;
  if (ui.pin === state.pin) {
    ui.adult = true;
    ui.adultTab = 'today';
    closeModal();
    render();
    window.scrollTo(0, 0);
    return;
  }
  play('no', state.sound);
  ui.pin = '';
  toast(T.wrongPin);
  dots.animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 90, iterations: 3 });
  setTimeout(() => dots.querySelectorAll('i').forEach((d) => d.classList.remove('on')), 250);
}
window.addEventListener('keydown', (e) => {
  if (!overlay.classList.contains('keypad') || !overlay.open) return;
  if (/^\d$/.test(e.key)) pressKey(e.key);
  if (e.key === 'Backspace') pressKey('erase');
});

// ---------- first run ----------
function setupView() {
  const s = ui.setup;
  const kinds = L.createKid('', ui.day, true, state.lang).tasks;
  const steps = {
    1: `<h2>${T.childName}</h2><label><span class="unseen">${T.name}</span><input name="name" maxlength="20" required autocomplete="off" value="${esc(s.name)}"></label>`,
    2: `<h2>${T.pickMissions}</h2><ul class="picks">${kinds.map((t, i) => `<li><label><input type="checkbox" name="picks" value="${i}"${s.picks.includes(i) ? ' checked' : ''}>${icon(t.icon)}<span>${esc(t.title)}<small>${t.type === 'daily' ? T.optDaily : t.type === 'habit' ? T.optHabit : T.optTodo}</small></span></label></li>`).join('')}</ul><p class="soft">${T.costRule}</p><p class="cost" role="status">${T.costMax(T.money(L.weeklyMax(kinds.filter((_, i) => s.picks.includes(i)))))}</p>`,
    3: `<h2>${T.choosePin}</h2>${['pin', 'again'].map((n) => `<label>${n === 'pin' ? T.pin4 : T.pinAgain}<input name="${n}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label>`).join('')}<p class="soft">${T.pinWarn}</p>`,
  };
  return `<section class="setup"><div class="brand">${img(A.logoUri())}<h1>Nachitica</h1><p>${T.tagline}</p></div>
    <form data-form="setup" class="sheet"><p class="kicker">${T.forAdult} · ${T.step(s.step)}</p>${steps[s.step]}
    <div class="row">${s.step > 1 ? btn('setup-back', T.back, { cls: 'plain' }) : btn('lang', T.languageName, { cls: 'plain', aria: `${T.language}: ${T.languageName}` })}<button class="btn go">${s.step < 3 ? T.next : T.start}</button></div></form></section>`;
}

// ---------- rendering ----------
let lastHtml = '';
let lastView = '';
// Replaces the page only when it changed, keeping focus, half-typed forms and open sections.
function paint(html) {
  if (html === lastHtml) return;
  lastHtml = html;
  const active = document.activeElement?.closest?.('#app [data-a]');
  const field = document.activeElement?.closest?.('#app input');
  const typed = [...root.querySelectorAll('form[data-form]:not([data-form="setup"]) input')].filter((i) => i.value).map((i) => [i.form.dataset.form, i.name, i.value]);
  const open = [...root.querySelectorAll('details')].map((d) => d.open);
  root.innerHTML = html;
  for (const [form, name, value] of typed) { const i = root.querySelector(`form[data-form="${form}"] [name="${name}"]`); if (i) i.value = value; }
  root.querySelectorAll('details').forEach((d, i) => { d.open = open[i] || false; });
  if (field) root.querySelector(`form[data-form="${field.form?.dataset.form}"] [name="${field.name}"]`)?.focus({ preventScroll: true });
  else if (active) [...root.querySelectorAll(`[data-a="${active.dataset.a}"]`)].find((b) => b.dataset.id === active.dataset.id)?.focus({ preventScroll: true });
}

function render() {
  T = strings(state.lang);
  document.documentElement.lang = state.lang;
  const k = kid();
  const playing = Boolean(k) && !ui.adult && ui.tab === 'world';
  document.body.className = [!k ? 'first' : ui.adult ? 'adult' : playing ? 'playing' : 'home', world ? 'has3d' : ''].join(' ').trim();
  if (!k) { paint(setupView()); return; }
  state.activeKid = k.id;
  const view = playing ? `world ${k.id} ${state.lang}` : 'page';
  if (playing && lastView === view && root.querySelector('.dock')) {
    // In the world only the block bar changes: patch it and leave everything else alone.
    const focused = document.activeElement?.closest?.('.dock .btn')?.dataset;
    root.querySelector('.dock').innerHTML = dockHtml(k);
    if (focused) [...root.querySelectorAll('.dock .btn')].find((b) => b.dataset.a === focused.a && b.dataset.id === focused.id)?.focus({ preventScroll: true });
    root.querySelector('[data-a="unbuild"]').disabled = !ui.edits.length;
  } else if (playing) {
    chooseSlots(k);
    paint(worldView(k));
  } else if (ui.adult) paint(adultView(k));
  else {
    const views = { quests: questsView, shop: shopView, hero: heroView };
    const tabs = [['quests', 'scroll', T.quests], ['world', 'cube', T.world], ['shop', 'chest', T.shop], ['hero', 'star', T.hero]];
    paint(`${header(k)}<main>${views[ui.tab](k)}</main><nav class="tabs" aria-label="${T.menu}">${tabs.map(([id, art, label]) =>
      `<button type="button" class="btn" data-a="tab" data-id="${id}"${ui.tab === id ? ' aria-current="page"' : ''}>${icon(art)}<span>${label}</span></button>`).join('')}</nav>`);
  }
  lastView = view;
  const jump = controls.querySelector('.jump');
  jump.setAttribute('aria-label', T.jump);
  measure();
  world?.update(k, { missions: missions(k), play: playing, selected: ui.brush, asleep: ui.adult });
}
function measure() {
  const dock = root.querySelector('.dock');
  if (dock) document.documentElement.style.setProperty('--dock', `${dock.offsetHeight}px`);
}

// ---------- actions ----------
function unbuild() {
  const edit = ui.edits.pop();
  if (!edit) return;
  L.setVoxel(kid(), ...edit.at, edit.before);
  play('take', state.sound);
  commit();
}
const pair = (id) => { const [k, e] = id.split('|'); return [state.kids.find((o) => o.id === k), e]; };
const ADULT_ONLY = new Set(['approve', 'reject', 'approve-all', 'give', 'refund', 'edit', 'edit-prize', 'del-task', 'del-reward', 'toggle', 'rest', 'export', 'del-kid', 'pay-soles', 'adult-tab', 'handback']);
function leaveAdult() {
  ui.adult = false;
  ui.tab = 'quests';
  toastBox.replaceChildren(); // leaving makes the approvals final
}
function approveAll(entries) {
  const done = entries.filter(([o, id]) => L.approve(o, id).ok);
  if (!done.length) return;
  play('coin', state.sound);
  commit();
  toast(`<b>${T.approved(done.length)}</b> ${T.praise}`, () => { for (const [o, id] of [...done].reverse()) if (!L.reconsider(o, id).ok) toast(T.alreadySpent); });
}

const actions = {
  tab(id) { ui.tab = id; render(); window.scrollTo(0, 0); },
  kid(id) { state.activeKid = id; commit(); if (!ui.adult) reveal(); },
  close() { closeModal(); },
  do(id, el) {
    const r = L.complete(kid(), id, ui.day, state.approval);
    if (!r.ok) return;
    const from = el?.getBoundingClientRect();
    commit();
    fx.pop(root.querySelector(`[data-task="${CSS.escape(id)}"]`));
    if (r.pending) { play('sent', state.sound); toast(`<b>${T.sent}</b>`); return; }
    play(r.reward.levelUp ? 'level' : 'coin', state.sound);
    toast(`<b>${T.earned}</b> ${blockList(r.reward.blocks)} ${T.money(r.reward.soles)}${r.reward.levelUp ? ` · ${T.levelUp(r.reward.levelUp)}` : ''}`);
    if (from) fx.fly([A.iconUri('sol')], { getBoundingClientRect: () => from }, root.querySelector('.purse'), () => fx.pop(root.querySelector('.purse')));
  },
  undo(id) {
    const r = L.undo(kid(), id);
    if (!r.ok) { play('no', state.sound); if (r.reason === 'spent') toast(T.alreadySpent); return; }
    commit();
  },
  say(id, el) { const t = kid().tasks.find((x) => x.id === id); if (t) { speak(question(t, state.lang), T.speech); fx.pop(el.querySelector('.tile')); } },
  hear(text) { speak(text, T.speech); },
  brush(id) {
    ui.brush = id || null;
    if (id && !ui.slots.includes(id)) ui.slots[0] = id;
    if (overlay.open) closeModal();
    play('tap', state.sound);
    render();
  },
  more() { const k = kid(); modal(`<h2>${T.allBlocks}</h2><div class="drawer">${L.BLOCKS.map((b) => blockButton(k, b)).join('')}</div>${btn('close', T.close, { cls: 'plain' })}`, { cls: 'card-dialog' }); },
  unbuild,
  home() { world?.home(); },
  answer(id) { closeModal(); actions.do(id); },
  redeem(id) { if (L.redeem(kid(), id, ui.day).ok) { play('reward', state.sound); toast(`<b>${T.yours}</b>`); commit(); } },
  craft(id) { if (L.craft(kid(), id).ok) { play('reward', state.sound); toast(T.crafted(T.gear[id][0])); commit(); } },
  adopt(id) { if (L.adopt(kid(), id).ok) { play('reward', state.sound); toast(T.adopted(T.pet[id])); commit(); } },
  skin(id) { kid().skin = Number(id); play('tap', state.sound); commit(); },
  adult() { askPin(); },
  key(id) { pressKey(id); },
  'adult-tab'(id) { ui.adultTab = id; render(); window.scrollTo(0, 0); },
  handback(id) { state.activeKid = id; leaveAdult(); commit(); window.scrollTo(0, 0); reveal(); },
  approve(id) { approveAll([pair(id)]); },
  'approve-all'() { approveAll(state.kids.flatMap((o) => waitingFor(o).map((e) => [o, e.id]))); },
  reject(id) { const [o, e] = pair(id); if (L.reject(o, e).ok) { commit(); toast(T.rejected, () => L.reconsider(o, e)); } },
  give(id) { const [k, t] = pair(id); if (L.settleTicket(k, t, true).ok) commit(); },
  refund(id) { const [k, t] = pair(id); if (L.settleTicket(k, t, false).ok) commit(); },
  'pay-soles'(id) {
    const o = state.kids.find((x) => x.id === id);
    const r = L.paySoles(o, ui.day);
    if (!r.ok) return;
    play('coin', state.sound);
    commit();
    toast(`<b>${T.paid(T.money(r.payment.amount))}</b>`, () => L.undoPayment(o, r.payment.id));
  },
  lang() { state.lang = state.lang === 'es' ? 'en' : 'es'; if (state.kids.length) commit(); else render(); },
  'setup-back'() { ui.setup.step--; render(); },
  edit(id) { taskSheet(id); },
  'edit-prize'(id) { prizeSheet(id); },
  'del-task'(id) { const k = kid(); if (!confirm(T.confirmQuest)) return; k.tasks = k.tasks.filter((t) => t.id !== id); closeModal(); commit(); },
  'del-reward'(id) { const k = kid(); if (!confirm(T.confirmPrize)) return; k.rewards = k.rewards.filter((r) => r.id !== id); closeModal(); commit(); },
  'del-kid'() { if (!confirm(T.confirmKid(kid().name))) return; state.kids = state.kids.filter((k) => k !== kid()); state.activeKid = state.kids[0].id; commit(); },
  toggle(key) { if (key === 'approval' || key === 'sound') { state[key] = !state[key]; commit(); } },
  rest() { newDay(false); kid().restMode = !kid().restMode; commit(); },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    a.download = `nachitica-${ui.day}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
};

const forms = {
  setup(data) {
    const s = ui.setup;
    if (s.step === 1) { s.name = data.get('name').trim(); if (s.name) s.step = 2; return true; }
    if (s.step === 2) { s.picks = data.getAll('picks').map(Number); s.step = 3; return true; }
    if (data.get('pin') !== data.get('again')) { toast(T.pinDiffer); return false; }
    const k = L.createKid(s.name, today(), true, state.lang);
    k.tasks = k.tasks.filter((_, i) => s.picks.includes(i));
    Object.assign(state, { pin: data.get('pin'), activeKid: k.id });
    state.kids.push(k);
    navigator.storage?.persist?.();
    modal(`${img(A.heroUri(0, false), 'hero-icon')}<h2>${esc(T.passOver(k.name))}</h2>${btn('close', esc(T.iAm(k.name)), { cls: 'go big' })}`, { cls: 'card-dialog' });
    return true;
  },
  task(data, form) {
    const k = kid();
    const i = k.tasks.findIndex((t) => t.id === form.dataset.edit);
    const task = L.createTask({ ...k.tasks[i], ...Object.fromEntries(data), days: data.getAll('days').map(Number), bad: false }, ui.day);
    if (i >= 0) k.tasks[i] = task; else k.tasks.push(task);
    closeModal();
    toast(T.saved);
    return true;
  },
  reward(data, form) {
    const k = kid();
    const i = k.rewards.findIndex((r) => r.id === form.dataset.edit);
    const prize = { id: i >= 0 ? k.rewards[i].id : L.newId(), title: data.get('title').trim().slice(0, 60) || T.rewards, icon: data.get('icon'), cost: Math.max(1, Math.trunc(Number(data.get('cost'))) || 50) };
    if (i >= 0) k.rewards[i] = prize; else k.rewards.push(prize);
    closeModal();
    toast(T.saved);
    return true;
  },
  kid(data, form) { const k = L.createKid(data.get('name'), today(), true, state.lang); state.kids.push(k); state.activeKid = k.id; form.reset(); toast(T.saved); return true; },
  pin(data, form) { state.pin = data.get('pin'); form.reset(); toast(T.pinChanged); return true; },
};

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const name = el.dataset.a;
  if (ADULT_ONLY.has(name) && !ui.adult) return;
  // A tap that lands after midnight must count for the new day.
  if (ui.day !== today()) { newDay(); commit(); return; }
  actions[name]?.(el.dataset.id, el);
  // After a mouse or finger tap in the world, Space must jump, not press the button again.
  if (event.detail && document.body.classList.contains('playing') && !overlay.open) document.activeElement?.blur?.();
});

document.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const name = form.dataset.form;
  if (name === 'setup' ? state.kids.length : !ui.adult) return;
  if (!forms[name]?.(new FormData(form), form)) return;
  if (state.kids.length) commit(); else render();
});

document.addEventListener('change', async (event) => {
  const el = event.target;
  if (el.name === 'type') showFields(el.form);
  if (el.name === 'picks') {
    ui.setup.picks = new FormData(el.form).getAll('picks').map(Number);
    const chosen = L.createKid('', ui.day, true, state.lang).tasks.filter((_, i) => ui.setup.picks.includes(i));
    root.querySelector('.cost').textContent = T.costMax(T.money(L.weeklyMax(chosen)));
  }
  if (el.matches('[data-import]') && el.files[0] && ui.adult) {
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
  if (document.body.classList.contains('playing') && ui.slots.length !== slotCount()) { const { brush, edits } = ui; chooseSlots(kid()); Object.assign(ui, { edits, brush: brush === null || ui.slots.includes(brush) ? brush : ui.slots[0] }); render(); }
  measure();
});
window.addEventListener('storage', (event) => { if (event.key === KEY) { state = load().state; render(); } });
const tick = () => { if (ui.day !== today()) { newDay(); commit(); } };
setInterval(tick, 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ui.adult) { closeModal(); leaveAdult(); render(); } else if (!document.hidden) { tick(); reveal(); }
});

controls.querySelector('.jump').innerHTML = icon('jump');
newDay();
if (state.kids.length) save(state);
render();
reveal();

// The 3D world loads after the menus, so they work even where WebGL does not.
import('./world3d.js').then(({ createWorld }) => {
  world = createWorld(document.getElementById('world'), controls, {
    onBlock(x, y, z, block) {
      const before = kid().build[`${x},${y},${z}`] ?? null;
      if (L.setVoxel(kid(), x, y, z, block).ok) {
        ui.edits = [...ui.edits.slice(-19), { at: [x, y, z], before }];
        play(block ? 'place' : 'take', state.sound);
        hint('tap');
        commit();
      } else if (block) { play('no', state.sound); toast(T.noBlocks); }
    },
    onFixed() { toast(T.onlyYours); },
    onMission: askMission,
    onHint: hint,
  });
  window.nachiticaWorld = world;
  lastView = '';
  render();
}).catch((error) => console.warn('3D world unavailable:', error.message));
if (loaded.warning) toast(T[loaded.warning]);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
