// Draws the menu from menu.yml. All the rules live in menu.js; this file only builds the page.

import { buildMenu, INGREDIENTS } from './menu.js';
import { drawDefs, drawDrink, drawSwatch, drawTemp } from './drawings.js';

const els = {
  menu: document.getElementById('menu'),
  name: document.getElementById('cafe-name'),
  tagline: document.getElementById('cafe-tagline'),
  legend: document.getElementById('legend'),
  tray: document.getElementById('tray'),
};

main();

async function main() {
  let source;
  try {
    const res = await fetch('menu.yml', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`the server answered ${res.status}`);
    source = await res.text();
  } catch (e) {
    console.error('[menu] could not load menu.yml:', e);
    showNotice(['The menu didn’t load. Check your connection and refresh the page.']);
    return;
  }

  const { menu, errors, warnings } = buildMenu(source);
  warnings.forEach((w) => console.warn('[menu]', w));
  errors.forEach((e) => console.error('[menu]', e));

  if (!menu) {
    showNotice(errors);
    return;
  }

  renderMasthead(menu.cafe);
  document.body.prepend(drawDefs());

  const parts = menu.sections
    .filter((section) => section.drinks.some((d) => !d.hidden))
    .map((section) => ({ name: section.name, el: renderSection(section) }));
  if (menu.choices.length) {
    // "Milk & more": named after the first option in menu.yml
    const name = menu.choices[0].label + (menu.choices.length > 1 ? ' & more' : '');
    parts.push({ name, el: renderChoices(name, menu.choices) });
  }
  els.menu.replaceChildren(...parts.map((p) => p.el));
  renderTray(parts);
  els.legend.hidden = menu.stats.out === 0;

  // Errors never reach the live site (GitHub stops the publish), so this
  // only shows up while previewing locally.
  if (errors.length) showNotice(errors, { prepend: true });
}

function renderMasthead(cafe) {
  els.name.textContent = cafe.name;
  document.title = cafe.name;
  els.tagline.textContent = [`${greeting()}!`, cafe.tagline].filter(Boolean).join(' ');
}

