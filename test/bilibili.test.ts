// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sanitizeOptionsData } from '../src/options/types';
import { collectArticleData } from '../src/platforms/bilibili/articleCollector';
import { bilibiliPlatform } from '../src/platforms/bilibili/platform';
import { appState } from '../src/shared/store';
import { composeCopyContent } from '../src/shared/utils';

function post(markup: string, className = 'bili-dyn-item') {
  const article = document.createElement('div');
  article.className = className;
  article.innerHTML = markup;
  return article;
}

const options = { copyImages: true };
const picture =
  '<div class="bili-dyn-pic"><img src="//i0.hdslb.com/bfs/article/abc.png@1192w.webp"></div>';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  appState.selectedArticles.clear();
});

describe('Bilibili', () => {
  it('copies opus text, keeps line breaks and de-duplicates original attachments in page order', () => {
    const article = post(
      `<div class="opus-module-author__name">大咪和他的朋友们</div>
      <div class="opus-module-author__pub__text">2023年03月10日 20:48</div>
      <div class="opus-module-top__album__cover"><img src="//i0.hdslb.com/bfs/article/cover.png"></div>
      <div class="opus-module-title__text">标题</div>
      <div class="opus-module-content"><p>&nbsp;</p><p>第一段<br>换行<img alt="[笑]" src="//i0.hdslb.com/bfs/emote/a.png"></p><p><br></p><p>末段</p>${picture}<div class="bili-dyn-pic"><img src="data:," data-src="//i1.hdslb.com/bfs/new_dyn/b.jpg@240w.avif"><img src="//i2.hdslb.com/bfs/article/abc.png@400w.webp"></div></div>`,
      'bili-opus-view',
    );
    const data = collectArticleData(article, options);
    expect(data.userName).toBe('大咪和他的朋友们');
    expect(data.time).toBe(new Date(2023, 2, 10, 20, 48).toISOString());
    expect(data.textContent).toBe('标题\n第一段\n换行[笑]\n\n末段');
    expect(data.imageDataList.map((i) => i.url)).toEqual([
      'https://i0.hdslb.com/bfs/article/abc.png',
      'https://i1.hdslb.com/bfs/new_dyn/b.jpg',
    ]);
    expect(data.imageDataList[0].imageName).toBe('@大咪和他的朋友们_20230310_204800_abc.png');
    expect(collectArticleData(article, { copyImages: false }).imageDataList).toEqual([]);
  });

  it('ignores quoted cards, video thumbnails and unrelated hosts', () => {
    const article =
      post(`<span class="bili-dyn-title__text">UP主</span><span class="bili-dyn-time" title="2026-12-17 09:03:18">刚刚</span>
      <div class="bili-rich-text__content">正文<a>#话题#</a><span class="bili-rich-text__action">展开</span></div>
      <div class="bili-dyn-content__orig">${picture}</div><div class="bili-dyn-item">${picture}</div>
      <div class="bili-dyn-card-video">${picture}</div><div class="bili-dyn-pic"><img src="//other.example/bfs/abc.jpg"></div>
      <div class="bili-dyn-pic__img" style="background-image:url(https://i2.hdslb.com/bfs/new_dyn/a.gif@300w.webp)"></div>`);
    const data = collectArticleData(article, options);
    expect(data.textContent).toBe('正文#话题#');
    expect(data.time).toBe(new Date(2026, 11, 17, 9, 3, 18).toISOString());
    expect(data.imageDataList.map((i) => i.url)).toEqual([
      'https://i2.hdslb.com/bfs/new_dyn/a.gif',
    ]);
  });

  it.each(['昨天', '12-17 11:00', ''])('preserves incomplete time labels: %s', (label) => {
    const data = collectArticleData(
      post(
        `<span class="bili-dyn-title__text">作者</span><span class="bili-dyn-time">${label}</span>${picture}`,
      ),
      options,
    );
    expect(composeCopyContent([data], '', '')).toBe(label ? `作者 · ${label}` : '作者');
    expect(data.imageDataList[0].imageName).toBe('@作者_abc.png');
  });

  it('adds Bilibili defaults to old options without replacing saved preferences', () => {
    const { platformConfigs } = sanitizeOptionsData({
      data: { platformConfigs: { twitter: { translate: false }, instagram: { download: true } } },
    });
    expect(platformConfigs?.bilibili).toMatchObject({
      translate: false,
      copyImages: true,
      download: false,
    });
    expect(platformConfigs?.twitter.translate).toBe(false);
    expect(platformConfigs?.instagram.download).toBe(true);
  });

  it('selects only top-level posts without main and fetches the original through the shared pipeline', async () => {
    const sendMessage = vi.fn((_request, callback) =>
      callback({ isSuccess: true, data: 'data:image/png;base64,AA==' }),
    );
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    const first = post(
      `<span class="bili-dyn-title__text">A</span><div class="bili-rich-text__content">&lt;b&gt;&amp;</div>${picture}<div class="bili-dyn-item">${picture}</div>`,
    );
    const second = post('<span class="bili-dyn-title__text">B</span>');
    document.body.append(first, second);
    const { observer, copy } = bilibiliPlatform;
    observer.mountSelectorsToAllArticles();
    try {
      const overlays = document.querySelectorAll<HTMLElement>('.article-selector-overlay');
      expect(overlays).toHaveLength(2);
      overlays.forEach((node) => node.click());
      expect(observer.getSelectedArticleElements()).toEqual([first, second]);
      const content = await copy!.execute(observer.getSelectedArticleElements(), vi.fn());
      expect(sendMessage).toHaveBeenCalledExactlyOnceWith(
        { type: 'fetchImageAsBase64', url: 'https://i0.hdslb.com/bfs/article/abc.png' },
        expect.any(Function),
      );
      expect(content).toBe(
        'A\n&lt;b&gt;&amp;\n---------------\nB\n<img src="data:image/png;base64,AA=="/>',
      );
    } finally {
      const cleanup = observer.unmountAllSelectors();
      document.getElementById('umiri-copy-overlay')?.dispatchEvent(new Event('transitionend'));
      await cleanup;
    }
  });
});
