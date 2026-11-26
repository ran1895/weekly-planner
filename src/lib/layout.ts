import type { Block } from './types';

export interface PositionedBlock {
  block: Block;
  /** 组内列序 */
  col: number;
  /** 组内总列数，用于平分宽度 */
  cols: number;
}

/**
 * 同一天内重叠的时间块并排显示。
 * 先按开始时间扫描出“重叠组”，组内再贪心分配列。
 */
export function layoutDay(blocks: Block[]): PositionedBlock[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || a.span - b.span);
  const result: PositionedBlock[] = [];

  let group: Block[] = [];
  let groupEnd = -1;

  const flush = () => {
    if (group.length === 0) return;
    const columnEnds: number[] = [];
    const columnOf = new Map<string, number>();

    for (const b of group) {
      let col = columnEnds.findIndex((end) => end <= b.start);
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(b.start + b.span);
      } else {
        columnEnds[col] = b.start + b.span;
      }
      columnOf.set(b.id, col);
    }

    const cols = Math.max(columnEnds.length, 1);
    for (const b of group) {
      result.push({ block: b, col: columnOf.get(b.id) ?? 0, cols });
    }
    group = [];
    groupEnd = -1;
  };

  for (const b of sorted) {
    if (group.length > 0 && b.start >= groupEnd) flush();
    group.push(b);
    groupEnd = Math.max(groupEnd, b.start + b.span);
  }
  flush();

  return result;
}
