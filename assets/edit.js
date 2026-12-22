// The edit page: forms for everything in menu.yml, a preview, and Publish.
// menu-file.js makes the changes to the file, menu.js checks them (the same check
// GitHub runs), and github.js saves the result as a commit.

import { h } from './dom.js';
import { buildMenu, CUPS, INGREDIENTS, joinAnd, readDrawing } from './menu.js';
import { drawDefs, drawDrink, drawSwatch } from './drawings.js';
import { MenuFile, describeChanges } from './menu-file.js';
import { GitHubFile, read, write } from './github.js';

const $ = (id) => document.getElementById(id);
const repoTag = document.querySelector('meta[name="menu-repo"]');
const github = new GitHubFile({ repo: repoTag.content, branch: repoTag.dataset.branch, path: 'menu.yml' });
const onGitHub = (kind) => `https://github.com/${github.repo}/${kind}/${github.branch}/${github.path}`;

const DRAFT = 'home-cafe:draft';
const TABS = { out: 'Out today', drinks: 'Drinks', choices: 'Choices', cafe: 'Cafe' };
const CUP_NAMES = { latte: 'latte glass', tall: 'tall glass', press: 'French press' };
const LEVELS = { optional: 'If they like', required: 'Must choose', none: 'Not offered' };
const PARTS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

let base; //            { text, sha }: the version on GitHub
let file; //            MenuFile with the edits so far; empty while locked
let past = []; //       earlier versions, for Undo
let typing = null; //   the field being typed in, so a word is one Undo step
let busy = false;
let note = ''; //       last thing that happened, shown while there's nothing to publish
let openDrink = null; //   [section, drink]
let openSection = null; // section whose settings are open

document.body.prepend(drawDefs());
$('undo').addEventListener('click', undo);
$('preview').addEventListener('click', showPreview);
$('publish').addEventListener('click', publish);
addEventListener('hashchange', () => {
  if (!file) return;
  render();
  scrollTo(0, 0);
});
start();

async function start() {
  if (!isSecureContext) return refuse();
  if (!github.token) return lock();
  try {
    await github.check();
  } catch (e) {
    if (e.kind === 'token' || e.kind === 'permission') return lock(e.message);
    // GitHub can't be reached: let the owner edit. Publishing is checked again anyway.
  }
  await openEditor();
}

/** Without HTTPS, others on the network could read the token or change this page. Never ask for it. */
function refuse() {
  const secure = `https://${location.host}${location.pathname}`;
  $('editor').replaceChildren(
    h('div', { class: 'lock' }, [
      h('h2', {}, 'This connection isn’t private'),
      h('p', {}, 'Editing only works over HTTPS, so nobody on the same network can see your GitHub token.'),
      h('p', {}, h('a', { href: secure }, 'Open the secure page')),
    ])
  );
}

/** The page starts here until GitHub confirms that this person can change the menu. */
function lock(problem = '') {
  github.forget();
  file = null;
  $('tabs').hidden = true;
  $('actions').hidden = true;
  $('editor').replaceChildren(
    h('div', { class: 'lock' }, [
      h('h2', {}, 'This page is locked'),
      h('p', {}, `Only people who can change ${github.repo} on GitHub can edit the menu. A token proves that’s you, and you set it up once in each browser you edit from.`),
      ...tokenForm('Unlock', openEditor, problem),
      h('p', {}, h('a', { href: './' }, 'Back to the menu')),
    ])
  );
}

async function openEditor() {
  $('editor').replaceChildren(h('p', { class: 'loading' }, 'Getting the menu…'));
  base = undefined;
  try {
    base = await loadLatest();
    file = new MenuFile(base.text);
  } catch (e) {
    console.error('[edit]', e);
    $('editor').replaceChildren(
      h('div', { class: 'notice', role: 'alert' }, [
        h('p', {}, base ? `menu.yml has a mistake that has to be fixed on GitHub first: ${e.message}` : 'The menu didn’t load. Check your connection and refresh the page.'),
        base ? h('p', {}, h('a', { href: onGitHub('edit') }, 'Open menu.yml on GitHub')) : null,
      ])
    );
    return;
  }

  $('tabs').hidden = false;
  $('actions').hidden = false;
  past = [];
  render();
  restoreDraft();
}

