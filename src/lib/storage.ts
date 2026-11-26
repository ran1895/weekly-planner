import type { Block } from './types';
import type { ViewMode } from '../state/store';

const KEY = 'week-planner.v1';

export interface Persisted {
  version: 1;
  blocks: Block[];
  focusDate: string;
  view: ViewMode;
  weekStartsOn: 0 | 1;
  roomy: boolean;
}

export function loadState(): Persisted | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Persisted;
    if (!data || data.version !== 1 || !Array.isArray(data.blocks)) return null;
    return data;
  } catch {
    return null;
  }
}

export function saveState(data: Persisted) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 存储已满或被禁用时静默失败，不影响使用 */
  }
}
