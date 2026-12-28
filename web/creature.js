// Barcode -> genes -> pixels. No DOM in here, so the phone and PC versions can share it.
const SIZE = 60, CX = SIZE / 2, GROUND = 56;

const PARTS = {
  body: ['Round', 'Pear', 'Tall', 'Chunky'],
  ears: ['Long', 'Round', 'Floppy', 'Pointed', 'Big', 'Antlers'],
  eyes: ['Dot', 'Sparkle', 'Sleepy', 'Happy', 'Wide', 'Grumpy'],
  muzzle: ['Bunny', 'Bear', 'Dog', 'Cat', 'Beak'],
  tail: ['Puff', 'Stub', 'Waggy', 'Long', 'Bushy'],
  marking: ['Belly', 'Eye patch', 'Spots', 'Stripes'],
};

// name, main coat, second coat, accent
const PALETTES = [
  ['Toffee', '#c9803f', '#fbe3b8', '#e8635a'],
  ['Blossom', '#f29bb2', '#fff0ea', '#d9466f'],
  ['Moss', '#7fa650', '#e6eeb0', '#e2803a'],
  ['Storm', '#6f86a8', '#dde8f0', '#f0a13c'],
  ['Ink', '#4d4a6b', '#c9c2e6', '#f06a7a'],
  ['Custard', '#f3c74f', '#fff5cf', '#e0693e'],
  ['Mint', '#6cc7a8', '#e8fbe4', '#ec6f86'],
  ['Brick', '#c2513f', '#fbd3a6', '#f2b23d'],
  ['Lilac', '#a585d6', '#f0e2fa', '#f07f9c'],
  ['Snow', '#e6e6ee', '#8d9ab8', '#ee8096'],
  ['Cocoa', '#7d5140', '#e6bf97', '#e9786a'],
  ['Lagoon', '#3f9fbf', '#c9f1ea', '#f58a5b'],
];

// Indexes into PARTS. Eyes, marking and palette are free for every animal.
const ANIMALS = {
  Bunny: { body: 1, ears: 0, muzzle: 0, tail: 0 },
  Bear: { body: 3, ears: 1, muzzle: 1, tail: 1 },
  Dog: { body: 2, ears: 2, muzzle: 2, tail: 2 },
  Cat: { body: 2, ears: 3, muzzle: 3, tail: 3 },
  Mouse: { body: 0, ears: 4, muzzle: 3, tail: 3 },
  Fox: { body: 1, ears: 3, muzzle: 2, tail: 4 },
  Deer: { body: 2, ears: 5, muzzle: 1, tail: 1 },
  Owl: { body: 0, ears: 3, muzzle: 4, tail: 1 },
};

// How rare each part is: 0 common, 1 uncommon, 2 rare, 3 epic. Same order as PARTS, PALETTES and ANIMALS.
const TIERS = {
  body: [0, 0, 0, 1], ears: [1, 0, 0, 0, 1, 3], eyes: [0, 3, 0, 1, 2, 1], muzzle: [1, 0, 0, 0, 2],
  tail: [1, 0, 0, 1, 2], marking: [0, 1, 0, 2], palette: [0, 2, 0, 0, 3, 0, 1, 1, 2, 1, 0, 2],
  animal: [1, 0, 0, 0, 1, 2, 3, 2],
};
const TIER_NAMES = ['common', 'uncommon', 'rare', 'epic'];
const ODDS = [12, 6, 3, 1]; // how often each tier comes up, relative to the others
const RATINGS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];

const STAGES = ['Egg', 'Baby', 'Kid', 'Teen', 'Adult'];

function checkDigit(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += body[body.length - 1 - i] * (i % 2 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

// Returns the canonical code, or null if it isn't a real EAN-13, UPC-A or EAN-8.
function normalise(text) {
  let code = text.replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,13})$/.test(code)) return null;
  if (code.length === 12) code = '0' + code; // UPC-A is EAN-13 with a leading zero
  return checkDigit(code.slice(0, -1)) === +code.at(-1) ? code : null;
}

