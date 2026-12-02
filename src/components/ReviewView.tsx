import { useMemo, useState } from 'react';
import { colorLabel, dailyRows, monthlyMinutes, summarize, weeklyMinutes } from '../lib/stats';
import {
  addDays,
  addMonths,
  endOfMonth,
  humanDuration,
  isoWeek,
  monthDay,
  monthLabel,
  startOfMonth,
  startOfWeek,
  todayKey,
  weekdayName,
} from '../lib/time';
import { usePlanner } from '../state/store';

type Range = 'week' | 'lastWeek' | 'month' | 'all';

const RANGES: { key: Range; label: string }[] = [
  { key: 'week', label: '本周' },
  { key: 'lastWeek', label: '上周' },
  { key: 'month', label: '本月' },
  { key: 'all', label: '全部' },
];

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

function rangeBounds(range: Range, weekStartsOn: 0 | 1): [string, string] {
  const today = todayKey();
  const thisWeekStart = startOfWeek(today, weekStartsOn);

  if (range === 'week') return [thisWeekStart, addDays(thisWeekStart, 6)];
  if (range === 'lastWeek') {
    const s = addDays(thisWeekStart, -7);
    return [s, addDays(s, 6)];
  }
  if (range === 'month') {
    const first = startOfMonth(today);
    return [first, endOfMonth(first)];
  }
  return ['0000-01-01', '9999-12-31'];
}

