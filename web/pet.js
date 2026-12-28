// A pet's needs, growth and sleep. Works from elapsed time, so it keeps living while the app is closed.
const HOUR = 3600e3;
const AGES = [0, 1 / 60, 6, 48, 168]; // hours at which each stage begins
const MOODS = { Greedy: 'food', Messy: 'toilet', Sleepy: 'energy', Playful: 'joy' }; // the need that drains 1.5x faster
const DRAIN = { food: 6, toilet: 4, energy: 12, joy: 8 }; // hours from full to empty while awake
const REST = 1 / 6; // hours of sleep from empty to full
const GERMS = 6; // hours a mess can sit there before it makes the pet ill, so a night's sleep is safe
const TREATS = 5; // this many treats close together gives it a tummy ache
const DIGEST = 2; // hours to work off one treat
const DOSES = 2; // of medicine, to get better

const newPet = (code, now, mood) => ({
  code, mood, age: 0, food: 0.6, toilet: 0.8, energy: 0.9, joy: 0.7, treats: 0, dirty: 0, ill: '', doses: 0, asleep: false, last: now, shown: 'Egg', scanned: new Date(now).toDateString(),
});

const stageOf = pet => ['Egg', 'Baby', 'Kid', 'Teen', 'Adult'][AGES.filter(h => pet.age >= h).length - 1];

// Small steps, so an illness that starts while the app is closed counts from the moment it began.
function advance(pet, now) {
  const STEP = 0.1;
  let hours = Math.max(0, now - pet.last) / HOUR; // a clock set backwards must not undo growth
  pet.last = now;
  for (; hours > 0; hours -= STEP) step(pet, Math.min(hours, STEP));
  return pet;
}

function step(pet, hours) {
  const asEgg = Math.min(hours, Math.max(0, AGES[1] - pet.age));
  if (!pet.ill) pet.age += hours; // it can't grow while it's poorly
  hours -= asEgg;
  pet.treats = Math.max(0, pet.treats - hours / DIGEST);
  const drain = (need, h) => {
    const faster = (MOODS[pet.mood] === need ? 1.5 : 1) * (pet.ill && need === 'joy' ? 3 : 1);
    pet[need] = Math.max(0, pet[need] - (h * faster) / DRAIN[need]);
  };
  if (pet.asleep) {
    const untilRested = (1 - pet.energy) * REST, slept = Math.min(hours, untilRested);
    pet.energy = Math.min(1, pet.energy + slept / REST);
    drain('food', slept / 3);
    drain('toilet', slept / 3);
    if (hours >= untilRested) { pet.asleep = false; pet.energy = 1; }
    hours -= slept;
  }
  for (const need in DRAIN) drain(need, pet.asleep ? 0 : hours);
  pet.dirty = pet.toilet === 0 ? pet.dirty + hours : 0;
  if (pet.dirty >= GERMS && !pet.ill) pet.ill = 'Germs';
}

function eat(pet, treat) {
  if (!treat) { pet.food = 1; return; }
  pet.food = Math.min(1, pet.food + 0.1);
  pet.joy = Math.min(1, pet.joy + 0.1);
  pet.treats++;
  if (pet.treats > TREATS - 0.5) pet.ill = 'Tummy ache';
}

function medicate(pet) {
  if (++pet.doses >= DOSES) Object.assign(pet, { ill: '', doses: 0, treats: 0, dirty: 0 });
}

if (typeof module !== 'undefined') module.exports = { HOUR, TREATS, newPet, stageOf, advance, eat, medicate };
