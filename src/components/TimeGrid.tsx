import { useEffect, useRef, useState } from 'react';
import { BlockChip } from './BlockChip';
import { layoutDay } from '../lib/layout';
import {
  SLOTS_PER_DAY,
  clamp,
  isToday,
  isWeekend,
  monthDay,
  nowSlotFloat,
  pad2,
  shortMonthDay,
  weekdayName,
} from '../lib/time';
import { usePlanner } from '../state/store';

interface Props {
  dates: string[];
  slotH: number;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function TimeGrid({ dates, slotH }: Props) {
  const blocks = usePlanner((s) => s.blocks);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => nowSlotFloat());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowSlotFloat()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // 首次进入滚动到今天所在位置（07:00 附近）
    el.scrollTop = Math.max(0, 14 * slotH - 24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const byDate = new Map<string, typeof blocks>();
  for (const b of blocks) {
    const list = byDate.get(b.date);
    if (list) list.push(b);
    else byDate.set(b.date, [b]);
  }

  const onCreate = (e: React.PointerEvent<HTMLDivElement>, date: string) => {
    if (e.button !== 0) return;
    if (e.target !== e.currentTarget) return;
    // 阻止浏览器把焦点挪到网格上，否则新建的原地输入框刚挂载就失焦
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const slot = clamp(Math.floor((e.clientY - rect.top) / slotH), 0, SLOTS_PER_DAY - 1);
    const st = usePlanner.getState();
    st.finishInline();
    st.createBlock(date, slot);
  };

  const totalHeight = SLOTS_PER_DAY * slotH;

  return (
    <div className="grid-scroll" ref={scrollRef}>
      <div
        className={`grid-inner ${dates.length > 1 ? 'week' : 'day'}`}
        style={{ '--slot-h': `${slotH}px` } as React.CSSProperties}
      >
        <div className="grid-head" style={{ gridTemplateColumns: `var(--axis-w) repeat(${dates.length}, minmax(0, 1fr))` }}>
          <div className="head-axis" />
          {dates.map((d) => (
            <div
              key={d}
              className={['head-cell', isToday(d) && 'today', isWeekend(d) && 'weekend'].filter(Boolean).join(' ')}
            >
              <span className="head-dow">{weekdayName(d)}</span>
              <span className="head-dom">{dates.length === 1 ? monthDay(d) : shortMonthDay(d)}</span>
            </div>
          ))}
        </div>

        <div
          className="grid-body"
          style={{
            height: totalHeight,
            gridTemplateColumns: `var(--axis-w) repeat(${dates.length}, minmax(0, 1fr))`,
          }}
        >
          <div className="axis">
            {HOURS.map((h) => (
              <span key={h} className="axis-label" style={{ top: Math.max(4, h * 2 * slotH - 6) }}>
                {pad2(h)}:00
              </span>
            ))}
          </div>

          {dates.map((d) => {
            const positioned = layoutDay(byDate.get(d) ?? []);
            return (
              <div
                key={d}
                className={['day-col', isToday(d) && 'today', isWeekend(d) && 'weekend'].filter(Boolean).join(' ')}
                data-date={d}
                onPointerDown={(e) => onCreate(e, d)}
              >
                {positioned.map(({ block, col, cols }) => (
                  <BlockChip key={block.id} block={block} col={col} cols={cols} slotH={slotH} />
                ))}
                {isToday(d) && <div className="now-line" style={{ top: now * slotH }} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
