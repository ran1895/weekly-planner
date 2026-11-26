import { useEffect, useRef, useState } from 'react';
import { slotToLabel, weekdayName } from '../lib/time';
import { usePlanner } from '../state/store';

const Plus = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export function QuickAdd() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();

    const onDown = (e: PointerEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      setOpen(false);
      setText('');
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  const submit = () => {
    const title = text.trim();
    if (!title) return;
    const st = usePlanner.getState();
    const placed = st.addQuick(title);
    if (placed) {
      st.showToast(`已添加到 ${weekdayName(placed.date)} ${slotToLabel(placed.start)}`);
    }
    setText('');
    // 保持打开，方便连续录入
  };

  return (
    <div className="quick" ref={rootRef}>
      <button
        className={`icon-btn quick-btn${open ? ' active' : ''}`}
        onClick={() => setOpen((o) => !o)}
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
            value={text}
            placeholder="输入任务名，回车添加"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                setText('');
              }
            }}
          />
          <div className="quick-hint">回车添加 · Esc 关闭 · 位置不合适可以直接拖</div>
        </div>
      )}
    </div>
  );
}
