import { create } from 'zustand';
import type { Block, ColorKey, Slot } from '../lib/types';
import { SLOTS_PER_DAY, addDays, clamp, parseKey, startOfWeek, todayKey } from '../lib/time';
import { loadState } from '../lib/storage';

export type ViewMode = 'week' | 'day' | 'review';

export interface UndoEntry {
  before: Block[];
  after: Block[];
}

interface EditorAnchor {
  x: number;
  y: number;
}

export interface PlannerState {
  blocks: Block[];
  focusDate: string;
  view: ViewMode;
  weekStartsOn: 0 | 1;
  roomy: boolean;

  selectedId: string | null;
  /** 原地输入标题（仅新建时使用） */
  inlineId: string | null;
  editingId: string | null;
  editorAnchor: EditorAnchor | null;

  undoStack: UndoEntry[];
  redoStack: UndoEntry[];
  /** 未提交的批量编辑快照（拖拽 / 面板编辑期间） */
  tx: Block[] | null;
  demo: boolean;
  toast: { id: number; text: string } | null;

  setView: (v: ViewMode) => void;
  setFocusDate: (d: string) => void;
  shift: (days: number) => void;
  goToday: () => void;
  toggleRoomy: () => void;
  toggleWeekStart: () => void;

  select: (id: string | null) => void;
  createBlock: (date: string, start: Slot, span?: number) => string;
  updateBlock: (id: string, patch: Partial<Block>) => void;
  removeBlock: (id: string) => void;
  toggleDone: (id: string) => void;
  duplicateBlock: (id: string) => void;

  beginTx: () => void;
  endTx: () => void;
  undo: () => void;
  redo: () => void;

  openEditor: (id: string, x: number, y: number) => void;
  closeEditor: () => void;
  setInline: (id: string | null) => void;
  /** 结束新建时的原地输入；标题为空则丢弃这个块 */
  finishInline: (title?: string) => void;

  showToast: (text: string) => void;
  clearToast: () => void;
  /** 整体替换（导入备份），可撤销 */
  replaceBlocks: (blocks: Block[]) => void;
  /** 把当前所看这一周的上一周任务整周复制过来 */
  copyPreviousWeek: () => void;
  /** 往待办池里加一条（date 为空 = 未排期） */
  addPoolTask: (title: string) => void;
  /** 把池子里的任务放到格子上 */
  scheduleTask: (id: string, date: string, start: number) => void;
  /** 放到当前日期的第一个空档 */
  scheduleToNextFree: (id: string) => { date: string; start: number } | null;
  /** 从格子收回池子 */
  unschedule: (id: string) => void;

  seedDemo: (transient?: boolean) => void;
}

const uid = () => Math.random().toString(36).slice(2, 10);
const MAX_UNDO = 50;

/** 找一天里第一个能放下 span 个槽位的空档，从 09:00 开始往后扫 */
function nextFreeSlot(blocks: Block[], date: string, span: number): number {
  const day = blocks.filter((b) => b.date === date);
  const taken = (s: number) => day.some((b) => s < b.start + b.span && b.start < s + span);

  for (let s = 18; s + span <= SLOTS_PER_DAY; s++) {
    if (!taken(s)) return s;
  }
  for (let s = 0; s < 18 && s + span <= SLOTS_PER_DAY; s++) {
    if (!taken(s)) return s;
  }
  return Math.max(0, SLOTS_PER_DAY - span);
}

const persisted = loadState();

