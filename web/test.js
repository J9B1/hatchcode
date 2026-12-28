// Run with: node test.js
const assert = require('assert');
const { SIZE, PARTS, PALETTES, STAGES, checkDigit, normalise, genesFor, nameFor, rarityOf, draw, TIERS } = require('./creature.js');

assert.equal(normalise('4006381333931'), '4006381333931');
assert.equal(normalise('036000291452'), '0036000291452'); // UPC-A
assert.equal(normalise('96385074'), '96385074'); // EAN-8
assert.equal(normalise('4006381333932'), null); // wrong check digit
assert.equal(normalise('hello'), null);

assert.deepEqual(genesFor('4006381333931'), genesFor('4006381333931'));
assert.equal(genesFor('5000112637922').animal, genesFor('5000112546415').animal); // same brand, same family

const touchesEdge = s => {
  for (let i = 0; i < SIZE; i++) for (const p of [i, (SIZE - 1) * SIZE + i, i * SIZE, i * SIZE + SIZE - 1]) if (s.data[p * 4 + 3]) return true;
  return false;
};
// Every part at both slider extremes, every stage and frame: must fit the canvas.
for (const slot in PARTS) PARTS[slot].forEach((name, i) => {
  for (const v of [0, 1]) for (const stage of STAGES) for (const frame of [0, 1]) for (let body = 0; body < 4; body++) {
    const g = { body, ears: 0, eyes: 0, muzzle: 0, tail: 0, marking: 0, palette: 0, headWidth: v, bodyWidth: v, earLength: v, eyeGap: v, tailSize: v, seed: v };
    g[slot] = i;
    const s = draw(g, stage, frame);
    assert(s.data.some(Boolean), 'blank');
    assert(!touchesEdge(s), `${slot} ${name} clipped (${stage}, slider ${v}, body ${g.body})`);
  }
});

const looks = new Set(), names = new Set();
for (let i = 0; i < 2000; i++) {
  const body = String(500000000000 + i * 7919 * 104729 % 99999999999);
  names.add(nameFor(body + checkDigit(body)));
  looks.add(Buffer.from(draw(genesFor(body + checkDigit(body)), 'Adult').data).toString('base64'));
}
console.log(`ok: 2000 barcodes gave ${looks.size} different adults, ${PALETTES.length} palettes`);
assert(looks.size > 1980);
assert.equal(nameFor('5000112637922'), nameFor('5000112637922'));
console.log(`ok: ${names.size} different names, such as ${[...names].slice(0, 12).join(', ')}`);
assert(names.size > 1900);

const { HOUR, TREATS, newPet, stageOf, advance, eat, medicate } = require('./pet.js');
const near = (a, b) => assert(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const egg = () => newPet('96385074', 0, 'Greedy');
assert.equal(stageOf(egg()), 'Egg');
assert.equal(stageOf(advance(egg(), 61e3)), 'Baby');
assert.equal(stageOf({ age: 200 }), 'Adult');
near(advance(egg(), 30e3).food, 0.6); // eggs don't get hungry
const awake = mood => ({ ...newPet('96385074', 0, mood), age: 10, food: 1 });
near(advance(awake('Messy'), 2 * HOUR).food, 1 - 2 / 6);
near(advance(awake('Greedy'), 2 * HOUR).food, 0.5); // greedy drains 1.5x
assert.equal(advance(awake('Greedy'), 99 * HOUR).food, 0);
const back = advance({ ...awake('Messy'), last: HOUR }, 0); // clock moved backwards
near(back.food, 1);
assert.equal(back.age, 10);
const nap = { ...awake('Messy'), energy: 0.5, asleep: true };
near(advance({ ...nap }, HOUR / 24).energy, 0.75);
assert.equal(advance({ ...nap }, HOUR / 24).asleep, true);
assert.equal(advance({ ...nap }, HOUR).asleep, false); // wakes itself when rested
// Many small steps must match one big one.
const one = advance(awake('Sleepy'), 3 * HOUR), many = awake('Sleepy');
for (let i = 1; i <= 30; i++) advance(many, (i * HOUR) / 10);
near(one.energy, many.energy);
// Illness: from a mess left too long, or too many treats. It stops growth until two doses of medicine.
const grubby = () => ({ ...awake('Playful'), toilet: 0 });
assert.equal(advance(grubby(), 5.8 * HOUR).ill, '');
const germs = advance(grubby(), 9 * HOUR);
assert.equal(germs.ill, 'Germs');
assert(Math.abs(germs.age - 16) < 0.21, 'stops growing when it falls ill, not when the app is opened');
medicate(germs); assert.equal(germs.ill, 'Germs');
medicate(germs); assert.equal(germs.ill, '');
assert.equal(germs.dirty, 0);
const greedy = awake('Greedy');
for (let i = 1; i < TREATS; i++) eat(greedy, true);
assert.equal(greedy.ill, '');
eat(greedy, true);
assert.equal(greedy.ill, 'Tummy ache');
const spaced = awake('Messy');
for (let i = 1; i <= 9; i++) { eat(spaced, true); spaced.toilet = 1; advance(spaced, i * 2 * HOUR); }
assert.equal(spaced.ill, ''); // spread out, treats are fine
console.log('ok: pet rules');

for (const slot in PARTS) assert.equal(TIERS[slot].length, PARTS[slot].length, slot);
assert.equal(TIERS.palette.length, PALETTES.length);
const tally = [0, 0, 0, 0, 0];
for (let i = 0; i < 20000; i++) tally[rarityOf(genesFor(String(i * 48271 % 2147483647).padStart(12, '3') + '0'))]++;
console.log('ok: common to legendary', tally.map(n => `${(n / 200).toFixed(1)}%`).join(', '));
tally.reduce((more, fewer) => { assert(more > fewer && fewer > 0); return fewer; });
