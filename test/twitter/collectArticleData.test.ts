// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectArticleData } from '../../src/platforms/twitter/collectors/articleCollector';
import { extractTweetTextContent } from '../../src/platforms/twitter/utils';
import { normalizeTranslatedLineBreaks } from '../../src/shared/utils';
import type { ArticleData } from '../../src/shared/copy/types';

interface TwitterCase {
  description?: string;
  url: string;
  articleData: ArticleData;
}
interface TwitterSnapshot {
  url: string;
  html: string;
}

const fixtureDirectory = resolve(process.cwd(), 'test/fixtures/twitter');
const casesPath = resolve(fixtureDirectory, 'cases.json');
const snapshotPath = resolve(fixtureDirectory, 'articles.snapshot.json');

const options = {
  copyImages: true,
  getAlt: true,
};

function readJson(path: string, description: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(
      `Unable to read ${description} at ${path}. Run \`npm run capture:twitter\` first if the snapshot is missing.`,
      { cause: error },
    );
  }
}

function loadFixtures(): { cases: TwitterCase[]; snapshots: TwitterSnapshot[] } {
  const cases = readJson(casesPath, 'Twitter cases') as TwitterCase[];
  const snapshots = (
    readJson(snapshotPath, 'Twitter article snapshot') as {
      snapshots?: TwitterSnapshot[];
    }
  ).snapshots;

  if (!Array.isArray(cases) || cases.some((item) => !item?.url || !item.articleData)) {
    throw new Error(`${casesPath} must contain an array of Twitter cases`);
  }
  if (!Array.isArray(snapshots)) {
    throw new Error(`${snapshotPath} must contain a snapshots array`);
  }

  return { cases, snapshots };
}

describe('collectArticleData with captured Twitter articles', () => {
  const fixtures = loadFixtures();

  for (const testCase of fixtures.cases) {
    it(`${testCase.description ?? testCase.url}: ${testCase.url}`, async () => {
      const snapshot = fixtures.snapshots.find((item) => item.url === testCase.url);
      expect(snapshot, `missing snapshot for ${testCase.url}`).toBeDefined();
      document.body.innerHTML = snapshot?.html ?? '';
      const article = document.querySelector<HTMLElement>('article');
      expect(article, 'snapshot must contain an article element').not.toBeNull();
      globalThis.requestAnimationFrame = (callback: FrameRequestCallback) => {
        callback(performance.now());
        return 0;
      };
      await expect(collectArticleData(article!, options)).resolves.toEqual(testCase.articleData);
    });
  }
});

describe('extractTweetTextContent links', () => {
  it('uses full href for nested external links', () => {
    const element = document.createElement('div');
    element.innerHTML =
      '<span>详情请见→<a href="https://t.co/abc123"><span>lovelive-anime.jp/news/01_6920.h...</span></a></span>';
    expect(extractTweetTextContent(element)).toBe('详情请见→https://t.co/abc123');
  });

  it('keeps text for internal links', () => {
    const element = document.createElement('div');
    element.innerHTML = '<a href="/hashtag/test">#test</a> <span>内容</span>';
    expect(extractTweetTextContent(element)).toBe('#test 内容');
  });
});

describe('normalizeTranslatedLineBreaks', () => {
  it('restores single blank lines when translation adds extra blank lines', () => {
    const source = 'line1\n\nline2\nline3\n\nline4';
    const translated = '译文1\n\n\n译文2\n译文3\n\n\n译文4';
    expect(normalizeTranslatedLineBreaks(source, translated)).toBe(
      '译文1\n\n译文2\n译文3\n\n译文4',
    );
  });

  it('removes extra blank lines when the source has only single line breaks', () => {
    const source = 'line1\nline2';
    const translated = '译文1\n\n译文2';
    expect(normalizeTranslatedLineBreaks(source, translated)).toBe('译文1\n译文2');
  });
});