function random(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function genesFor(code) {
  // shortcut: first 7 digits stand in for the brand, whose real length varies; a GS1 lookup would be exact
  const brand = random('brand' + code.slice(0, code.length === 8 ? 4 : 7));
  const r = random(code);
  const pick = (slot, dice = r) => {
    const odds = TIERS[slot].map(tier => ODDS[tier]);
    let at = dice() * odds.reduce((a, b) => a + b);
    return Math.max(0, odds.findIndex(o => (at -= o) < 0));
  };
  const names = Object.keys(ANIMALS), animal = names[pick('animal', brand)];
  const genes = {
    animal, ...ANIMALS[animal],
    eyes: pick('eyes'), marking: pick('marking'), palette: pick('palette'),
    headWidth: r(), bodyWidth: r(), earLength: r(), eyeGap: r(), tailSize: r(), seed: r(), twist: null,
  };
  if (r() < 0.35) {
    const slot = ['body', 'ears', 'muzzle', 'tail'][Math.floor(r() * 4)], part = pick(slot);
    if (part !== genes[slot]) { genes[slot] = part; genes.twist = slot; }
  }
  return genes;
}

// 0 to 4, an index into RATINGS: every part's tier added up, plus a little for a twist.
function rarityOf(genes) {
  const slots = ['body', 'ears', 'eyes', 'muzzle', 'tail', 'marking', 'palette'];
  const score = slots.reduce((sum, slot) => sum + TIERS[slot][genes[slot]], genes.twist ? 1 : 0);
  return [3, 5, 6, 7].filter(needed => score >= needed).length;
}

// A made-up name with a hint of the animal in it. Uses its own dice, so changing names never changes looks.
const STARTS = 'Bim Bru Chi Dap Fen Fli Glo Hob Jib Kip Lum Mop Nim Ollo Pip Quill Rumb Sprig Tam Tuf Umb Vel Wob Yap Zin Mar Koo Dro'.split(' ');
const MIDDLES = 'a i o u er el in om oo et il an ib um'.split(' ');
const ENDS = {
  Bunny: 'bun hop flop nib tuft bit lop whisk', Bear: 'bo grum urs bar mump bru dun honk',
  Dog: 'woof wag pup ruff bark dig fetch yip', Cat: 'mew purr paw kit miu claw nap tabb',
  Mouse: 'squeak nibb mouse pip tik crumb eek scamp', Fox: 'vix fenn tod sly brush dash ember rusk',
  Deer: 'fawn hart elk bram hoof dell roe thorn', Owl: 'hoot whoo owl noct wing feath talon moth',
};
function nameFor(code) {
  const r = random('name' + code), pick = list => list[Math.floor(r() * list.length)];
  return pick(STARTS) + pick(MIDDLES) + pick(ENDS[genesFor(code).animal].split(' ')) + pick(['', '', 'o', 'y', 'a', 'it']);
}

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const NIGHT = rgb('#2a1650'), SUN = rgb('#fff6d8'), INK = rgb('#22162f'), WHITE = [255, 255, 255];
const ramp = hex => { const c = rgb(hex); return [mix(c, NIGHT, 0.24), c, mix(c, SUN, 0.38)]; };

// Shapes are (x, y) => inside?
const oval = (cx, cy, rx, ry, tilt = 0, n = 2) => {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    return Math.abs((dx * c + dy * s) / rx) ** n + Math.abs((dy * c - dx * s) / ry) ** n <= 1;
  };
};
const limb = (x1, y1, x2, y2, r1, r2 = r1) => (x, y) => {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) <= r1 + (r2 - r1) * t;
};
const poly = pts => (x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const any = (...shapes) => (x, y) => shapes.some(s => s(x, y));
const flip = shape => (x, y) => shape(SIZE - x, y);

class Sprite {
  constructor(line) {
    this.data = new Uint8ClampedArray(SIZE * SIZE * 4);
    this.tone = new Uint8Array(SIZE * SIZE);
    this.owner = new Array(SIZE * SIZE).fill('');
    this.line = line;
  }
  set(x, y, c) {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    this.data.set([...c, 255], (y * SIZE + x) * 4);
  }
  // Outlined shape, lit from the top left.
  part(name, shape, colours) {
    const at = (x, y) => shape(x + 0.5, y + 0.5);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      if (at(x, y)) {
        const lit = !at(x - 2, y - 2), dark = !at(x + 2, y + 2);
        this.tone[i] = lit === dark ? 1 : lit ? 2 : 0;
        this.owner[i] = name;
        this.set(x, y, colours[this.tone[i]]);
      } else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) {
        this.owner[i] = 'line';
        this.set(x, y, this.line);
      }
    }
  }
  pair(name, shape, colours) { this.part(name, shape, colours); this.part(name, flip(shape), colours); }
  // Recolours a part already drawn, keeping its shading.
  mark(name, shape, colours) {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      if (this.owner[i] === name && shape(x + 0.5, y + 0.5)) this.set(x, y, colours[this.tone[i]]);
    }
  }
  // dx 0 is the pixel either side of the centre line.
  dots(points, c) { for (const [dx, y] of points) { this.set(CX + dx, y, c); this.set(CX - 1 - dx, y, c); } }
}

