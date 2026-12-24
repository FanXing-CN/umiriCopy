// @vitest-environment jsdom
/// <reference types="node" />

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

describe('mixed media on new X pages', () => {
  it('keeps all three photos from aoki__hina/status/2136067952315388121 when the video loads', async () => {
    const article = document.createElement('article');
    const status = '/aoki__hina/status/2136067952315388121';
    const photos = ['HaTWdXebMAAyMug', 'HaTWdXobQAAJIdB', 'HaTWdXhaEAAVbIq'];
    const poster =
      'https://pbs.twimg.com/amplify_video_thumb/2136067923362164736/img/XNlkTSE2lJHpFd1-';
    const slides = photos.map(
      (id, index) => `
      <div><div><img src="https://pbs.twimg.com/media/${id}?format=jpg&amp;name=large" alt="图像"></div>
        <a href="${status}/photo/${index + 1}">查看媒体</a></div>`,
    );
    article.innerHTML = `
      <a href="/aoki__hina"><img alt="@aoki__hina"></a>
      <div>${slides.join('')}<div><video poster="${poster}"></video><img src="${poster}"></div></div>
      <div role="link"><article><img src="https://pbs.twimg.com/media/HaTDXCsagAE4alV"></article></div>
      <a href="${status}">发布时间</a>`;

    const { imageDataList } = await collectArticleData(article, options);
    expect(imageDataList.map(({ url }) => url)).toEqual(
      photos.map((id) => `https://pbs.twimg.com/media/${id}?format=jpg&name=orig`),
    );
  });

  it('skips video posters in different sizes without discarding the following photo', async () => {
    const article = document.createElement('article');
    article.innerHTML = `
      <a href="/example/status/2136067952315388121">发布时间</a>
      <div>
        <video poster="https://pbs.twimg.com/media/Cover?name=large"></video>
        <img src="https://pbs.twimg.com/media/Cover?name=small">
        <div data-testid="videoPlayer"><img src="https://pbs.twimg.com/media/Preview"></div>
        <img src="https://pbs.twimg.com/media/Photo?name=small" alt="照片说明">
      </div>`;
    const { imageDataList } = await collectArticleData(article, options);
    expect(imageDataList).toMatchObject([
      { url: 'https://pbs.twimg.com/media/Photo?name=orig', alt: '照片说明' },
    ]);
  });
});

describe('edited X posts', () => {
  it('reads the current edition even when the history link contains a time element', async () => {
    const article = document.createElement('article');
    article.innerHTML = `
      <a href="/kaor1n_n"><img alt="@kaor1n_n"></a>
      <a href="/kaor1n_n"><div dir="auto">前田 佳織里</div></a>
      <a href="/kaor1n_n"><span dir="ltr">@kaor1n_n</span></a>
      <div class="text-primary whitespace-pre-wrap" lang="ja"><span class="text-[length:inherit]">師匠も走るから師走だとおもってた〜🫨</span></div>
      <a href="/kaor1n_n/status/2133383057579393155/history">最后编辑于 <time>10:05 · 2026年12月17日</time><span hidden>打开编辑历史记录</span></a>`;
    await expect(collectArticleData(article, options)).resolves.toEqual({
      userName: '前田 佳織里',
      userScreenName: '@kaor1n_n',
      textContent: '師匠も走るから師走だとおもってた〜🫨',
      time: '2026-12-17T02:05:31.924Z',
      imageDataList: [],
    });
  });

  it('ignores unrelated links and quoted timestamps when collecting edited media', async () => {
    const article = document.createElement('article');
    article.innerHTML = `
      <a href="/example"><img alt="@example"></a>
      <a href="/example"><div dir="auto">昵称</div></a>
      <a href="/other/status/2133187163399589993">link</a>
      <img src="https://pbs.twimg.com/media/Photo?format=jpg&amp;name=small" alt="图片说明">
      <div role="link"><a href="/other/status/1"><time datetime="2022-01-01"></time></a><img src="https://pbs.twimg.com/media/Other"></div>
      <a href="/example/status/2133383057579393155/history?lang=en"><time>Edited</time></a>`;
    const item = await collectArticleData(article, options);
    expect(item.time).toBe('2026-12-17T02:05:31.924Z');
    expect(item.imageDataList).toMatchObject([
      { url: 'https://pbs.twimg.com/media/Photo?format=jpg&name=orig', alt: '图片说明' },
    ]);
  });
});

