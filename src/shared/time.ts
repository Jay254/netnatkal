/*
 * Farm time is Africa/Nairobi: UTC+3 all year, whatever the phone or server is set to.
 * Moments travel as ISO strings; "days" are plain YYYY-MM-DD.
 */
const OFFSET_MS = 3 * 3600_000;

const shifted = (at: Date) => new Date(at.getTime() + OFFSET_MS).toISOString();

/** The day in Nairobi, YYYY-MM-DD. */
export const farmDay = (at = new Date()) => shifted(at).slice(0, 10);

/** For <input type="datetime-local">: YYYY-MM-DDTHH:mm in Nairobi. */
export const toFarmInput = (at = new Date()) => shifted(at).slice(0, 16);

/** The moment an <input type="datetime-local"> value stands for. */
export const fromFarmInput = (value: string) => new Date(`${value}:00+03:00`);

export const formatMoment = (iso: string | Date) =>
  new Date(iso).toLocaleString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export const formatDay = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric" });

/** The moment a day begins in Nairobi. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00+03:00`);

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Early or late in the day, for a guess at which collection this is. */
export const sessionAt = (at = new Date()): "morning" | "afternoon" => (Number(shifted(at).slice(11, 13)) < 13 ? "morning" : "afternoon");