async function loadLatest() {
  try {
    return await github.load();
  } catch (e) {
    // GitHub can't be reached or is limiting requests: start from the live menu.
    const res = await fetch('menu.yml', { cache: 'no-cache' });
    if (!res.ok) throw e;
    return { text: await res.text(), sha: null };
  }
}

// ── Making changes ───────────────────────────────────────────────

/** Every edit goes through here. `field` marks typing: the form isn't redrawn under the cursor. */
function edit(change, field = null) {
  const before = file.toString();
  change(file);
  if (file.toString() === before) return;
  if (!field || field !== typing) past.push(before);
  typing = field;
  note = '';
  saveDraft();
  if (field) refreshActions();
  else render();
}

function undo() {
  if (!past.length) return;
  file = new MenuFile(past.pop());
  typing = null;
  const { sections } = file.data;
  if (openDrink && !sections[openDrink[0]]?.drinks[openDrink[1]]) openDrink = null;
  if (!sections[openSection]) openSection = null;
  saveDraft();
  render();
}

// Unpublished changes survive closing the page.
function saveDraft() {
  const text = file.toString();
  write(DRAFT, text === base.text ? null : JSON.stringify({ text, from: base.text }));
}

function restoreDraft() {
  let draft;
  try {
    draft = JSON.parse(read(DRAFT));
    if (!draft || draft.text === base.text) return write(DRAFT, null);
    new MenuFile(draft.text);
  } catch {
    return write(DRAFT, null);
  }
  const resume = () => {
    past = [base.text]; // Undo goes back to the published menu
    file = new MenuFile(draft.text);
    saveDraft();
    render();
  };
  if (draft.from === base.text) resume();
  else askWhichVersion('The menu changed on GitHub since you last edited it here, and you have changes that aren’t published.', resume, () => write(DRAFT, null));
}

// ── Drawing the page ─────────────────────────────────────────────

const tab = () => (location.hash.slice(1) in TABS ? location.hash.slice(1) : 'out');

