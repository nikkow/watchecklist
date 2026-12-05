import { describe, expect, it } from 'vitest';
import { listFiltersKey } from './constants';
import {
  defaultFilters,
  loadListFilters,
  parseListFilters,
  saveListFilters,
  withListFilters,
} from './filter-prefs';
import type { Filters } from './list-types';
import type { ProgressStorage } from './store';

function memoryStorage(): ProgressStorage & { values: Record<string, string> } {
  const values: Record<string, string> = {};
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
}

const failingStorage: ProgressStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

const filters: Filters = {
  importance: 'essential',
  hiddenSeries: new Set(['tv:1412']),
  hideWatched: true,
  crossoversOnly: true,
};

describe('parseListFilters', () => {
  it.each([
    ['nothing stored', null],
    ['broken JSON', '{'],
    ['an array', '[]'],
    ['another list only', JSON.stringify({ other: { importance: 'essential' } })],
  ])('gives the defaults for %s', (_, raw) => {
    expect(parseListFilters(raw, 'arrowverse')).toEqual(defaultFilters());
  });

  it('keeps valid fields and resets bad ones', () => {
    const raw = JSON.stringify({
      arrowverse: { importance: 'nope', hiddenSeries: ['tv:1412', 3], hideWatched: true },
    });
    expect(parseListFilters(raw, 'arrowverse')).toEqual({
      importance: 'all',
      hiddenSeries: ['tv:1412'],
      hideWatched: true,
      crossoversOnly: false,
    });
  });
});

describe('withListFilters', () => {
  it('round-trips a list and keeps the others', () => {
    const raw = withListFilters(
      JSON.stringify({ other: { hideWatched: true } }),
      'arrowverse',
      filters,
    );
    expect(parseListFilters(raw, 'arrowverse')).toEqual({
      importance: 'essential',
      hiddenSeries: ['tv:1412'],
      hideWatched: true,
      crossoversOnly: true,
    });
    expect(parseListFilters(raw, 'other').hideWatched).toBe(true);
  });
});

describe('loadListFilters and saveListFilters', () => {
  it('saves under the preferences key and loads back', () => {
    const storage = memoryStorage();
    saveListFilters(storage, 'arrowverse', filters);
    expect(storage.values[listFiltersKey]).toBeDefined();
    expect(loadListFilters(storage, 'arrowverse').importance).toBe('essential');
  });

  it('survives a storage that refuses access', () => {
    expect(() => saveListFilters(failingStorage, 'arrowverse', filters)).not.toThrow();
    expect(loadListFilters(failingStorage, 'arrowverse')).toEqual(defaultFilters());
  });
});
