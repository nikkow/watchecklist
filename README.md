<p align="center">
  <img src=".github/assets/banner.png" alt="watchecklist: every episode and film of a shared universe, in the right order" width="100%">
</p>

# watchecklist

Free mobile checklist to watch TV episodes and films in the right order, built for shared
universes with crossovers (episodes from several series interleaved with films).

## Features

- Curated watch orders mixing episodes and films, split into sections.
- One tap to tick an item; an episode shared by several lists is ticked everywhere.
- Filters by type (episode or film), by series and by importance (essential, recommended,
  optional) for a shorter path.
- Short spoiler-free editorial notes.
- French and English.
- Works offline once installed as a PWA.
- No account, no cookies: progress stays on the device; visits are counted anonymously (Matomo, cookieless, opt-out on the About page).

## Architecture

- Static site: [Astro](https://astro.build), strict TypeScript, no backend.
- List pages are pre-rendered for search engines; a small script adds ticking and filters.
- Progress is stored in `localStorage`, keyed by stable item ids (`tv:<id>:sXXeYY`,
  `movie:<id>`) so editing an order never loses ticks.
- Lists are hand-curated YAML files in `data/lists/`, validated at build time.
- Titles and air dates come from TMDB at build time only. They are never committed to this
  repository and the site never calls TMDB from the browser.
- Hosted as static files, deployed by GitHub Actions when a release is published. A monthly run
  rebuilds the latest release to refresh metadata.

## Releasing

Merging to `main` runs the checks but ships nothing: production only runs published releases,
tagged `vMAJOR.MINOR.PATCH`. Bump the minor for a new list or feature, the patch for fixes and
data corrections, the major for a redesign or a break in how the site is used.

```bash
gh release create v1.2.0 --target main --generate-notes
```

- Drafts and pre-releases are not deployed.
- To roll back, deploy an earlier release: `gh workflow run deploy.yml -f tag=v1.1.0`. Follow up
  with a fixed release, since the monthly run always goes back to the latest one.

## Planned layout

```text
src/            Astro site and its browser scripts
data/lists/     curated watch orders (YAML)
scripts/        list tooling, TMDB sync, data validation
```

## Data sources

This product uses the TMDB API but is not endorsed or certified by TMDB.
Metadata shown on the site comes from [The Movie Database](https://www.themoviedb.org) and is
subject to its terms of use.

## Licences

- Code: MIT.
- Curated list data (order, sections, importance, notes) in `data/`: CC BY-SA 4.0.
- TMDB metadata is not part of this repository and is not covered by either licence.
