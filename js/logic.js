// Pure game rules. No DOM, no storage, no clock: every function takes the day it needs.
import { LANGS, strings } from './i18n.js';
import { GROUND, cellKey, inBounds } from './terrain.js';

const MAX_HP = 10; // hearts were retired; the field stays so older saves and backups keep loading
const MAX_BUILD = 3000;
export const BLOCKS = ['dirt', 'grass', 'wood', 'leaf', 'stone', 'brick', 'glass', 'iron', 'gold', 'diamond'];
export const LEVELS_OF_EFFORT = {
  1: { xp: 10, coins: 5, drops: ['dirt', 'grass', 'wood', 'leaf'] },
  2: { xp: 20, coins: 10, drops: ['wood', 'stone', 'brick', 'glass'] },
  3: { xp: 35, coins: 18, drops: ['brick', 'iron', 'gold', 'diamond'] },
};
export const GEAR = {
  pickaxe: { icon: 'pickaxe', cost: { wood: 5, iron: 3 } },
  helmet: { icon: 'helmet', cost: { iron: 5, gold: 2 } },
  crown: { icon: 'crown', cost: { gold: 4, diamond: 3 } },
};
export const PETS = {
  chick: { cost: 60 },
  cat: { cost: 150 },
  frog: { cost: 250 },
  fox: { cost: 400 },
  dragon: { cost: 900 },
};
const LOG_KEEP_DAYS = 400;

// ---- days (YYYY-MM-DD strings, arithmetic in UTC so DST cannot shift them) ----
export function dayKey(date) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();

let seq = 0;
export const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---- creation ----
export function createTask(fields, today) {
  const type = ['habit', 'daily', 'todo'].includes(fields.type) ? fields.type : 'daily';
  const days = Array.isArray(fields.days) ? [...new Set(fields.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))] : [];
  return {
    id: fields.id || newId(),
    type,
    title: String(fields.title || '').trim().slice(0, 60) || '?',
    icon: String(fields.icon || 'star'),
    effort: [1, 2, 3].includes(Number(fields.effort)) ? Number(fields.effort) : 1,
    days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
    bad: type === 'habit' && Boolean(fields.bad),
    ask: String(fields.ask || '').trim().slice(0, 100),
    maxPerDay: Math.min(10, Math.max(1, Math.trunc(Number(fields.maxPerDay)) || 3)),
    createdDay: fields.createdDay || today,
    doneDay: fields.doneDay || null,
  };
}

export function createKid(name, today, starter = true, lang = 'es') {
  const words = strings(lang).starter;
  const t = (f, i) => createTask({ ...f, title: words.tasks[i] }, today);
  const r = (i, icon, cost) => ({ id: newId(), title: words.rewards[i], icon, cost });
  return {
    id: newId(),
    name: String(name || '').trim().slice(0, 20) || 'Explorer',
    skin: 0,
    xp: 0,
    coins: 0,
    soles: 0,
    hp: MAX_HP,
    healedLevel: 1,
    blocks: Object.fromEntries(BLOCKS.map((b) => [b, b === 'grass' || b === 'dirt' ? 4 : 0])),
    build: {},
    gear: [],
    pets: [],
    pet: null,
    lastDay: today,
    createdDay: today,
    restMode: false,
    restDays: [],
    log: [],
    tickets: [],
    payments: [],
    tasks: starter ? [
      t({ type: 'daily', icon: 'bed', effort: 1 }, 0),
      t({ type: 'daily', icon: 'broom', effort: 2 }, 1),
      t({ type: 'daily', icon: 'tooth', effort: 1 }, 2),
      t({ type: 'habit', icon: 'book', effort: 3, maxPerDay: 1 }, 3),
      t({ type: 'habit', icon: 'heart', effort: 2, maxPerDay: 3 }, 4),
      t({ type: 'todo', icon: 'box', effort: 3 }, 5),
    ] : [],
    rewards: starter ? [r(0, 'ticket', 150), r(1, 'screen', 50), r(2, 'food', 60), r(3, 'tree', 80)] : [],
  };
}

