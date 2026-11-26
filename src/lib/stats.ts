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
