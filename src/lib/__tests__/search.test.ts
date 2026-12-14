/**
 * 搜索测试：分词 AND 规则、排序、片段截断、高亮区间。
 *
 * 搜索直接跑在真实的九章正文上（正文随构建打包，测试里同样可用），
 * 因此这些用例同时充当「正文里确实存在这些术语」的内容巡检。
 */
import { describe, expect, it } from 'vitest';
import { highlightRanges, resetSearchIndex, searchChapters, toPlainLine, tokenize } from '../search';
import { chapterSlugFromPath } from '../../content/chapters';

describe('tokenize', () => {
  it('按空白拆分并转小写', () => {
    expect(tokenize('  AES   CBC ')).toEqual(['aes', 'cbc']);
  });

  it('空查询返回空数组', () => {
    expect(tokenize('   ')).toEqual([]);
  });
});

describe('toPlainLine', () => {
  it('去掉标题、列表、链接与行内标记', () => {
    expect(toPlainLine('## [签名](https://x.example) 与 `x-sign`')).toBe('签名 与 x-sign');
  });
});

describe('searchChapters', () => {
  it('空查询不返回结果', () => {
    expect(searchChapters('')).toEqual([]);
  });

  it('多关键词必须同时命中（AND）', () => {
    // PBKDF2 与 SHA1 在解密算法那一章讲密钥派生时同时出现
    const hits = searchChapters('PBKDF2 SHA1');
    expect(hits.length).toBeGreaterThan(0);
    for (const hit of hits) {
      const lower = hit.snippet.toLowerCase();
      expect(lower.includes('pbkdf2') || lower.includes('sha1')).toBe(true);
    }
  });

  it('不相关组合返回空结果', () => {
    expect(searchChapters('wxapkg 量子纠缠')).toEqual([]);
  });

  it('命中签名参数与算法时，「定位签名」章位居前列', () => {
    const hits = searchChapters('x-sign');
    expect(hits.length).toBeGreaterThan(0);
    // network-analysis 先介绍 x-sign，find-signature 教怎么定位它，两者都应在前几名
    expect(hits.slice(0, 5).map((h) => h.chapter.slug)).toContain('find-signature');
  });

  it('结果带有可深链的小节 id', () => {
    const hits = searchChapters('PBKDF2');
    const withSection = hits.find((h) => h.sectionId);
    expect(withSection).toBeDefined();
    expect(withSection!.sectionId).not.toBe('');
  });

  it('同一行不会重复出现', () => {
    const hits = searchChapters('算法', 50);
    const keys = new Set(hits.map((h) => `${h.chapter.slug}|${h.sectionId ?? ''}|${h.snippet}`));
    expect(keys.size).toBe(hits.length);
  });

  it('limit 生效', () => {
    expect(searchChapters('的', 3)).toHaveLength(3);
  });

  it('重建索引后结果稳定', () => {
    const before = searchChapters('hook').map((h) => h.chapter.slug);
    resetSearchIndex();
    const after = searchChapters('hook').map((h) => h.chapter.slug);
    expect(after).toEqual(before);
  });
});

describe('highlightRanges', () => {
  it('找到全部出现位置', () => {
    expect(highlightRanges('aes 和 AES-CBC', 'aes')).toEqual([
      [0, 3],
      [6, 9],
    ]);
  });

  it('多个关键词的区间合并重叠部分', () => {
    // `x-sign` 覆盖 2..8，`sign` 覆盖 4..8，重叠后合并成一段
    expect(highlightRanges('看 x-sign 字段', 'x-sign sign')).toEqual([[2, 8]]);
  });

  it('多词相邻时不重叠的部分保持分开', () => {
    expect(highlightRanges('AES 与 CBC', 'aes cbc')).toEqual([
      [0, 3],
      [6, 9],
    ]);
  });

  it('没有命中返回空数组', () => {
    expect(highlightRanges('hello', 'zzz')).toEqual([]);
  });
});

describe('chapterSlugFromPath', () => {
  // 顶部栏曾用 /\w+/ 取 slug，导致 wxapkg-format 这类带连字符的章节认不出来
  it('支持带连字符的 slug', () => {
    expect(chapterSlugFromPath('/ch/wxapkg-format')).toBe('wxapkg-format');
    expect(chapterSlugFromPath('/ch/locate-and-decrypt')).toBe('locate-and-decrypt');
  });

  it('忽略末尾斜杠与更深的子路径', () => {
    expect(chapterSlugFromPath('/ch/intro/')).toBe('intro');
    expect(chapterSlugFromPath('/ch/replay/extra')).toBe('replay');
  });

  it('非章节路径返回 null', () => {
    expect(chapterSlugFromPath('/')).toBeNull();
    expect(chapterSlugFromPath('/ch/')).toBeNull();
    expect(chapterSlugFromPath('/other/wxapkg-format')).toBeNull();
  });
});
