import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';

const D = '2026-03-02'; // a Monday
const plus = (n) => L.addDays(D, n);
const kid = () => L.createKid('Ana', D);
const byType = (k, type) => k.tasks.find((t) => t.type === type && (type !== 'habit' || t.maxPerDay === 3));
const bag = (k) => ({ xp: k.xp, coins: k.coins, soles: k.soles, blocks: { ...k.blocks } });

test('1: pays once, undo reverses exactly', () => {
  const k = kid();
  const before = bag(k);
  const task = byType(k, 'daily');
  const r = L.complete(k, task.id, D, false);
  assert.equal(r.reward.coins, 5);
  assert.equal(k.soles, 1);
  assert.equal(L.complete(k, task.id, D, false).ok, false);
  assert.equal(L.undo(k, r.entry.id).ok, true);
  assert.deepEqual(bag(k), before);
});

test('2: redo drops the same block; spent loot blocks undo', () => {
  const k = kid();
  const task = byType(k, 'todo');
  const first = L.complete(k, task.id, D, false);
  const drop = first.reward.blocks;
  L.undo(k, first.entry.id);
  const second = L.complete(k, task.id, D, false);
  assert.deepEqual(second.reward.blocks, drop);
  k.coins = 0;
  assert.deepEqual(L.undo(k, second.entry.id), { ok: false, reason: 'spent' });
  k.coins = 100;
  const [block] = Object.keys(drop);
  k.blocks[block] = 1;
  L.setVoxel(k, 1, 8, 1, block);
  assert.equal(L.undo(k, second.entry.id).reason, 'spent');
});

test('3: pending pays nothing, reject reopens, approve pays once, pending is not missed', () => {
  const k = kid();
  const before = bag(k);
  const todo = byType(k, 'todo');
  const a = L.complete(k, todo.id, D, true);
  assert.deepEqual(bag(k), before);
  assert.equal(L.reject(k, a.entry.id).ok, true);
  assert.equal(todo.doneDay, null);
  assert.deepEqual(bag(k), before);
  const b = L.complete(k, todo.id, D, true);
  assert.equal(L.approve(k, b.entry.id).ok, true);
  assert.equal(L.approve(k, b.entry.id).ok, false);
  for (const t of k.tasks.filter((x) => x.type === 'daily')) L.complete(k, t.id, D, true);
  assert.equal(L.rollover(k, plus(1)).missed, 0);
});

test('4: rollover is idempotent and ignores a clock moved back', () => {
  const k = kid();
  assert.equal(L.rollover(k, plus(1)).missed, 3);
  assert.equal(L.rollover(k, plus(1)).missed, 0);
  assert.equal(L.rollover(k, D).missed, 0);
  assert.equal(k.lastDay, plus(1));
});

test('5: missed days never take anything away', () => {
  const k = kid();
  k.coins = 50;
  k.soles = 4;
  const before = bag(k);
  L.rollover(k, plus(60));
  assert.deepEqual(bag(k), before);
});

test('6: rest days cost nothing and keep the streak', () => {
  const k = kid();
  const task = byType(k, 'daily');
  L.complete(k, task.id, D, false);
  L.rollover(k, plus(1));
  L.complete(k, task.id, plus(1), false);
  L.rollover(k, plus(2));
  k.restMode = true;
  L.rollover(k, plus(9));
  k.restMode = false;
  assert.equal(L.streak(k, task, plus(9)), 2);
  L.complete(k, task.id, plus(9), false);
  assert.equal(L.streak(k, task, plus(9)), 3);
  assert.equal(L.streak(k, task, plus(11)), 0);
});

test('7: nothing can be bought without enough, and old "avoid" tasks do nothing', () => {
  const k = kid();
  const bad = L.createTask({ type: 'habit', title: 'Yelled', bad: true }, D);
  k.tasks.push(bad);
  assert.equal(L.complete(k, bad.id, D, true).ok, false);
  assert.equal(L.redeem(k, k.rewards[0].id, D).ok, false);
  assert.equal(L.adopt(k, 'chick').ok, false);
  assert.equal(L.craft(k, 'pickaxe').ok, false);
  assert.equal(L.setVoxel(k, 0, 8, 0, 'diamond').ok, false);
});

test('8: a level-up is announced only once', () => {
  const k = kid();
  k.xp = 50;
  const todo = byType(k, 'todo');
  const a = L.complete(k, todo.id, D, false);
  assert.equal(a.reward.levelUp, 2);
  L.undo(k, a.entry.id);
  assert.equal(L.complete(k, todo.id, D, false).reward.levelUp, 0);
});

test('11: the child sees each approved reward once, merged; old saves replay nothing', () => {
  const k = kid();
  const [a, b] = k.tasks.filter((t) => t.type === 'daily').map((t) => L.complete(k, t.id, D, true).entry.id);
  assert.equal(L.unseen(k).count, 0);
  L.approve(k, a);
  L.approve(k, b);
  const u = L.unseen(k);
  assert.deepEqual([u.count, u.soles, u.coins], [2, 2, 15]);
  assert.equal(L.unseen(L.restoreState({ version: 1, kids: [JSON.parse(JSON.stringify(k))] }, D).kids[0]).count, 2);
  L.markSeen(k);
  assert.equal(L.unseen(k).count, 0);
  for (const e of k.log) delete e.celebrated;
  assert.equal(L.unseen(L.restoreState({ version: 1, kids: [k] }, D).kids[0]).count, 0);
});

