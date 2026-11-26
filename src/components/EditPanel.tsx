import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COLOR_LIST } from '../lib/types';
import { SLOTS_PER_DAY, clamp, humanDuration, labelToSlot, slotToLabel } from '../lib/time';
import { usePlanner } from '../state/store';

export function EditPanel() {
  const editingId = usePlanner((s) => s.editingId);
  const anchor = usePlanner((s) => s.editorAnchor);
  const block = usePlanner((s) => (s.editingId ? s.blocks.find((b) => b.id === s.editingId) : undefined));

  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const updateBlock = usePlanner((s) => s.updateBlock);
  const closeEditor = usePlanner((s) => s.closeEditor);
  const removeBlock = usePlanner((s) => s.removeBlock);
  const duplicateBlock = usePlanner((s) => s.duplicateBlock);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = anchor.x + 14;
    let top = anchor.y + 14;
    if (left + w > window.innerWidth - 10) left = Math.max(10, anchor.x - w - 14);
    if (top + h > window.innerHeight - 10) top = Math.max(10, window.innerHeight - h - 10);
    setPos({ left, top });
  }, [anchor, block?.id]);

  useEffect(() => {
    if (!block) return;
    // 面板第一次渲染时还是 visibility:hidden，等定位完成后再聚焦
    const raf = requestAnimationFrame(() => {
      titleRef.current?.focus();
      titleRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block?.id]);

  useEffect(() => {
    if (!block) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      closeEditor();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [block?.id, closeEditor]);

  if (!block) return null;

  const spanMinutes = block.span * 30;
  const maxSpan = SLOTS_PER_DAY - block.start;

  const setStart = (slot: number) => {
    updateBlock(block.id, { start: clamp(slot, 0, SLOTS_PER_DAY - 1) });
  };

  return (
    <div
      ref={ref}
      className="panel"
      style={{
        left: pos?.left ?? 0,
        top: pos?.top ?? 0,
        visibility: pos ? 'visible' : 'hidden',
      }}
      role="dialog"
      aria-label="编辑任务"
    >
      <div className="panel-head">
        <span className={`panel-dot ${block.color}`} />
        <span className="panel-range">
          {slotToLabel(block.start)} – {slotToLabel(block.start + block.span)}
        </span>
        <button className="panel-close" onClick={closeEditor} aria-label="关闭">
          ×
        </button>
      </div>

      <input
        ref={titleRef}
        className="panel-title"
        value={block.title}
        placeholder="任务名称"
        onChange={(e) => updateBlock(block.id, { title: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') closeEditor();
        }}
      />

      <div className="field-row">
        <span className="field-label">日期</span>
        <input
          type="date"
          className="field-input grow"
          value={block.date}
          onChange={(e) => e.target.value && updateBlock(block.id, { date: e.target.value })}
        />
      </div>

      <div className="field-row">
        <span className="field-label">开始</span>
        <input
          type="time"
          step={1800}
          className="field-input"
          value={slotToLabel(block.start)}
          onChange={(e) => e.target.value && setStart(labelToSlot(e.target.value))}
        />
        <span className="field-label">时长</span>
        <div className="stepper">
          <button onClick={() => updateBlock(block.id, { span: block.span - 1 })} disabled={block.span <= 1} aria-label="减少半小时">
            −
          </button>
          <span className="stepper-value">{humanDuration(spanMinutes)}</span>
          <button onClick={() => updateBlock(block.id, { span: block.span + 1 })} disabled={block.span >= maxSpan} aria-label="增加半小时">
            +
          </button>
        </div>
      </div>

      <div className="field-row">
        <span className="field-label">分类</span>
        <div className="swatches">
          {COLOR_LIST.map((c) => (
            <button
              key={c.key}
              className={`swatch ${c.key}${block.color === c.key ? ' on' : ''}`}
              title={c.label}
              aria-label={c.label}
              onClick={() => updateBlock(block.id, { color: c.key })}
            />
          ))}
        </div>
        <label className="done-toggle">
          <input
            type="checkbox"
            checked={!!block.done}
            onChange={() => usePlanner.getState().toggleDone(block.id)}
          />
          已完成
        </label>
      </div>

      <textarea
        className="panel-note"
        rows={2}
        placeholder="备注"
        value={block.note ?? ''}
        onChange={(e) => updateBlock(block.id, { note: e.target.value })}
      />

      <div className="panel-actions">
        <button
          className="btn ghost"
          onClick={() => {
            duplicateBlock(block.id);
            closeEditor();
          }}
        >
          复制一份
        </button>
        <button
          className="btn danger"
          onClick={() => {
            closeEditor();
            removeBlock(block.id);
          }}
        >
          删除
        </button>
      </div>
    </div>
  );
}
