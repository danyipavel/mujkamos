import { MIN_AGE } from "./common.js";

/** Věk v celých letech k datu `today` (obojí jako YYYY-MM-DD v UTC). */
export function ageOn(birthDate: string, today: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = today.split("-").map(Number) as [number, number, number];
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

export function isAdult(birthDate: string, today: string): boolean {
  return ageOn(birthDate, today) >= MIN_AGE;
}