function greeting(hour = new Date().getHours()) {
  if (hour >= 4 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function renderSection(section) {
  const drinks = section.drinks.filter((d) => !d.hidden);
  const id = slug(section.name);
  return h('section', { class: 'menu-section', id, 'aria-labelledby': `${id}-title`, style: `--drinks: ${drinks.length}` }, [
    h('div', { class: 'section-head' }, [
      h('h2', { class: 'section-title chalk-grain', id: `${id}-title` }, section.name),
      renderKey(drinks),
    ]),
    h('ul', { class: 'drinks', role: 'list' }, drinks.map(renderDrink)),
    ...section.picks.map((g) =>
      h('div', { class: 'pick' }, [
        h('h3', { class: 'pick-title' }, `Choose your ${g.label.toLowerCase()}`),
        renderChoiceList(g),
      ])
    ),
  ]);
}

// What the textures in the cups mean. Skipped when there's only one to explain.
function renderKey(drinks) {
  const used = new Set(drinks.flatMap((d) => d.drawing.pour.map((p) => p.name)));
  if (used.size < 2) return null;
  return h('ul', { class: 'key', role: 'list', 'aria-hidden': 'true' },
    INGREDIENTS.filter((i) => used.has(i)).map((i) => h('li', {}, [drawSwatch(i), i]))
  );
}

function renderDrink(drink) {
  return h('li', { class: 'drink', 'data-out': drink.out ? '' : null }, [
    h('div', { class: 'drink-art' }, drawDrink(drink.drawing, drink.temps)),
    h('div', { class: 'drink-text' }, [
      h('h3', { class: 'drink-name' }, [
        drink.name,
        drink.out ? h('span', { class: 'visually-hidden' }, ' (out today)') : null,
      ]),
      drink.temps.length ? renderTemps(drink.temps) : null,
      drink.description ? h('p', { class: 'drink-desc' }, drink.description) : null,
      ...drink.asks.map((g) =>
        h('p', { class: 'ask' }, [
          h('a', { href: `#${choiceId(g)}` }, g.required ? `Choose your ${g.label.toLowerCase()}` : `${g.label} if you like`),
        ])
      ),
    ]),
  ]);
}

function renderTemps(temps) {
  return h('p', { class: 'temps' },
    temps.flatMap((t, i) => [i ? ' or ' : null, h('span', { class: 'temp' }, [drawTemp(t), t])])
  );
}

function renderChoices(name, groups) {
  return h('section', { class: 'menu-section choices-section', id: 'choices', 'aria-labelledby': 'choices-title' }, [
    h('div', { class: 'section-head' }, [h('h2', { class: 'section-title chalk-grain', id: 'choices-title' }, name)]),
    ...groups.map((g) =>
      h('div', { class: 'choice-group', id: choiceId(g) }, [
        h('h3', { class: 'choice-label' }, [h('span', { class: 'choice-name' }, g.label), ' ', h('span', { class: 'choice-note' }, g.note)]),
        renderChoiceList(g),
      ])
    ),
  ]);
}

function renderChoiceList(group) {
  return h('ul', { class: 'choices', role: 'list' },
    group.choices.map((c) =>
      h('li', { class: 'choice', 'data-out': c.out ? '' : null }, [
        c.name,
        c.out ? h('span', { class: 'visually-hidden' }, ' (out today)') : null,
      ])
    )
  );
}

const choiceId = (group) => `choice-${slug(group.id)}`;

// ── Chalk tray: one stick of chalk per section, in that section's color ──

function renderTray(parts) {
  if (parts.length < 2) return;
  const links = parts.map(({ name, el }) => h('a', { class: 'chalk', href: `#${el.id}` }, h('span', {}, name)));
  const ledge = h('ul', { role: 'list' }, links.map((a) => h('li', {}, a)));
  els.tray.replaceChildren(ledge);
  els.tray.hidden = false;

  const mark = (isCurrent) => {
    const now = parts.map(isCurrent);
    const only = now.filter(Boolean).length === 1;
    links.forEach((a, i) => {
      a.toggleAttribute('data-current', now[i]);
      if (now[i] && only) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    // With more sections than fit on a phone, keep the current stick in view.
    if (only && ledge.scrollWidth > ledge.clientWidth) {
      const a = links[now.indexOf(true)];
      ledge.scrollLeft = a.offsetParent.offsetLeft + a.offsetLeft - (ledge.clientWidth - a.offsetWidth) / 2;
    }
  };

  // The section being read crosses a line that slides down the screen as you
  // scroll, so the short last section gets its turn at the bottom of the page.
  const follow = () => {
    const room = document.documentElement.scrollHeight - innerHeight;
    const line = innerHeight * (0.3 + 0.5 * (room > 0 ? Math.min(1, scrollY / room) : 0));
    mark(({ el }) => {
      const box = el.getBoundingClientRect();
      return box.top <= line && box.bottom > line;
    });
  };

  // After a tap, the tapped section stays marked until the guest scrolls again.
  let tapped = false;
  let queued = false;
  const onScroll = () => {
    if (tapped || queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!tapped) follow();
    });
  };
  links.forEach((a, i) =>
    a.addEventListener('click', () => {
      tapped = true;
      mark((p) => p === parts[i]);
    })
  );
  for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
    addEventListener(type, () => (tapped = false), { passive: true });
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  follow();

  // A link straight to a section (…/#tea) has to wait until the menu is drawn.
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
}

function showNotice(messages, { prepend = false } = {}) {
  const box = h('div', { class: 'notice', role: 'alert' }, [
    h('p', {}, messages.length > 1 ? 'menu.yml needs a few fixes:' : 'Something needs fixing:'),
    h('ul', {}, messages.map((m) => h('li', {}, m))),
  ]);
  if (messages.length === 1 && !prepend) box.replaceChildren(h('p', {}, messages[0]));
  if (prepend) els.menu.prepend(box);
  else els.menu.replaceChildren(box);
}

/** Tiny element helper: h('p', { class: 'x' }, ['text', child]) */
function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
