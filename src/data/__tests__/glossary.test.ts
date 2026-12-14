/**
 * 术语速查表的内容完整性：
 * - 每个术语的深链都必须指向真实存在的章节；
 * - 术语名不能重复（否则首页会出现两块一样的卡片）；
 * - 术语本身应当能在正文里搜到，保证点到章节后读者确实能看到它。
 */
import { describe, expect, it } from 'vitest';
import { GLOSSARY, findTerm } from '../glossary';
import { CHAPTERS, findChapter } from '../../content/chapters';
import { searchChapters } from '../../lib/search';

describe('术语速查表', () => {
  it('每条术语都指向存在的章节', () => {
    for (const term of GLOSSARY) {
      expect(findChapter(term.chapter), `术语 ${term.term} 指向了不存在的章节`).toBeDefined();
    }
  });

  it('术语名不重复', () => {
    const names = GLOSSARY.map((t) => t.term.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('解释都是简短的一句话', () => {
    for (const term of GLOSSARY) {
      expect(term.brief.length, term.term).toBeGreaterThan(8);
      expect(term.brief.length, term.term).toBeLessThanOrEqual(60);
    }
  });

  it('术语或其别名能在正文中搜到（抽样核心术语）', () => {
    const core = ['wxapkg', 'PBKDF2-HMAC-SHA1', 'x-sign', 'WASM', 'JSVMP'];
    for (const name of core) {
      const term = findTerm(name)!;
      const probes = [term.term, ...(term.aliases ?? [])];
      const hasHit = probes.some((p) => searchChapters(p).some((h) => h.chapter.slug === term.chapter));
      expect(hasHit, `正文里搜不到术语 ${name}`).toBe(true);
    }
  });

  it('findTerm 支持大小写不敏感与别名', () => {
    expect(findTerm('wasm')?.term).toBe('WASM');
    expect(findTerm('魔数')?.term).toBe('magic number');
    expect(findTerm('不存在的词')).toBeUndefined();
  });

  it('全部章节 slug 均为已知章节', () => {
    const known = new Set(CHAPTERS.map((c) => c.slug));
    for (const term of GLOSSARY) expect(known.has(term.chapter)).toBe(true);
  });
});
