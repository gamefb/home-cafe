// Edits menu.yml without disturbing the rest of it: comments, blank lines and
// order stay as they were. Used by the edit page (assets/edit.js).
// No browser or Node-specific code lives here.

import { parseDocument, YAMLMap, YAMLSeq } from './vendor/yaml.js';
import { KNOWN_KEYS } from './menu.js';

const FORMAT = { lineWidth: 0, flowCollectionPadding: false, nullStr: '' };
const INLINE = ['temps', 'pour', 'needs', 'choices']; // written on one line: [hot, iced]

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const isEmpty = (v) => v === undefined || v === null || v === '' || v === false || (typeof v === 'object' && !Object.keys(v).length);
const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const nameOf = (c) => String((c !== null && typeof c === 'object' ? c.name : c) ?? '');

export class MenuFile {
  constructor(text) {
    this.source = text;
    this.doc = parseDocument(text);
    if (this.doc.errors.length) throw new Error(this.doc.errors[0].message);
    if (!(this.doc.contents instanceof YAMLMap)) throw new Error('menu.yml is empty or isn’t a menu.');
  }

  toString() {
    return keepGaps(this.source, this.doc.toString(FORMAT));
  }

  /** The menu as plain data, in the shape it has in the file. */
  get data() {
    const d = this.doc.toJS() ?? {};
    return {
      cafe: d.cafe ?? {},
      out: list(d.out).map(String),
      options: Object.entries(d.options ?? {}).map(([id, o]) => ({
        id,
        label: String(o?.label ?? id),
        choices: list(o?.choices).map(nameOf),
      })),
      sections: list(d.sections).map((s) => ({
        ...s,
        name: String(s?.name ?? ''),
        needs: list(s?.needs).map(String),
        options: s?.options ?? {},
        drinks: list(s?.drinks).map((k) => ({
          ...k,
          name: String(k?.name ?? ''),
          description: String(k?.description ?? ''),
          temps: list(k?.temps).map((t) => String(t).toLowerCase()),
          needs: list(k?.needs).map(String),
          options: k?.options ?? {},
        })),
      })),
    };
  }

  // ── Cafe ──

  setCafe(key, value) {
    this.#put(this.#map(this.doc.contents, 'cafe', KNOWN_KEYS.top), key, value.trim(), KNOWN_KEYS.cafe);
  }

  // ── Out today ──

  isOut(name) {
    return this.data.out.some((n) => same(n, name));
  }

  toggleOut(name) {
    this.#setOut(this.isOut(name) ? this.data.out.filter((n) => !same(n, name)) : [...this.data.out, name]);
  }

