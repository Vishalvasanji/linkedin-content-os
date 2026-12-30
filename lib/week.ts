import type { Weekday } from "./types";

export const WORKFLOW: readonly Weekday[] = [
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"
];

export function getPublishingWeek(now = new Date()): { week: string; monday: Date; dates: Record<Weekday, string> } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "numeric", day: "numeric"
  }).formatToParts(now);
  const part = (key: string) => Number(parts.find(p => p.type === key)?.value);
  const local = new Date(part("year"), part("month") - 1, part("day"));
  const day = local.getDay();
  const daysFromMonday = day === 0 ? 6 : day - 1;
  const monday = new Date(local);
  monday.setDate(local.getDate() - daysFromMonday);

  const thursday = new Date(monday);
  thursday.setDate(monday.getDate() + 3);
  const yearStart = new Date(thursday.getFullYear(), 0, 1);
  const weekNumber = Math.ceil((Math.round((thursday.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  const week = `${thursday.getFullYear()}-W${String(weekNumber).padStart(2, "0")}`;

  const dates = {} as Record<Weekday, string>;
  WORKFLOW.forEach((day, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    dates[day] = toDateOnly(date);
  });
  return { week, monday, dates };
}

export function toDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