// ---- derived ----
export function levelInfo(xp) {
  let level = 1;
  let rest = xp;
  let need = 60;
  while (rest >= need) {
    rest -= need;
    level++;
    need = 40 + 20 * level;
  }
  return { level, into: rest, need };
}

const live = (e) => e.status !== 'rejected';
export const entriesFor = (kid, taskId, day) => kid.log.filter((e) => e.taskId === taskId && e.day === day && live(e));
export const isScheduled = (task, day) => task.type === 'daily' && task.days.includes(weekday(day)) && task.createdDay <= day;

// Days in a row, counting a mission the moment the child reports it: a late approval is not a broken streak.
export function streak(kid, task, today) {
  const done = new Set(kid.log.filter((e) => e.taskId === task.id && live(e)).map((e) => e.day));
  const rest = new Set(kid.restDays);
  let count = 0;
  for (let day = today; day >= task.createdDay; day = addDays(day, -1)) {
    if (!task.days.includes(weekday(day))) continue;
    if (done.has(day)) count++;
    else if (day !== today && !rest.has(day)) break;
  }
  return count;
}

// Monday to Sunday of the current week: did the child do anything that day?
export function week(kid, today) {
  const active = new Set(kid.log.filter(live).map((e) => e.day));
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => { const day = addDays(monday, i); return { day, done: active.has(day), today: day === today }; });
}

// todo → pending → done; "again" when the grown-up said "not yet" and the child has not retried.
export function status(kid, task, today) {
  const relevant = kid.log.filter((e) => e.taskId === task.id && (e.day === today || (task.type === 'todo' && (e.status === 'pending' || e.day === task.doneDay))));
  const last = relevant.at(-1);
  if (canComplete(kid, task, today)) return last?.status === 'rejected' ? 'again' : 'todo';
  return relevant.some((e) => e.status === 'pending') ? 'pending' : 'done';
}

// The most real money a set of missions can cost in one week.
export const weeklyMax = (tasks) => tasks.reduce((sum, t) => sum + (t.bad ? 0 : t.type === 'daily' ? t.days.length : t.type === 'habit' ? 7 * t.maxPerDay : t.doneDay ? 0 : 1), 0);

// ---- rollover ----
// A missed day costs nothing. Rest days are remembered so they do not break a streak.
export function rollover(kid, today) {
  const report = { missed: 0 };
  if (today <= kid.lastDay) return report;
  const cutoff = addDays(today, -LOG_KEEP_DAYS);
  for (let day = kid.lastDay > cutoff ? kid.lastDay : cutoff; day < today; day = addDays(day, 1)) {
    if (kid.restMode) { if (!kid.restDays.includes(day)) kid.restDays.push(day); } else {
      report.missed += kid.tasks.filter((t) => isScheduled(t, day) && entriesFor(kid, t.id, day).length === 0).length;
    }
  }
  kid.lastDay = today;
  kid.log = kid.log.filter((e) => e.day >= cutoff || e.status === 'pending');
  kid.restDays = kid.restDays.filter((d) => d >= cutoff);
  return report;
}

// ---- quests ----
function payOut(kid, entry) {
  const effort = LEVELS_OF_EFFORT[entry.effort];
  const seed = hash(`${kid.id}|${entry.taskId}|${entry.day}|${entry.n}`);
  const block = effort.drops[seed % effort.drops.length];
  const count = kid.gear.includes('pickaxe') ? 2 : 1;
  kid.xp += effort.xp;
  kid.coins += effort.coins;
  kid.soles += 1;
  kid.blocks[block] += count;
  entry.grant = { xp: effort.xp, coins: effort.coins, soles: 1, blocks: { [block]: count } };
  entry.status = 'approved';
  const { level } = levelInfo(kid.xp);
  let levelUp = 0;
  if (level > kid.healedLevel) { kid.healedLevel = level; levelUp = level; }
  return { ...entry.grant, levelUp };
}

