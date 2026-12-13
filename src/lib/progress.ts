/**
 * 学习进度：记录已读完的章节。只保存在本机浏览器里，不上传任何数据。
 */

const STORAGE_KEY = 'wxre-progress-v1';

export type ProgressState = Record<string, true>;

function read(): ProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed === 'object' && parsed !== null) {
      return parsed as ProgressState;
    }
  } catch {
    /* 忽略损坏的数据 */
  }
  return {};
}

function write(state: ProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* 隐私模式下不可写，静默忽略 */
  }
}

const listeners = new Set<() => void>();
let cache: ProgressState | null = null;

function getSnapshot(): ProgressState {
  if (cache === null) cache = read();
  return cache;
}

function notify(): void {
  cache = read();
  listeners.forEach((fn) => fn());
}

export const progress = {
  get: getSnapshot,

  isDone(slug: string): boolean {
    return getSnapshot()[slug] === true;
  },

  markDone(slug: string): void {
    const state = { ...getSnapshot(), [slug]: true as const };
    write(state);
    notify();
  },

  unmarkDone(slug: string): void {
    const state = { ...getSnapshot() };
    delete state[slug];
    write(state);
    notify();
  },

  count(total: number): number {
    const state = getSnapshot();
    return Object.keys(state).filter((k) => k in state).length > total
      ? total
      : Object.keys(state).length;
  },

  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  reset(): void {
    write({});
    notify();
  },
};
