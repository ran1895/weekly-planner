export type ColorKey = 'work' | 'study' | 'health' | 'rest' | 'misc';

/** 半个小时的槽位，0 = 00:00，47 = 23:30 */
export type Slot = number;

export interface Block {
  id: string;
  /** 本地日期 YYYY-MM-DD */
  date: string;
  start: Slot;
  /** 占用槽位数，>= 1 */
  span: number;
  title: string;
  color: ColorKey;
  done?: boolean;
  note?: string;
}

export const COLOR_LIST: { key: ColorKey; label: string }[] = [
  { key: 'work', label: '工作' },
  { key: 'study', label: '学习' },
  { key: 'health', label: '运动' },
  { key: 'rest', label: '休息' },
  { key: 'misc', label: '杂事' },
];
