import type { ArticleData, ArticleImageData, CopyPipelineOptions } from '../../shared/copy/types';
import { buildFileName } from '../../shared/utils';

export const postSelector = '.bili-opus-view, .bili-dyn-item';
const excluded =
  '.bili-dyn-content__orig, .bili-dyn-item__orig, .bili-dyn-card-video, .opus-module-top__album__cover';

function ownElements(article: HTMLElement, selector: string) {
  return Array.from(article.querySelectorAll<HTMLElement>(selector)).filter(
    (element) => element.closest(postSelector) === article && !element.closest(excluded),
  );
}

function readText(root?: HTMLElement): string {
  if (!root) return '';
  function read(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (!(node instanceof HTMLElement)) return '';
    if (
      node.matches(
        `${excluded}, ${postSelector}, .bili-dyn-pic, .opus-para-pic, .bili-rich-text__action, script, style, [hidden]`,
      )
    )
      return '';
    if (node.tagName === 'BR') return '\n';
    if (node instanceof HTMLImageElement) return node.alt || node.title;
    const text = Array.from(node.childNodes, read).join('');
    if (node.matches('p, h1, h2, h3, h4, li, blockquote')) return `${text.trim() || ''}\n`;
    if (node.tagName === 'DIV' && text && !text.endsWith('\n')) return `${text}\n`;
    return text;
  }
  return read(root)
    .replace(/\u00a0/g, ' ')
    .trim();
}

function readTime(element?: HTMLElement): string {
  if (!element) return '';
  const label = element.textContent?.trim() ?? '';
  for (const value of [element.getAttribute('datetime'), element.title, label]) {
    if (!value) continue;
    const match = value.match(
      /(\d{4})[年/-](\d{1,2})[月/-](\d{1,2})日?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/,
    );
    if (match) {
      const [, year, month, day, hours, minutes, seconds = '0'] = match;
      return new Date(+year, +month - 1, +day, +hours, +minutes, +seconds).toISOString();
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value)))
      return new Date(value).toISOString();
  }
  return label;
}

function originalImage(element: HTMLElement): URL | undefined {
  const sources = [
    element.dataset.original,
    element.dataset.src,
    element.getAttribute('src'),
    element instanceof HTMLImageElement ? element.currentSrc : '',
    element.style.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1],
  ];
  for (const source of sources) {
    if (!source || !/^(?:https?:)?\/\//i.test(source)) continue;
    let url: URL;
    try {
      url = new URL(source, 'https://www.bilibili.com');
    } catch {
      continue;
    }
    if (!/^i[012]\.hdslb\.com$/.test(url.host) || !url.pathname.startsWith('/bfs/')) continue;
    url.protocol = 'https:';
    url.pathname = url.pathname.split('@')[0];
    url.search = '';
    url.hash = '';
    if (/\.(?:jpe?g|png|gif|webp|avif)$/i.test(url.pathname)) return url;
  }
}

function collectImages(article: HTMLElement, userName: string, time: string): ArticleImageData[] {
  const images: ArticleImageData[] = [];
  const seen = new Set<string>();
  const author = userName.replace(/[<>:"/\\|?*]/g, '_');
  const date = new Date(time);
  for (const element of ownElements(
    article,
    '.bili-dyn-pic, .bili-dyn-pic__img, .bili-dyn-pic img, .opus-para-pic img, .bili-album__preview img, .bili-album__preview__picture',
  )) {
    const url = originalImage(element);
    if (!url || seen.has(url.pathname)) continue;
    seen.add(url.pathname);
    const name = url.pathname
      .split('/')
      .pop()!
      .replace(/[^a-zA-Z0-9_.-]/g, '_');
    const dot = name.lastIndexOf('.');
    const imageName =
      /^\d{4}-\d{2}-\d{2}T/.test(time) && Number.isFinite(date.getTime())
        ? buildFileName(author, date, name.slice(0, dot), name.slice(dot + 1))
        : `@${author}_${name}`;
    images.push({ url: url.href, alt: '', imageName });
  }
  return images;
}

export function collectArticleData(
  article: HTMLElement,
  options: Pick<CopyPipelineOptions, 'copyImages'>,
): ArticleData {
  const first = (selector: string) => ownElements(article, selector)[0];
  const userName =
    first(
      '.opus-module-author__name, .bili-dyn-title__text, .bili-dyn-title__name',
    )?.textContent?.trim() || 'unknown';
  const time = readTime(
    first('.opus-module-author__pub__text, .bili-dyn-time, .bili-dyn-item__time, time[datetime]'),
  );
  const title = readText(first('.opus-module-title__text, .bili-dyn-content__title'));
  const body = readText(
    first('.opus-module-content, .bili-rich-text__content') ??
      first('.bili-dyn-content__rich-text, .bili-rich-text'),
  );
  return {
    userName,
    time,
    textContent: [title, body].filter(Boolean).join('\n'),
    imageDataList: options.copyImages ? collectImages(article, userName, time) : [],
  };
}
