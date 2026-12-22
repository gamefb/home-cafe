// Chalk drawings of the drinks. Each cup is a cutaway: the layers show what's in
// the drink and how much, from `cup:` and `pour:` in menu.yml. All cups share one
// scale, so a demitasse really is smaller than a latte glass.

const NS = 'http://www.w3.org/2000/svg';

// Every cup stands on y = 114 in a 100 × 120 drawing.
//   inside    the area liquid can fill (also the outline of the vessel)
//   surface   how high the drink comes up; floor is the bottom of the inside
//   lines     everything else: rim, handle, saucer…
//   steam     where the steam rises from: [x, y]
//   top       highest point of the drawing, steam included, so short cups don't
//             leave a gap above them
const SHAPES = {
  demitasse: {
    inside: 'M20 82C20 99 25 109 32 109H44C51 109 56 99 56 82',
    surface: 87, floor: 109, top: 56, steam: [38, 77],
    lines: ['M19 82H57', 'M55 87C66 84 67 101 51 101', 'M10 112C24 117 52 117 66 112'],
  },
  glass: {
    inside: 'M18 62L23 109C23 112 25 113 27 113H51C53 113 55 112 55 109L60 62',
    surface: 69, floor: 113, top: 36, steam: [39, 57],
    lines: ['M17 62H61'],
  },
  cup: {
    inside: 'M10 66C10 92 19 108 32 108H48C61 108 70 92 70 66',
    surface: 71, floor: 108, top: 40, steam: [40, 61],
    lines: ['M9 66H71', 'M69 73C86 69 87 94 62 94', 'M4 112C22 117 58 117 76 112'],
  },
  mug: {
    inside: 'M14 54V103C14 110 18 113 24 113H52C58 113 62 110 62 103V54',
    surface: 61, floor: 113, top: 28, steam: [38, 49],
    lines: ['M13 54H63', 'M62 65C82 60 82 98 62 96'],
  },
  latte: {
    inside: 'M16 38C16 66 20 88 24 99C25 103 28 104 31 104H47C50 104 53 103 54 99C58 88 62 66 62 38',
    surface: 45, floor: 104, top: 12, steam: [39, 33],
    lines: ['M15 38H63', 'M61 53C79 49 78 80 57 82', 'M30 104C31 109 28 112 22 113.5H56C50 112 47 109 48 104'],
  },
  tall: {
    inside: 'M16 30L22 109C22 112 24 113 26 113H52C54 113 56 112 56 109L62 30',
    surface: 41, floor: 113, top: 2, steam: [39, 25],
    lines: ['M15 30H63'],
    straw: 'M46 82L58 10L68 7',
  },
  press: {
    inside: 'M18 42V110C18 112 19 113 21 113H57C59 113 60 112 60 110V42',
    surface: 57, floor: 113, top: 6, steam: null,
    lines: [
      'M15 42H63', 'M22 42C22 35 56 35 56 42', 'M39 36V17', 'M33 14C33 8 45 8 45 14C45 19 33 19 33 14',
      'M60 52H72C77 52 78 55 78 59V93C78 97 76 99 72 99H60', 'M18 46L10 41', 'M21 72H57', 'M39 42V72',
    ],
  },
  teapot: {
    inside: 'M28 70C16 76 14 90 18 100C21 109 28 113 36 113H50C58 113 65 109 68 100C72 90 70 76 58 70C50 67 36 67 28 70',
    surface: 79, floor: 113, top: 48, steam: [6, 71],
    lines: [
      'M27 70C30 60 56 60 59 70', 'M40 60C38 54 48 54 46 60',
      'M17 98C8 96 9 84 2 78L9 75C14 79 16 82 18 84', 'M66 77C86 68 90 100 67 101',
    ],
  },
};

const INK = {
  espresso: '#b97f54',
  coffee: '#b97f54',
  chocolate: '#8f5f4a',
  tea: '#dc9c48',
  water: '#a8d2dc',
  milk: 'currentColor',
  foam: 'currentColor',
};

