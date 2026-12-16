import { getTweetDetail, type TweetMedia } from '../services/twitterApi';
import { buildFileName } from '../../../shared/utils';
import type { VideoDownloadResource } from '../../../shared/composables/useVideoDownload';
import { getOwnArticleVideos, getTweetTime, getTweetUserScreenName } from '../utils';

interface PlayerProps {
  progressiveSrc?: unknown;
  downloadUrl?: unknown;
  src?: unknown;
  content?: {
    mediaAssetUrl?: unknown;
  } | null;
}

interface FiberNode {
  memoizedProps?: unknown;
  pendingProps?: unknown;
  return?: FiberNode | null;
}

interface TweetVideo {
  url: string;
  filename: string;
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\//.test(value);
}

function isDirectVideoUrl(value: unknown): value is string {
  return isHttpUrl(value) && /\.(mp4|m4v|webm)(\?|$)/i.test(value);
}

function extractUrlFromProps(props: unknown): string | null {
  if (!props || typeof props !== 'object') return null;
  const candidate = props as PlayerProps;

  if (isDirectVideoUrl(candidate.progressiveSrc)) {
    return candidate.progressiveSrc;
  }
  if (isDirectVideoUrl(candidate.downloadUrl)) {
    return candidate.downloadUrl;
  }
  if (isDirectVideoUrl(candidate.src)) {
    return candidate.src;
  }

  const content = candidate.content;
  if (content && typeof content === 'object') {
    const assetUrl = content.mediaAssetUrl;
    if (isDirectVideoUrl(assetUrl)) return assetUrl;
  }

  return null;
}

function getUrlFromReactTree(video: HTMLVideoElement, article: HTMLElement): string | null {
  let current: HTMLElement | null = video.parentElement;
  while (current && article.contains(current)) {
    const reactKeys = Object.keys(current);
    const propsKey = reactKeys.find((key) => key.startsWith('__reactProps$'));
    if (propsKey) {
      const direct = extractUrlFromProps(
        (current as unknown as Record<string, unknown>)[propsKey],
      );
      if (direct) return direct;
    }

    const fiberKey = reactKeys.find((key) => key.startsWith('__reactFiber$'));
    if (fiberKey) {
      let fiber = (current as unknown as Record<string, unknown>)[fiberKey] as
        | FiberNode
        | null
        | undefined;
      let depth = 0;
      while (fiber && depth < 40) {
        const fromProps =
          extractUrlFromProps(fiber.memoizedProps) ?? extractUrlFromProps(fiber.pendingProps);
        if (fromProps) return fromProps;
        fiber = fiber.return;
        depth++;
      }
    }

    current = current.parentElement;
  }
  return null;
}

function getDirectVideoSrc(video: HTMLVideoElement): string | null {
  const src = video.currentSrc || video.src;
  if (isDirectVideoUrl(src) && src.includes('video.twimg.com')) {
    return src;
  }
  return null;
}

function extractVideoFilename(url: string): string {
  const urlWithoutQuery = url.split('?')[0];
  const parts = urlWithoutQuery.split('/');
  const filename = parts[parts.length - 1];
  return filename || 'video.mp4';
}

function extractTweetVideos(article: HTMLElement): TweetVideo[] {
  const videos = getOwnArticleVideos(article);
  const urls: string[] = [];

  for (const video of videos) {
    const url = getDirectVideoSrc(video) ?? getUrlFromReactTree(video, article);
    if (url && !urls.includes(url)) {
      urls.push(url);
    }
  }

  return urls.map((url) => ({
    url,
    filename: extractVideoFilename(url),
  }));
}

function buildVideoFileName(userName: string, date: Date, sourceName: string): string {
  const extensionMatch = sourceName.match(/\.([^.]+)$/);
  const fileExtension = extensionMatch?.[1] || 'mp4';
  const fileName = extensionMatch ? sourceName.slice(0, -extensionMatch[0].length) : sourceName;
  return buildFileName(userName, date, fileName, fileExtension);
}

const filenameFromUrl = (url: string) => url.split('?')[0].split('/').pop() || 'video.mp4';

export async function collectTwitterVideos(article: HTMLElement): Promise<VideoDownloadResource[]> {
  const videos = extractTweetVideos(article);
  if (videos.length > 0) {
    const userName = getTweetUserScreenName(article);
    const date = getTweetTime(article);
    return videos.map((video) => ({
      url: video.url,
      fileName: buildVideoFileName(userName, date, video.filename),
    }));
  }

  const match = article
    .querySelector<HTMLAnchorElement>('a[href*="/status/"]')
    ?.href.match(/\/status\/(\d+)/);
  if (!match) return [];
  const detail = await getTweetDetail(match[1]);
  if (!detail) throw new Error('获取推文信息失败');
  return detail.media
    .filter((m: TweetMedia) => m.type === 'video' && m.videoUrl)
    .flatMap((m) =>
      m.videoUrl
        ? [
            {
              url: m.videoUrl,
              fileName: buildVideoFileName(
                detail.user.screenName,
                new Date(detail.createdAt),
                filenameFromUrl(m.videoUrl),
              ),
            },
          ]
        : [],
    );
}
