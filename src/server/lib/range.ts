import { HttpError } from './http';

const isDay = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

export function readDay(value: string, field = 'day') {
  if (!isDay(value)) throw new HttpError(422, 'Choose a day', field);
  return value;
}

/** The days asked for in an address (`?from=&to=`), both included. At most about a year. */
export function range(query: { from?: string; to?: string }, defaultFrom: string, defaultTo: string) {
  const from = readDay(query.from || defaultFrom, 'from');
  const to = readDay(query.to || defaultTo, 'to');
  if (from > to) throw new HttpError(422, 'The first day must come before the last', 'from');
  if (Date.parse(to) - Date.parse(from) > 366 * 86_400_000) throw new HttpError(422, 'Choose a year or less', 'from');
  return { from, to };
}
