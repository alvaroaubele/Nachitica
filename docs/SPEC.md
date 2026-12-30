# Nachitica: spec

Habit and task game for children (about 6–12). Habitica's core loop (habits, dailies, to-dos,
rewards, character progression) with an original blocky pixel world. No third-party game
names, art, fonts, sounds or characters.

## Loop
Do a mission → a grown-up approves it → S/ 1, points, XP and building blocks → build a world,
craft gear, adopt pets, redeem real-life prizes with points.

## Parent requirements (mother's feedback)
- Minecraft-like look; tasks are called missions.
- Recurring everyday missions (make the bed, clean something) and occasional special ones (read a book).
- S/ 1 (one Peruvian sol, real money) per approved mission. A grown-up pays and marks it paid,
  which resets the amount owed. Confirmed: soles are money, not stickers. Points are separate.
- Points to exchange for prizes (cinema, extra screen time).
- Spanish by default, English available.

## Differences from Habitica (deliberate)
- Grown-up PIN area: quests, rewards, approvals, settings are not child-editable.
- Approval queue (on by default): self-reported quests pay nothing until approved.
- Gentle failure: levels are never lost; damage is capped; knock-out costs 20 % of coins.
- Rest mode (holidays, illness): no damage, streaks are kept.
- Read-aloud button for early readers. Several children per device.
- No accounts, no network calls, no ads. Data stays on the device.

## Invariants (each has a test in `tests/logic.test.js`)
1. A completion pays exactly once; undo reverses exactly what was paid.
2. Undo/redo cannot farm: block drops are deterministic; spent loot blocks the undo.
3. Pending entries pay nothing; rejecting pays nothing; a pending daily is not "missed".
4. Day rollover is idempotent and ignores a clock that moves backwards.
5. At most 3 hearts lost per missed day, at most the last 3 days are charged.
6. Rest days cost nothing and do not break streaks.
7. HP stays in 1..10; coins and blocks never go negative.
8. A level-up heals once per level, ever.
9. Habits have a per-day tap limit.
10. A damaged or hostile backup file is rejected or sanitised, never executed.

## World
- A first-person 3D voxel world per child, generated from their id: meadow, hills, water, trees,
  day and night by the clock. Original textures, palette and characters.
- Only the child's own blocks can be removed, so terrain cannot be mined for free blocks.
- One crystal per daily mission; tapping it asks the mission's question and can complete it.
- If WebGL is unavailable, every menu still works.

## Audio
The speaker button asks a question ("¿Ya tendiste tu cama?"), never reads the title. It is derived
from the title; a parent can write their own per mission.

## Known limits
- The automatic question understands titles that start with a Spanish infinitive; others become
  "¿Ya cumpliste la misión «…»?".
- The PIN is a child lock, not security: anyone with browser dev tools can read the data.
- One device per family; moving data is by backup file.
- The day changes at local midnight.
