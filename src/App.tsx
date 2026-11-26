import { useEffect } from 'react';
import { Toolbar } from './components/Toolbar';
import { TimeGrid } from './components/TimeGrid';
import { DaySidebar } from './components/DaySidebar';
import { EditPanel } from './components/EditPanel';
import { Toast } from './components/Toast';
import { SLOTS_PER_DAY, addDays, clamp, startOfWeek, weekDates } from './lib/time';
import { saveState } from './lib/storage';
import type { Block } from './lib/types';
import { usePlanner } from './state/store';

function nudge(block: Block, dayDelta: number, slotDelta: number) {
  const st = usePlanner.getState();
  st.beginTx();
  st.updateBlock(block.id, {
    date: addDays(block.date, dayDelta),
    start: clamp(block.start + slotDelta, 0, SLOTS_PER_DAY - block.span),
  });
  st.endTx();
}

const Hints = () => (
  <div className="hints">
    <span>双击空格新建</span>
    <span className="hints-dot" />
    <span>拖动移动 · 拖边改时长</span>
    <span className="hints-dot" />
    <span>双击 / 右击 / 长按编辑</span>
  </div>
);

export default function App() {
  const view = usePlanner((s) => s.view);
  const focusDate = usePlanner((s) => s.focusDate);
  const weekStartsOn = usePlanner((s) => s.weekStartsOn);
  const roomy = usePlanner((s) => s.roomy);
  const blocks = usePlanner((s) => s.blocks);
  const demo = usePlanner((s) => s.demo);

  const slotH = roomy ? 30 : 20;
  const dates = view === 'week' ? weekDates(startOfWeek(focusDate, weekStartsOn)) : [focusDate];
  const showHints = blocks.length === 0 && !demo;

  useEffect(() => {
    if (demo) return;
    const timer = window.setTimeout(() => {
      saveState({ version: 1, blocks, focusDate, view, weekStartsOn, roomy });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [blocks, focusDate, view, weekStartsOn, roomy, demo]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      usePlanner.getState().seedDemo();
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      const st = usePlanner.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        st.redo();
        return;
      }
      if (e.key === 'Escape') {
        if (st.editingId) st.closeEditor();
        else if (st.inlineId) st.finishInline();
        else st.select(null);
        return;
      }
      if (typing) return;

      const block = st.blocks.find((b) => b.id === st.selectedId);
      if (!block) return;

      if (mod && key === 'd') {
        e.preventDefault();
        st.duplicateBlock(block.id);
        return;
      }

      switch (e.key) {
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          st.removeBlock(block.id);
          break;
        case 'ArrowUp':
          e.preventDefault();
          nudge(block, 0, -1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          nudge(block, 0, 1);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          nudge(block, -1, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          nudge(block, 1, 0);
          break;
        case 'Enter': {
          e.preventDefault();
          const el = document.querySelector<HTMLElement>(`.block[data-id="${block.id}"]`);
          const rect = el?.getBoundingClientRect();
          st.openEditor(
            block.id,
            rect ? rect.right - 24 : window.innerWidth / 2,
            rect ? rect.top + 12 : window.innerHeight / 2,
          );
          break;
        }
        case 'd':
        case 'D':
          st.toggleDone(block.id);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <Toolbar />
      <main className="main">
        {view === 'week' ? (
          <TimeGrid dates={dates} slotH={slotH} />
        ) : (
          <div className="day-wrap">
            <TimeGrid dates={dates} slotH={slotH} />
            <DaySidebar />
          </div>
        )}
      </main>
      {showHints && <Hints />}
      <EditPanel />
      <Toast />
    </div>
  );
}
