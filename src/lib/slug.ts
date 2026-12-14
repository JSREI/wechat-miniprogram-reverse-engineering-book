/**
 * 标题 slug 与唯一 id 分配。
 *
 * 章节正文里的 h2/h3 会被渲染成带 id 的标题，页内大纲与搜索深链都靠这个 id
 * 定位。同一篇章里出现同名标题时，按出现顺序追加 -1、-2……保证 id 唯一。
 */

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w一-龥-]/g, '');
}

/** 创建一个 id 分配器；每次调用都返回与文档顺序一致的唯一 id */
export function createIdAllocator(): (text: string) => string {
  const used = new Map<string, number>();
  return (text: string) => {
    const base = slugify(text) || 'section';
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}
