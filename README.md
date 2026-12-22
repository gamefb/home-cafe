# Home Cafe menu

A chalkboard-style drinks menu for the home coffee bar. Everything on it comes from one file, [`menu.yml`](menu.yml), which you can edit from [a page on the site](#edit-from-the-site).

## Edit from the site

Open [cafe.cwillia.com/edit.html](https://cafe.cwillia.com/edit.html) on your phone or computer and bookmark it. The menu itself doesn't link there.

- **Out today**: tap whatever you've run out of. Tap again when it's back.
- **Drinks**: change, add, move, hide or delete drinks. The cup is redrawn as you change what's in it.
- **Choices**: the milks, sweeteners, teas and any other list guests pick from.
- **Cafe**: the name and tagline.

**Preview** shows the whole menu with your changes. **Publish** saves `menu.yml` to this repository as a commit, and the live menu updates in about a minute. Changes you haven't published stay in that browser until you do.

### Who can change the menu

Only people with write access to this repository. The edit page starts locked, and unlocks with a GitHub token once GitHub confirms the token's account can change this repository. The lock is a courtesy; the real check is GitHub's, which looks at the token on every save. The site has no password or key of its own, so there's nothing in its public files that could let someone in.

The first time you open it in a browser, it walks you through making a token:

1. The link opens GitHub's token page with the name and permission (Contents: Read and write) filled in.
2. Under **Repository access**, pick **Only select repositories**, then this one.
3. Generate it and paste it into the edit page.

This repository is public, so its history is too. Edits from the edit page are signed "Menu editor" to keep your name and email out of it. For edits you make on github.com, tick **Keep my email addresses private** at [github.com/settings/emails](https://github.com/settings/emails).

Treat the token like a password. It's kept in that browser and sent only to GitHub, and the edit page refuses to work without HTTPS (keep **Enforce HTTPS** ticked under Settings → Pages). GitHub can't limit a token to one file: this one could change almost anything in this repository, but nothing outside it. On a shared device, untick **Stay unlocked in this browser**, or tap **Cafe → Lock this browser** when you're done. The token lasts up to a year; when it runs out, the page asks for a new one. Lost your phone? Delete the token at [github.com/settings/personal-access-tokens](https://github.com/settings/personal-access-tokens) and it stops working straight away.

If you fork or rename the repository, change `menu-repo` near the top of `edit.html`.

## Edit the file

Everything the edit page does, you can also do in `menu.yml` by hand. Save, commit and push; the live menu updates in about a minute.

**Mark something as out**: add it under `out:`. It shows faded on the menu with the same text.

```yaml
out:
  - Oat          # oat milk fades everywhere it's offered
  - Cortado      # just this drink fades
  - Coffee       # every drink that needs coffee fades
```

Remove the line when it's back in stock. A latte also fades by itself if every milk is out, because milk is `required` for it.

**Add a drink**: copy a drink block inside the right section and change it.

```yaml
      - name: Mocha
        description: Espresso, chocolate and steamed milk.
        temps: [hot, iced]
        cup: mug
        pour: {chocolate: 0.5, espresso: 1, milk: 2, foam: 0.3}
        options:
          milk: required
```

**Change a drawing**: `cup` picks the shape and `pour` fills it, bottom to top, in parts (`espresso: 1, milk: 3` is one part espresso to three parts milk).

- Cups: `demitasse`, `glass`, `cup`, `mug`, `latte`, `tall`, `press`, `teapot`
- Pours: `espresso`, `coffee`, `tea`, `water`, `milk`, `foam`, `chocolate`

Steam and ice come from `temps`. A drink that's both is drawn hot, and guests can tap *iced* to see it in a tall glass over ice (without the foam). Leave both fields out and the drink gets an empty mug (or a tall glass if it's only iced).

**Add a new option** (toppings, syrups, an extra shot…): define it once under `options:`, then offer it.

```yaml
options:
  toppings:
    label: Toppings
    choices: [Whipped cream, Cinnamon, Cocoa]
```

Offer it to a whole section:

```yaml
  - name: Espresso
    options:
      toppings: optional
```

…or to one drink (`toppings: optional` under that drink's `options:`). Use `required` when the drink can't be made without picking one, and `none` to turn off a section's option for a single drink.

The page decides where the choices are written, so each list appears once. An option that every drink in one section requires (tea) goes in that section. Everything else goes in the last section, which is named after the first option in the file ("Milk & more"), and drinks that need it link there.

**Hide a drink without deleting it**: add `hidden: true`.

## Preview on your computer

With Docker:

```sh
docker compose up                   # menu at http://localhost:8080
docker compose run --rm validate    # check menu.yml for mistakes
```

With Node instead: `npm run validate`, and any static server for the preview (`npx serve .`). Opening `index.html` directly from disk won't work, because browsers block loading `menu.yml` from a `file://` page.

## How publishing works

On every push to `main`, GitHub Actions ([`.github/workflows/pages.yml`](.github/workflows/pages.yml)):

1. **Checks `menu.yml`** with `scripts/validate.mjs`: valid YAML, every option a drink uses is defined, `required`/`optional`/`none` spelled right. It also warns about unknown fields and `out:` names that don't match anything.
2. **Publishes** the site to GitHub Pages, but only if the check passed. A broken edit leaves the current menu live, and GitHub emails you the error.

## First-time setup

1. Create a **public** repository on GitHub (free accounts need public repos for Pages) and push this folder to `main`.
2. Repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push (or run the workflow from the **Actions** tab). The site appears at `https://<username>.github.io/<repo>/`.

### Your own domain

A subdomain like `menu.yourdomain.com` is simplest:

1. In your GitHub **account** settings → **Pages**, add and verify the domain (protects it from being claimed by someone else).
2. At your DNS provider, add `CNAME  menu  →  <username>.github.io`.
3. Repo → **Settings → Pages → Custom domain**: enter `menu.yourdomain.com` and save.
4. Tick **Enforce HTTPS** once it's offered (can take up to a day).

For the bare domain (`yourdomain.com`) use four `A` records instead: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`. Don't use wildcard DNS records for GitHub Pages.

Print a QR code of the final URL and put it on the bar.

## Files

| Path | What it is |
|---|---|
| `menu.yml` | The menu. The only file you normally edit. |
| `index.html` | The menu page |
| `edit.html` | The edit page |
| `assets/menu.js` | Menu rules: where choices are listed, out-of-stock fading. Used by the page and the checker. |
| `assets/app.js` | Draws the menu on the page |
| `assets/drawings.js` | The chalk drawings of the cups |
| `assets/edit.js`, `assets/edit.css` | The edit page's forms and look |
| `assets/menu-file.js` | Changes `menu.yml` without losing comments or layout |
| `assets/github.js` | Loads `menu.yml` from GitHub and saves it back |
| `assets/dom.js` | Small helper both pages use to build themselves |
| `assets/styles.css` | Chalkboard look |
| `assets/fonts/` | Fredericka the Great and Patrick Hand (SIL Open Font License) |
| `assets/vendor/js-yaml.js` | YAML reader for the menu (MIT License) |
| `assets/vendor/yaml.js` | YAML reader and writer for the edit page (ISC License) |
| `scripts/validate.mjs` | The checker |
| `scripts/*.test.mjs` | Tests for the menu rules and the edit page's file changes (`npm test`) |
| `docker-compose.yml` | Local preview and checker |
| `PLAN.md` | Project plan and ideas for later |
