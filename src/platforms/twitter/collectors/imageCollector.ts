import { buildFileName } from '../../../shared/utils';
import type { ArticleImageData } from '../../../shared/copy/types';
import {
  getTweetPart,
  getTweetTime,
  getTweetUserScreenName,
  isNewTwitterDom,
  isOwnContentElement,
} from '../utils';

function setImageQuality(url: string, quality: string): string {
  const urlObj = new URL(url);
  urlObj.searchParams.set('name', quality);
  return urlObj.toString();
}

function getNewDomMediaImages(article: HTMLElement): HTMLImageElement[] {
  const attachments = getTweetPart(article, '-attachments') ?? article;
  // 混合轮播中照片和视频共享祖先，只排除播放器内的图片和实际视频封面。
  const posters = new Set(
    Array.from(attachments.querySelectorAll<HTMLVideoElement>('video[poster]'))
      .filter((video) => isOwnContentElement(video, article))
      .map((video) => video.poster.split('?')[0]),
  );
  return Array.from(attachments.querySelectorAll('img')).filter((img) => {
    if (!isOwnContentElement(img, article)) return false;
    if (img.closest('video, [data-testid="videoPlayer"], [data-testid="videoComponent"]')) {
      return false;
    }
    const src = img.currentSrc || img.src;
    return /^https?:\/\/pbs\.twimg\.com\/media\//.test(src) && !posters.has(src.split('?')[0]);
  });
}

function buildImageData(
  source: string,
  index: number,
  userName: string,
  date: Date,
  alt: string,
): ArticleImageData | null {
  if (!source) return null;
  const url = setImageQuality(source, 'orig');
  const path = new URL(url).pathname.split('/').pop() || `image_${index + 1}`;
  const extensionMatch = path.match(/\.([^.]+)$/);
  const fileName = extensionMatch ? path.slice(0, -extensionMatch[0].length) : path;
  const imageName = buildFileName(userName, date, fileName, 'jpg');
  return { alt, url, imageName };
}

export async function collectArticleImageData(
  article: HTMLElement,
  includeAlt: boolean,
): Promise<ArticleImageData[]> {
  const userName = getTweetUserScreenName(article);
  const date = getTweetTime(article);
  const result: ArticleImageData[] = [];

  if (isNewTwitterDom(article)) {
    const images = getNewDomMediaImages(article);
    for (let index = 0; index < images.length; index++) {
      const image = images[index];
      const imageData = buildImageData(
        image.currentSrc || image.src,
        index,
        userName,
        date,
        includeAlt ? image.alt || '' : '',
      );
      if (imageData) result.push(imageData);
    }
    return result;
  }

  const media = article.querySelector<HTMLElement>('div[aria-labelledby]')?.children[0] as
    HTMLElement | undefined;
  if (!media || media.querySelector('time')) return [];

  const imageLinks = Array.from(media.querySelectorAll('a[href*="/photo/"]'));
  for (let index = 0; index < imageLinks.length; index++) {
    const imageLink = imageLinks[index];
    const image = imageLink.querySelector<HTMLImageElement>('img');
    if (!image) continue;
    const hasAltNode = Array.from(imageLink.parentElement?.querySelectorAll('span') || []).some(
      (item) => item.textContent === 'ALT',
    );
    const alt = includeAlt && hasAltNode ? image.alt : '';
    const imageData = buildImageData(image.src, index, userName, date, alt);
    if (imageData) result.push(imageData);
  }

  return result;
}
