import { describe, expect, it } from 'vitest';

import {
  MAX_SESSION_PAGE_SIZE,
  buildCleanSearchString,
  buildLoadoutsFilterUrl,
  buildLoadoutsPageUrl,
  buildSessionLoadoutSearch,
  clampSessionCount,
  parseGameMode,
  parseMinimumGames,
  parseNonNegativePage,
  parsePositivePage,
  parseSessionStatusFilter,
  parseSortBy,
  sanitizeSearchParams,
} from './query-params';

describe('sanitizeSearchParams', () => {
  it('strips repeated leading amp; prefixes and deduplicates single-value keys', () => {
    const clean = sanitizeSearchParams(
      '?minimum=1&amp;amp%3Bamp%3Bpage=2&amp;page=2',
    );
    expect(clean.toString()).toBe('minimum=1&page=2');
  });

  it('drops empty amp; keys and merges distinct teammate values into a single CSV param', () => {
    const clean = sanitizeSearchParams(
      '?teammate=u1&amp;teammate=u2,u1&teammate=u1&amp;=',
    );
    expect(clean.toString()).toBe('teammate=u1%2Cu2');
  });
});

describe('buildCleanSearchString', () => {
  it('returns empty string when input has only malformed empty keys', () => {
    expect(buildCleanSearchString('')).toBe('');
    expect(buildCleanSearchString('?amp;')).toBe('');
    expect(buildCleanSearchString('?minimum=1&amp;page=2')).toBe(
      '?minimum=1&page=2',
    );
  });
});

describe('buildSessionLoadoutSearch', () => {
  it('encodes the session ID and leaves unscoped loadout links clean', () => {
    expect(buildSessionLoadoutSearch('session+1')).toBe(
      '?sessionId=session%2B1',
    );
    expect(buildSessionLoadoutSearch()).toBe('');
  });
});

describe('clampSessionCount', () => {
  it('clamps session count within OpenAPI limit [1, 30]', () => {
    expect(clampSessionCount(10)).toBe(10);
    expect(clampSessionCount(50)).toBe(MAX_SESSION_PAGE_SIZE);
    expect(clampSessionCount(31)).toBe(MAX_SESSION_PAGE_SIZE);
    expect(clampSessionCount(0, 12)).toBe(12);
    expect(clampSessionCount(-5, 12)).toBe(12);
    expect(clampSessionCount(Number.NaN, 12)).toBe(12);
    expect(clampSessionCount(12.9)).toBe(12);
  });
});

describe('page and filter parsers', () => {
  it('parses strict positive integers for 1-indexed pages', () => {
    expect(parsePositivePage('1')).toBe(1);
    expect(parsePositivePage('3')).toBe(3);
    expect(parsePositivePage('0')).toBe(1);
    expect(parsePositivePage('-2')).toBe(1);
    expect(parsePositivePage('1.5')).toBe(1);
    expect(parsePositivePage('Infinity')).toBe(1);
    expect(parsePositivePage('abc')).toBe(1);
    expect(parsePositivePage('9999999999999999999999999')).toBe(1);
    expect(parsePositivePage(null)).toBe(1);
  });

  it('parses strict non-negative integers for 0-indexed search pages', () => {
    expect(parseNonNegativePage('0')).toBe(0);
    expect(parseNonNegativePage('4')).toBe(4);
    expect(parseNonNegativePage('-1')).toBe(0);
    expect(parseNonNegativePage('2.5')).toBe(0);
    expect(parseNonNegativePage('abc')).toBe(0);
    expect(parseNonNegativePage(null)).toBe(0);
  });

  it('validates minimum games against allowlisted UI choices (0, 5, 10, 25, 50)', () => {
    expect(parseMinimumGames('0', 5)).toBe(0);
    expect(parseMinimumGames('5', 5)).toBe(5);
    expect(parseMinimumGames('10', 5)).toBe(10);
    expect(parseMinimumGames('25', 5)).toBe(25);
    expect(parseMinimumGames('50', 5)).toBe(50);
    expect(parseMinimumGames('1', 5)).toBe(5);
    expect(parseMinimumGames('3', 5)).toBe(5);
    expect(parseMinimumGames('100', 5)).toBe(5);
    expect(parseMinimumGames('-1', 5)).toBe(5);
    expect(parseMinimumGames('1.5', 5)).toBe(5);
    expect(parseMinimumGames('abc', 5)).toBe(5);
    expect(parseMinimumGames('', 5)).toBe(5);
    expect(parseMinimumGames(null, 5)).toBe(5);
  });

  it('validates GameMode, SortByOption, and SessionStatusFilter against allowlists', () => {
    expect(parseGameMode('trials')).toBe('trials');
    expect(parseGameMode('bogus')).toBe('allGameModes');
    expect(parseGameMode(null)).toBe('allGameModes');

    expect(parseSortBy('kd_ratio')).toBe('kd_ratio');
    expect(parseSortBy('invalid')).toBe('created_at');
    expect(parseSortBy(null)).toBe('created_at');

    expect(parseSessionStatusFilter('pending')).toBe('pending');
    expect(parseSessionStatusFilter('complete')).toBe('complete');
    expect(parseSessionStatusFilter('bogus')).toBe('all');
    expect(parseSessionStatusFilter(null)).toBe('all');
  });
});

describe('loadouts URL builders', () => {
  it('builds clean pagination URLs without propagating amp;, unknown keys, or invalid minimum values', () => {
    const corrupted =
      '?minimum=0&amp;amp%3Bamp%3Bpage=2&amp;page=2&bogus=123';
    expect(
      buildLoadoutsPageUrl(
        corrupted,
        '/profile/u1/c/c1/loadouts',
        3,
      ),
    ).toBe('?minimum=0&page=3');

    expect(
      buildLoadoutsPageUrl(
        '?minimum=1&amp;page=2',
        '/profile/u1/c/c1/loadouts',
        3,
      ),
    ).toBe('?page=3');

    expect(
      buildLoadoutsPageUrl(
        '?page=2',
        '/profile/u1/c/c1/loadouts',
        1,
      ),
    ).toBe('/profile/u1/c/c1/loadouts');
  });

  it('builds clean filter URLs and resets page', () => {
    expect(
      buildLoadoutsFilterUrl(
        '?page=2&minimum=0&amp;foo=bar',
        '/loadouts',
        'mode',
        'trials',
      ),
    ).toBe('?minimum=0&mode=trials');

    expect(
      buildLoadoutsFilterUrl(
        '?mode=trials',
        '/loadouts',
        'mode',
        'allGameModes',
      ),
    ).toBe('/loadouts');
  });
});
