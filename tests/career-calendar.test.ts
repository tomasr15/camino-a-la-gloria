import { describe, expect, it } from 'vitest';
import type { Fixture, Result } from '../supabase/functions/_shared/game/model';
import { initialize, publicView } from '../supabase/functions/_shared/game/engine';
import { clubs } from '../supabase/functions/_shared/game/data';
import { calendarFixtures, fixtureDate, monthDays, monthLabel, resultOutcome, shiftMonth } from '../src/lib/career-calendar';

describe('career calendar date projection', () => {
  it('classifies results from the active club perspective at home and away', () => {
    const result = (home: string, away: string, homeGoals: number, awayGoals: number): Result => ({ id: 'fixture', round: 1, home, away, homeGoals, awayGoals });
    expect(resultOutcome(result('club', 'rival', 3, 1), 'club')).toBe('win');
    expect(resultOutcome(result('club', 'rival', 0, 2), 'club')).toBe('loss');
    expect(resultOutcome(result('club', 'rival', 0, 0), 'club')).toBe('draw');
    expect(resultOutcome(result('rival', 'club', 1, 3), 'club')).toBe('win');
    expect(resultOutcome(result('rival', 'club', 4, 2), 'club')).toBe('loss');
    expect(resultOutcome(result('rival', 'club', 0, 0), 'club')).toBe('draw');
    expect(resultOutcome(undefined, 'club')).toBeNull();
    expect(resultOutcome(result('another', 'rival', 2, 0), 'club')).toBeNull();
  });

  it('stably distributes each three-round block across Monday, Friday and Sunday', () => {
    for (const [season, round] of [[1, 1], [2, 9], [3, 14]] as const) {
      const date = fixtureDate(season, round);
      expect(fixtureDate(season, round)).toBe(date);
      expect([0, 1, 5]).toContain(new Date(`${date}T00:00:00Z`).getUTCDay());
    }

    const club = clubs.find(item => item.tier === 'low')!;
    const fixtures = calendarFixtures(publicView(initialize(club.id, 'calendar-dates')));
    expect(fixtures).toHaveLength(14);
    const weekdays = new Set(fixtures.map(fixture => new Date(`${fixture.date}T00:00:00Z`).getUTCDay()));
    expect(weekdays).toEqual(new Set([0, 1, 5]));
    for (let firstRound = 1; firstRound <= 10; firstRound += 3) {
      const block = fixtures.filter(fixture => fixture.round >= firstRound && fixture.round < firstRound + 3);
      expect(new Set(block.map(fixture => new Date(`${fixture.date}T00:00:00Z`).getUTCDay()))).toEqual(new Set([0, 1, 5]));
    }
    const januaryWeekdays = new Set(fixtures.filter(fixture => fixture.date.startsWith('2026-01')).map(fixture => new Date(`${fixture.date}T00:00:00Z`).getUTCDay()));
    expect(januaryWeekdays.size).toBeGreaterThanOrEqual(3);
    const firstMonday = Date.UTC(2026, 0, 5);
    for (const fixture of fixtures) {
      const date = Date.parse(`${fixture.date}T00:00:00Z`);
      const weekday = new Date(date).getUTCDay();
      const monday = date - ((weekday + 6) % 7) * 24 * 60 * 60 * 1000;
      expect(monday).toBe(firstMonday + (fixture.round - 1) * 7 * 24 * 60 * 60 * 1000);
      expect(fixture.date).toBe(fixtureDate(1, fixture.round));
    }
  });

  it('shifts months across year boundaries and creates a Monday-first 42-day grid', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(monthLabel('2026-01')).toBe('Enero de 2026');

    for (const month of ['2026-02', '2028-02', '2026-03', '2026-04', '2026-08']) {
      const days = monthDays(month);
      expect(days).toHaveLength(42);
      expect(new Date(`${days[0].date}T00:00:00Z`).getUTCDay()).toBe(1);
      expect(new Date(`${days[6].date}T00:00:00Z`).getUTCDay()).toBe(0);
      expect(days.filter(day => day.inMonth)).toHaveLength(month === '2028-02' ? 29 : month === '2026-02' ? 28 : new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate());
    }
    expect(monthDays('2028-02').find(day => day.date === '2028-02-29')?.inMonth).toBe(true);
  });

  it('filters the active club and only attaches a fully matching result, including 0–0', () => {
    const fixtures: Fixture[] = [
      { id: 'home', round: 1, home: 'club', away: 'rival-a' },
      { id: 'away', round: 2, home: 'rival-b', away: 'club' },
      { id: 'other', round: 1, home: 'rival-c', away: 'rival-d' },
      { id: 'future', round: 3, home: 'club', away: 'rival-e' },
    ];
    const results: Result[] = [
      { ...fixtures[0], homeGoals: 0, awayGoals: 0 },
      { ...fixtures[1], homeGoals: 2, awayGoals: 1 },
      { ...fixtures[3], round: 4, homeGoals: 5, awayGoals: 0 },
      { ...fixtures[3], home: 'changed-home', homeGoals: 9, awayGoals: 0 },
    ];
    const source = structuredClone({ season: 1, clubId: 'club', calendar: fixtures, results });
    const projected = calendarFixtures(source);

    expect(projected).toHaveLength(3);
    expect(projected.map(fixture => fixture.id)).toEqual(['home', 'away', 'future']);
    expect(projected[0]).toMatchObject({ id: 'home', date: fixtureDate(1, 1), result: { homeGoals: 0, awayGoals: 0 } });
    expect(projected[1]).toMatchObject({ id: 'away', result: { homeGoals: 2, awayGoals: 1 } });
    expect(projected[2].result).toBeUndefined();
    expect(source).toEqual({ season: 1, clubId: 'club', calendar: fixtures, results });
  });

  it('rejects invalid dates and season or round values', () => {
    expect(() => fixtureDate(0, 1)).toThrow(RangeError);
    expect(() => fixtureDate(1, 54)).toThrow(RangeError);
    expect(() => shiftMonth('2026-13', 1)).toThrow(RangeError);
    expect(() => monthDays('not-a-month')).toThrow(RangeError);
  });
});