export function canComplete(kid, task, today) {
  if (task.bad) return false; // "things to avoid" were retired: they punished honesty
  const n = entriesFor(kid, task.id, today).length;
  if (task.type === 'habit') return n < task.maxPerDay;
  if (task.type === 'daily') return isScheduled(task, today) && n === 0;
  return !task.doneDay;
}

export function complete(kid, taskId, today, needsApproval) {
  const task = kid.tasks.find((t) => t.id === taskId);
  if (!task || !canComplete(kid, task, today)) return { ok: false };
  const entry = {
    id: newId(), taskId, title: task.title, icon: task.icon, type: task.type, effort: task.effort,
    day: today, n: entriesFor(kid, taskId, today).length, status: 'pending', grant: null, celebrated: true,
  };
  kid.log.push(entry);
  if (task.type === 'todo') task.doneDay = today;
  if (needsApproval) return { ok: true, entry, pending: true };
  return { ok: true, entry, reward: payOut(kid, entry) };
}

// The child sees the reward later, on their own screen: until then the entry is not celebrated.
export function approve(kid, entryId) {
  const entry = kid.log.find((e) => e.id === entryId && e.status === 'pending');
  if (!entry) return { ok: false };
  const reward = payOut(kid, entry);
  entry.celebrated = false;
  return { ok: true, entry, reward };
}

// Everything approved since the child last looked, as one reward.
export function unseen(kid) {
  const total = { count: 0, xp: 0, coins: 0, soles: 0, blocks: {}, titles: [], level: 0 };
  for (const e of kid.log) {
    if (e.celebrated || e.status !== 'approved' || !e.grant) continue;
    total.count++;
    total.xp += e.grant.xp;
    total.coins += e.grant.coins;
    total.soles += e.grant.soles;
    total.titles.push(e.title);
    for (const [b, c] of Object.entries(e.grant.blocks)) total.blocks[b] = (total.blocks[b] || 0) + c;
  }
  const now = levelInfo(kid.xp).level;
  if (now > levelInfo(Math.max(0, kid.xp - total.xp)).level) total.level = now;
  return total;
}
export function markSeen(kid) { for (const e of kid.log) e.celebrated = true; }

function reopen(kid, entry) {
  const task = kid.tasks.find((t) => t.id === entry.taskId);
  if (task && task.type === 'todo') task.doneDay = null;
}

export function reject(kid, entryId) {
  const entry = kid.log.find((e) => e.id === entryId && e.status === 'pending');
  if (!entry) return { ok: false };
  entry.status = 'rejected';
  reopen(kid, entry);
  return { ok: true };
}

// Reverses exactly what an entry paid, or refuses if any of it is gone.
function takeBack(kid, entry) {
  const g = entry.grant;
  if (!g) return true;
  if (kid.coins < g.coins || kid.soles < g.soles || Object.entries(g.blocks).some(([b, c]) => kid.blocks[b] < c)) return false;
  kid.xp = Math.max(0, kid.xp - g.xp);
  kid.coins -= g.coins;
  kid.soles -= g.soles;
  for (const [b, c] of Object.entries(g.blocks)) kid.blocks[b] -= c;
  entry.grant = null;
  return true;
}

export function undo(kid, entryId) {
  const i = kid.log.findIndex((e) => e.id === entryId && live(e));
  if (i < 0) return { ok: false };
  const entry = kid.log[i];
  if (!takeBack(kid, entry)) return { ok: false, reason: 'spent' };
  kid.log.splice(i, 1);
  reopen(kid, entry);
  return { ok: true };
}

// The grown-up changed their mind about "approve" or "not yet": the entry waits again.
export function reconsider(kid, entryId) {
  const entry = kid.log.find((e) => e.id === entryId && e.status !== 'pending');
  if (!entry) return { ok: false };
  if (entry.status === 'rejected') {
    const task = kid.tasks.find((t) => t.id === entry.taskId);
    if (task && !(task.type === 'todo' ? !task.doneDay : canComplete(kid, task, entry.day))) return { ok: false };
    if (task?.type === 'todo') task.doneDay = entry.day;
  } else if (!takeBack(kid, entry)) return { ok: false, reason: 'spent' };
  entry.status = 'pending';
  entry.celebrated = true;
  return { ok: true };
}

