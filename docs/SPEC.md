# Nachitica: spec

Habit and mission game for children (about 6–12). The loop of a habit game (missions, rewards, character
progress) in an original clay-block valley. Its own name, characters, art, palette, sounds and interface:
no third-party game names, assets or characters. The pixel look was dropped on purpose.

## Loop
1. The child taps "¡Ya lo hice!". The mission shows "Falta que un adulto la revise" and pays nothing yet.
2. A grown-up opens "Papás" with the PIN, approves (one or all) and may pay.
3. "Devolver a <child>" locks the area and shows the child what was approved, once: blocks first, then money and points.
4. Blocks build the world; points buy real prizes and pets; soles are real money.

## Parent requirements (mother's feedback)
- A world of cubes; tasks are called missions.
- Recurring everyday missions (make the bed, clean something) and occasional special ones (read a book).
- S/ 1 (one Peruvian sol, real money) per approved mission. Paying resets the amount owed and is kept in a payment list.
- Points to exchange for prizes (cinema, extra screen time).
- The speaker asks a question, never reads the title.
- Spanish by default, English available.

## Deliberate choices
- Nothing is ever taken away for a missed day. No hearts, no damage, no streak to lose; the week view fills up instead.
  Old saves keep their `hp` value, unused.
- Grown-up PIN area: missions, prizes, approvals and settings are not child-editable. It locks when the app is left.
- Approval and payment can be undone for 8 seconds instead of asking "are you sure?".
- Rest mode (holidays, illness). Several children per device.
- No accounts, no network calls, no ads. Data stays on the device.

## Invariants (tests: `logic.test.js`, `world.test.js`, `e2e.mjs`)
1. A completion pays exactly once; undo reverses exactly what was paid.
2. Undo/redo cannot farm: block drops are deterministic; spent loot blocks the undo.
3. Pending and rejected entries pay nothing; a rejected mission can be tried again.
4. Day rollover is idempotent, ignores a clock that moves backwards, and takes nothing.
5. Coins, soles and blocks never go negative.
6. Occasional missions have a per-day limit.
7. A payment records its day and amount; undoing it restores the balance.
8. An approval is revealed to the child exactly once; approvals from older saves are not announced.
9. A damaged or hostile backup file is rejected or sanitised, never executed.
10. A child is never told a mission is earned before it is approved.
11. A grown-up can approve everything and pay in 7 taps without scrolling on a 390×664 phone.
12. Three missions are fully visible without scrolling on screens at least 600 px tall.
13. Every button is at least 44×44 px, on screen and not covered, at nine device sizes (`layout.mjs`).
14. The world draws in fewer than 60 calls.

## Design: "Valle de Arcilla"
Cream surfaces with large radii, one warm shadow, no outlines, no text on top of the 3D scene. Ink `#2B2145`,
main action saffron `#FFB733`, success `#0E7C6B`, danger `#C8452F`. One font, Baloo 2. State is always shown by
shape and words as well as colour. The grown-ups' area uses the same font in a quiet layout with no 3D.

## World
- First-person valley of soft clay cubes per child, generated from their id, with one sun, soft shadows, and day and
  night by the clock. Resolution and shadows step down by themselves on slow devices.
- Thumb-stick, drag to look, jump, tap to build, undo. Keyboard and mouse on computers.
- Only the child's own blocks can be removed, so terrain cannot be mined for free blocks.
- One crystal per daily mission; tapping it asks the mission's question and can complete it.
- If WebGL is unavailable, every menu still works.

## Design review (six-expert panel, two rounds)
Panel: art director, child-UX researcher, game feel director, psychologist, family product lead
(devil's advocate) and graphics engineer. Decided: missions first, world as a strip; hearts removed;
one-tap completion; honest pending state; reveal at hand-back; fast approval and payment record.
Dissent kept on record: the art director wanted seamless terrain without visible cube edges (edges stay, softened,
because the family asked for cubes); the product lead warned that removing game elements could leave a chore list.
Deferred: mission templates, pausing single missions, partial payments.

## Known limits
- The automatic question understands titles that start with a Spanish infinitive; others become
  "¿Ya cumpliste la misión «…»?".
- The PIN is a child lock, not security: anyone with browser dev tools can read the data.
- One device per family; moving data is by backup file.
- The day changes at local midnight.
