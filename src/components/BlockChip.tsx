import { useRef, useState } from 'react';
import type { Block } from '../lib/types';
import { SLOTS_PER_DAY, clamp, slotToLabel } from '../lib/time';
import { usePlanner } from '../state/store';

interface Props {
  block: Block;
  col: number;
  cols: number;
  slotH: number;
}

type Mode = 'idle' | 'pending' | 'move' | 'resize-top' | 'resize-bottom' | 'longpress';

type DropTarget = { kind: 'grid'; date: string; start: number } | { kind: 'pool' };

interface Gesture {
  mode: Mode;
  pid: number;
  x0: number;
  y0: number;
  lastX: number;
  lastY: number;
  base: Block;
  grabSlot: number;
  timer: number | null;
  target: DropTarget | null;
}

const cx = (...parts: (string | false | undefined | null)[]) => parts.filter(Boolean).join(' ');

/** 拖动时高亮待办池 */
const setPoolActive = (on: boolean) => {
  document.querySelector('.pool')?.classList.toggle('drop-active', on);
};

export function BlockChip({ block, col, cols, slotH }: Props) {
  const inline = usePlanner((s) => s.inlineId === block.id);
  const selected = usePlanner((s) => s.selectedId === block.id);
  const [offset, setOffset] = useState<{ dx: number; dy: number } | null>(null);
  const gesture = useRef<Gesture | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 2 || inline) return;
    e.stopPropagation();

    const el = e.currentTarget;
    const handle = (e.target as HTMLElement).closest('[data-handle]')?.getAttribute('data-handle');
    const rect = el.getBoundingClientRect();

    gesture.current = {
      mode: handle ? (handle === 'top' ? 'resize-top' : 'resize-bottom') : 'pending',
      pid: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      base: { ...block },
      grabSlot: (e.clientY - rect.top) / slotH,
      timer: null,
      target: null,
    };

    el.setPointerCapture(e.pointerId);

    if (handle) usePlanner.getState().beginTx();

    if (e.pointerType !== 'mouse') {
      const g = gesture.current;
      g.timer = window.setTimeout(() => {
        if (g.mode === 'pending') {
          g.mode = 'longpress';
          usePlanner.getState().openEditor(block.id, g.lastX, g.lastY);
        }
      }, 500);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    g.lastX = e.clientX;
    g.lastY = e.clientY;

    if (g.mode === 'pending') {
      if (Math.abs(e.clientX - g.x0) + Math.abs(e.clientY - g.y0) <= 5) return;
      if (g.timer) window.clearTimeout(g.timer);
      g.mode = 'move';
      usePlanner.getState().beginTx();
    }

    if (g.mode === 'move') {
      setOffset({ dx: e.clientX - g.x0, dy: e.clientY - g.y0 });

      const els = document.elementsFromPoint(e.clientX, e.clientY) as HTMLElement[];

      // 拖到底部待办池 = 收回未排期
      if (els.some((el) => el.dataset?.pool === '1')) {
        g.target = { kind: 'pool' };
        setPoolActive(true);
        return;
      }
      setPoolActive(false);

      const colEl = els.find((el) => el.dataset?.date);
      if (!colEl) {
        g.target = null;
        return;
      }
      const rect = colEl.getBoundingClientRect();
      const start = clamp(
        Math.round((e.clientY - rect.top) / slotH - g.grabSlot),
        0,
        SLOTS_PER_DAY - g.base.span,
      );
      g.target = { kind: 'grid', date: colEl.dataset.date!, start };
      return;
    }

    const dySlots = Math.round((e.clientY - g.y0) / slotH);
    const st = usePlanner.getState();

    if (g.mode === 'resize-bottom') {
      st.updateBlock(block.id, { span: clamp(g.base.span + dySlots, 1, SLOTS_PER_DAY - g.base.start) });
      return;
    }

    if (g.mode === 'resize-top') {
      const end = g.base.start + g.base.span;
      const start = clamp(g.base.start + dySlots, 0, end - 1);
      st.updateBlock(block.id, { start, span: end - start });
    }
  };

  const finish = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    if (g.timer) window.clearTimeout(g.timer);

    const st = usePlanner.getState();

    if (g.mode === 'move') {
      if (g.target?.kind === 'pool') {
        if (g.base.date !== '') st.updateBlock(block.id, { date: '' });
      } else if (
        g.target?.kind === 'grid' &&
        (g.target.date !== g.base.date || g.target.start !== g.base.start)
      ) {
        st.updateBlock(block.id, { date: g.target.date, start: g.target.start });
      }
      st.endTx();
    } else if (g.mode === 'resize-top' || g.mode === 'resize-bottom') {
      st.endTx();
    }

    setPoolActive(false);
    gesture.current = null;
    setOffset(null);

    const el = e.currentTarget;
    if (el.hasPointerCapture?.(g.pid)) el.releasePointerCapture(g.pid);
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inline) usePlanner.getState().openEditor(block.id, e.clientX, e.clientY);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    usePlanner.getState().openEditor(block.id, e.clientX, e.clientY);
  };

  const timeLabel = `${slotToLabel(block.start)}–${slotToLabel(block.start + block.span)}`;

  return (
    <div
      className={cx(
        'block',
        block.color,
        selected && 'selected',
        block.done && 'done',
        block.span === 1 && 'thin',
        offset !== null && 'dragging',
      )}
      style={{
        top: block.start * slotH + 1,
        height: block.span * slotH - 2,
        left: `calc(${(col / cols) * 100}% + 2px)`,
        width: `calc(${100 / cols}% - 4px)`,
        transform: offset ? `translate(${offset.dx}px, ${offset.dy}px)` : undefined,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      onContextMenu={onContextMenu}
      onDoubleClick={onDoubleClick}
      // 只有键盘 Tab 聚焦才选中（鼠标点击不选中，避免误触）
      onFocus={(e) => {
        if (e.currentTarget.matches(':focus-visible')) usePlanner.getState().select(block.id);
      }}
      data-id={block.id}
      tabIndex={0}
      role="button"
      aria-label={`${block.title || '未命名'} ${timeLabel}`}
    >
      <span className="block-bar" />
      <div className="block-body">
        {inline ? (
          <input
            className="block-input"
            autoFocus
            defaultValue={block.title}
            placeholder="做什么？"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onBlur={(e) => usePlanner.getState().finishInline(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                usePlanner.getState().finishInline(e.currentTarget.value);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                usePlanner.getState().finishInline('');
              }
            }}
          />
        ) : (
          <>
            <div className="block-title">{block.title || '未命名'}</div>
            {block.span >= 2 && <div className="block-time">{timeLabel}</div>}
          </>
        )}
      </div>
      <span className="handle handle-top" data-handle="top" />
      <span className="handle handle-bottom" data-handle="bottom" />
    </div>
  );
}
