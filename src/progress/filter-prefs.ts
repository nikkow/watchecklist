import { listFiltersKey } from './constants.ts';
import type { Filters, ImportanceFilter, SavedFilters } from './list-types.ts';
import type { ProgressStorage } from './store.ts';

const importanceFilters: readonly string[] = ['all', 'no-optional', 'essential'];

/**
 * Gives the filters a list starts with when nothing is saved.
 *
 * @returns Everything shown.
 */
export function defaultFilters(): SavedFilters {
  return { importance: 'all', hiddenSeries: [], hideWatched: false, crossoversOnly: false };
}

/**
 * Reads the saved filters of one list. Each field is checked on its own, so one bad value
 * falls back to its default without losing the others.
 *
 * @param raw - The stored string, or null when nothing is stored.
 * @param slug - List slug.
 * @returns The list's filters, or the defaults.
 */
export function parseListFilters(raw: string | null, slug: string): SavedFilters {
  const saved = readAll(raw)[slug];
  const fallback = defaultFilters();
  if (typeof saved !== 'object' || saved === null) return fallback;
  const { importance, hiddenSeries, hideWatched, crossoversOnly } = saved as Record<
    string,
    unknown
  >;
  return {
    importance:
      typeof importance === 'string' && importanceFilters.includes(importance)
        ? (importance as ImportanceFilter)
        : fallback.importance,
    hiddenSeries: Array.isArray(hiddenSeries)
      ? hiddenSeries.filter((key): key is string => typeof key === 'string')
      : fallback.hiddenSeries,
    hideWatched: typeof hideWatched === 'boolean' ? hideWatched : fallback.hideWatched,
    crossoversOnly: typeof crossoversOnly === 'boolean' ? crossoversOnly : fallback.crossoversOnly,
  };
}

/**
 * Writes one list's filters into the stored value, keeping the other lists' filters.
 *
 * @param raw - The stored string, or null when nothing is stored.
 * @param slug - List slug.
 * @param filters - The list's current filters.
 * @returns The new string to store.
 */
export function withListFilters(raw: string | null, slug: string, filters: Filters): string {
  const saved: SavedFilters = {
    importance: filters.importance,
    hiddenSeries: [...filters.hiddenSeries],
    hideWatched: filters.hideWatched,
    crossoversOnly: filters.crossoversOnly,
  };
  return JSON.stringify({ ...readAll(raw), [slug]: saved });
}

/**
 * Loads the saved filters of one list.
 *
 * @param storage - Where preferences are kept.
 * @param slug - List slug.
 * @returns The list's filters, or the defaults when unknown or unreadable.
 */
export function loadListFilters(storage: ProgressStorage, slug: string): SavedFilters {
  try {
    return parseListFilters(storage.getItem(listFiltersKey), slug);
  } catch {
    return defaultFilters();
  }
}

/**
 * Remembers the filters of one list.
 *
 * @param storage - Where preferences are kept.
 * @param slug - List slug.
 * @param filters - The list's current filters.
 */
export function saveListFilters(storage: ProgressStorage, slug: string, filters: Filters): void {
  try {
    storage.setItem(
      listFiltersKey,
      withListFilters(storage.getItem(listFiltersKey), slug, filters),
    );
  } catch {
    // The filters then last for this visit only.
  }
}

/**
 * Parses the stored map of filters by list slug.
 *
 * @param raw - The stored string, or null.
 * @returns The map, empty when missing or broken.
 */
function readAll(raw: string | null): Record<string, unknown> {
  if (raw === null) return {};
  try {
    const data: unknown = JSON.parse(raw);
    return typeof data === 'object' && data !== null && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}