function render() {
  if (!file) return; // locked
  const focused = document.activeElement?.dataset?.key;
  $('tabs').replaceChildren(
    ...Object.entries(TABS).map(([id, name]) => h('a', { href: `#${id}`, 'aria-current': id === tab() ? 'page' : null, 'data-key': `tab-${id}` }, name))
  );
  const { errors, warnings } = buildMenu(file.toString());
  const problems = [...errors, ...warnings];
  $('editor').replaceChildren(
    ...(problems.length ? [h('div', { class: 'notice' }, [h('p', {}, errors.length ? 'Fix before publishing:' : 'Worth checking:'), h('ul', {}, problems.map((p) => h('li', {}, p)))])] : []),
    ...{ out: renderOut, drinks: renderDrinks, choices: renderChoices, cafe: renderCafe }[tab()]()
  );
  refreshActions();
  if (focused) document.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function refreshActions() {
  if (!file) return;
  const text = file.toString();
  const [error] = buildMenu(text).errors;
  const changes = describeChanges(base.text, text);
  const status = $('status');
  status.toggleAttribute('data-problem', Boolean(error) && !busy);
  if (busy) status.textContent = 'Publishing…';
  else if (error) status.textContent = error;
  else if (changes.length) status.textContent = `Not published yet: ${changes.join(', ')}`;
  else status.textContent = note || 'No changes yet';
  $('undo').disabled = busy || !past.length;
  $('publish').disabled = busy || Boolean(error) || !changes.length;
}

function renderOut() {
  const { options, sections } = file.data;
  const menu = buildMenu(file.toString()).menu;
  const faded = new Set((menu?.sections ?? []).flatMap((s) => s.drinks.filter((d) => d.out).map((d) => d.name)));
  const needs = sections.flatMap((s) => [...s.needs, ...s.drinks.flatMap((d) => d.needs)]);
  const groups = [
    ['Ingredients', needs],
    ...options.map((o) => [o.label, o.choices]),
    ...sections.map((s) => [`${s.name} drinks`, s.drinks.filter((d) => d.hidden !== true).map((d) => d.name)]),
  ];
  return [
    h('p', { class: 'hint' }, 'Tap anything you’ve run out of. It fades on the menu until you tap it again.'),
    ...groups.map(([title, names]) => {
      const unique = [...new Set(names.filter(Boolean))];
      if (!unique.length) return null;
      return h('section', { class: 'group' }, [
        h('h2', {}, title),
        h('div', { class: 'stock' }, unique.map((name) => {
          const out = file.isOut(name);
          const follows = !out && faded.has(name) && title.endsWith(' drinks');
          return h('button', { type: 'button', class: 'item', 'aria-pressed': String(out), 'data-follows': follows ? '' : null, 'data-key': `out-${title}-${name}`, onclick: () => edit((f) => f.toggleOut(name)) }, [
            h('span', { class: 'item-name' }, name),
            out ? h('span', { class: 'tag' }, 'out') : follows ? h('span', { class: 'tag' }, 'fades too') : null,
          ]);
        })),
      ]);
    }).filter(Boolean),
  ];
}

// ── Drinks ──

function renderDrinks() {
  const { sections, options } = file.data;
  return [
    ...sections.map((section, si) => {
      const open = openSection === si;
      return h('section', { class: 'group' }, [
        h('div', { class: 'group-head' }, [
          h('h2', { id: `s${si}` }, section.name || '(no name)'),
          button(open ? 'Close settings' : 'Section settings', `section-${si}`, () => {
            openSection = open ? null : si;
            render();
          }, { 'aria-expanded': String(open), 'aria-describedby': `s${si}` }),
        ]),
        open ? renderSectionForm(section, si, sections, options) : null,
        h('ul', { class: 'rows', role: 'list' }, section.drinks.map((drink, di) => renderRow(drink, si, di, sections, options))),
        button('Add a drink', `add-${si}`, () => {
          let di;
          edit((f) => {
            di = f.addDrink(si, { name: 'New drink', temps: ['hot'] });
            openDrink = [si, di];
          });
          document.querySelector('[data-key="name"]')?.select();
        }),
      ]);
    }),
    button('Add a section', 'add-section', () => {
      edit((f) => (openSection = f.addSection('New section')));
      document.querySelector('[data-key="section-name"]')?.select();
    }),
  ];
}

function renderSectionForm(section, si, sections, options) {
  return h('div', { class: 'form' }, [
    textField('Section name', section.name, 'section-name', (v) => {
      edit((f) => f.setSection(si, 'name', v), `section-name-${si}`);
      $(`s${si}`).textContent = v || '(no name)';
    }),
    textField('Every drink here needs', section.needs.join(', '), 'section-needs', (v) => edit((f) => f.setSection(si, 'needs', words(v)), `section-needs-${si}`), 'Like Coffee. When it’s out, the whole section fades.'),
    options.length ? h('fieldset', {}, [
      h('legend', {}, 'Choices for every drink here'),
      ...options.map((o) => levelField(o, section.options[o.id] ?? '', { '': 'Not offered', optional: LEVELS.optional, required: LEVELS.required }, `section-level-${o.id}`, (level) => edit((f) => f.setSectionLevel(si, o.id, level)))),
    ]) : null,
    h('div', { class: 'buttons' }, [
      button('Move up', 'section-up', () => edit((f) => (openSection = f.moveSection(si, -1), openDrink = null)), { disabled: si === 0 }),
      button('Move down', 'section-down', () => edit((f) => (openSection = f.moveSection(si, 1), openDrink = null)), { disabled: si === sections.length - 1 }),
      button(section.drinks.length ? `Delete section and its ${section.drinks.length} drink${section.drinks.length === 1 ? '' : 's'}` : 'Delete section', 'section-delete', () => {
        openSection = openDrink = null;
        edit((f) => f.removeSection(si));
      }, { class: 'danger' }),
    ]),
  ]);
}

function renderRow(drink, si, di, sections, options) {
  const open = openDrink?.[0] === si && openDrink?.[1] === di;
  const drawing = readDrawing(drink, drink.temps, '', []);
  const tags = [file.isOut(drink.name) ? 'out' : null, drink.hidden === true ? 'hidden' : null].filter(Boolean);
  return h('li', { class: 'row', 'data-open': open ? '' : null }, [
    h('button', { type: 'button', class: 'row-head', 'aria-expanded': String(open), 'data-key': `row-${si}-${di}`, onclick: () => {
      openDrink = open ? null : [si, di];
      render();
      if (!open) document.querySelector('.row[data-open]')?.scrollIntoView({ block: 'nearest' });
    } }, [
      h('span', { class: 'row-art' }, drawDrink(drawing, drink.temps)),
      h('span', { class: 'row-name' }, drink.name || '(no name)'),
      ...tags.map((t) => h('span', { class: 'tag' }, t)),
      h('span', { class: 'row-more', 'aria-hidden': 'true' }, open ? 'Close' : 'Edit'),
    ]),
    open ? renderDrinkForm(drink, drawing, si, di, sections, options) : null,
  ]);
}

function renderDrinkForm(drink, drawing, si, di, sections, options) {
  const set = (key, value, field) => edit((f) => f.setDrink(si, di, key, value), field && `${field}-${si}-${di}`);
  const move = (by) => edit((f) => (openDrink = [si, f.moveDrink(si, di, by)]));
  const section = sections[si];

  return h('div', { class: 'form' }, [
    textField('Name', drink.name, 'name', (v) => {
      set('name', v.trim(), 'name');
      document.querySelector('.row[data-open] .row-name').textContent = v || '(no name)';
    }),
    textField('Description', drink.description, 'description', (v) => set('description', v.trim(), 'description'), null, true),
    h('fieldset', {}, [
      h('legend', {}, 'Served'),
      h('div', { class: 'checks' }, ['hot', 'iced'].map((t) =>
        check(t === 'hot' ? 'Hot' : 'Iced', drink.temps.includes(t), `temp-${t}`, (on) => set('temps', ['hot', 'iced'].filter((x) => (x === t ? on : drink.temps.includes(x)))))
      )),
    ]),
    h('fieldset', {}, [
      h('legend', {}, 'Cup'),
      h('div', { class: 'cups' }, CUPS.map((cup) =>
        h('label', { class: 'cup-choice' }, [
          input({ type: 'radio', name: 'cup', class: 'visually-hidden', 'data-key': `cup-${cup}`, onchange: () => set('cup', cup) }, { checked: drawing.cup === cup }),
          drawDrink({ ...drawing, cup }, drink.temps),
          h('span', {}, CUP_NAMES[cup] ?? cup),
        ])
      )),
    ]),
    renderPour(drawing.pour, (pour) => set('pour', Object.fromEntries(pour.map((p) => [p.name, p.parts])))),
    options.length ? h('fieldset', {}, [
      h('legend', {}, 'Choices'),
      ...options.map((o) => {
        const inherited = section.options[o.id];
        const levels = inherited && inherited !== 'none'
          ? { '': `As section: ${LEVELS[inherited]?.toLowerCase() ?? inherited}`, ...LEVELS }
          : { '': LEVELS.none, optional: LEVELS.optional, required: LEVELS.required };
        const own = drink.options[o.id] ?? '';
        return levelField(o, own in levels ? own : '', levels, `level-${o.id}`, (level) => edit((f) => f.setDrinkLevel(si, di, o.id, level)));
      }),
    ]) : null,
    textField('Can’t be made without', drink.needs.join(', '), 'needs', (v) => set('needs', words(v), 'needs'), section.needs.length ? `As well as ${joinAnd(section.needs)}. When it’s out, this drink fades.` : 'Like Matcha. When it’s out, this drink fades.'),
    check('Hide from the menu', drink.hidden === true, 'hidden', (on) => set('hidden', on)),
    sections.length > 1 ? selectField('Section', String(si), Object.fromEntries(sections.map((s, i) => [i, s.name])), 'move-to', (to) => edit((f) => (openDrink = [Number(to), f.moveDrinkTo(si, di, Number(to))]))) : null,
    h('div', { class: 'buttons' }, [
      button('Move up', 'up', () => move(-1), { disabled: di === 0 }),
      button('Move down', 'down', () => move(1), { disabled: di === section.drinks.length - 1 }),
      button('Delete drink', 'delete', () => {
        openDrink = null;
        edit((f) => f.removeDrink(si, di));
      }, { class: 'danger' }),
    ]),
  ]);
}

// The layers, listed the way they sit in the cup: top one first.
function renderPour(pour, save) {
  const unused = INGREDIENTS.filter((i) => !pour.some((p) => p.name === i));
  const change = (i, layer) => save(pour.map((p, j) => (j === i ? { ...p, ...layer } : p)));
  return h('fieldset', {}, [
    h('legend', {}, 'What’s in the cup, top to bottom'),
    h('ul', { class: 'layers', role: 'list' }, pour.map((layer, i) => {
      const less = PARTS.findLast((n) => n < layer.parts);
      const more = PARTS.find((n) => n > layer.parts);
      return h('li', { class: 'layer' }, [
        drawSwatch(layer.name),
        select(layer.name, Object.fromEntries([layer.name, ...unused].map((n) => [n, n])), `layer-${i}`, (name) => change(i, { name }), 'Ingredient'),
        h('span', { class: 'parts' }, [
          button('−', `less-${i}`, () => change(i, { parts: less }), { disabled: !less, 'aria-label': `Less ${layer.name}` }),
          h('output', {}, layer.parts === 1 ? '1 part' : `${layer.parts} parts`),
          button('+', `more-${i}`, () => change(i, { parts: more }), { disabled: !more, 'aria-label': `More ${layer.name}` }),
        ]),
        button('Up', `lift-${i}`, () => save(pour.toSpliced(i, 2, pour[i + 1], layer)), { disabled: i === pour.length - 1, 'aria-label': `Move ${layer.name} up` }),
        button('Remove', `drop-${i}`, () => save(pour.toSpliced(i, 1)), { 'aria-label': `Remove ${layer.name}` }),
      ]);
    }).reverse()),
    unused.length ? select('', { '': 'Add a layer on top…', ...Object.fromEntries(unused.map((n) => [n, n])) }, 'add-layer', (name) => name && save([...pour, { name, parts: 1 }]), 'Add a layer on top') : null,
  ]);
}

// ── Choices ──

function renderChoices() {
  const { options, sections } = file.data;
  const uses = (id) => sections.flatMap((s) => s.drinks.filter((d) => ![undefined, 'none'].includes(d.options[id] ?? s.options[id]))).length;
  return [
    h('p', { class: 'hint' }, 'The lists guests pick from. To offer one with a drink, open that drink under Drinks.'),
    ...options.map((o) => {
      const count = uses(o.id);
      return h('section', { class: 'group' }, [
        h('h2', { id: `o-${o.id}` }, o.label),
        h('p', { class: 'hint' }, count ? `Offered with ${count} drink${count === 1 ? '' : 's'}` : 'Not offered with any drink yet'),
        h('div', { class: 'form' }, [
          textField('List name', o.label, `label-${o.id}`, (v) => {
            edit((f) => f.setOptionLabel(o.id, v), `label-${o.id}`);
            $(`o-${o.id}`).textContent = v;
          }),
          h('fieldset', {}, [
            h('legend', {}, 'Choices'),
            ...o.choices.map((c, i) => h('div', { class: 'choice-row' }, [
              input({ type: 'text', 'aria-label': `${o.label} choice ${i + 1}`, 'data-key': `choice-${o.id}-${i}`, oninput: (e) => edit((f) => f.setChoice(o.id, i, e.target.value), `choice-${o.id}-${i}`) }, { value: c }),
              button('Remove', `remove-${o.id}-${i}`, () => edit((f) => f.removeChoice(o.id, i)), { 'aria-label': `Remove ${c}` }),
            ])),
          ]),
          h('div', { class: 'buttons' }, [
            button('Add a choice', `more-${o.id}`, () => {
              edit((f) => f.addChoice(o.id));
              document.querySelector(`[data-key="choice-${CSS.escape(o.id)}-${o.choices.length}"]`)?.focus();
            }),
            button('Delete this list', `delete-${o.id}`, () => edit((f) => f.removeOption(o.id)), { class: 'danger' }),
          ]),
        ]),
      ]);
    }),
    button('Add a list of choices', 'add-option', () => {
      let id;
      edit((f) => {
        id = f.addOption('New list');
        f.addChoice(id, 'First choice');
      });
      document.querySelector(`[data-key="label-${CSS.escape(id)}"]`)?.select();
    }),
  ];
}

// ── Cafe ──

function renderCafe() {
  const { cafe } = file.data;
  return [
    h('section', { class: 'group' }, [
      h('h2', {}, 'Top of the menu'),
      h('div', { class: 'form' }, [
        textField('Name', cafe.name ?? '', 'cafe-name', (v) => edit((f) => f.setCafe('name', v), 'cafe-name')),
        textField('Tagline', cafe.tagline ?? '', 'cafe-tagline', (v) => edit((f) => f.setCafe('tagline', v), 'cafe-tagline'), 'Shown after “Good morning!”'),
      ]),
    ]),
    h('section', { class: 'group' }, [
      h('h2', {}, 'Publishing'),
      h('p', { class: 'hint' }, `This browser is unlocked and can publish to ${github.repo}. Locking it removes the token from here.`),
      h('div', { class: 'buttons' }, [button('Lock this browser', 'lock', () => lock())]),
      h('p', {}, h('a', { href: onGitHub('commits') }, 'Past versions of the menu on GitHub')),
    ]),
  ];
}

// ── Preview and publish ──────────────────────────────────────────

function showPreview() {
  try {
    sessionStorage.setItem('home-cafe:preview', file.toString());
  } catch {
    note = 'This browser is blocking storage, so the preview can’t open.';
    return refreshActions();
  }
  openDialog('Preview', [h('iframe', { src: 'index.html?preview', title: 'Preview of the menu with your changes' })], { class: 'preview' });
}

async function publish() {
  if (busy) return;
  if (!github.token) return askForToken();
  const text = file.toString();
  const message = `Menu: ${describeChanges(base.text, text).join(', ')}`;
  busy = true;
  note = '';
  refreshActions();
  try {
    if (!base.sha) {
      const latest = await github.load();
      if (latest.text !== base.text) throw Object.assign(new Error(), { kind: 'conflict' });
      base = latest;
    }
    base = await github.save(text, base.sha, message.length > 200 ? `${message.slice(0, 199)}…` : message);
    past = [];
    typing = null;
    saveDraft();
    note = 'Published. The live menu updates in about a minute.';
    watchLiveMenu(text);
  } catch (e) {
    await explain(e);
  } finally {
    busy = false;
    render();
  }
}

/** Say so once the published menu is what guests see. */
async function watchLiveMenu(text) {
  for (let tries = 0; tries < 40; tries += 1) {
    await new Promise((done) => setTimeout(done, 6000));
    if (base.text !== text) return;
    const live = await fetch(`menu.yml?${Date.now()}`, { cache: 'no-store' }).then((r) => r.text()).catch(() => '');
    if (live === text) {
      note = 'The live menu is up to date.';
      return refreshActions();
    }
  }
  note = 'Published, but the live menu hasn’t updated yet. Check the Actions page on GitHub.';
  refreshActions();
}

/** Publishing didn't work: say why, and offer the way forward. */
async function explain(e) {
  if (e.kind === 'token' || e.kind === 'permission') {
    github.forget();
    askForToken(e.message);
  } else if (e.kind === 'conflict') {
    await resolveConflict().catch(explain);
  } else {
    console.error('[edit]', e);
    openDialog('Not published', [h('p', {}, e.message), h('p', {}, 'Your changes are saved in this browser.')]);
  }
}

async function resolveConflict() {
  const mine = file.toString();
  const latest = await github.load();
  const theirs = describeChanges(base.text, latest.text);
  askWhichVersion(`The menu was changed on GitHub after you opened it${theirs.length ? ` (${theirs.join(', ')})` : ''}.`, () => {
    base = latest;
    file = new MenuFile(mine);
    saveDraft();
    render();
  }, () => {
    base = latest;
    file = new MenuFile(latest.text);
    past = [mine];
    saveDraft();
    render();
  });
}

function askWhichVersion(why, keepMine, useGitHub) {
  const box = openDialog('Which version do you want?', [
    h('p', {}, why),
    h('p', {}, 'Keeping yours replaces the version on GitHub when you publish.'),
    h('div', { class: 'buttons' }, [
      button('Keep my changes', 'keep-mine', () => { box.close(); keepMine(); }, { class: 'publish' }),
      button('Use the GitHub version', 'use-github', () => { box.close(); useGitHub(); }),
    ]),
  ]);
  // No way past without choosing, so neither version is lost by accident.
  box.querySelector('.dialog-head button').remove();
  box.addEventListener('cancel', (e) => e.preventDefault());
}

/** The token stopped working while editing: ask for another without losing the changes. */
function askForToken(problem = '') {
  const copy = button('Copy menu.yml', 'copy', async () => {
    await navigator.clipboard.writeText(file.toString());
    copy.textContent = 'Copied';
  });
  const box = openDialog('GitHub needs a new token', [
    ...tokenForm('Unlock and publish', () => {
      box.close();
      publish();
    }, problem),
    h('details', {}, [
      h('summary', {}, 'Publish without a token'),
      h('p', {}, 'Copy the file, open it on GitHub, replace everything in it and commit.'),
      h('div', { class: 'buttons' }, [copy, h('a', { class: 'button', href: onGitHub('edit'), target: '_blank', rel: 'noopener' }, 'Open menu.yml on GitHub')]),
    ]),
  ]);
}

function tokenForm(label, onAccepted, problem) {
  const [owner, repo] = github.repo.split('/');
  const newToken = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({
    name: 'Home Cafe menu editor',
    description: `Lets the menu’s edit page save ${github.path}`,
    target_name: owner,
    expires_in: 366,
    contents: 'write',
  })}`;
  const token = input({ type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'github_pat_…', 'aria-label': 'GitHub token' });
  const stay = input({ type: 'checkbox' }, { checked: true });
  const trouble = h('p', { class: 'trouble', role: 'alert' }, problem);
  const submit = h('button', { type: 'submit', class: 'publish' }, label);

  const onsubmit = async (e) => {
    e.preventDefault();
    const value = token.value.trim();
    if (!value) {
      trouble.textContent = 'Paste the token first.';
      return;
    }
    submit.disabled = true;
    trouble.textContent = '';
    try {
      await github.check(value);
      github.remember(value, stay.checked);
      onAccepted();
    } catch (err) {
      trouble.textContent = err.message;
      submit.disabled = false;
    }
  };

  return [
    h('ol', {}, [
      h('li', {}, [h('a', { href: newToken, target: '_blank', rel: 'noopener' }, 'Start a new token on GitHub'), '. The name and permission are filled in.']),
      h('li', {}, ['Under Repository access, pick ', h('b', {}, 'Only select repositories'), `, then ${repo}.`]),
      h('li', {}, ['Tap ', h('b', {}, 'Generate token'), ', copy it and paste it here.']),
    ]),
    h('form', { onsubmit }, [
      token,
      h('label', { class: 'check' }, [stay, 'Stay unlocked in this browser']),
      trouble,
      submit,
    ]),
    h('p', { class: 'hint' }, 'The token goes only to GitHub. On a shared device, untick the box: it’s forgotten when you close the tab.'),
  ];
}

function openDialog(title, children, attrs = {}) {
  const close = button('Close', 'close-dialog', () => box.close());
  const box = h('dialog', { ...attrs, 'aria-label': title }, [h('div', { class: 'dialog-head' }, [h('h2', {}, title), close]), ...children]);
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  return box;
}

// ── Form pieces ──────────────────────────────────────────────────

const words = (v) => v.split(',').map((w) => w.trim()).filter(Boolean);

function button(label, key, onclick, attrs = {}) {
  return h('button', { type: 'button', 'data-key': key, onclick, ...attrs }, label);
}

function input(attrs, props = {}) {
  return Object.assign(h('input', attrs), props);
}

function textField(label, value, key, onInput, hint = null, long = false) {
  const control = long
    ? Object.assign(h('textarea', { rows: 2 }), { value })
    : input({ type: 'text', autocomplete: 'off' }, { value });
  control.dataset.key = key;
  control.addEventListener('input', () => onInput(control.value));
  return h('label', { class: 'field' }, [h('span', { class: 'label' }, label), control, hint ? h('span', { class: 'hint' }, hint) : null]);
}

function check(label, checked, key, onChange) {
  return h('label', { class: 'check' }, [input({ type: 'checkbox', 'data-key': key, onchange: (e) => onChange(e.target.checked) }, { checked }), label]);
}

function select(value, choices, key, onChange, name = null) {
  const el = h('select', { 'data-key': key, 'aria-label': name, onchange: () => onChange(el.value) },
    Object.entries(choices).map(([v, text]) => h('option', { value: v }, text)));
  el.value = value;
  return el;
}

function selectField(label, value, choices, key, onChange) {
  return h('label', { class: 'field' }, [h('span', { class: 'label' }, label), select(value, choices, key, onChange)]);
}

function levelField(option, value, levels, key, onChange) {
  return h('label', { class: 'level' }, [h('span', {}, option.label), select(value, levels, key, onChange)]);
}