describe('X detail page author', () => {
  async function readDetail(name: string) {
    const article = document.createElement('article');
    article.innerHTML = `
      <div><a href="/Riko_kohara"><img alt="@Riko_kohara"></a></div>
      <div>
        <span><a href="/Riko_kohara"><div dir="auto">${name}</div></a></span>
        <span><a href="/Riko_kohara"><span dir="ltr">@Riko_kohara</span></a></span>
      </div>
      <div><span class="text-[length:inherit]">正文</span></div>
      <div role="link"><a href="/Riko_kohara"><div dir="auto">引用帖作者</div></a></div>
      <a href="/Riko_kohara/status/2133187163399589993">21:07 · 2026年12月16日</a>`;
    return collectArticleData(article, { copyImages: false, getAlt: false });
  }

  it('keeps the display name separate from the avatar and account ID', async () => {
    await expect(readDetail('小原莉子 (ｺﾊﾗﾘｺ)')).resolves.toMatchObject({
      userName: '小原莉子 (ｺﾊﾗﾘｺ)',
      userScreenName: '@Riko_kohara',
      textContent: '正文',
    });
  });

  it('preserves emoji in the display name', async () => {
    expect((await readDetail('昵称<img alt="✨">')).userName).toBe('昵称✨');
  });

  it('falls back to the handle instead of taking the quoted author', async () => {
    expect((await readDetail('')).userName).toBe('Riko_kohara');
  });
});

describe('extractTweetTextContent links', () => {
  it('collects all three full links from sma_now/status/2135588363982012593', async () => {
    const article = document.createElement('article');
    article.innerHTML = `<a href="/sma_now"><img alt="@sma_now"></a>
      <div class="text-primary whitespace-pre-wrap"><span class="text-[length:inherit]">📀</span><a href="https://t.co/vxDt0lXXhf" title="https://kusunokitomori.lnk.to/silverlining">kusunokitomori.lnk.to/silverlining</a><br><a href="https://t.co/hlgBtGtpY5" title="https://www.kusunokitomori.com/info/archive/?id=589591">kusunokitomori.com/info/archive/?…</a><br><a href="https://t.co/LDQ9G8Ngc1" title="https://www.sma.co.jp/s/sma/news/detail/115935?ima=0000#/">sma.co.jp/s/sma/news/det…</a></div>
      <a href="/sma_now/status/2135588363982012593">12:08</a>`;
    const item = await collectArticleData(article, { copyImages: false });
    expect(item.textContent).toBe(
      [
        '📀https://kusunokitomori.lnk.to/silverlining',
        'https://www.kusunokitomori.com/info/archive/?id=589591',
        'https://www.sma.co.jp/s/sma/news/detail/115935?ima=0000#/',
      ].join('\n'),
    );
  });

  it('ignores incomplete URLs and leaves direct external links unchanged', () => {
    const element = document.createElement('div');
    element.innerHTML =
      '<a href="https://t.co/abc" data-expanded-url="https://example.org/…" data-full-url="https://example.org/?x=1&amp;y=2">example.org/…</a> <a href="https://example.com/ok" title="https://other.example/">link</a>';
    expect(extractTweetTextContent(element)).toBe(
      'https://example.org/?x=1&y=2 https://example.com/ok',
    );
  });

  it('keeps the working short link when only truncated text is available', () => {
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