// ---- spending ----
export function redeem(kid, rewardId, today) {
  const reward = kid.rewards.find((r) => r.id === rewardId);
  if (!reward || kid.coins < reward.cost) return { ok: false };
  kid.coins -= reward.cost;
  kid.tickets.push({ id: newId(), title: reward.title, icon: reward.icon, cost: reward.cost, day: today });
  return { ok: true };
}

export function settleTicket(kid, ticketId, given) {
  const i = kid.tickets.findIndex((t) => t.id === ticketId);
  if (i < 0) return { ok: false };
  const [ticket] = kid.tickets.splice(i, 1);
  if (!given) kid.coins += ticket.cost;
  return { ok: true };
}

export function craft(kid, gearId) {
  const gear = GEAR[gearId];
  if (!gear || kid.gear.includes(gearId)) return { ok: false };
  const cost = Object.entries(gear.cost);
  if (cost.some(([b, c]) => kid.blocks[b] < c)) return { ok: false };
  for (const [b, c] of cost) kid.blocks[b] -= c;
  kid.gear.push(gearId);
  return { ok: true };
}

export function adopt(kid, petId) {
  if (!PETS[petId]) return { ok: false };
  if (!kid.pets.includes(petId)) {
    if (kid.coins < PETS[petId].cost) return { ok: false };
    kid.coins -= PETS[petId].cost;
    kid.pets.push(petId);
  }
  kid.pet = petId;
  return { ok: true };
}

// Soles are real money (Peruvian currency). The grown-up has paid: the amount owed restarts at 0
// and the payment is kept, so both sides can see it.
export function paySoles(kid, day) {
  if (!kid.soles) return { ok: false };
  const payment = { id: newId(), day, amount: kid.soles };
  kid.payments.push(payment);
  kid.soles = 0;
  return { ok: true, payment };
}
export function undoPayment(kid, paymentId) {
  const i = kid.payments.findIndex((p) => p.id === paymentId);
  if (i < 0) return { ok: false };
  kid.soles += kid.payments.splice(i, 1)[0].amount;
  return { ok: true };
}

// The child's own blocks in the 3D world, keyed "x,y,z". block === null picks one up.
export function setVoxel(kid, x, y, z, block) {
  if (![x, y, z].every(Number.isInteger) || !inBounds(x, y, z)) return { ok: false };
  const key = cellKey(x, y, z);
  const old = kid.build[key] ?? null;
  if (old === block) return { ok: false };
  if (block !== null) {
    if (!BLOCKS.includes(block) || kid.blocks[block] < 1 || Object.keys(kid.build).length >= MAX_BUILD) return { ok: false };
    kid.blocks[block]--;
    kid.build[key] = block;
  } else {
    delete kid.build[key];
  }
  if (old) kid.blocks[old]++;
  return { ok: true };
}

// Keeps valid blocks only. Saves from the flat 12×8 world become a wall behind the meadow.
function cleanBuild(k) {
  const build = {};
  if (Array.isArray(k.world)) {
    k.world.slice(0, 96).forEach((b, i) => { if (BLOCKS.includes(b)) build[cellKey(18 + (i % 12), GROUND + 7 - Math.floor(i / 12), 18)] = b; });
  }
  for (const [key, b] of Object.entries(k.build ?? {}).slice(0, MAX_BUILD)) {
    const p = key.split(',').map(Number);
    if (p.length === 3 && p.every(Number.isInteger) && inBounds(...p) && cellKey(...p) === key && BLOCKS.includes(b)) build[key] = b;
  }
  return build;
}

// ---- persistence shape ----
export const createState = () => ({ version: 1, lang: 'es', pin: null, approval: true, sound: true, activeKid: null, kids: [] });