export const usePlanner = create<PlannerState>()((set, get) => {
  /** 提交一次变更并记入撤销栈 */
  const commit = (next: Block[], extra: Partial<PlannerState> = {}) => {
    const before = get().blocks;
    if (before === next) return;
    set({
      blocks: next,
      undoStack: [...get().undoStack, { before, after: next }].slice(-MAX_UNDO),
      redoStack: [],
      ...extra,
    });
  };

  return {
    blocks: persisted?.blocks ?? [],
    // 每次打开都落在「当前周」，不沿用上次停留的那一周
    focusDate: todayKey(),
    view: persisted?.view ?? 'week',
    weekStartsOn: persisted?.weekStartsOn ?? 1,
    roomy: persisted?.roomy ?? false,

    selectedId: null,
    inlineId: null,
    editingId: null,
    editorAnchor: null,

    undoStack: [],
    redoStack: [],
    tx: null,
    demo: false,
    toast: null,

    setView: (view) => {
      get().closeEditor();
      set({ view, inlineId: null });
    },
    setFocusDate: (focusDate) => set({ focusDate }),
    shift: (days) => {
      const { view, focusDate } = get();
      set({ focusDate: addDays(focusDate, days * (view === 'week' ? 7 : 1)) });
    },
    goToday: () => set({ focusDate: todayKey() }),
    toggleRoomy: () => set({ roomy: !get().roomy }),
    toggleWeekStart: () => set({ weekStartsOn: get().weekStartsOn === 1 ? 0 : 1 }),

    select: (selectedId) => {
      if (get().selectedId === selectedId) return;
      set({ selectedId });
    },

    createBlock: (date, start, span = 2) => {
      const s = clamp(start, 0, SLOTS_PER_DAY - 1);
      const block: Block = {
        id: uid(),
        date,
        start: s,
        span: clamp(span, 1, SLOTS_PER_DAY - s),
        title: '',
        color: 'work',
      };
      const before = get().blocks;
      set({
        blocks: [...before, block],
        selectedId: block.id,
        inlineId: block.id,
        tx: get().tx ?? before,
      });
      return block.id;
    },

    updateBlock: (id, patch) => {
      const blocks = get().blocks;
      const idx = blocks.findIndex((b) => b.id === id);
      if (idx < 0) return;
      const current = blocks[idx];
      const merged: Block = { ...current, ...patch };
      merged.start = clamp(merged.start, 0, SLOTS_PER_DAY - 1);
      merged.span = clamp(merged.span, 1, SLOTS_PER_DAY - merged.start);
      merged.date = patch.date ?? current.date;

      const next = blocks.slice();
      next[idx] = merged;
      set({ blocks: next });
    },

    removeBlock: (id) => {
      const next = get().blocks.filter((b) => b.id !== id);
      commit(next, {
        selectedId: get().selectedId === id ? null : get().selectedId,
        inlineId: get().inlineId === id ? null : get().inlineId,
        editingId: get().editingId === id ? null : get().editingId,
        editorAnchor: get().editingId === id ? null : get().editorAnchor,
      });
    },

    toggleDone: (id) => {
      const next = get().blocks.map((b) => (b.id === id ? { ...b, done: !b.done } : b));
      commit(next);
    },

    duplicateBlock: (id) => {
      const src = get().blocks.find((b) => b.id === id);
      if (!src) return;
      const copy: Block = { ...src, id: uid() };
      const next = [...get().blocks, copy];
      commit(next, { selectedId: copy.id });
    },

    beginTx: () => {
      if (get().tx) return;
      set({ tx: get().blocks });
    },

    endTx: () => {
      const tx = get().tx;
      if (!tx) return;
      const after = get().blocks;
      set({ tx: null });
      if (JSON.stringify(tx) === JSON.stringify(after)) return;
      set({
        undoStack: [...get().undoStack, { before: tx, after }].slice(-MAX_UNDO),
        redoStack: [],
      });
    },

    undo: () => {
      const stack = get().undoStack;
      const entry = stack[stack.length - 1];
      if (!entry) return;
      set({
        blocks: entry.before,
        undoStack: stack.slice(0, -1),
        redoStack: [...get().redoStack, entry],
        inlineId: null,
        editingId: null,
        editorAnchor: null,
        tx: null,
      });
    },

    redo: () => {
      const stack = get().redoStack;
      const entry = stack[stack.length - 1];
      if (!entry) return;
      set({
        blocks: entry.after,
        redoStack: stack.slice(0, -1),
        undoStack: [...get().undoStack, entry].slice(-MAX_UNDO),
        inlineId: null,
        editingId: null,
        editorAnchor: null,
        tx: null,
      });
    },

    openEditor: (id, x, y) => {
      const s = get();
      if (!s.blocks.some((b) => b.id === id)) return;
      // 幂等：同一个块再次触发只更新锚点，不重建编辑会话
      if (s.editingId === id) {
        set({ editorAnchor: { x, y } });
        return;
      }
      if (s.editingId) get().closeEditor();
      get().beginTx();
      set({
        editingId: id,
        editorAnchor: { x, y },
        selectedId: id,
        inlineId: null,
      });
    },

    closeEditor: () => {
      if (!get().editingId) return;
      set({ editingId: null, editorAnchor: null, selectedId: null });
      get().endTx();
    },

    setInline: (id) => {
      if (get().inlineId === id) return;
      const wasInline = get().inlineId;
      set({ inlineId: id });
      if (wasInline && !id) get().endTx();
    },

    finishInline: (title) => {
      const s = get();
      const id = s.inlineId;
      if (!id) return;
      const block = s.blocks.find((b) => b.id === id);
      set({ inlineId: null });
      if (!block) {
        get().endTx();
        return;
      }
      const text = (title ?? block.title).trim();
      if (!text) {
        const tx = get().tx;
        if (tx) {
          set({ blocks: tx, tx: null, selectedId: null });
        } else {
          get().removeBlock(id);
        }
        return;
      }
      if (text !== block.title) get().updateBlock(id, { title: text });
      get().endTx();
    },

    showToast: (text) => set({ toast: { id: Date.now() + Math.random(), text } }),
    clearToast: () => set({ toast: null }),

    replaceBlocks: (blocks) => {
      commit(blocks, {
        demo: false,
        selectedId: null,
        inlineId: null,
        editingId: null,
        editorAnchor: null,
      });
    },

    addPoolTask: (title) => {
      const text = title.trim();
      if (!text) return;
      const s = get();
      const task: Block = {
        id: uid(),
        date: '', // 空日期 = 在待办池里
        start: 0,
        span: 2,
        title: text.slice(0, 200),
        color: 'misc',
      };
      commit([...s.blocks, task]);
    },

    scheduleTask: (id, date, start) => {
      const s = get();
      const task = s.blocks.find((b) => b.id === id);
      if (!task) return;
      const span = clamp(task.span, 1, SLOTS_PER_DAY);
      const safeStart = clamp(start, 0, SLOTS_PER_DAY - span);
      commit(
        s.blocks.map((b) =>
          b.id === id ? { ...b, date, start: safeStart, span, color: b.color === 'misc' ? 'work' : b.color } : b,
        ),
      );
    },

    scheduleToNextFree: (id) => {
      const s = get();
      const task = s.blocks.find((b) => b.id === id);
      if (!task) return null;
      const weekStart = startOfWeek(s.focusDate, s.weekStartsOn);
      const weekEnd = addDays(weekStart, 6);
      const today = todayKey();
      const date =
        s.view === 'day' ? s.focusDate : today >= weekStart && today <= weekEnd ? today : weekStart;
      const start = nextFreeSlot(s.blocks, date, clamp(task.span, 1, SLOTS_PER_DAY));
      get().scheduleTask(id, date, start);
      return { date, start };
    },

    unschedule: (id) => {
      const s = get();
      if (!s.blocks.some((b) => b.id === id)) return;
      commit(s.blocks.map((b) => (b.id === id ? { ...b, date: '' } : b)));
    },

    copyPreviousWeek: () => {
      const s = get();
      const targetStart = startOfWeek(s.focusDate, s.weekStartsOn);
      const targetEnd = addDays(targetStart, 6);
      const srcStart = addDays(targetStart, -7);
      const srcEnd = addDays(targetStart, -1);

      const src = s.blocks.filter((b) => b.date >= srcStart && b.date <= srcEnd);
      if (src.length === 0) {
        s.showToast('上一周没有可复制的任务');
        return;
      }

      const occupied = s.blocks.filter((b) => b.date >= targetStart && b.date <= targetEnd);
      const next = [...s.blocks];
      let copied = 0;
      let skipped = 0;

      for (const b of src) {
        const date = addDays(b.date, 7);
        // 只跟「目标周原有的」块比冲突：源周内部的重叠要原样保留
        const clash = occupied.some(
          (o) => o.date === date && o.start < b.start + b.span && b.start < o.start + o.span,
        );
        if (clash) {
          skipped += 1;
          continue;
        }
        next.push({ ...b, id: uid(), date, done: false });
        copied += 1;
      }

      if (copied > 0) commit(next);

      if (copied === 0) {
        s.showToast(`上一周 ${src.length} 个任务的位置都已被占用，没有复制`);
      } else if (skipped > 0) {
        s.showToast(`已复制 ${copied} 个，跳过 ${skipped} 个（该时段已有安排）`);
      } else {
        s.showToast(`已复制 ${copied} 个任务 · Ctrl+Z 可撤销`);
      }
    },

    seedDemo: (transient = true) => {
      const mondayOffset = (() => {
        const d = parseKey(todayKey());
        return (d.getDay() + 6) % 7;
      })();
      const monday = addDays(todayKey(), -mondayOffset);
      const add = (
        dayOffset: number,
        start: Slot,
        span: number,
        title: string,
        color: ColorKey,
        done = false,
      ): Block => ({
        id: uid(),
        date: addDays(monday, dayOffset),
        start,
        span,
        title,
        color,
        done,
      });

      const demoBlocks: Block[] = [
        add(0, 18, 1, '晨间跑步', 'health'),
        add(0, 20, 2, '周计划 & 邮件', 'work'),
        add(0, 28, 4, '产品方案撰写', 'work'),
        add(0, 38, 2, '读书：《深度工作》', 'study'),
        add(1, 20, 2, '团队周会', 'work'),
        add(1, 28, 3, '接口联调', 'work'),
        add(1, 34, 2, '健身', 'health'),
        add(1, 35, 2, '复盘笔记', 'study', true), // 与健身重叠，用来看并排布局
        add(2, 18, 2, '写作：技术博客', 'study'),
        add(2, 26, 4, '需求评审', 'work'),
        add(2, 40, 2, '做饭 & 休息', 'rest'),
        add(3, 20, 1, '站会', 'work'),
        add(3, 24, 4, '专注开发', 'work'),
        add(3, 36, 2, '游泳', 'health'),
        add(3, 44, 2, '看剧', 'rest'),
        add(4, 18, 2, '整理本周笔记', 'misc'),
        add(4, 22, 4, '项目交付', 'work'),
        add(4, 36, 2, '朋友聚餐', 'rest'),
        add(5, 20, 2, '家庭早餐', 'rest'),
        add(5, 28, 4, '长距离骑行', 'health'),
        add(5, 40, 3, '自由阅读', 'study'),
        add(6, 22, 3, '下周盘整', 'work'),
        add(6, 34, 2, '冥想 & 散步', 'health'),
      ];

      if (transient) {
        set({ demo: true, blocks: demoBlocks });
      } else {
        commit(demoBlocks, { demo: false });
      }
    },
  };
});
