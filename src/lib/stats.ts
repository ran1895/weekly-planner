import type { Block, ColorKey } from './types';
import { COLOR_LIST } from './types';

export const colorLabel = (color: ColorKey) =>
  COLOR_LIST.find((c) => c.key === color)?.label ?? '其他';

export function minutesByColor(blocks: Block[]): { color: ColorKey; minutes: number }[] {
  const map = new Map<ColorKey, number>();
  for (const b of blocks) {
    map.set(b.color, (map.get(b.color) ?? 0) + b.span * 30);
  }
  return [...map.entries()]
    .map(([color, minutes]) => ({ color, minutes }))
    .sort((a, b) => b.minutes - a.minutes);
}

export interface Summary {
  minutes: number;
  doneMinutes: number;
  count: number;
  doneCount: number;
  byColor: { color: ColorKey; minutes: number }[];
}

export function summarize(blocks: Block[]): Summary {
  let minutes = 0;
  let doneMinutes = 0;
  let doneCount = 0;

  for (const b of blocks) {
    const m = b.span * 30;
    minutes += m;
    if (b.done) {
      doneMinutes += m;
      doneCount += 1;
    }
  }

  return {
    minutes,
    doneMinutes,
    count: blocks.length,
    doneCount,
    byColor: minutesByColor(blocks),
  };
}

export interface DayRow {
  date: string;
  minutes: number;
  count: number;
  doneCount: number;
}

/** 按天聚合，日期倒序 */
export function dailyRows(blocks: Block[]): DayRow[] {
  const map = new Map<string, DayRow>();

  for (const b of blocks) {
    let row = map.get(b.date);
    if (!row) {
      row = { date: b.date, minutes: 0, count: 0, doneCount: 0 };
      map.set(b.date, row);
    }
    row.minutes += b.span * 30;
    row.count += 1;
    if (b.done) row.doneCount += 1;
  }

  return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** 给定若干个周一，算每周的总分钟数 */
export function weeklyMinutes(blocks: Block[], weekStarts: string[]): number[] {
  const ends = weekStarts.map(weekStartEnd);
  const totals = weekStarts.map(() => 0);

  for (const b of blocks) {
    if (!b.date) continue;
    for (let i = 0; i < weekStarts.length; i++) {
      if (b.date >= weekStarts[i] && b.date <= ends[i]) {
        totals[i] += b.span * 30;
        break;
      }
    }
  }
  return totals;
}

/** 给定若干个「月初」，算每月的总分钟数 */
export function monthlyMinutes(blocks: Block[], monthStarts: string[]): number[] {
  const index = new Map<string, number>();
  monthStarts.forEach((m, i) => index.set(m.slice(0, 7), i));

  const totals = monthStarts.map(() => 0);
  for (const b of blocks) {
    if (!b.date) continue;
    const i = index.get(b.date.slice(0, 7));
    if (i !== undefined) totals[i] += b.span * 30;
  }
  return totals;
}

const weekStartEnd = (start: string) => {
  const [y, m, d] = start.split('-').map(Number);
  const date = new Date(y, m - 1, d + 6);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
