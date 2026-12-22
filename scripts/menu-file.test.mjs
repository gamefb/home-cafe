// Checks that the edit page changes only what it should in menu.yml.
//   npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MenuFile, describeChanges } from '../assets/menu-file.js';
import { buildMenu } from '../assets/menu.js';

// A copy of the menu's layout, kept here so editing the real menu can't break the tests.
const source = `# Top comment

cafe:
  name: Home Cafe
  tagline: Coffee and tea


# ── Out today ──
# Notes about out.

out:


# ── Options ──
options:
  milk:
    label: Milk
    choices: [Whole, Oat, Almond] # from the corner shop

  tea:
    label: Tea
    choices: [Earl Grey, Green]


# ── Menu ──
sections:
  - name: Espresso
    needs: [Coffee]
    drinks:
      - name: Espresso
        temps: [hot]

      # The good one
      - name: Latte
        description: "Milk: lots of it."
        temps: [hot, iced]
        pour: {espresso: 1, milk: 3}
        options:
          milk: required

  - name: Tea
    options:
      tea: required
    drinks:
      - name: Pot of Tea
        temps: [hot]
`;

/** Lines that differ, as "-old" / "+new". Fine for the small edits tested here. */
function diff(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  const left = [...a];
  const plus = [];
  for (const line of b) {
    const i = left.indexOf(line);
    if (i >= 0) left.splice(i, 1);
    else plus.push(`+${line}`);
  }
  return [...left.map((l) => `-${l}`), ...plus];
}

function edit(change) {
  const file = new MenuFile(source);
  change(file);
  const text = file.toString();
  const { errors, warnings } = buildMenu(text);
  assert.deepEqual([errors, warnings], [[], []]);
  return { text, lines: diff(source, text) };
}

test('an unedited file comes back exactly the same', () => {
  assert.equal(new MenuFile(source).toString(), source);
});

test('the real menu.yml keeps its contents and comments', async () => {
  const real = await readFile(new URL('../menu.yml', import.meta.url), 'utf8');
  const once = new MenuFile(real).toString();
  const comments = (text) => text.split(/\r?\n/).filter((l) => l.trim().startsWith('#'));
  assert.deepEqual(new MenuFile(once).data, new MenuFile(real).data);
  assert.deepEqual(comments(once), comments(real));
});

test('out and back in stock', () => {
  assert.deepEqual(edit((f) => f.toggleOut('Oat')).lines, ['+  - Oat']);
  assert.equal(edit((f) => { f.toggleOut('Oat'); f.toggleOut('oat'); }).text, source);
});

test('changing a drink touches only its own lines', () => {
  assert.deepEqual(edit((f) => f.setDrink(0, 1, 'name', 'Big Latte')).lines, ['-      - name: Latte', '+      - name: Big Latte']);
  assert.deepEqual(edit((f) => f.setDrink(0, 1, 'pour', { espresso: 1, milk: 4 })).lines, [
    '-        pour: {espresso: 1, milk: 3}',
    '+        pour: {espresso: 1, milk: 4}',
  ]);
  assert.deepEqual(edit((f) => f.setDrink(0, 0, 'hidden', true)).lines, ['+        hidden: true']);
});

test('new fields land in the usual order', () => {
  const { text } = edit((f) => {
    f.setDrink(0, 1, 'cup', 'latte');
    f.setDrinkLevel(1, 0, 'milk', 'optional');
  });
  assert.match(text, /temps: \[hot, iced\]\n {8}cup: latte\n {8}pour:/);
  assert.match(text, /- name: Pot of Tea\n {8}temps: \[hot\]\n {8}options:\n {10}milk: optional\n/);
});

test('renaming something that is out keeps it out', () => {
  const { text } = edit((f) => {
    f.toggleOut('Oat');
    f.toggleOut('Latte');
    f.setChoice('milk', 1, 'Oat Barista');
    f.setDrink(0, 1, 'name', 'Big Latte');
  });
  assert.deepEqual(new MenuFile(text).data.out, ['Oat Barista', 'Big Latte']);
  assert.match(text, /choices: \[Whole, Oat Barista, Almond\] # from the corner shop/);
});

test('deleting something that is out clears it from the list', () => {
  const { text } = edit((f) => {
    f.toggleOut('Oat');
    f.toggleOut('Latte');
    f.removeChoice('milk', 1);
    f.removeDrink(0, 1);
  });
  assert.deepEqual(new MenuFile(text).data.out, []);
});

test('deleting a list of choices removes every use of it', () => {
  const { text } = edit((f) => f.removeOption('milk'));
  assert.doesNotMatch(text, /milk: required/);
});

test('adding and moving', () => {
  const { text } = edit((f) => {
    const di = f.addDrink(0, { name: 'Mocha', temps: ['hot'], pour: { chocolate: 1, milk: 2 } });
    assert.equal(f.moveDrink(0, di, -1), 1);
    f.addOption('Toppings');
    f.addChoice('toppings', 'Cocoa');
    f.setDrinkLevel(0, 1, 'toppings', 'optional');
    const si = f.addSection('Specials');
    f.addDrink(si, { name: 'London Fog', temps: ['hot'] });
    f.moveSection(si, -1);
  });
  assert.match(text, /temps: \[hot\]\n\n {6}- name: Mocha\n {8}temps: \[hot\]\n {8}pour: \{chocolate: 1, milk: 2\}\n {8}options:\n {10}toppings: optional\n\n {6}# The good one\n {6}- name: Latte/);
  assert.match(text, /\n\n {2}toppings:\n {4}label: Toppings\n {4}choices: \[Cocoa\]\n/);
  assert.match(text, /\n\n {2}- name: Specials\n {4}drinks:\n {6}- name: London Fog\n {8}temps: \[hot\]\n\n {2}- name: Tea\n/);
});

test('moving a drink to another section', () => {
  const { text } = edit((f) => f.moveDrinkTo(0, 0, 1));
  assert.deepEqual(new MenuFile(text).data.sections.map((s) => s.drinks.map((d) => d.name)), [['Latte'], ['Pot of Tea', 'Espresso']]);
});

test('names that look like YAML are quoted', () => {
  const { text } = edit((f) => f.setDrink(0, 0, 'name', 'Yes: #1 [house]'));
  assert.equal(new MenuFile(text).data.sections[0].drinks[0].name, 'Yes: #1 [house]');
});

test('changes are described in a few words', () => {
  const after = (change) => { const f = new MenuFile(source); change(f); return describeChanges(source, f.toString()); };
  assert.deepEqual(after(() => {}), []);
  assert.deepEqual(after((f) => { f.toggleOut('Oat'); f.setDrink(0, 1, 'temps', ['hot']); }), ['Oat out', 'Latte changed']);
  assert.deepEqual(after((f) => f.setDrink(0, 1, 'name', 'Big Latte')), ['Latte renamed to Big Latte']);
  assert.deepEqual(after((f) => {
    f.setDrink(0, 1, 'name', 'Latte Grande');
    f.setDrink(0, 1, 'cup', 'mug');
    f.moveDrink(0, f.addDrink(0, { name: 'Mocha', temps: ['hot'] }), -1);
  }), ['Mocha added', 'Latte renamed to Latte Grande']);
  assert.deepEqual(after((f) => f.moveDrink(0, 0, 1)), ['drinks reordered']);
  assert.deepEqual(after((f) => f.removeDrink(0, 0)), ['Espresso removed']);
});
