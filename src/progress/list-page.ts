import type { Importance } from '../lists/schema.ts';
import { showTitlesKey, storageKey } from './constants.ts';
import { loadListFilters, saveListFilters } from './filter-prefs.ts';
import { isVisible, nextRow } from './list-logic.ts';
import type { Filters, ImportanceFilter, Row } from './list-types.ts';
import {
  emptyProgress,
  loadProgress,
  saveProgress,
  setWatched,
  type ProgressStorage,
} from './store.ts';

/**
 * Brings a pre-rendered list page to life: ticks stored in `localStorage`, filters, progress
 * and the next-up card. Does nothing on pages without a list.
 */
export function startListPage(): void {
  const root = document.querySelector<HTMLElement>('[data-list]');
  if (!root) return;

  const items = [...root.querySelectorAll<HTMLLIElement>('[data-item]')];
  const rows: Row[] = items.map((item) => ({
    id: item.dataset['item'] ?? '',
    series: item.dataset['series'] ?? '',
    importance: (item.dataset['importance'] ?? 'essential') as Importance,
    crossover: item.hasAttribute('data-in-crossover'),
  }));
  const slug = root.dataset['list'] ?? '';
  const storage = browserStorage();
  let progress = storage ? loadProgress(storage) : emptyProgress();
  const saved = storage ? loadListFilters(storage, slug) : null;
  const hiddenSeries = new Set<string>(saved?.hiddenSeries);
  const filters: Filters = {
    importance: saved?.importance ?? 'all',
    hiddenSeries,
    hideWatched: saved?.hideWatched ?? false,
    crossoversOnly: saved?.crossoversOnly ?? false,
  };
  const isWatched = (id: string) => progress.watched[id] === true;
  let showTitles = false;
  const warning = root.querySelector<HTMLElement>('[data-storage-warning]');
  if (warning) warning.hidden = storage !== null;

  function toggle(id: string, watched: boolean): void {
    progress = setWatched(progress, id, watched);
    if (storage && !saveProgress(storage, progress) && warning) warning.hidden = false;
    render();
  }

  function render(): void {
    const next = nextRow(rows, isWatched);
    items.forEach((item, index) => {
      const row = rows[index] as Row;
      const watched = isWatched(row.id);
      item.querySelector('.list-row-check')?.setAttribute('aria-pressed', String(watched));
      item.hidden = !isVisible(row, filters, watched);
      item.toggleAttribute('data-next', row.id === next?.id);
    });
    for (const group of root?.querySelectorAll<HTMLElement>('[data-crossover]') ?? []) {
      group.hidden = [...group.querySelectorAll<HTMLElement>('[data-item]')].every((i) => i.hidden);
    }
    let anyVisible = false;
    for (const section of sections()) {
      const own = [...section.querySelectorAll<HTMLElement>('[data-item]')];
      const watched = own.filter((item) => isWatched(item.dataset['item'] ?? '')).length;
      setText(section.querySelector('[data-section-count]'), `${watched} / ${own.length}`);
      // A section the filters empty disappears, so filtered views stay short.
      section.hidden = own.every((item) => item.hidden);
      anyVisible ||= !section.hidden;
    }
    const noMatch = root?.querySelector<HTMLElement>('[data-no-match]');
    if (noMatch) noMatch.hidden = anyVisible;
    renderProgress();
    renderAside();
    renderNext(next);
  }

  /** Per-series progress and the crossover map, shown in the desktop aside. */
  function renderAside(): void {
    const counts = new Map<string, { watched: number; total: number }>();
    for (const row of rows) {
      const count = counts.get(row.series) ?? { watched: 0, total: 0 };
      count.total += 1;
      if (isWatched(row.id)) count.watched += 1;
      counts.set(row.series, count);
    }
    for (const [key, { watched, total }] of counts) {
      setText(root?.querySelector(`[data-series-count="${key}"]`) ?? null, `${watched} / ${total}`);
      root
        ?.querySelector<HTMLElement>(`[data-series-bar="${key}"]`)
        ?.style.setProperty('--progress', `${(watched / total) * 100}%`);
    }
    let nextFound = false;
    for (const station of root?.querySelectorAll<HTMLElement>('[data-crossover-station]') ?? []) {
      const slug = station.dataset['crossoverStation'] ?? '';
      const own = root?.querySelectorAll<HTMLElement>(
        `[data-crossover-slug="${slug}"] [data-item]`,
      );
      const done = [...(own ?? [])].every((item) => isWatched(item.dataset['item'] ?? ''));
      const state: 'done' | 'next' | 'todo' = done ? 'done' : nextFound ? 'todo' : 'next';
      nextFound ||= state === 'next';
      station.dataset['state'] = state;
      station
        .querySelector('[data-crossover-jump]')
        ?.toggleAttribute('aria-current', state === 'next');
    }
  }

  function renderProgress(): void {
    const watched = rows.filter((row) => isWatched(row.id)).length;
    const bar = root?.querySelector<HTMLElement>('[data-progress]');
    bar?.style.setProperty('--progress', `${(watched / Math.max(rows.length, 1)) * 100}%`);
    bar?.setAttribute('aria-valuenow', String(watched));
    setText(root?.querySelector('[data-progress-label]') ?? null, `${watched} / ${rows.length}`);
  }

  function renderNext(next: Row | null): void {
    const card = root?.querySelector<HTMLElement>('[data-next-card]');
    const done = root?.querySelector<HTMLElement>('[data-all-watched]');
    if (!card || !done) return;
    card.hidden = next === null;
    done.hidden = next !== null;
    const item = next && items[rows.indexOf(next)];
    if (!item) return;
    setText(card.querySelector('[data-next-name]'), item.dataset['name'] ?? '');
    const title = card.querySelector<HTMLElement>('[data-next-title]');
    if (title) {
      title.textContent = item.querySelector('.list-row-title')?.textContent ?? '';
      title.hidden = !showTitles || !title.textContent;
    }
    const hint = card.querySelector<HTMLElement>('[data-next-hint]');
    if (hint) {
      hint.textContent = item.dataset['hint'] ?? '';
      hint.hidden = !item.dataset['hint'];
    }
    const poster = card.querySelector<HTMLImageElement>('img[data-next-poster]');
    const source = item.querySelector<HTMLImageElement>('img.list-row-poster');
    if (poster && source) {
      poster.srcset = source.srcset;
      poster.src = source.src;
    }
  }

  root.addEventListener('click', (event) => {
    const target = event.target as Element;
    const jump = target.closest<HTMLElement>('[data-crossover-jump]');
    if (jump) {
      jumpToCrossover(jump.dataset['crossoverJump'] ?? '');
      return;
    }
    const check = target.closest('.list-row-check');
    const item = check?.closest<HTMLElement>('[data-item]');
    if (item) {
      const id = item.dataset['item'] ?? '';
      toggle(id, !isWatched(id));
      return;
    }
    if (target.closest('[data-next-mark]')) {
      const next = nextRow(rows, isWatched);
      if (next) toggle(next.id, true);
      return;
    }
    const series = target.closest<HTMLElement>('[data-series-filter]');
    if (series) {
      const key = series.dataset['seriesFilter'] ?? '';
      const shown = hiddenSeries.has(key);
      if (shown) hiddenSeries.delete(key);
      else hiddenSeries.add(key);
      filtersChanged();
      return;
    }
    const importance = target.closest<HTMLElement>('[data-importance-filter]');
    if (importance) {
      filters.importance = (importance.dataset['importanceFilter'] ?? 'all') as ImportanceFilter;
      filtersChanged();
      return;
    }
    const toggleSwitch = target.closest<HTMLElement>('[data-switch]');
    const key = toggleSwitch?.dataset['switch'];
    if (key === 'showTitles') {
      setShowTitles(!showTitles);
      if (storage) rememberShowTitles(storage, showTitles);
      render();
      return;
    }
    if (toggleSwitch && (key === 'hideWatched' || key === 'crossoversOnly')) {
      filters[key] = !filters[key];
      filtersChanged();
      if (key === 'crossoversOnly') openCrossoverSections();
    }
  });

  /** Applies a filter change to the controls and the rows, and remembers it for this list. */
  function filtersChanged(): void {
    syncFilterControls();
    render();
    if (storage) saveListFilters(storage, slug, filters);
  }

  /** Sets every filter control's pressed state from the filters. */
  function syncFilterControls(): void {
    // The same series filter shows as chips on phones and in the aside on desktop.
    for (const button of root?.querySelectorAll<HTMLElement>('[data-series-filter]') ?? []) {
      const shown = !hiddenSeries.has(button.dataset['seriesFilter'] ?? '');
      button.setAttribute('aria-pressed', String(shown));
    }
    for (const button of root?.querySelectorAll<HTMLElement>('[data-importance-filter]') ?? []) {
      const pressed = button.dataset['importanceFilter'] === filters.importance;
      button.setAttribute('aria-pressed', String(pressed));
    }
    for (const key of ['hideWatched', 'crossoversOnly'] as const) {
      root
        ?.querySelector(`[data-switch="${key}"]`)
        ?.setAttribute('aria-pressed', String(filters[key]));
    }
  }

  /** Crossovers sit in many sections: open those left so the blocks show at once. */
  function openCrossoverSections(): void {
    if (!filters.crossoversOnly) return;
    for (const section of sections()) if (!section.hidden) section.open = true;
  }

  // Another tab ticked something: follow it.
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey || !storage) return;
    progress = loadProgress(storage);
    render();
  });

  const filtersPanel = root.querySelector<HTMLElement>('[data-filters]');
  if (filtersPanel) filtersPanel.hidden = false;
  const aside = root.querySelector<HTMLElement>('[data-aside]');
  if (aside) aside.hidden = false;
  setShowTitles(storage !== null && readShowTitles(storage));
  syncFilterControls();
  render();
  openSectionOf(nextRow(rows, isWatched));
  openCrossoverSections();

  /** Shows or hides every episode title; titles can spoil, so they start hidden. */
  function setShowTitles(show: boolean): void {
    showTitles = show;
    root?.toggleAttribute('data-show-titles', show);
    root?.querySelector('[data-switch="showTitles"]')?.setAttribute('aria-pressed', String(show));
  }

  /** Opens the section of a crossover and brings its first block into view. */
  function jumpToCrossover(slug: string): void {
    const block = root?.querySelector<HTMLElement>(`[data-crossover-slug="${slug}"]`);
    const section = block?.closest('details');
    if (!block || !section) return;
    section.open = true;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    block.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function sections(): HTMLDetailsElement[] {
    return [...(root?.querySelectorAll<HTMLDetailsElement>('[data-section]') ?? [])];
  }

  function openSectionOf(row: Row | null): void {
    const item = row && items[rows.indexOf(row)];
    const section = (item ?? items[0])?.closest('details');
    if (section) section.open = true;
  }
}

/**
 * Returns `localStorage`, or null when the browser refuses it (some private modes, blocked
 * site data), so the page still works for the current visit.
 */
function browserStorage(): ProgressStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Replaces an element's text when the element exists.
 *
 * @param element - Target element.
 * @param text - New text.
 */
function setText(element: Element | null, text: string): void {
  if (element) element.textContent = text;
}

/**
 * Reads whether the viewer chose to see episode titles.
 *
 * @param storage - Where preferences are kept.
 * @returns Whether titles are shown; false when unknown or unreadable.
 */
function readShowTitles(storage: ProgressStorage): boolean {
  try {
    return storage.getItem(showTitlesKey) === 'true';
  } catch {
    return false;
  }
}

/**
 * Remembers whether the viewer wants to see episode titles.
 *
 * @param storage - Where preferences are kept.
 * @param show - The viewer's choice.
 */
function rememberShowTitles(storage: ProgressStorage, show: boolean): void {
  try {
    storage.setItem(showTitlesKey, String(show));
  } catch {
    // The choice then lasts for this visit only.
  }
}
