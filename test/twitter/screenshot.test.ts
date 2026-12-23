// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { toPng } from 'html-to-image';
import { captureTwitterScreenshots } from '../../src/platforms/twitter/screenshot/screenshotAdapter';

vi.mock('html-to-image', () => ({
  toPng: vi.fn(),
  getFontEmbedCSS: vi.fn().mockResolvedValue('@font-face { font-family: Chirp; }'),
}));
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('captures the selected article directly with the site background and current video', async () => {
  document.body.innerHTML =
    '<main style="background:#15202b"><article><video></video></article></main>';
  const article = document.querySelector('article')!;
  const video = article.querySelector('video')!;
  const pause = vi.spyOn(video, 'pause');
  video.currentTime = 15;
  vi.mocked(toPng).mockResolvedValueOnce('data:image/png;base64,AA==');
  expect(await captureTwitterScreenshots([article])).toBe('data:image/png;base64,AA==');
  expect(toPng).toHaveBeenCalledWith(article, {
    backgroundColor: 'rgb(21, 32, 43)',
    pixelRatio: 2,
    imagePlaceholder: expect.stringMatching(/^data:image\/gif;base64,/),
    onImageErrorHandler: expect.any(Function),
  });
  expect(pause).not.toHaveBeenCalled();
  expect(video.currentTime).toBe(15);
});

it('captures the padded X detail wrapper without changing the reply field', async () => {
  document.body.innerHTML = `<div data-navigation-stop class="px-horizontal py-vertical" style="padding:15px 20px">
    <article><div data-composer="v1"><textarea placeholder="发布你的回复"></textarea></div></article>
  </div>`;
  const article = document.querySelector('article')!;
  const field = article.querySelector('textarea')!;
  const original = document.body.innerHTML;
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((node, pseudo) =>
    node === field && pseudo === '::placeholder'
      ? ({ color: 'rgb(102, 102, 102)' } as CSSStyleDeclaration)
      : styles(node),
  );
  vi.mocked(toPng).mockResolvedValueOnce('data:image/png;base64,AA==');
  await captureTwitterScreenshots([article]);
  expect(toPng).toHaveBeenLastCalledWith(
    article.parentElement,
    expect.objectContaining({
      fontEmbedCSS: expect.stringContaining('rgb(102, 102, 102)'),
    }),
  );
  expect(field.value).toBe('');
  expect(document.body.innerHTML).toBe(original);
});

it.each(['inside', 'beside'])(
  'hides only the avatar %s the composer in the image copy',
  async (layout) => {
    const avatar =
      '<img alt="@viewer" src="https://pbs.twimg.com/profile_images/123/avatar_normal.png" srcset="https://pbs.twimg.com/profile_images/123/avatar_x96.png 2x">';
    document.body.innerHTML = `<article><div>${avatar}</div><time>12:00</time>
    <div role="link">${avatar}</div><div>${layout === 'beside' ? avatar : ''}
      <div data-composer>${layout === 'inside' ? avatar : ''}<textarea>draft</textarea></div>
    </div></article>`;
    const article = document.querySelector('article')!;
    const original = article.innerHTML;
    vi.mocked(toPng).mockResolvedValueOnce('data:image/png;base64,AA==');
    await captureTwitterScreenshots([article]);
    const css = vi.mocked(toPng).mock.lastCall![1]?.fontEmbedCSS ?? '';
    expect(css).toContain('visibility: hidden !important');
    const copy = article.cloneNode(true) as HTMLElement;
    const images = copy.querySelectorAll('img');
    for (const image of images) {
      image.src = 'data:image/png;base64,AA==';
      image.removeAttribute('srcset');
    }
    const selector = css.split('\n').at(-1)!.split('{')[0].trim();
    expect([...images].map((image) => image.matches(selector))).toEqual([false, false, true]);
    expect(article.innerHTML).toBe(original);
  },
);

it('does not capture siblings or replace a reply draft', async () => {
  document.body.innerHTML = `<div data-navigation-stop class="px-horizontal py-vertical">
    <article><div data-composer><textarea placeholder="Reply">draft</textarea></div></article>
    <article>Another post</article>
  </div>`;
  const article = document.querySelector('article')!;
  vi.mocked(toPng).mockResolvedValueOnce('data:image/png;base64,AA==');
  await captureTwitterScreenshots([article]);
  const [target, options] = vi.mocked(toPng).mock.lastCall!;
  expect(target).toBe(article);
  expect(options?.fontEmbedCSS).toBeUndefined();
  expect(article.querySelector('textarea')!.value).toBe('draft');
});

it('restores SVG icons on capture failure', async () => {
  document.body.innerHTML =
    '<svg><symbol id="icon"><path/></symbol></svg><article><svg><use href="#icon"/></svg></article>';
  const article = document.querySelector('article')!;
  const original = article.innerHTML;
  vi.mocked(toPng).mockRejectedValueOnce(new Error('capture failed'));
  await expect(captureTwitterScreenshots([article])).rejects.toThrow('capture failed');
  expect(article.innerHTML).toBe(original);
});

it('merges only multiple posts in order and releases decoded images', async () => {
  const posts = [document.createElement('article'), document.createElement('article')];
  const images = [20, 35].map((height) => ({ height, width: 50, close: vi.fn() }));
  const drawImage = vi.fn();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn().mockResolvedValueOnce(images[0]).mockResolvedValueOnce(images[1]),
  );
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext() {
        return { fillRect: vi.fn(), drawImage };
      }
      async convertToBlob() {
        return new Blob(['abc'], { type: 'image/png' });
      }
    },
  );
  vi.mocked(toPng).mockResolvedValue('data:image/png;base64,AA==');
  expect(await captureTwitterScreenshots(posts)).toBe('data:image/png;base64,YWJj');
  expect(drawImage.mock.calls).toEqual([
    [images[0], 0, 0],
    [images[1], 0, 20],
  ]);
  for (const image of images) expect(image.close).toHaveBeenCalledOnce();
});