  #setOut(names) {
    const root = this.doc.contents;
    const node = names.length ? this.doc.createNode(names) : this.doc.createNode(null);
    const pair = root.items.find((p) => same(p.key, 'out'));
    if (pair) pair.value = node;
    else this.#put(root, 'out', names, KNOWN_KEYS.top);
  }

  // A renamed drink or choice that's out stays out under its new name.
  #renameOut(from, to) {
    if (from && this.isOut(from) && !this.#exists(from)) {
      this.#setOut(this.data.out.map((n) => (same(n, from) ? to : n)));
    }
  }

  // A deleted one is dropped, unless something else has the same name.
  #forget(names) {
    const gone = names.filter((n) => n && !this.#exists(n));
    const left = this.data.out.filter((n) => !gone.some((g) => same(g, n)));
    if (left.length !== this.data.out.length) this.#setOut(left);
  }

  #exists(name) {
    const { options, sections } = this.data;
    const drinks = sections.flatMap((s) => s.drinks);
    return [
      ...options.flatMap((o) => o.choices),
      ...drinks.map((d) => d.name),
      ...sections.flatMap((s) => s.needs),
      ...drinks.flatMap((d) => d.needs),
    ].some((n) => same(n, name));
  }

  // ── Choices ──

  addOption(label) {
    const options = this.#map(this.doc.contents, 'options', KNOWN_KEYS.top);
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'option';
    let id = base;
    for (let n = 2; options.has(id); n += 1) id = `${base}-${n}`;
    const node = this.doc.createNode({ label, choices: [] });
    node.get('choices', true).flow = true;
    const pair = this.doc.createPair(id, node);
    pair.key.spaceBefore = options.items.length > 0;
    options.items.push(pair);
    return id;
  }

  setOptionLabel(id, label) {
    this.#put(this.doc.getIn(['options', id]), 'label', label.trim(), KNOWN_KEYS.option);
  }

  removeOption(id) {
    const names = this.data.options.find((o) => o.id === id)?.choices ?? [];
    this.doc.getIn(['options']).delete(id);
    this.data.sections.forEach((s, si) => {
      this.setSectionLevel(si, id, '');
      s.drinks.forEach((_, di) => this.setDrinkLevel(si, di, id, ''));
    });
    this.#forget(names);
  }

  addChoice(id, name = '') {
    this.#seq(this.doc.getIn(['options', id]), 'choices', KNOWN_KEYS.option).items.push(this.doc.createNode(name));
  }

  setChoice(id, index, name) {
    const from = this.data.options.find((o) => o.id === id).choices[index];
    const node = this.doc.getIn(['options', id, 'choices', index], true);
    if (node instanceof YAMLMap) node.set('name', name.trim());
    else node.value = name.trim();
    this.#renameOut(from, name.trim());
  }

  removeChoice(id, index) {
    const name = this.data.options.find((o) => o.id === id).choices[index];
    this.doc.getIn(['options', id, 'choices']).delete(index);
    this.#forget([name]);
  }

  // ── Sections ──

  get #sections() {
    return this.#seq(this.doc.contents, 'sections', KNOWN_KEYS.top);
  }

  addSection(name) {
    this.#sections.items.push(this.doc.createNode({ name, drinks: [] }));
    this.#space(this.#sections);
    return this.#sections.items.length - 1;
  }

  setSection(si, key, value) {
    this.#put(this.#sections.items[si], key, value, KNOWN_KEYS.section);
  }

  setSectionLevel(si, id, level) {
    this.#level(this.#sections.items[si], id, level, KNOWN_KEYS.section);
  }

  moveSection(si, by) {
    return this.#move(this.#sections, si, by);
  }

  removeSection(si) {
    const { drinks, needs } = this.data.sections[si];
    this.#sections.delete(si);
    this.#space(this.#sections);
    this.#forget([...needs, ...drinks.flatMap((d) => [d.name, ...d.needs])]);
  }

  // ── Drinks ──

  #drinks(si) {
    return this.#seq(this.#sections.items[si], 'drinks', KNOWN_KEYS.section);
  }

  addDrink(si, drink) {
    const drinks = this.#drinks(si);
    const node = this.doc.createNode(drink);
    for (const p of node.items) if (INLINE.includes(p.key.value)) p.value.flow = true;
    drinks.items.push(node);
    this.#space(drinks);
    return drinks.items.length - 1;
  }

  setDrink(si, di, key, value) {
    const from = this.data.sections[si].drinks[di].name;
    this.#put(this.#drinks(si).items[di], key, value, KNOWN_KEYS.drink);
    if (key === 'name') this.#renameOut(from, value);
  }

  setDrinkLevel(si, di, id, level) {
    this.#level(this.#drinks(si).items[di], id, level, KNOWN_KEYS.drink);
  }

  moveDrink(si, di, by) {
    return this.#move(this.#drinks(si), di, by);
  }

  moveDrinkTo(si, di, target) {
    const from = this.#drinks(si);
    const to = this.#drinks(target);
    to.items.push(...from.items.splice(di, 1));
    this.#space(from);
    this.#space(to);
    return to.items.length - 1;
  }

  removeDrink(si, di) {
    const { name, needs } = this.data.sections[si].drinks[di];
    this.#drinks(si).delete(di);
    this.#space(this.#drinks(si));
    this.#forget([name, ...needs]);
  }

  // ── Shared helpers ──

  /** Set a field, in the usual order of fields. An empty value removes it. */
  #put(map, key, value, order) {
    const pair = map.items.find((p) => same(p.key, key));
    if (isEmpty(value) && key !== 'name') {
      if (pair) map.delete(pair.key.value);
      return;
    }
    if (pair?.value && 'source' in pair.value && typeof value !== 'object') {
      pair.value.value = value;
      return;
    }
    const node = this.doc.createNode(value);
    if (INLINE.includes(key)) node.flow = true;
    if (pair?.value?.comment) node.comment = pair.value.comment;
    this.#insert(map, key, node, order);
  }

  #level(map, id, level, order) {
    if (level) {
      this.#put(this.#map(map, 'options', order), id, level, []);
      return;
    }
    const options = map.get('options');
    if (!(options instanceof YAMLMap)) return;
    options.delete(id);
    if (!options.items.length) map.delete('options');
  }

  #map(parent, key, order) {
    if (!(parent.get(key) instanceof YAMLMap)) this.#insert(parent, key, new YAMLMap(), order);
    return parent.get(key);
  }

  #seq(parent, key, order) {
    const value = parent.get(key);
    if (value instanceof YAMLSeq) {
      // `drinks: []` grows into an indented list; choices stay on one line.
      if (value.flow && !value.items.length && !INLINE.includes(key)) value.flow = false;
      return value;
    }
    const node = new YAMLSeq();
    node.flow = INLINE.includes(key);
    if (!isEmpty(value)) node.items.push(this.doc.createNode(value));
    this.#insert(parent, key, node, order);
    return node;
  }

  #insert(map, key, node, order) {
    const pair = map.items.find((p) => same(p.key, key));
    if (pair) {
      pair.value = node;
      return;
    }
    const rank = order.indexOf(key);
    let at = map.items.findIndex((p) => order.indexOf(p.key.value) > rank);
    if (at < 0) at = map.items.length;
    map.items.splice(at, 0, this.doc.createPair(key, node));
  }

  #move(seq, index, by) {
    const to = index + by;
    if (to < 0 || to >= seq.items.length) return index;
    seq.items.splice(to, 0, ...seq.items.splice(index, 1));
    this.#space(seq);
    return to;
  }

  /** A blank line between entries, none before the first. */
  #space(seq) {
    seq.items.forEach((item, i) => (item.spaceBefore = i > 0));
  }
}

