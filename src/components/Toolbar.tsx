import { addDays, isoWeek, monthDay, shortMonthDay, startOfWeek, weekdayName } from '../lib/time';
import { DataMenu } from './DataMenu';
import { usePlanner } from '../state/store';

const Icon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

export function Toolbar() {
  const view = usePlanner((s) => s.view);
  const focusDate = usePlanner((s) => s.focusDate);
  const weekStartsOn = usePlanner((s) => s.weekStartsOn);
  const roomy = usePlanner((s) => s.roomy);
  const canUndo = usePlanner((s) => s.undoStack.length > 0);
  const canRedo = usePlanner((s) => s.redoStack.length > 0);

  const setView = usePlanner((s) => s.setView);
  const shift = usePlanner((s) => s.shift);
  const goToday = usePlanner((s) => s.goToday);
  const toggleRoomy = usePlanner((s) => s.toggleRoomy);
  const undo = usePlanner((s) => s.undo);
  const redo = usePlanner((s) => s.redo);

  const weekStart = startOfWeek(focusDate, weekStartsOn);
  const weekEnd = addDays(weekStart, 6);

  const periodMain = view === 'week' ? `${shortMonthDay(weekStart)} – ${shortMonthDay(weekEnd)}` : monthDay(focusDate);
  const periodSub =
    view === 'week'
      ? `${focusDate.slice(0, 4)} 年 · 第 ${isoWeek(weekStart)} 周`
      : `${weekdayName(focusDate)} · ${focusDate.slice(0, 4)} 年`;

  return (
    <header className="toolbar">
      <div className="brand">
        <span className="brand-mark" />
        <span className="brand-name">周计划</span>
      </div>

      {view !== 'review' && (
        <>
          <div className="toolbar-nav">
            <button
              className="icon-btn"
              onClick={() => shift(-1)}
              title={view === 'week' ? '上一周' : '前一天'}
              aria-label="上一页"
            >
              <Icon d="M15 5l-7 7 7 7" />
            </button>
            <button className="btn ghost" onClick={goToday}>
              今天
            </button>
            <button
              className="icon-btn"
              onClick={() => shift(1)}
              title={view === 'week' ? '下一周' : '后一天'}
              aria-label="下一页"
            >
              <Icon d="M9 5l7 7-7 7" />
            </button>
          </div>

          <button
            className="btn ghost copy-btn"
            onClick={() => usePlanner.getState().copyPreviousWeek()}
            title="把上一周的任务整周复制到当前显示的这一周"
          >
            <Icon d="M8 8V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2M6 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" />
            复制上周
          </button>
        </>
      )}

      <div className="period">
        <span className="period-main">{view === 'review' ? '回顾' : periodMain}</span>
        <span className="period-sub">{view === 'review' ? '时间花在哪了' : periodSub}</span>
      </div>

      <div className="toolbar-right">
        <div className="seg" role="tablist" aria-label="视图">
          <button
            role="tab"
            aria-selected={view === 'week'}
            className={view === 'week' ? 'on' : ''}
            onClick={() => setView('week')}
          >
            周
          </button>
          <button
            role="tab"
            aria-selected={view === 'day'}
            className={view === 'day' ? 'on' : ''}
            onClick={() => setView('day')}
          >
            日
          </button>
          <button
            role="tab"
            aria-selected={view === 'review'}
            className={view === 'review' ? 'on' : ''}
            onClick={() => setView('review')}
          >
            回顾
          </button>
        </div>

        <button
          className={`btn ghost density-btn${roomy ? ' active' : ''}`}
          onClick={toggleRoomy}
          title={roomy ? '切换为紧凑行高' : '切换为宽松行高'}
        >
          {roomy ? '宽松' : '紧凑'}
        </button>

        <div className="toolbar-tools">
          <button className="icon-btn" onClick={undo} disabled={!canUndo} title="撤销 Ctrl+Z" aria-label="撤销">
            <Icon d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-4" />
          </button>
          <button className="icon-btn" onClick={redo} disabled={!canRedo} title="重做 Ctrl+Shift+Z" aria-label="重做">
            <Icon d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h4" />
          </button>
        </div>

        <DataMenu />
      </div>
    </header>
  );
}