// Drawn as the left eye; K ink, W white, C accent.
const EYES = [
  { art: ['.K.', 'WKK', 'KKK', '.K.'] },
  { art: ['.KKK.', 'KWWKK', 'KWKKK', 'KKKCK', '.KCC.'] },
  { art: ['KKKKK', '.WKK.', '..KK.'], flip: true },
  { art: ['.KKK.', 'K...K'], flip: true },
  { art: ['.KKKK.', 'KWWWWK', 'KWWKKK', 'KWWKKK', 'KWWWWK', '.KKKK.'], flip: true },
  { art: ['KK...', 'KKKK.', 'KWKKK', '.KKK.'], flip: true },
  { art: ['K...K', '.KKK.'] }, // asleep: not in PARTS, so a barcode never picks it
];

// head and body radii, leg length, how far the head sinks into the body, part scales
const SHAPES = {
  Baby: { hx: 9.5, hy: 8, legs: 1, ear: 0.42, tail: 0 },
  Kid: { hx: 10.5, hy: 9, bx: 6.5, by: 5.5, legs: 2, sink: 4, ear: 0.7, tail: 0.65 },
  Teen: { hx: 10, hy: 8.5, bx: 5.8, by: 7.5, legs: 5, sink: 3, ear: 0.95, tail: 0.85 },
  Adult: { hx: 12, hy: 10, bx: 9.5, by: 9, legs: 2, sink: 5, ear: 1, tail: 1 },
};

function drawEgg(g, frame) {
  const [, main, second, accent] = PALETTES[g.palette];
  const s = new Sprite(mix(rgb(main), INK, 0.72)), r = random('egg' + g.seed), cx = CX + frame, cy = GROUND - 14;
  s.part('egg', (x, y) => {
    const v = (y - cy) / 14;
    return Math.abs(v) <= 1 && Math.abs(x - cx) <= 11 * Math.sqrt(1 - v * v) * (1 + v * 0.16);
  }, ramp(second));
  const pattern = [
    (x, y) => y > cy + 3 + 2 * Math.abs(((x - cx + 40) % 6) - 3) / 1.5,
    oval(cx - 4, cy - 4, 6, 7, 0.4),
    any(...Array.from({ length: 9 }, (_, i) => oval(cx - 8 + (i % 3) * 8 + r() * 3 - 1.5, cy - 9 + Math.floor(i / 3) * 8 + r() * 3, 1.6 + r() * 1.4, 1.6 + r() * 1.4))),
    (x, y) => (y + Math.abs(((x - cx + 40) % 8) - 4)) % 8 < 3,
  ][g.marking];
  s.mark('egg', pattern, ramp(main));
  s.mark('egg', oval(cx + 5, cy + 7, 1.6, 1.6), ramp(accent));
  return s;
}

