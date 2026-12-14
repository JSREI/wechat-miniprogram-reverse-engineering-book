/**
 * 章节正文。正文用 markdown 编写，在构建时被 Vite 以 `?raw` 方式内联，
 * 因此新增章节只需：1) 新建 md 文件；2) 在 chapters.ts 注册；3) 在 registry 里登记。
 */

import intro from './intro.md?raw';
import wxapkgFormat from './wxapkg-format.md?raw';
import locateAndDecrypt from './locate-and-decrypt.md?raw';
import unpackAndBeautify from './unpack-and-beautify.md?raw';
import networkAnalysis from './network-analysis.md?raw';
import findSignature from './find-signature.md?raw';
import replay from './replay.md?raw';
import harderCases from './harder-cases.md?raw';
import ethicsAndLaw from './ethics-and-law.md?raw';
import troubleshooting from './troubleshooting.md?raw';

export const CHAPTER_SOURCES: Record<string, string> = {
  intro,
  'wxapkg-format': wxapkgFormat,
  'locate-and-decrypt': locateAndDecrypt,
  'unpack-and-beautify': unpackAndBeautify,
  'network-analysis': networkAnalysis,
  'find-signature': findSignature,
  replay,
  'harder-cases': harderCases,
  'ethics-and-law': ethicsAndLaw,
  troubleshooting,
};

export function chapterSource(slug: string): string | undefined {
  return CHAPTER_SOURCES[slug];
}
