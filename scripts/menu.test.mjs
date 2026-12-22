// Checks where the page lists choices, and which drinks mention them.
//   npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMenu } from '../assets/menu.js';

const menu = (coffee, espresso = 'extras: optional') => `
options:
  milk: {label: Milk, choices: [Whole, Oat]}
  extras: {label: Extras, choices: [Extra shot]}
sections:
  - name: Espresso
    options: {${espresso}}
    drinks:
      - name: Americano
      - name: Latte
        options: {milk: required}
  - name: Coffee
    drinks:
      - name: French Press
        options: {milk: optional}
      - name: Drip Coffee
        options: {milk: optional${coffee}}
`;

/** → { Extras: 'for …' } and { Latte: ['Milk'] } */
function placed(source) {
  const built = buildMenu(source);
  assert.deepEqual([built.errors, built.warnings], [[], []]);
  return {
    notes: Object.fromEntries(built.menu.choices.map((c) => [c.label, c.note])),
    asks: Object.fromEntries(built.menu.sections.flatMap((s) => s.drinks).map((d) => [d.name, d.asks.map((g) => g.label)])),
  };
}

test('an option for one whole section is named after it, and no drink repeats it', () => {
  const { notes, asks } = placed(menu(''));
  assert.equal(notes.Extras, 'for Espresso drinks');
  assert.deepEqual(asks, { Americano: [], Latte: ['Milk'], 'French Press': ['Milk'], 'Drip Coffee': ['Milk'] });
});

test('offering it to one more drink elsewhere adds it to that drink only', () => {
  const { notes, asks } = placed(menu(', extras: optional'));
  assert.equal(notes.Extras, 'for Espresso drinks and any that mention it');
  assert.deepEqual(asks, { Americano: [], Latte: ['Milk'], 'French Press': ['Milk'], 'Drip Coffee': ['Milk', 'Extras'] });
});

test('an option chosen drink by drink is mentioned by each of them', () => {
  assert.equal(placed(menu('')).notes.Milk, 'for drinks that mention it');
});

test('an option every drink offers is for any drink', () => {
  const { notes, asks } = placed(menu(', extras: optional').replace('French Press\n        options: {milk: optional}', 'French Press\n        options: {milk: optional, extras: optional}'));
  assert.equal(notes.Extras, 'for any drink');
  assert.deepEqual(asks['Drip Coffee'], ['Milk']);
});