/** Hidden <svg> with the chalk textures. Add it to the page once. */
export function drawDefs() {
  const hatch = (id, color, d, base) =>
    pattern(id, 14, [
      s('rect', { width: 14, height: 14, fill: color, opacity: base }),
      s('path', { d, stroke: color, 'stroke-width': 3.4, fill: 'none', 'stroke-linecap': 'square' }),
    ]);
  const up = 'M-3 10L10 -3M-3 17L17 -3M4 17L17 4';
  const down = 'M4 -3L17 10M-3 -3L17 17M-3 4L10 17';

  return s('svg', { class: 'chalk-defs', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' }, [
    s('defs', {}, [
      s('filter', { id: 'chalk-wobble', x: '-10%', y: '-10%', width: '120%', height: '120%' }, [
        s('feTurbulence', { type: 'fractalNoise', baseFrequency: 0.05, numOctaves: 2, seed: 4, result: 'n' }),
        s('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 3 }),
      ]),
      hatch('fill-espresso', INK.espresso, up, 0.62),
      hatch('fill-coffee', INK.coffee, up, 0.62),
      hatch('fill-chocolate', INK.chocolate, up, 0.7),
      hatch('fill-tea', INK.tea, down, 0.5),
      pattern('fill-water', 16, [
        s('rect', { width: 16, height: 16, fill: INK.water, opacity: 0.16 }),
        s('path', { d: 'M-1 5.4C2 2 5 2 8 5S14 8 17 4.6M-1 13.4C2 10 5 10 8 13S14 16 17 12.6', stroke: INK.water, 'stroke-width': 1.8, fill: 'none' }),
      ]),
      pattern('fill-milk', 14, [
        s('rect', { width: 14, height: 14, fill: INK.milk, opacity: 0.88 }),
      ]),
      pattern('fill-foam', 12, [
        s('rect', { width: 12, height: 12, fill: INK.foam, opacity: 0.08 }),
        ...[[3, 3, 2.4], [9, 3.6, 2.1], [6, 8.8, 2.5], [0.4, 9, 1.5], [12.4, 9, 1.5]].map(([cx, cy, r]) =>
          s('circle', { cx, cy, r, fill: 'none', stroke: INK.foam, 'stroke-width': 1.3 })
        ),
      ]),
    ]),
  ]);
}

let drawn = 0;

/** One drink. Decorative: the name and description next to it say the same in words. */
export function drawDrink({ cup, pour }, temps) {
  const shape = SHAPES[cup];
  const clip = `cup-${(drawn += 1)}`;
  const iceOnly = temps.length === 1 && temps[0] === 'iced';

  return s('svg', { class: 'drawing', viewBox: `0 ${shape.top} 100 ${120 - shape.top}`, 'aria-hidden': 'true', focusable: 'false' }, [
    s('clipPath', { id: clip }, [s('path', { d: `${shape.inside}Z` })]),
    s('g', { filter: 'url(#chalk-wobble)', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, [
      s('g', { 'clip-path': `url(#${clip})` }, [...layers(shape, pour), ...(iceOnly ? iceCubes(shape) : [])]),
      s('g', { stroke: 'currentColor', 'stroke-width': 2.4 }, [
        iceOnly && shape.straw ? s('path', { d: shape.straw }) : null,
        s('path', { d: shape.inside }),
        ...shape.lines.map((d) => s('path', { d })),
      ]),
      temps.includes('hot') && shape.steam ? steam(shape.steam) : null,
    ]),
  ]);
}

/** The same drink over ice: in a tall glass unless it's already in one, without the hot milk foam. */
export function onIce({ cup, pour }) {
  const cold = pour.filter((p) => p.name !== 'foam');
  return { cup: cup === 'glass' ? cup : 'tall', pour: cold.length ? cold : pour };
}

/** A swatch for the key: the same texture as in the cups. */
export function drawSwatch(ingredient) {
  return s('svg', { class: 'swatch', viewBox: '0 0 26 18', 'aria-hidden': 'true', focusable: 'false' }, [
    s('rect', { x: 1.5, y: 1.5, width: 23, height: 15, rx: 3, fill: `url(#fill-${ingredient})`, stroke: INK[ingredient], 'stroke-width': 1.5 }),
  ]);
}

export function drawTemp(temp) {
  const d = temp === 'hot'
    ? 'M4 15C1 11 7 8 4 3M9 15C6 11 12 8 9 3M14 15C11 11 17 8 14 3'
    : 'M3 6L10 3L16 6V13L9 16L3 13ZM3 6L9 9L16 6M9 9V16';
  return s('svg', { class: 'temp-icon', viewBox: '0 0 19 18', 'aria-hidden': 'true', focusable: 'false' }, [
    s('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
  ]);
}

function layers({ surface, floor }, pour) {
  const total = pour.reduce((sum, p) => sum + p.parts, 0);
  let y = floor;
  return pour.flatMap(({ name, parts }, i) => {
    const height = ((floor - surface) * parts) / total;
    y -= height;
    return [
      s('rect', { x: 0, y, width: 100, height: height + (i ? 0 : 6), fill: `url(#fill-${name})` }),
      s('path', { d: `M0 ${y}H100`, stroke: INK[name], 'stroke-width': 1.8 }),
    ];
  });
}

function iceCubes({ surface }) {
  const cube = (x, y, turn) =>
    s('rect', { x, y, width: 16, height: 16, rx: 2, transform: `rotate(${turn} ${x + 8} ${y + 8})`, fill: 'rgba(42, 53, 48, 0.55)', stroke: 'currentColor', 'stroke-width': 1.8 });
  return [s('g', { class: 'ice' }, [cube(21, surface - 4, -12), cube(41, surface + 1, 14), cube(28, surface + 17, 24)])];
}

function steam([x, y]) {
  const wisp = (dx, h) => `M${x + dx} ${y}c-4-${h * 0.35} 4-${h * 0.6} 0-${h}`;
  return s('g', { class: 'steam', stroke: 'currentColor', 'stroke-width': 1.8 }, [
    s('path', { d: [wisp(-9, 13), wisp(0, 17), wisp(9, 13)].join('') }),
  ]);
}

function pattern(id, size, children) {
  return s('pattern', { id, width: size, height: size, patternUnits: 'userSpaceOnUse' }, children);
}

function s(tag, attrs = {}, children = []) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...children.filter(Boolean));
  return el;
}