export function ReviewView() {
  const blocks = usePlanner((s) => s.blocks);
  const weekStartsOn = usePlanner((s) => s.weekStartsOn);
  const setFocusDate = usePlanner((s) => s.setFocusDate);
  const setView = usePlanner((s) => s.setView);

  const [range, setRange] = useState<Range>('week');
  const [trendMode, setTrendMode] = useState<'week' | 'month'>('week');
  const [monthKey, setMonthKey] = useState(() => startOfMonth(todayKey()));

  const scheduled = useMemo(() => blocks.filter((b) => b.date), [blocks]);
  const [start, end] = rangeBounds(range, weekStartsOn);
  const inRange = useMemo(
    () => scheduled.filter((b) => b.date >= start && b.date <= end),
    [scheduled, start, end],
  );

  const summary = useMemo(() => summarize(inRange), [inRange]);
  const days = useMemo(() => dailyRows(inRange), [inRange]);

  // 每天的总时长，月历和按天列表共用
  const minutesByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of scheduled) map.set(b.date, (map.get(b.date) ?? 0) + b.span * 30);
    return map;
  }, [scheduled]);

  // ---- 趋势 ----
  const trend = useMemo(() => {
    const thisWeekStart = startOfWeek(todayKey(), weekStartsOn);
    if (trendMode === 'week') {
      const starts = Array.from({ length: 8 }, (_, i) => addDays(thisWeekStart, (i - 7) * 7));
      return {
        starts,
        values: weeklyMinutes(scheduled, starts),
        label: (k: string) => String(isoWeek(k)),
      };
    }
    const starts = Array.from({ length: 12 }, (_, i) => addMonths(startOfMonth(todayKey()), i - 11));
    return {
      starts,
      values: monthlyMinutes(scheduled, starts),
      label: (k: string) => `${Number(k.slice(5, 7))}月`,
    };
  }, [trendMode, scheduled, weekStartsOn]);

  const maxTrend = Math.max(1, ...trend.values);
  const maxColor = Math.max(1, ...summary.byColor.map((c) => c.minutes));
  const doneRate = summary.count === 0 ? 0 : Math.round((summary.doneCount / summary.count) * 100);

  // ---- 月历 ----
  const calendar = useMemo(() => {
    const first = startOfMonth(monthKey);
    const gridStart = startOfWeek(first, weekStartsOn);
    const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    const monthPrefix = first.slice(0, 7);
    const maxDay = Math.max(
      60,
      ...cells
        .filter((d) => d.startsWith(monthPrefix))
        .map((d) => minutesByDate.get(d) ?? 0),
    );
    return { cells, monthPrefix, maxDay };
  }, [monthKey, weekStartsOn, minutesByDate]);

  const dowLabels = weekStartsOn === 1 ? ['一', '二', '三', '四', '五', '六', '日'] : ['日', '一', '二', '三', '四', '五', '六'];
  const today = todayKey();

  const openDay = (date: string) => {
    setFocusDate(date);
    setView('day');
  };

  return (
    <div className="review">
      <div className="review-inner">
        <div className="seg review-ranges" role="tablist" aria-label="统计区间">
          {RANGES.map((r) => (
            <button
              key={r.key}
              role="tab"
              aria-selected={range === r.key}
              className={range === r.key ? 'on' : ''}
              onClick={() => setRange(r.key)}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="review-cards">
          <div className="review-card">
            <span className="review-card-label">已安排</span>
            <span className="review-card-value">
              {summary.minutes === 0 ? '0' : humanDuration(summary.minutes)}
            </span>
          </div>
          <div className="review-card">
            <span className="review-card-label">完成率</span>
            <span className="review-card-value">{doneRate}%</span>
            <span className="review-card-sub">
              {summary.doneCount}/{summary.count} 个块
            </span>
          </div>
          <div className="review-card">
            <span className="review-card-label">已完成时长</span>
            <span className="review-card-value">
              {summary.doneMinutes === 0 ? '0' : humanDuration(summary.doneMinutes)}
            </span>
          </div>
        </div>

        <div className="review-section">
          <div className="review-section-title">分类用时</div>
          {summary.byColor.length === 0 ? (
            <p className="review-empty">这个区间还没有安排。</p>
          ) : (
            summary.byColor.map((c) => (
              <div key={c.color} className="bar-row">
                <span className="bar-label">{colorLabel(c.color)}</span>
                <div className="bar-track">
                  <div
                    className={`bar-fill ${c.color}`}
                    style={{ width: `${(c.minutes / maxColor) * 100}%` }}
                  />
                </div>
                <span className="bar-value">{(c.minutes / 60).toFixed(1)}h</span>
              </div>
            ))
          )}
        </div>

        <div className="review-section">
          <div className="review-head-row">
            <span className="review-section-title" style={{ marginBottom: 0 }}>
              趋势
            </span>
            <div className="seg seg-sm">
              <button className={trendMode === 'week' ? 'on' : ''} onClick={() => setTrendMode('week')}>
                近 8 周
              </button>
              <button className={trendMode === 'month' ? 'on' : ''} onClick={() => setTrendMode('month')}>
                近 12 月
              </button>
            </div>
          </div>
          <div className="review-bars">
            {trend.starts.map((k, i) => {
              const minutes = trend.values[i];
              return (
                <button
                  key={k}
                  className="review-bar-wrap"
                  title={`${minutes === 0 ? '无安排' : humanDuration(minutes)}`}
                  onClick={() =>
                    trendMode === 'week' ? (setFocusDate(k), setView('week')) : setMonthKey(k)
                  }
                >
                  <span
                    className={`review-bar${i === trend.starts.length - 1 ? ' current' : ''}`}
                    style={{ height: `${Math.max(3, (minutes / maxTrend) * 92)}px` }}
                  />
                  <span className="review-bar-label">{trend.label(k)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="review-section">
          <div className="review-head-row">
            <span className="review-section-title review-month-title" style={{ marginBottom: 0 }}>
              {monthLabel(monthKey)}
            </span>
            <div className="review-month-nav">
              <button className="icon-btn" onClick={() => setMonthKey(addMonths(monthKey, -1))} aria-label="上个月">
                ‹
              </button>
              <button className="btn ghost" onClick={() => setMonthKey(startOfMonth(today))}>
                本月
              </button>
              <button className="icon-btn" onClick={() => setMonthKey(addMonths(monthKey, 1))} aria-label="下个月">
                ›
              </button>
            </div>
          </div>

          <div className="cal">
            <div className="cal-head">
              {dowLabels.map((d) => (
                <span key={d} className="cal-dow">
                  {d}
                </span>
              ))}
            </div>
            <div className="cal-grid">
              {calendar.cells.map((date) => {
                const inMonth = date.startsWith(calendar.monthPrefix);
                const minutes = minutesByDate.get(date) ?? 0;
                const lv = minutes === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((minutes / calendar.maxDay) * 4)));
                return (
                  <button
                    key={date}
                    className={`cal-cell lv${lv}${inMonth ? '' : ' outside'}${date === today ? ' today' : ''}`}
                    onClick={() => openDay(date)}
                    title={`${monthDay(date)} ${weekdayName(date)} · ${minutes === 0 ? '无安排' : humanDuration(minutes)}`}
                  >
                    <span className="cal-fill" />
                    <span className="cal-num">{Number(date.slice(8, 10))}</span>
                    {minutes > 0 && <span className="cal-hours">{(minutes / 60).toFixed(1)}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="review-section">
          <div className="review-section-title">每天明细</div>
          {days.length === 0 ? (
            <p className="review-empty">这个区间还没有记录。</p>
          ) : (
            <div className="review-days">
              {days.slice(0, 90).map((d) => (
                <button key={d.date} className="review-day" onClick={() => openDay(d.date)}>
                  <span className="review-day-date">
                    {monthDay(d.date)}
                    <span className="review-day-dow">{weekdayName(d.date)}</span>
                  </span>
                  <span className="review-day-bar">
                    <span
                      className="review-day-fill"
                      style={{ width: `${(d.minutes / Math.max(1, days[0].minutes)) * 100}%` }}
                    />
                  </span>
                  <span className="review-day-meta">
                    {humanDuration(d.minutes)} · {d.doneCount}/{d.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