/** The YAML library squeezes several blank lines into one. Put them back. */
function keepGaps(before, after) {
  const gaps = new Map();
  let blanks = 0;
  for (const line of before.split(/\r?\n/)) {
    if (!line.trim()) blanks += 1;
    else {
      if (blanks > 1) gaps.set(line.trimEnd(), blanks);
      blanks = 0;
    }
  }
  const out = [];
  for (const line of after.split('\n')) {
    const want = gaps.get(line);
    if (want && out.length && !out.at(-1).trim()) {
      for (let i = 1; i < want; i += 1) out.push('');
      gaps.delete(line);
    }
    out.push(line);
  }
  return out.join('\n');
}

function likeness(a, b) {
  const equal = ['description', 'temps', 'cup', 'pour', 'options'].filter(
    (k) => !isEmpty(a.drink[k]) && JSON.stringify(a.drink[k]) === JSON.stringify(b.drink[k])
  ).length;
  const [x, y] = [a.name.toLowerCase(), b.name.toLowerCase()];
  return equal + (a.at === b.at ? 1 : 0) + (x && y && (x.includes(y) || y.includes(x)) ? 3 : 0);
}

/** What changed between two versions, in a few words each: ["Oat out", "Latte changed"] */
export function describeChanges(beforeText, afterText) {
  if (beforeText === afterText) return [];
  const a = new MenuFile(beforeText).data;
  const b = new MenuFile(afterText).data;
  const json = (v) => JSON.stringify(v);
  const changes = [];

  for (const n of b.out) if (!a.out.some((o) => same(o, n))) changes.push(`${n} out`);
  for (const n of a.out) if (!b.out.some((o) => same(o, n))) changes.push(`${n} back`);

  if (json(a.cafe) !== json(b.cafe)) changes.push('cafe name or tagline changed');

  for (const o of b.options) {
    const old = a.options.find((x) => x.id === o.id);
    if (!old) changes.push(`${o.label || 'new'} choices added`);
    else if (json(old) !== json(o)) changes.push(`${o.label || old.label} choices changed`);
  }
  for (const o of a.options) if (!b.options.some((x) => x.id === o.id)) changes.push(`${o.label} choices removed`);

  const flat = (m) => m.sections.flatMap((s, si) => s.drinks.map((d, di) => ({ at: `${si}.${di}`, section: s.name, name: d.name, drink: d, body: json({ ...d, name: '' }) })));
  const [was, now] = [flat(a), flat(b)];
  const added = now.filter((d) => !was.some((x) => x.name === d.name));
  const removed = was.filter((d) => !now.some((x) => x.name === d.name));
  for (const d of added) {
    // A drink that's gone and a new one that's much the same: it was renamed.
    const best = (from, among) => among.reduce((top, x) => (likeness(from, x) > likeness(from, top) ? x : top), among[0]);
    const old = removed.length ? best(d, removed) : null;
    if (old && likeness(d, old) >= 2 && best(old, added) === d) {
      removed.splice(removed.indexOf(old), 1);
      changes.push(`${old.name} renamed to ${d.name || '(no name)'}`);
    } else changes.push(`${d.name || '(no name)'} added`);
  }
  for (const d of removed) changes.push(`${d.name} removed`);
  for (const d of now) {
    const old = was.find((x) => x.name === d.name);
    if (old && old.body !== d.body) changes.push(`${d.name} changed`);
  }

  const frame = (m) => m.sections.map(({ drinks, ...s }) => s);
  if (json(frame(a)) !== json(frame(b))) changes.push('sections changed');
  else if (!added.length && !removed.length && json(was.map((d) => [d.section, d.name])) !== json(now.map((d) => [d.section, d.name]))) {
    changes.push('drinks reordered');
  }
  return changes.length ? changes : ['small changes'];
}
