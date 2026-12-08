import type { Fixture, Result, Playoffs, PlayoffResult } from '../../supabase/functions/_shared/game/model';

// The engine schedules rounds, not real-world dates. This presentation calendar
// starts season 1 in 2026, with one round per week; it never uses wall time.
export const CAREER_CALENDAR_FIRST_YEAR = 2026;
export type CalendarFixture = Fixture & { date: string; result?: Result | PlayoffResult };
export type CalendarDay = { date: string; day: number; inMonth: boolean };
export type CalendarOutcome = 'win' | 'draw' | 'loss';

export function resultOutcome(result: Result | PlayoffResult | undefined, clubId: string): CalendarOutcome | null {
  if (!result || (result.home !== clubId && result.away !== clubId)) return null;
  if ('winner' in result) return result.winner === clubId ? 'win' : 'loss';
  const ownGoals = result.home === clubId ? result.homeGoals : result.awayGoals;
  const rivalGoals = result.home === clubId ? result.awayGoals : result.homeGoals;
  return ownGoals === rivalGoals ? 'draw' : ownGoals > rivalGoals ? 'win' : 'loss';
}

export function fixtureDate(season: number, round: number): string {
  if (!Number.isSafeInteger(season) || season < 1 || season > 7900 || !Number.isSafeInteger(round) || round < 1 || round > 53) {
    throw new RangeError('Temporada o jornada inválida');
  }
  const year = CAREER_CALENDAR_FIRST_YEAR + season - 1;
  const firstMonday = 1 + (8 - new Date(Date.UTC(year, 0, 1)).getUTCDay()) % 7;
  // Balance each three-round block across Monday, Friday and Sunday. A stable
  // shuffle varies their order without accidentally putting a month on one day.
  let hash = Array.from(`${season}:${Math.floor((round - 1) / 3)}`).reduce((value, character) => Math.imul(value ^ character.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const weekdays = [0, 4, 6];
  for (let index = weekdays.length - 1; index > 0; index--) {
    const target = hash % (index + 1);
    [weekdays[index], weekdays[target]] = [weekdays[target], weekdays[index]];
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507) >>> 0;
  }
  const weekdayOffset = weekdays[(round - 1) % 3];
  return new Date(Date.UTC(year, 0, firstMonday + (round - 1) * 7 + weekdayOffset)).toISOString().slice(0, 10);
}

function monthStart(month: string): Date {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0, 4)) < 1000) throw new RangeError('Mes inválido');
  return new Date(`${month}-01T00:00:00Z`);
}

export function shiftMonth(month: string, offset: number): string {
  const start = monthStart(month);
  start.setUTCMonth(start.getUTCMonth() + offset);
  return start.toISOString().slice(0, 7);
}

export function monthDays(month: string): CalendarDay[] {
  const start = monthStart(month);
  const mondayOffset = (start.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(index - mondayOffset + 1);
    const date = day.toISOString().slice(0, 10);
    return { date, day: day.getUTCDate(), inMonth: date.startsWith(month) };
  });
}

export function monthLabel(month: string): string {
  const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(monthStart(month));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function calendarDateLabel(date: string): string {
  return new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

export function calendarFixtures(game: { season: number; clubId: string; calendar: Fixture[]; results: Result[]; playoffs?: Playoffs | null }): CalendarFixture[] {
  return game.calendar.filter(fixture => fixture.home === game.clubId || fixture.away === game.clubId)
    .map(fixture => ({
      ...fixture,
      date: fixtureDate(game.season, fixture.round),
      result: [...game.results, ...(game.playoffs?.results ?? [])].find(result => result.id === fixture.id && result.round === fixture.round && result.home === fixture.home && result.away === fixture.away),
    })).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
