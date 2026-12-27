import { describe, expect, it } from 'vitest';
import { parseGearFilters } from '~/lib/gear-filters';

import {
  DEFAULT_METRICS_MODE,
  DEFAULT_METRICS_TIME,
  buildCharacterMetricsShareSearch,
  buildLoadoutMetricsShareSearch,
  hasActiveMapTelemetryFilter,
  parseMapTelemetryFilters,
  parseMetricsGameModeFilter,
  parseMetricsTimeFilter,
  writeMapTelemetryFilters,
  writeMetricsGameModeFilter,
  writeMetricsTimeFilter,
} from './metrics-url-filters';

describe('metrics-url-filters', () => {
  describe('time filter parsing and serialization', () => {
    it('defaults to all-time when missing or invalid', () => {
      expect(parseMetricsTimeFilter(new URLSearchParams())).toBe(
        DEFAULT_METRICS_TIME,
      );
      expect(
        parseMetricsTimeFilter(new URLSearchParams('time=not-a-window')),
      ).toBe('all-time');
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams('from=not-a-date&to=2026-10-10T00:00:00Z'),
        ),
      ).toBe('all-time');
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams('from=12345&to=99999'),
        ),
      ).toBe('all-time');
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams(
            'from=2026-10-10T00:00:00Z&to=2026-10-01T00:00:00Z',
          ),
        ),
      ).toBe('all-time');
    });

    it('round-trips preset time windows and omits default all-time', () => {
      const params = new URLSearchParams('kinetic=1001');

      writeMetricsTimeFilter(params, 'one-month');
      expect(params.toString()).toBe('kinetic=1001&time=one-month');
      expect(parseMetricsTimeFilter(params)).toBe('one-month');

      writeMetricsTimeFilter(params, 'all-time');
      expect(params.toString()).toBe('kinetic=1001');
      expect(parseMetricsTimeFilter(params)).toBe('all-time');
    });

    it('round-trips custom ISO date/time ranges and clears preset param', () => {
      const params = new URLSearchParams('time=one-week');
      const start = new Date('2026-10-01T14:30:00.000Z');
      const end = new Date('2026-10-12T22:15:00.000Z');

      writeMetricsTimeFilter(params, { start, end });
      expect(params.get('time')).toBeNull();
      expect(params.get('from')).toBe('2026-10-01T14:30:00Z');
      expect(params.get('to')).toBe('2026-10-12T22:15:00Z');

      const parsed = parseMetricsTimeFilter(params);
      expect(typeof parsed).toBe('object');
      if (typeof parsed !== 'string') {
        expect(parsed.start.toISOString()).toBe(start.toISOString());
        expect(parsed.end.toISOString()).toBe(end.toISOString());
      }

      writeMetricsTimeFilter(params, 'last-6-hours');
      expect(params.get('from')).toBeNull();
      expect(params.get('to')).toBeNull();
      expect(params.get('time')).toBe('last-6-hours');
    });

    it('rejects calendar rollover and out-of-range ISO date/time values while accepting leap day', () => {
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams(
            'from=2026-02-30T00:00:00Z&to=2026-03-05T00:00:00Z',
          ),
        ),
      ).toBe('all-time');
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams(
            'from=2026-02-29T00:00:00Z&to=2026-03-05T00:00:00Z',
          ),
        ),
      ).toBe('all-time');
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams(
            'from=2026-13-01T00:00:00Z&to=2026-13-02T00:00:00Z',
          ),
        ),
      ).toBe('all-time');
      expect(
        parseMetricsTimeFilter(
          new URLSearchParams(
            'from=2026-10-01T25:00:00Z&to=2026-10-02T00:00:00Z',
          ),
        ),
      ).toBe('all-time');

      const leapDay = parseMetricsTimeFilter(
        new URLSearchParams(
          'from=2024-02-29T08:00:00Z&to=2024-03-01T08:00:00Z',
        ),
      );
      expect(typeof leapDay).toBe('object');
      if (typeof leapDay !== 'string') {
        expect(leapDay.start.toISOString()).toBe('2024-02-29T08:00:00.000Z');
        expect(leapDay.end.toISOString()).toBe('2024-03-01T08:00:00.000Z');
      }
    });

    it('preserves existing time params as a safe no-op when writing an inverted or invalid custom range', () => {
      const params = new URLSearchParams(
        'from=2026-10-01T00:00:00Z&to=2026-10-01T00:00:00Z',
      );
      writeMetricsTimeFilter(params, {
        start: new Date('2026-10-01T10:00:00Z'),
        end: new Date('2026-10-01T00:00:00Z'),
      });
      expect(params.get('from')).toBe('2026-10-01T00:00:00Z');
      expect(params.get('to')).toBe('2026-10-01T00:00:00Z');

      const presetParams = new URLSearchParams('time=one-week');
      writeMetricsTimeFilter(presetParams, {
        start: new Date('invalid'),
        end: new Date('2026-10-01T00:00:00Z'),
      });
      expect(presetParams.toString()).toBe('time=one-week');
    });
  });

  describe('game mode filter parsing and serialization', () => {
    it('parses valid game modes and falls back to allGameModes', () => {
      expect(parseMetricsGameModeFilter(new URLSearchParams())).toBe(
        DEFAULT_METRICS_MODE,
      );
      expect(
        parseMetricsGameModeFilter(new URLSearchParams('mode=trials')),
      ).toBe('trials');
      expect(
        parseMetricsGameModeFilter(new URLSearchParams('mode=gambit')),
      ).toBe('allGameModes');
    });

    it('writes non-default mode and omits allGameModes', () => {
      const params = new URLSearchParams();
      writeMetricsGameModeFilter(params, 'competitive');
      expect(params.toString()).toBe('mode=competitive');

      writeMetricsGameModeFilter(params, 'allGameModes');
      expect(params.toString()).toBe('');
    });
  });

  describe('map telemetry filter parsing and serialization', () => {
    it('defaults invalid or missing map params cleanly', () => {
      expect(parseMapTelemetryFilters(new URLSearchParams())).toEqual({
        filter: 'all',
        sortBy: 'count',
        sortDir: 'desc',
        searchQuery: '',
      });

      expect(
        parseMapTelemetryFilters(
          new URLSearchParams(
            'mapFilter=invalid&mapSort=bogus&mapDir=sideways&mapSearch=   ',
          ),
        ),
      ).toEqual({
        filter: 'all',
        sortBy: 'count',
        sortDir: 'desc',
        searchQuery: '',
      });
    });

    it('round-trips non-default map filters and omits defaults', () => {
      const params = new URLSearchParams('mode=trials');
      const custom = {
        filter: 'swap' as const,
        sortBy: 'kd' as const,
        sortDir: 'asc' as const,
        searchQuery: 'Cirrus Plaza',
      };

      writeMapTelemetryFilters(params, custom);
      expect(params.get('mode')).toBe('trials');
      expect(params.get('mapFilter')).toBe('swap');
      expect(params.get('mapSort')).toBe('kd');
      expect(params.get('mapDir')).toBe('asc');
      expect(params.get('mapSearch')).toBe('Cirrus Plaza');
      expect(parseMapTelemetryFilters(params)).toEqual(custom);
      expect(hasActiveMapTelemetryFilter(custom)).toBe(true);

      const defaults = {
        filter: 'all' as const,
        sortBy: 'count' as const,
        sortDir: 'desc' as const,
        searchQuery: '',
      };
      writeMapTelemetryFilters(params, defaults);
      expect(params.toString()).toBe('mode=trials');
      expect(hasActiveMapTelemetryFilter(defaults)).toBe(false);
    });
  });

  describe('canonical share search builders', () => {
    it('strips unsupported gear and arbitrary params from loadout metrics share URLs', () => {
      const search = buildLoadoutMetricsShareSearch(
        new URLSearchParams(
          'time=one-month&mode=trials&kinetic=1001&exotic=2001&mapSort=kd&mapDir=asc&bogus=1',
        ),
      );
      expect(search).toBe('?time=one-month&mode=trials&mapSort=kd&mapDir=asc');
      expect(
        buildLoadoutMetricsShareSearch(
          new URLSearchParams('kinetic=1001&mode=invalid'),
        ),
      ).toBe('');
    });

    it('builds canonical character metrics share search from active validated filters', () => {
      const search = buildCharacterMetricsShareSearch({
        time: 'one-week',
        gameMode: 'competitive',
        gearFilters: {
          kinetic: '1001',
          kineticType: '',
          energy: '',
          energyType: 'Shotgun',
          power: '',
          powerType: '',
          intrinsicFrame: '303032099',
          exoticArmor: '2001',
          traitPerk: 'Kill Clip',
          weaponRoll: '',
        },
        mapFilters: {
          filter: 'strong',
          sortBy: 'winPct',
          sortDir: 'asc',
          searchQuery: 'Javelin',
        },
        weaponFrameSelection: {
          weaponType: 'Hand Cannon',
          frame: 'Aggressive Frame',
        },
      });

      const params = new URLSearchParams(search);
      expect(params.get('time')).toBe('one-week');
      expect(params.get('mode')).toBe('competitive');
      expect(params.get('kinetic')).toBe('1001');
      expect(params.get('energyType')).toBe('Shotgun');
      expect(params.get('intrinsicFrame')).toBe('303032099');
      expect(params.get('exotic')).toBe('2001');
      expect(params.get('perk')).toBe('Kill Clip');
      expect(params.get('mapFilter')).toBe('strong');
      expect(params.get('mapSort')).toBe('winPct');
      expect(params.get('mapDir')).toBe('asc');
      expect(params.get('mapSearch')).toBe('Javelin');
      expect(params.get('weaponType')).toBeNull();
      expect(params.get('weaponFrame')).toBeNull();
      expect(params.get('view')).toBeNull();

      const baselineOnly = buildCharacterMetricsShareSearch({
        time: 'all-time',
        gameMode: 'allGameModes',
        gearFilters: {
          kinetic: '',
          kineticType: '',
          energy: '',
          energyType: '',
          power: '',
          powerType: '',
          intrinsicFrame: '',
          exoticArmor: '',
          traitPerk: '',
          weaponRoll: '',
        },
        mapFilters: {
          filter: 'all',
          sortBy: 'count',
          sortDir: 'desc',
          searchQuery: '',
        },
        showBaseline: true,
      });
      expect(baselineOnly).toBe('?view=all');

      const withGearAndBaseline = buildCharacterMetricsShareSearch({
        time: 'all-time',
        gameMode: 'allGameModes',
        gearFilters: {
          kinetic: '1001',
          kineticType: '',
          energy: '',
          energyType: '',
          power: '',
          powerType: '',
          intrinsicFrame: '',
          exoticArmor: '',
          traitPerk: '',
          weaponRoll: '',
        },
        mapFilters: {
          filter: 'all',
          sortBy: 'count',
          sortDir: 'desc',
          searchQuery: '',
        },
        showBaseline: true,
      });
      expect(withGearAndBaseline).toBe('?kinetic=1001');

      const withRoll = buildCharacterMetricsShareSearch({
        time: 'all-time',
        gameMode: 'allGameModes',
        gearFilters: {
          kinetic: '1001',
          kineticType: '',
          energy: '',
          energyType: '',
          power: '',
          powerType: '',
          intrinsicFrame: '',
          exoticArmor: '',
          traitPerk: 'Kill Clip',
          weaponRoll: '1001:inst-1:101,202',
        },
        mapFilters: {
          filter: 'all',
          sortBy: 'count',
          sortDir: 'desc',
          searchQuery: '',
        },
      });
      const rollParams = new URLSearchParams(withRoll);
      expect(rollParams.get('roll')).toBe('1001:inst-1:101,202');
      expect(rollParams.get('perk')).toBeNull();
    });

    it('shares a weapon breakdown with the active date and mode', () => {
      const search = buildCharacterMetricsShareSearch({
        time: 'one-week',
        gameMode: 'trials',
        gearFilters: parseGearFilters(new URLSearchParams()),
        mapFilters: parseMapTelemetryFilters(new URLSearchParams()),
        weaponFrameSelection: {
          weaponType: 'Hand Cannon',
          frame: 'Aggressive Frame',
        },
      });

      expect(search).toBe(
        '?time=one-week&mode=trials&weaponType=Hand+Cannon&weaponFrame=Aggressive+Frame',
      );
    });
  });
});
