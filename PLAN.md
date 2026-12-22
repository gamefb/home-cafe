# Home Cafe Menu — Project Plan (v3)

A chalkboard-style, data-driven drinks menu for the home coffee bar, served from GitHub Pages on your own domain.
How to edit and publish lives in [README.md](README.md); this file tracks decisions and what's next.

---

## Decisions

| Topic | Decision |
|---|---|
| Name | Home Cafe |
| Editing | One file in the repo: `menu.yml` (no Google Sheet). `edit.html` edits it from a phone and saves it as a commit; no server |
| Personal info | Never on the site: no names, emails, phone numbers or addresses. Edits made on the edit page are signed "Menu editor", not with the owner's name and email |
| Hot or iced | Drinks served both ways are drawn hot; tapping "iced" redraws them over ice |
| Who can edit | Only people with write access to the repo. The edit page is locked until GitHub accepts their token, and GitHub checks it again on every save |
| Beans | One coffee; drinks just `need` Coffee, no bean choice |
| Composition | Options are defined once (`options:`) and offered per section or per drink as `required` / `optional` / `none` |
| Where choices are listed | Once each. An option required by a whole section stays in that section; the rest go in a last section ("Milk & more") that drinks link to |
| Drink drawings | Every drink has a chalk cutaway of its cup, drawn from `cup` and `pour` in `menu.yml`, all to one scale |
| Getting around | A chalk tray along the bottom of the frame, one stick per section in that section's color |
| Out of stock | Listed under `out:`; drinks and choices fade (half-erased chalk), text unchanged, "(out today)" for screen readers |
| Required + all out | A drink whose required option has no choices left fades too (a latte with every milk out) |
| Look | Chalkboard: slate board with chalk dust and smudges, wooden frame, Fredericka the Great + Patrick Hand, a chalk color per section, cup drawn in chalk on load |
| Audience | Guests on phones via your domain (QR code at the bar) |
| Hosting | GitHub Pages (public repo), deployed by GitHub Actions after `menu.yml` passes the checker |

## How it fits together

```
menu.yml ──▶ assets/menu.js (rules) ──▶ assets/app.js + drawings.js (draw the board)
                    │
                    └──▶ scripts/validate.mjs (same rules) ──▶ GitHub Actions: check → publish
```

The page and the checker share `menu.js`, so whatever passes the check is exactly what the page draws.

```
edit.html ──▶ assets/menu-file.js (changes the text) ──▶ assets/menu.js (same check) ──▶ assets/github.js ──▶ commit to main
```

## Status

### Done
- [x] `menu.yml` with starter drinks: Espresso, Americano, Cortado, Flat White, Cappuccino, Latte, French Press, Pot of Tea, Iced Tea, Tea Latte
- [x] Options: Milk, Sweetener, Extras (extra shot), Tea
- [x] Menu rules + checker (typos, unknown options, bad indentation, `out:` names that match nothing)
- [x] Chalkboard page, phone-first, two columns on wide screens, print style
- [x] Docker preview + checker (`docker compose up`, `docker compose run --rm validate`)
- [x] GitHub Actions workflow: check → publish
- [x] Edit page: out today, drinks, choices, preview, publish
- [x] Cutaway drawings on shelves, chalk tray navigation, each list of choices written once

### Next (you)
- [ ] `git init`, create a **public** GitHub repo, push to `main`
- [ ] Settings → Pages → Source: **GitHub Actions**
- [ ] Domain: verify it in account settings, add the DNS record, set the custom domain, enforce HTTPS (README has the steps)
- [ ] Fill in the rest of the menu: more drinks, your real milks, syrups and teas
- [ ] Print a QR code for the bar

## Ideas for later

- Filters on the page: hot, iced, caffeine-free, dairy-free (would need `caffeine:` / `dairy:` fields)
- Seasonal drinks with start and end dates
- A "house favorite" mark on a drink
- Choices with a short note (e.g. Honey: "local")
- Photos per drink
