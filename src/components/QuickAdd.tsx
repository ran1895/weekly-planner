import { useEffect, useRef, useState } from 'react';
import { SLOTS_PER_DAY, humanDuration, labelToSlot, slotToLabel, weekdayName } from '../lib/time';
import { usePlanner } from '../state/store';

const Plus = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export function QuickAdd() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [start, setStart] = useState('09:00');
  const [span, setSpan] = useState(2);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    const defaults = usePlanner.getState().quickDefaults();
    setTitle('');
    setDate(defaults.date);
    setStart(slotToLabel(defaults.start));
    setSpan(2);
  };

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    const onDown = (e: PointerEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  const submit = () => {
    const text = title.trim();
    if (!text) return;

    const st = usePlanner.getState();
    const placed = st.addQuick({ title: text, date, start: labelToSlot(start), span });
    if (!placed) return;

    st.showToast(`已添加到 ${weekdayName(placed.date)} ${slotToLabel(placed.start)}`);
    setTitle('');
    // 连续录入时，下一条接在这一条后面
    setStart(slotToLabel(Math.min(placed.start + span, SLOTS_PER_DAY - span)));
    inputRef.current?.focus();
  };

  const maxSpan = Math.max(1, SLOTS_PER_DAY - labelToSlot(start));

  return (
    <div className="quick" ref={rootRef}>
      <button
        className={`icon-btn quick-btn${open ? ' active' : ''}`}
        onClick={() => {
          if (open) {
            setOpen(false);
          } else {
            reset();
            setOpen(true);
          }
        }}
        title="快速新建任务"
        aria-label="快速新建任务"
        aria-expanded={open}
      >
        <Plus />
      </button>

      {open && (
        <div className="quick-pop">
          <input
            ref={inputRef}
            className="quick-input"
            value={title}
            placeholder="任务名，回车添加"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }
            }}
          />

          <div className="quick-row">
            <input
              type="date"
              className="quick-field"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
            <input
              type="time"
              step={1800}
              className="quick-field"
              value={start}
              onChange={(e) => e.target.value && setStart(e.target.value)}
            />
          </div>

          <div className="quick-actions">
            <div className="stepper">
              <button onClick={() => setSpan((v) => Math.max(1, v - 1))} disabled={span <= 1} aria-label="减少半小时">
                −
              </button>
              <span className="stepper-value">{humanDuration(span * 30)}</span>
              <button
                onClick={() => setSpan((v) => Math.min(maxSpan, v + 1))}
                disabled={span >= maxSpan}
                aria-label="增加半小时"
              >
                +
              </button>
            </div>
            <button className="btn primary" onClick={submit} disabled={!title.trim()}>
              添加
            </button>
          </div>

          <div className="quick-hint">回车添加 · 连续录入会自动接在后面</div>
        </div>
      )}
    </div>
  );
}
