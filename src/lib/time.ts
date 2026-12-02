export const SLOTS_PER_DAY = 48;
export const SLOT_MIN = 30;

export const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

/** 14 -> "07:00" */
export const slotToLabel = (slot: number) =>
  `${pad2(Math.floor(slot / 2))}:${slot % 2 === 0 ? '00' : '30'}`;

/** "07:30" -> 15 */
export const labelToSlot = (label: string) => {
  const [h, m] = label.split(':').map(Number);
  return h * 2 + (m >= 30 ? 1 : 0);
};

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const dateKey = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const parseKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (key: string, n: number) => {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
};

/** weekStartsOn: 0 = 周日, 1 = 周一 */
export const startOfWeek = (key: string, weekStartsOn: 0 | 1) => {
  const day = parseKey(key).getDay();
  const diff = (day - weekStartsOn + 7) % 7;
  return addDays(key, -diff);
};

export const weekDates = (weekStartKey: string) =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStartKey, i));

const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const weekdayName = (key: string) => WEEKDAY_CN[parseKey(key).getDay()];
export const isWeekend = (key: string) => [0, 6].includes(parseKey(key).getDay());
export const monthDay = (key: string) => {
  const d = parseKey(key);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
};
export const shortMonthDay = (key: string) => {
  const d = parseKey(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

export const todayKey = () => dateKey(new Date());
export const isToday = (key: string) => key === todayKey();

/** 当前时刻在当天的“小数槽位”，用于渲染时间线 */
export const nowSlotFloat = () => {
  const d = new Date();
  return (d.getHours() * 60 + d.getMinutes()) / SLOT_MIN;
};

export const humanDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} 分钟`;
  if (m === 0) return `${h} 小时`;
  return `${h} 小时 ${m} 分`;
};

/** ISO 8601 周序号 */
export const isoWeek = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  return Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
};

/** '2026-12-03' -> '2026-12-01' */
export const startOfMonth = (key: string) => `${key.slice(0, 7)}-01`;

/** 支持负数，返回该月 1 号 */
export const addMonths = (key: string, n: number) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
};

export const endOfMonth = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m, 0);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

export const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return `${y} 年 ${m} 月`;
};

/** 该月 1 号是星期几（0=周日） */
export const monthStartWeekday = (key: string) => parseKey(key).getDay();