test('12: the grown-up can take back an approval or a "not yet"', () => {
  const k = kid();
  const todo = byType(k, 'todo');
  const before = bag(k);
  const id = L.complete(k, todo.id, D, true).entry.id;
  L.approve(k, id);
  assert.equal(L.reconsider(k, id).ok, true);
  assert.deepEqual(bag(k), before);
  assert.equal(L.status(k, todo, D), 'pending');
  L.reject(k, id);
  assert.equal(L.status(k, todo, D), 'again');
  assert.equal(L.reconsider(k, id).ok, true);
  assert.equal(L.status(k, todo, D), 'pending');
  L.approve(k, id);
  assert.equal(k.soles, 1);
  assert.equal(L.status(k, todo, D), 'done');
});

test('13: payments are recorded and can be undone', () => {
  const k = kid();
  k.soles = 9;
  const { payment } = L.paySoles(k, D);
  assert.deepEqual([k.soles, k.payments.length, payment.amount], [0, 1, 9]);
  L.undoPayment(k, payment.id);
  assert.deepEqual([k.soles, k.payments.length], [9, 0]);
});

test('14: weekly cost, week dots, and a streak that counts missions still waiting', () => {
  const k = kid();
  assert.equal(L.weeklyMax(k.tasks.filter((t) => t.type === 'daily')), 21);
  const t = byType(k, 'daily');
  L.complete(k, t.id, D, true);
  assert.equal(L.streak(k, t, D), 1);
  assert.deepEqual(L.week(k, plus(1)).map((d) => d.done), [true, false, false, false, false, false, false]);
});

test('9: habit taps are limited per day', () => {
  const k = kid();
  const h = byType(k, 'habit');
  for (let i = 0; i < 3; i++) assert.equal(L.complete(k, h.id, D, false).ok, true);
  assert.equal(L.complete(k, h.id, D, false).ok, false);
  assert.equal(L.complete(k, h.id, plus(1), false).ok, true);
});

test('10: restore round-trips good data and sanitises bad data', () => {
  const s = L.createState();
  const k = kid();
  L.complete(k, byType(k, 'daily').id, D, false);
  s.kids.push(k);
  s.activeKid = k.id;
  s.pin = '1234';
  assert.deepEqual(L.restoreState(JSON.parse(JSON.stringify(s)), D), s);
  assert.throws(() => L.restoreState({ hello: 1 }, D));
  assert.equal(L.restoreState({ version: 1, pin: 1234, kids: [] }, D).pin, null);
  const evil = L.restoreState({ version: 1, kids: [{ coins: -5, hp: 1e9, blocks: { dirt: 'x' }, world: ['<img>'], build: { '1,2,3': '<img>', '999,0,0': 'dirt', nope: 'dirt' }, tasks: [null, { type: 'x', effort: 9 }], log: [{ day: 'nope' }] }] }, D);
  const e = evil.kids[0];
  assert.deepEqual([e.coins, e.hp, e.blocks.dirt, Object.keys(e.build).length, e.tasks.length, e.tasks[0].effort, e.log.length], [0, 10, 0, 0, 1, 1, 0]);
});

test('spending: tickets refund, gear and pets', () => {
  const k = kid();
  k.coins = 100;
  L.redeem(k, k.rewards[2].id, D);
  assert.equal(k.coins, 40);
  L.settleTicket(k, k.tickets[0].id, false);
  assert.equal(k.coins, 100);
  k.blocks.wood = 5;
  k.blocks.iron = 3;
  assert.equal(L.craft(k, 'pickaxe').ok, true);
  assert.equal(Object.values(L.complete(k, byType(k, 'daily').id, D, false).reward.blocks)[0], 2);
  L.adopt(k, 'chick');
  const coins = k.coins;
  L.adopt(k, 'chick');
  assert.equal(k.coins, coins);
});

test('soles: S/ 1 per approved mission, paying them out blocks older undos', () => {
  const k = kid();
  const r = L.complete(k, byType(k, 'todo').id, D, true);
  assert.equal(k.soles, 0);
  L.approve(k, r.entry.id);
  assert.equal(k.soles, 1);
  assert.equal(L.paySoles(k, D).ok, true);
  assert.equal(k.soles, 0);
  assert.equal(L.undo(k, r.entry.id).reason, 'spent');
});

test('starter missions are Spanish by default, English on request', () => {
  assert.equal(kid().tasks[0].title, 'Tender mi cama');
  assert.equal(L.createKid('Ana', D, true, 'en').tasks[0].title, 'Make my bed');
});

test('money saved under the old field name is kept', () => {
  const old = L.restoreState({ version: 1, kids: [{ suns: 7, log: [{ day: D, effort: 1, status: 'approved', grant: { suns: 1 } }] }] }, D).kids[0];
  assert.deepEqual([old.soles, old.log[0].grant.soles], [7, 1]);
});
