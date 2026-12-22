// Draws the menu from menu.yml. All the rules live in menu.js; this file only builds the page.

import { h, slug } from './dom.js';
import { buildMenu, INGREDIENTS } from './menu.js';
import { drawDefs, drawDrink, drawSwatch, drawTemp, onIce } from './drawings.js';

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
    source = draft() ?? (await fetchMenu());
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
  els.legend.hidden = !els.menu.querySelector('[data-out]');

  // Errors never reach the live site (GitHub stops the publish), so this
  // only shows up while previewing locally.
  if (errors.length) showNotice(errors, { prepend: true });
}

async function fetchMenu() {
  const res = await fetch('menu.yml', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`the server answered ${res.status}`);
  return res.text();
}

// The edit page shows unpublished changes by opening index.html?preview.
function draft() {
  return new URLSearchParams(location.search).has('preview') ? sessionStorage.getItem('home-cafe:preview') : null;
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
  const both = drink.temps.length > 1;
  const draw = (temp) => (both ? drawDrink(temp === 'iced' ? onIce(drink.drawing) : drink.drawing, [temp]) : drawDrink(drink.drawing, drink.temps));
  const art = h('div', { class: 'drink-art', 'data-both': both ? '' : null }, draw(drink.temps[0]));
  const show = (temp) => {
    art.toggleAttribute('data-switched', true); // steam and ice only move after a tap
    art.replaceChildren(draw(temp));
  };
  return h('li', { class: 'drink', 'data-out': drink.out ? '' : null }, [
    art,
    h('div', { class: 'drink-text' }, [
      h('h3', { class: 'drink-name' }, [
        drink.name,
        drink.out ? h('span', { class: 'visually-hidden' }, ' (out today)') : null,
      ]),
      drink.temps.length ? renderTemps(drink, show) : null,
      drink.description ? h('p', { class: 'drink-desc' }, drink.description) : null,
      ...drink.asks.map((g) =>
        h('p', { class: 'ask' }, [
          h('a', { href: `#${choiceId(g)}` }, g.required ? `Choose your ${g.label.toLowerCase()}` : `${g.label} if you like`),
        ])
      ),
    ]),
  ]);
}

function renderTemps({ name, temps }, show) {
  if (temps.length < 2) {
    return h('p', { class: 'temps' }, temps.map((t) => h('span', { class: 'temp' }, [drawTemp(t), t])));
  }
  // Hot or iced: tap a word to see the drink that way.
  const buttons = temps.map((t, i) =>
    h('button', { type: 'button', class: 'temp', 'aria-pressed': String(i === 0), onclick: (e) => {
      if (e.currentTarget.getAttribute('aria-pressed') === 'true') return;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      show(t);
    } }, [drawTemp(t), h('span', {}, t)])
  );
  return h('div', { class: 'temps', role: 'group', 'aria-label': `${name}, shown` }, [buttons[0], ' or ', buttons[1]]);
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

function choiceId(group) {
  return `choice-${slug(group.id)}`;
}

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

  // The section being read is the last one whose top has passed a line a quarter
  // of the way down the screen. Near the end of the page the line moves down to
  // meet the last sections, which can't scroll up that far.
  const follow = () => {
    const room = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const slide = Math.min(room, innerHeight * 0.55);
    const line = innerHeight * 0.25 + (slide ? innerHeight * 0.55 * Math.max(0, 1 - (room - scrollY) / slide) : 0);
    const tops = parts.map(({ el }) => el.getBoundingClientRect().top);
    const passed = tops.filter((top) => top <= line);
    const current = passed.length ? Math.max(...passed) : Math.min(...tops);
    mark((_, i) => Math.abs(tops[i] - current) < 4); // side by side on wide screens: both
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
  const jumpedTo = (hash) => {
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    const part = parts.find((p) => p.el.contains(target));
    tapped = Boolean(part);
    if (part) mark((p) => p === part);
    else follow();
    return target;
  };
  links.forEach((a) => a.addEventListener('click', () => jumpedTo(a.hash)));
  addEventListener('hashchange', () => jumpedTo(location.hash)); // "Choose your milk", Back
  for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
    addEventListener(type, () => (tapped = false), { passive: true });
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  follow();

  // A link straight to a section (…/#tea) has to wait until the menu is drawn.
  if (location.hash) jumpedTo(location.hash)?.scrollIntoView();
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
