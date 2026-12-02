import { useRef, useState } from 'react';
import type { Block } from '../lib/types';
import { clamp, slotToLabel, weekdayName } from '../lib/time';
import { usePlanner } from '../state/store';

interface Props {
  slotH: number;
}

const ArrowDown = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11M7 10l5 5 5-5M4 20h16" />
  </svg>
);

export function TaskPool({ slotH }: Props) {
  const blocks = usePlanner((s) => s.blocks);
  const pooled = blocks.filter((b) => !b.date);

  const [open, setOpen] = useState(true);
  const [draft, setDraft] = useState('');
  const [ghost, setGhost] = useState<{ title: string; x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: string; title: string; x0: number; y0: number; moved: boolean } | null>(null);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    usePlanner.getState().addPoolTask(text);
    setDraft('');
    setOpen(true);
  };

  const onChipDown = (e: React.PointerEvent<HTMLDivElement>, task: Block) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: task.id, title: task.title, x0: e.clientX, y0: e.clientY, moved: false };
  };

  const onChipMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) < 6) return;
    d.moved = true;
    setGhost({ title: d.title, x: e.clientX, y: e.clientY });
  };

  const onChipUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    setGhost(null);
    if (!d.moved) return; // 没拖动就是一次普通点击，什么都不做

    const els = document.elementsFromPoint(e.clientX, e.clientY) as HTMLElement[];
    const col = els.find((el) => el.dataset?.date);
    if (!col) return;

    const date = col.dataset.date!;
    const rect = col.getBoundingClientRect();
    const start = clamp(Math.floor((e.clientY - rect.top) / slotH), 0, 47);

    const st = usePlanner.getState();
    st.scheduleTask(d.id, date, start);
    st.showToast(`已安排到 ${weekdayName(date)} ${slotToLabel(start)}`);
  };

  return (
    <footer className={`pool${open ? '' : ' collapsed'}`} data-pool="1">
      <div className="pool-head">
        <span className="pool-title">待办池</span>
        {pooled.length > 0 && <span className="pool-count">{pooled.length}</span>}
        {pooled.length > 0 && open && <span className="pool-hint">按住拖到上面的格子里安排时间</span>}
        <button className="pool-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? '收起' : '展开'}
        </button>
      </div>

      {open && (
        <div className="pool-row">
          {pooled.length === 0 && <span className="pool-empty">池子是空的 —— 想到什么先扔进来</span>}

          {pooled.map((task) => (
            <div
              key={task.id}
              className="pool-chip"
              onPointerDown={(e) => onChipDown(e, task)}
              onPointerMove={onChipMove}
              onPointerUp={onChipUp}
              onPointerCancel={onChipUp}
            >
              <span className="pool-chip-title">{task.title}</span>
              <button
                className="chip-btn"
                title="安排到当天第一个空档"
                aria-label="安排"
                onClick={() => {
                  const st = usePlanner.getState();
                  const placed = st.scheduleToNextFree(task.id);
                  if (placed) st.showToast(`已安排到 ${weekdayName(placed.date)} ${slotToLabel(placed.start)}`);
                }}
              >
                <ArrowDown />
              </button>
              <button
                className="chip-btn"
                title="删除"
                aria-label="删除"
                onClick={() => usePlanner.getState().removeBlock(task.id)}
              >
                ×
              </button>
            </div>
          ))}

          <input
            className="pool-input"
            value={draft}
            placeholder="+ 添加待办…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              } else if (e.key === 'Escape') {
                e.currentTarget.blur();
              }
            }}
          />
        </div>
      )}

      {ghost && (
        <div className="pool-ghost" style={{ left: ghost.x + 14, top: ghost.y + 14 }}>
          {ghost.title}
        </div>
      )}
    </footer>
  );
}
