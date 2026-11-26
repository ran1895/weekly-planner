import { useEffect, useRef, useState } from 'react';
import { downloadBackup, parseBackup } from '../lib/backup';
import { usePlanner } from '../state/store';

const Dots = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

export function DataMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const blocks = usePlanner((s) => s.blocks);
  const showToast = usePlanner((s) => s.showToast);
  const roomy = usePlanner((s) => s.roomy);
  const toggleRoomy = usePlanner((s) => s.toggleRoomy);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onExport = () => {
    const n = downloadBackup(blocks);
    showToast(n > 0 ? `已导出 ${n} 个任务` : '还没有任务可以导出');
    setOpen(false);
  };

  const onPickFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseBackup(await file.text());
      usePlanner.getState().replaceBlocks(parsed);
      showToast(`已导入 ${parsed.length} 个任务 · Ctrl+Z 可撤销`);
    } catch (err) {
      showToast(`导入失败：${err instanceof Error ? err.message : '未知错误'}`);
    }
    setOpen(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const onDemo = () => {
    usePlanner.getState().seedDemo(false);
    showToast('已载入示例数据 · Ctrl+Z 可撤销');
    setOpen(false);
  };

  return (
    <div className="menu" ref={rootRef}>
      <button
        className={`icon-btn${open ? ' active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="更多操作"
        aria-label="更多操作"
      >
        <Dots />
      </button>

      {open && (
        <div className="menu-pop" role="menu">
          <button
            role="menuitem"
            className="menu-item"
            onClick={() => {
              usePlanner.getState().copyPreviousWeek();
              setOpen(false);
            }}
          >
            复制上周
          </button>
          <button role="menuitem" className="menu-item" onClick={toggleRoomy}>
            行高 · {roomy ? '宽松' : '紧凑'}
          </button>
          <div className="menu-sep" />
          <button role="menuitem" className="menu-item" onClick={onExport}>
            导出备份 (.json)
          </button>
          <button role="menuitem" className="menu-item" onClick={() => fileRef.current?.click()}>
            导入备份…
          </button>
          <div className="menu-sep" />
          <button role="menuitem" className="menu-item" onClick={onDemo}>
            载入示例数据
          </button>
          <div className="menu-foot">版本 {__BUILD__}</div>
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => onPickFile(e.target.files?.[0])}
      />
    </div>
  );
}
