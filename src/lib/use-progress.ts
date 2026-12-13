import { useEffect, useState } from 'react';
import { progress } from '../lib/progress';

/** 订阅 localStorage 里的学习进度，组件内用 */
export function useProgress() {
  const [, force] = useState(0);

  useEffect(() => {
    const unsubscribe = progress.subscribe(() => force((n) => n + 1));
    return unsubscribe;
  }, []);

  return {
    isDone: (slug: string) => progress.isDone(slug),
    markDone: (slug: string) => progress.markDone(slug),
    unmarkDone: (slug: string) => progress.unmarkDone(slug),
    reset: () => progress.reset(),
    count: progress.count,
  };
}