function draw(g, stage, frame = 0) {
  if (stage === 'Egg') return drawEgg(g, frame);
  const p = SHAPES[stage], [, main, second, accent] = PALETTES[g.palette];
  const coat = ramp(main), light = ramp(second), pop = ramp(accent);
  const s = new Sprite(mix(rgb(main), INK, 0.72)), r = random('mark' + g.seed);
  const baby = stage === 'Baby', grown = stage === 'Teen' || stage === 'Adult';

  const hx = p.hx * (0.93 + g.headWidth * 0.16) * [1.08, 0.96, 0.86, 1.08][g.body];
  const hy = p.hy * [0.98, 0.96, 1.08, 0.94][g.body];
  const boxy = g.body === 3 ? 3 : 2.2;
  const bx = (p.bx || 0) * (0.88 + g.bodyWidth * 0.28) * [1.24, 1, 0.78, 1.2][g.body];
  const by = (p.by || 0) * [0.95, 1, 1.12, 0.95][g.body];
  const bodyY = GROUND - p.legs - by;
  const headY = Math.round((baby ? GROUND - 1 - hy : bodyY - by - hy + p.sink)) + frame;

  if (p.tail) {
    const k = p.tail * (0.85 + g.tailSize * 0.35), x = CX + bx * 0.8, y = bodyY + by * 0.45;
    [
      () => s.part('tail', oval(x + 4 * k, y, 4.4 * k, 4.4 * k), light),
      () => s.part('tail', oval(x + 4 * k, y + k, 3 * k, 2.8 * k), coat),
      () => s.part('tail', limb(x, y, x + 8 * k, y - 7 * k - frame, 2.6 * k, 1.5 * k), coat),
      () => {
        s.part('tail', any(limb(x, y + 2, x + 7 * k, y + 1, 1.5), limb(x + 7 * k, y + 1, x + 9 * k, y - 6 * k, 1.5), limb(x + 9 * k, y - 6 * k, x + 6.5 * k, y - 10 * k - frame, 1.5)), coat);
        s.mark('tail', (_, py) => py < y - 7 * k, light);
      },
      () => {
        s.part('tail', any(limb(x, y + 1, x + 6 * k, y - 3 * k, 2.4 * k, 4.4 * k), limb(x + 6 * k, y - 3 * k, x + 7 * k, y - 11 * k - frame, 4.4 * k, 1)), coat);
        s.mark('tail', (_, py) => py < y - 7 * k, light);
      },
    ][g.tail]();
  }

  // Ears are placed on the left and mirrored. Floppy ones go in front of the head.
  const k = p.ear, long = 0.85 + g.earLength * 0.3, top = headY - hy;
  const inner = [mix(rgb(accent), NIGHT, 0.1), mix(rgb(accent), WHITE, 0.3), mix(rgb(accent), WHITE, 0.45)];
  const ears = [
    () => {
      const ry = 8 * k * long, x = CX - hx * 0.45, y = top + 3 - ry;
      s.pair('ear', oval(x - 1, y, 2.6 + k, ry, -0.14), coat);
      s.mark('ear', any(oval(x - 1, y + 1, 1.3, ry * 0.68, -0.14), flip(oval(x - 1, y + 1, 1.3, ry * 0.68, -0.14))), inner);
    },
    () => {
      const q = 5 * k * long, x = CX - hx * 0.72, y = top + 2;
      s.pair('ear', oval(x, y, q, q), coat);
      s.mark('ear', any(oval(x, y, q * 0.5, q * 0.5), flip(oval(x, y, q * 0.5, q * 0.5))), light);
    },
    () => {
      const ry = 7.5 * k * long, x = CX - hx - 1.2 * k;
      s.pair('ear', oval(x, top + 2 + ry * 0.8, 2.4 + k * 0.8, ry, 0.2), g.marking === 1 ? light : ramp(main).map(c => mix(c, NIGHT, 0.22)));
    },
    () => {
      const h = 10 * k * long, a = CX - hx * 0.95, b = CX - hx * 0.15, y = top + hy * 0.6;
      const tri = (i, l) => poly([[a + i, y], [a + 0.5 + i * 0.6, top + 3 - h + l], [b - i, top + 1]]);
      s.pair('ear', tri(0, 0), coat);
      s.mark('ear', any(tri(1.8, 3.5), flip(tri(1.8, 3.5))), inner);
    },
    () => {
      const q = 7 * k * long, x = CX - hx * 0.88, y = top + 1;
      s.pair('ear', oval(x, y, q, q), coat);
      s.mark('ear', any(oval(x, y, q * 0.62, q * 0.62), flip(oval(x, y, q * 0.62, q * 0.62))), inner);
    },
    () => {
      const h = 11 * k * long, x = CX - hx * 0.35, y = top + 2;
      if (!baby) s.pair('antler', any(limb(x, y, x - 3 * k, y - h * 0.5, 1), limb(x - 3 * k, y - h * 0.5, x - 2 * k, y - h, 1), limb(x - 3 * k, y - h * 0.5, x - 7.5 * k, y - h * 0.85, 1)), ramp('#d9b98a'));
      s.pair('ear', oval(CX - hx * 0.95, top + hy * 0.45, 4.5 * k + 0.5, 2.4 * k + 0.4, 0.45), coat);
    },
  ];
  if (g.ears !== 2) ears[g.ears]();

  const footX = baby ? 4 : bx * 0.55;
  if (baby) s.pair('foot', oval(CX - footX, GROUND - 1, 2.6, 1.8), coat);
  else {
    s.pair('foot', any(limb(CX - footX, bodyY, CX - footX, GROUND - 2, 2.2), oval(CX - footX - 0.4, GROUND - 1.4, stage === 'Adult' ? 3.6 : 2.9, 2)), coat);
    const wide = [oval(CX, bodyY, bx, by), any(oval(CX, bodyY - by * 0.3, bx * 0.7, by * 0.75), oval(CX, bodyY + by * 0.3, bx * 1.3, by * 0.72)), oval(CX, bodyY, bx, by * 1.05, 0, 2.4), oval(CX, bodyY, bx, by, 0, 3)][g.body];
    s.part('body', wide, coat);
    s.mark('body', oval(CX, bodyY + by * 0.35, bx * 0.62, by * 0.72), light);
  }
  s.part('head', oval(CX, headY, hx, hy, 0, boxy), coat);
  if (g.ears === 2) ears[2]();
  if (!baby) s.pair('arm', limb(CX - bx * 0.92, bodyY - by * 0.15 + frame, CX - bx * 0.72, bodyY + by * 0.4 + frame, stage === 'Adult' ? 2.1 : 1.6), coat);

  const eye = EYES[g.eyes], gap = hx * (0.42 + g.eyeGap * 0.13);
  if (grown || stage === 'Kid') {
    [
      () => s.mark('head', any(oval(CX, headY + hy * 0.75, hx * 0.72, hy * 0.62), oval(CX, top, 2, hy * 0.6)), light),
      () => s.mark('head', oval(CX - gap, headY, hx * 0.42, hy * 0.55, 0.3), light),
      () => {
        for (const [dx, dy] of [[-0.55, -0.62], [0.2, -0.78], [0.72, -0.3], [-0.85, 0.15]]) s.mark('head', oval(CX + dx * hx, headY + dy * hy, 1.3 + r() * 1.5, 1.3 + r() * 1.2), light);
        for (const side of [-1, 1]) s.mark('body', oval(CX + side * bx * 0.8, bodyY + (r() - 0.3) * by, 1.8, 1.8), light);
      },
      () => {
        const dark = ramp(main).map(c => mix(c, NIGHT, 0.42));
        s.mark('head', any(limb(CX, top, CX, top + hy * 0.5, 1), ...[-1, 1].flatMap(d => [limb(CX + d * 4, top, CX + d * 3.5, top + hy * 0.38, 0.9), limb(CX + d * hx, headY + 1, CX + d * hx * 0.78, headY + 1, 0.8), limb(CX + d * hx, headY + 4, CX + d * hx * 0.76, headY + 4, 0.8)])), dark);
        s.mark('tail', (x, y) => Math.floor(y) % 5 < 2, dark);
      },
    ][g.marking]();
  }

  const m = Math.round(headY + hy * (baby ? 0.3 : 0.34));
  if (baby && g.muzzle !== 4) {
    s.dots([[0, m + 1], [1, m]], INK);
  } else [
    () => {
      s.mark('head', oval(CX, m + 1.5, 4.6, 2.8), light);
      s.dots([[0, m - 1], [0, m]], rgb(accent));
      s.dots([[0, m + 1], [1, m + 2], [2, m + 2]], INK);
      s.dots([[0, m + 2], [0, m + 3]], WHITE);
      s.dots([[1, m + 3], [0, m + 4]], INK);
    },
    () => {
      s.mark('head', oval(CX, m + 1.5, 5, 3.6), light);
      s.dots([[0, m - 1], [1, m - 1], [0, m], [0, m + 2], [1, m + 3], [2, m + 2]], INK);
    },
    () => {
      s.mark('head', any(oval(CX, m + 2, 5.8, 3.4), oval(CX, m - 1, 2.6, 3)), light);
      s.dots([[0, m - 1], [1, m - 1], [2, m - 1], [0, m], [1, m], [0, m + 1], [0, m + 2], [1, m + 3], [2, m + 3], [3, m + 2]], INK);
      s.dots([[0, m + 3], [0, m + 4]], rgb(accent));
    },
    () => {
      s.dots([[0, m], [1, m]], rgb(accent));
      s.dots([[0, m + 1], [1, m + 2], [2, m + 2], [3, m + 1]], INK);
      if (!baby) s.dots([[7, m], [8, m], [9, m], [7, m + 2], [8, m + 3], [9, m + 3]].map(([x, y]) => [Math.round(x + hx - 9), y]), s.line);
    },
    () => {
      const w = baby ? 2.5 : 4;
      s.part('beak', poly([[CX - w, m - 1], [CX, m - 2.5], [CX + w, m - 1], [CX, m + w]]), ramp('#f2a33a'));
    },
  ][g.muzzle]();

  const w = eye.art[0].length, ex = Math.round(gap - w / 2), ey = Math.round(headY + (baby ? 0 : -1.5) - eye.art.length / 2);
  const colours = { K: INK, W: WHITE, C: mix(rgb(accent), WHITE, 0.25) };
  eye.art.forEach((row, y) => [...row].forEach((ch, i) => {
    if (ch === '.') return;
    s.set(CX - ex - w + i, ey + y, colours[ch]);
    s.set(eye.flip ? CX + ex + w - 1 - i : CX + ex + i, ey + y, colours[ch]);
  }));
  const blushY = ey + eye.art.length + 1, blushX = Math.round(ex + w / 2 + 1);
  s.dots([[blushX, blushY], [blushX + 1, blushY]], mix(rgb(accent), WHITE, 0.2));
  return s;
}

if (typeof module !== 'undefined') module.exports = { SIZE, PARTS, PALETTES, ANIMALS, STAGES, checkDigit, normalise, genesFor, nameFor, rarityOf, draw, TIERS, RATINGS };
