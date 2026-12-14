/**
 * 全站搜索：在九章正文里按关键词检索，返回命中章节与上下文片段。
 *
 * 索引在首次搜索时惰性建立（九章合计约 1000 行文本，一次性扫描足够快），
 * 之后缓存在内存里，随页面刷新失效——教程正文是随构建打包的，不需要持久化。
 *
 * 匹配规则：
 * - 不区分大小写；
 * - 多个关键词按空格分开，要求**全部命中**（AND），每个词计分；
 * - 完整短语命中额外加权，命中标题/章节名的行更靠前；
 * - 过短的重复行（例如空行、单独的 `}`）不建索引。
 */

import { CHAPTERS, type ChapterMeta } from '../content/chapters';
import { chapterSource } from '../content/registry';
import { extractOutline } from './outline';

export interface SearchHit {
  chapter: ChapterMeta;
  /** 命中行之前最近的小节标题，用于展示「命中了哪一节」 */
  section: string | null;
  /** 命中所在的小节 id；用户点击结果时直接跳到这一节 */
  sectionId: string | null;
  /** 命中所在行的纯文本片段，命中词两侧用「…」截断上下文 */
  snippet: string;
  score: number;
}

interface IndexedLine {
  chapter: ChapterMeta;
  section: string | null;
  sectionId: string | null;
  text: string;
  lower: string;
}

let index: IndexedLine[] | null = null;

/** 把一行 markdown 转成适合展示的纯文本：去标题符号、列表符、markdown 标记 */
export function toPlainLine(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^>\s*/, '')
    .replace(/[`*_~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .trim();
}

function buildIndex(): IndexedLine[] {
  const lines: IndexedLine[] = [];
  for (const chapter of CHAPTERS) {
    const source = chapterSource(chapter.slug);
    if (!source) continue;

    const outline = extractOutline(source);
    let section: string | null = null;
    let sectionId: string | null = null;
    let inFence = false;
    let inCallout = false;

    for (const raw of source.split('\n')) {
      const trimmed = raw.trim();

      // 代码围栏里的内容照常索引（读者经常直接搜 `x-sign` 这类标识符），
      // 只是不当作标题解析。
      if (trimmed.startsWith('```')) {
        inFence = !inFence;
        continue;
      }

      if (!inFence) {
        if (!inCallout && /^:::\s*(.*)$/.test(trimmed)) {
          inCallout = true;
          continue;
        }
        if (inCallout) {
          if (trimmed === ':::') inCallout = false;
          continue;
        }

        const heading = /^(#{2,3})\s+(.+)$/.exec(raw);
        if (heading) {
          const plain = toPlainLine(raw);
          const match = outline.find((o) => o.text === plain);
          section = match?.text ?? plain;
          sectionId = match?.id ?? null;
          continue;
        }
      }

      const plain = inFence ? trimmed : toPlainLine(raw);
      if (plain.length < 3) continue;
      lines.push({ chapter, section, sectionId, text: plain, lower: plain.toLowerCase() });
    }
  }
  return lines;
}

function getIndex(): IndexedLine[] {
  if (index === null) index = buildIndex();
  return index;
}

/** 生成本次搜索用到的索引；测试里可以借此验证索引与正文一致 */
export function resetSearchIndex(): void {
  index = null;
}

/** 把查询拆成小写关键词；空查询返回空数组 */
export function tokenize(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

function occurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  while (true) {
    const pos = haystack.indexOf(needle, from);
    if (pos < 0) return count;
    count += 1;
    from = pos + needle.length;
  }
}

/** 生成命中片段：围绕**第一个**命中关键词保留上下文 */
function makeSnippet(text: string, tokens: string[]): { snippet: string; start: number } {
  const lower = text.toLowerCase();
  let pos = -1;
  for (const token of tokens) {
    const at = lower.indexOf(token);
    if (at >= 0 && (pos < 0 || at < pos)) pos = at;
  }
  if (pos < 0) return { snippet: text.slice(0, 80), start: 0 };

  const start = Math.max(0, pos - 24);
  const end = Math.min(text.length, pos + 80);
  return {
    snippet: `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`,
    start,
  };
}

export function searchChapters(query: string, limit = 24): SearchHit[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const phrase = tokens.join(' ');

  const scored: Array<SearchHit & { order: number }> = [];
  const seen = new Set<string>();

  for (const line of getIndex()) {
    // 每个词都必须出现（AND），否则跳过
    if (!tokens.every((t) => line.lower.includes(t))) continue;

    const key = `${line.chapter.slug}|${line.sectionId ?? ''}|${line.text}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let score = 0;
    // 完整短语命中（如 "x-sign"、"AES-CBC"）最相关
    score += occurrences(line.lower, phrase) * 12;
    for (const token of tokens) {
      score += Math.min(3, occurrences(line.lower, token)) * 4;
    }
    // 命中所在小节标题
    if (line.section && tokens.some((t) => line.section!.toLowerCase().includes(t))) score += 24;
    // 命中章节标题
    if (tokens.some((t) => line.chapter.title.toLowerCase().includes(t))) score += 30;
    // 短行通常是标题或定义，更值得展示
    score += Math.max(0, 24 - line.text.length / 4);

    scored.push({
      chapter: line.chapter,
      section: line.section,
      sectionId: line.sectionId,
      snippet: makeSnippet(line.text, tokens).snippet,
      score,
      order: scored.length,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map(({ order: _order, ...hit }) => hit);
}

/**
 * 把文本里出现的所有关键词高亮成 [start, end) 区间，供渲染层自行拼装。
 * 返回的区间按起点排序且互不重叠，重叠部分合并。
 */
export function highlightRanges(text: string, query: string): Array<[number, number]> {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];

  for (const token of tokens) {
    let from = 0;
    while (true) {
      const pos = lower.indexOf(token, from);
      if (pos < 0) break;
      ranges.push([pos, pos + token.length]);
      from = pos + token.length;
    }
  }
  if (ranges.length === 0) return [];
  ranges.sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [ranges[0]];
  for (const r of ranges.slice(1)) {
    const last = merged[merged.length - 1];
    if (r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push(r);
  }
  return merged;
}
