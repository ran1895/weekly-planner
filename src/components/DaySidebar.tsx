import { colorLabel, minutesByColor } from '../lib/stats';
import { humanDuration, monthDay, weekdayName } from '../lib/time';
import { usePlanner } from '../state/store';

export function DaySidebar() {
  const focusDate = usePlanner((s) => s.focusDate);
  const blocks = usePlanner((s) => s.blocks);

  const dayBlocks = blocks.filter((b) => b.date === focusDate);
  const totalMinutes = dayBlocks.reduce((sum, b) => sum + b.span * 30, 0);
  const doneMinutes = dayBlocks.filter((b) => b.done).reduce((sum, b) => sum + b.span * 30, 0);
  const doneCount = dayBlocks.filter((b) => b.done).length;
  const byColor = minutesByColor(dayBlocks);
  const maxMinutes = Math.max(1, ...byColor.map((c) => c.minutes));
  const percent = totalMinutes === 0 ? 0 : Math.round((doneMinutes / totalMinutes) * 100);

  return (
    <aside className="day-side">
      <div className="side-head">
        <div className="side-date">{monthDay(focusDate)}</div>
        <div className="side-dow">{weekdayName(focusDate)}</div>
      </div>

      <div className="side-stats">
        <div className="stat">
          <span className="stat-value">{humanDuration(totalMinutes)}</span>
          <span className="stat-label">已安排</span>
        </div>
        <div className="stat">
          <span className="stat-value">
            {doneCount}/{dayBlocks.length || 0}
          </span>
          <span className="stat-label">已完成</span>
        </div>
        <div className="stat">
          <span className="stat-value">{percent}%</span>
          <span className="stat-label">完成度</span>
        </div>
      </div>

      <div className="side-section">
        <div className="side-title">分类用时</div>
        {byColor.length === 0 ? (
          <p className="side-empty">今天还没有安排。</p>
        ) : (
          byColor.map((c) => (
            <div key={c.color} className="bar-row">
              <span className="bar-label">{colorLabel(c.color)}</span>
              <div className="bar-track">
                <div className={`bar-fill ${c.color}`} style={{ width: `${(c.minutes / maxMinutes) * 100}%` }} />
              </div>
              <span className="bar-value">{(c.minutes / 60).toFixed(1)}h</span>
            </div>
          ))
        )}
      </div>

      <div className="side-section side-tips">
        <div className="side-title">操作提示</div>
        <ul>
          <li>双击空白格子：新建 1 小时任务</li>
          <li>拖动块体：移动 · 拖上下边：改时长</li>
          <li>双击 / 右击 / 长按：编辑面板</li>
          <li>复制上周：把上周安排整周搬过来</li>
          <li>Ctrl+Z 撤销 · 方向键微调</li>
        </ul>
      </div>
    </aside>
  );
}
