import type { Block, ColorKey } from './types';
import { SLOTS_PER_DAY, todayKey } from './time';

const COLORS: ColorKey[] = ['work', 'study', 'health', 'rest', 'misc'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const isColor = (v: unknown): v is ColorKey => typeof v === 'string' && COLORS.includes(v as ColorKey);
const uid = () => Math.random().toString(36).slice(2, 10);

export interface Backup {
  format: 'week-planner';
  version: 1;
  exportedAt: string;
  blocks: Block[];
}

export function buildBackup(blocks: Block[]): Backup {
  return {
    format: 'week-planner',
    version: 1,
    exportedAt: new Date().toISOString(),
    blocks: blocks.map((b) => ({ ...b })),
  };
}

/** 触发浏览器下载，返回导出的任务数 */
export function downloadBackup(blocks: Block[]): number {
  const json = JSON.stringify(buildBackup(blocks), null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `week-planner-${todayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return blocks.length;
}

/**
 * 解析备份文件。宽容处理：字段缺失/类型不对的条目直接跳过，id 重复的重新生成，
 * 但只要一条都认不出来就报错，避免「导入了但什么都没发生」。
 */
export function parseBackup(text: string): Block[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('不是合法的 JSON 文件');
  }

  const raw = Array.isArray(data) ? data : (data as { blocks?: unknown } | null)?.blocks;
  if (!Array.isArray(raw)) throw new Error('文件里找不到 blocks 数组');

  const seen = new Set<string>();
  const out: Block[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;

    // date 为空字符串 = 未排期的待办，允许导入
    const date =
      typeof b.date === 'string' && (b.date === '' || DATE_RE.test(b.date)) ? b.date : null;
    if (date === null) continue;

    const rawStart = Math.trunc(Number(b.start));
    if (date !== '' && (!Number.isFinite(rawStart) || rawStart < 0 || rawStart >= SLOTS_PER_DAY)) continue;
    const start = date === '' ? 0 : rawStart;

    let span = Math.trunc(Number(b.span));
    if (!Number.isFinite(span) || span < 1) span = 2;
    span = Math.min(span, SLOTS_PER_DAY - start);

    let id = typeof b.id === 'string' && b.id ? b.id : uid();
    if (seen.has(id)) id = uid();
    seen.add(id);

    out.push({
      id,
      date,
      start,
      span,
      title: typeof b.title === 'string' ? b.title.slice(0, 200) : '',
      color: isColor(b.color) ? b.color : 'work',
      done: b.done === true,
      note: typeof b.note === 'string' && b.note ? b.note.slice(0, 2000) : undefined,
    });
  }

  if (out.length === 0) throw new Error('里面没有可识别的任务');
  return out;
}