const int = (v, min, max, fallback) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.trunc(v))) : fallback);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const text = (v, max = 60) => String(v ?? '').slice(0, max);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

function cleanEntry(e) {
  if (!isDay(e.day) || !LEVELS_OF_EFFORT[e.effort]) return null;
  const status = ['pending', 'approved', 'rejected'].includes(e.status) ? e.status : 'rejected';
  const g = e.grant;
  return {
    id: text(e.id), taskId: text(e.taskId), title: text(e.title), icon: text(e.icon, 20), type: text(e.type, 8),
    effort: e.effort, day: e.day, n: int(e.n, 0, 99, 0), status, celebrated: e.celebrated !== false,
    grant: status === 'approved' && g ? {
      xp: int(g.xp, 0, 1000, 0),
      coins: int(g.coins, -1e6, 1000, 0),
      soles: int(g.soles ?? g.suns, 0, 1, 0),
      blocks: Object.fromEntries(BLOCKS.filter((b) => g.blocks?.[b]).map((b) => [b, int(g.blocks[b], 0, 10, 0)])),
    } : null,
  };
}

function cleanKid(k, today) {
  const base = createKid(k.name, today, false);
  const xp = int(k.xp, 0, 1e9, 0);
  return {
    ...base,
    id: text(k.id) || base.id,
    skin: int(k.skin, 0, 5, 0),
    xp,
    coins: int(k.coins, 0, 1e9, 0),
    soles: int(k.soles ?? k.suns, 0, 1e9, 0),
    hp: int(k.hp, 1, MAX_HP, MAX_HP),
    healedLevel: int(k.healedLevel, 1, 1e6, levelInfo(xp).level),
    blocks: Object.fromEntries(BLOCKS.map((b) => [b, int(k.blocks?.[b], 0, 1e6, 0)])),
    build: cleanBuild(k),
    gear: Object.keys(GEAR).filter((g) => k.gear?.includes?.(g)),
    pets: Object.keys(PETS).filter((p) => k.pets?.includes?.(p)),
    pet: PETS[k.pet] && k.pets?.includes?.(k.pet) ? k.pet : null,
    lastDay: isDay(k.lastDay) ? k.lastDay : today,
    createdDay: isDay(k.createdDay) ? k.createdDay : today,
    restMode: Boolean(k.restMode),
    restDays: Array.isArray(k.restDays) ? k.restDays.filter(isDay) : [],
    log: list(k.log).map(cleanEntry).filter(Boolean),
    tickets: list(k.tickets).map((t) => ({ id: text(t.id), title: text(t.title), icon: text(t.icon, 20), cost: int(t.cost, 0, 1e6, 0), day: isDay(t.day) ? t.day : today })),
    payments: list(k.payments).filter((p) => isDay(p.day)).map((p) => ({ id: text(p.id) || newId(), day: p.day, amount: int(p.amount, 0, 1e9, 0) })),
    tasks: list(k.tasks).map((t) => createTask({
      ...t,
      createdDay: isDay(t.createdDay) ? t.createdDay : today,
      doneDay: isDay(t.doneDay) ? t.doneDay : null,
    }, today)),
    rewards: list(k.rewards).map((r) => ({ id: text(r.id) || newId(), title: text(r.title), icon: text(r.icon, 20), cost: int(r.cost, 1, 1e6, 50) })),
  };
}

export function restoreState(raw, today) {
  if (!raw || raw.version !== 1 || !Array.isArray(raw.kids)) throw new Error('Not a Nachitica backup');
  const kids = list(raw.kids).map((k) => cleanKid(k, today));
  return {
    version: 1,
    lang: Object.hasOwn(LANGS, raw.lang) ? raw.lang : 'es',
    pin: typeof raw.pin === 'string' && /^\d{4}$/.test(raw.pin) ? raw.pin : null,
    approval: raw.approval !== false,
    sound: raw.sound !== false,
    activeKid: kids.some((k) => k.id === raw.activeKid) ? raw.activeKid : kids[0]?.id ?? null,
    kids,
  };
}
