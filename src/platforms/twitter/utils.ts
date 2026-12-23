import { formatDateForFilename } from '../../shared/utils';

const TWITTER_SNOWFLAKE_EPOCH = 1288834974657;

export function isNestedArticle(article: HTMLElement): boolean {
  return !!article.parentElement?.closest('article');
}

function getTweetWrapper(article: HTMLElement): HTMLElement | null {
  const parent = article.parentElement;
  if (
    parent &&
    parent.getAttribute('role') === 'article' &&
    parent.hasAttribute('aria-labelledby')
  ) {
    return parent;
  }
  return null;
}

export function isOwnContentElement(element: Element, article: HTMLElement): boolean {
  if (element.closest('article') !== article) return false;
  const quotedCard = element.closest('[role="link"]:not(a)');
  return !(quotedCard && article.contains(quotedCard));
}

export function isNewTwitterDom(article: HTMLElement): boolean {
  if (getTweetWrapper(article)) return true;
  // 新版详情页的编辑历史链接也包含 time，不能用它区分新旧版。
  return !Array.from(
    article.querySelectorAll('[data-testid="User-Name"], [data-testid="tweetText"]'),
  ).some((node) => isOwnContentElement(node, article));
}

/**
 * 新版 X 会在包裹 article 的 div[role="article"] 上用 aria-labelledby
 * 引用本条推文的各个部分，id 均以 `-author` / `-time` / `-text` /
 * `-attachments` 等后缀结尾。
 */
export function getTweetPart(article: HTMLElement, suffix: string): HTMLElement | null {
  const wrapper = getTweetWrapper(article);
  if (!wrapper) return null;

  const labels = wrapper.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
  for (const id of labels) {
    if (!id.endsWith(suffix)) continue;
    const element = document.getElementById(id);
    if (element && article.contains(element)) {
      return element as HTMLElement;
    }
  }
  return null;
}

export function getTweetAuthorElement(article: HTMLElement): HTMLElement | null {
  return (
    getTweetPart(article, '-author') ??
    (article.querySelector('div[data-testid="User-Name"]') as HTMLElement | null)
  );
}

function findOwnStatusLink(article: HTMLElement): HTMLAnchorElement | null {
  let fallback: HTMLAnchorElement | null = null;
  let permalink: HTMLAnchorElement | null = null;
  for (const link of article.querySelectorAll<HTMLAnchorElement>('a[href*="/status/"]')) {
    if (!isOwnContentElement(link, article)) continue;
    const path = link.pathname;
    if (/\/status\/\d+\/history\/?$/.test(path) && link.querySelector('time')) return link;
    if (/\/status\/\d+\/?$/.test(path)) permalink ??= link;
    if (/\/status\/\d+\//.test(path)) fallback ??= link;
  }
  return permalink ?? fallback;
}

function normalizeExternalLinkText(anchor: HTMLAnchorElement): string | null {
  const href = anchor.getAttribute('href')?.trim();
  if (!href || href.startsWith('/') || href.startsWith('#')) return null;

  const absoluteHref = /^https?:\/\//i.test(href) ? href : anchor.href;
  if (!/^https?:\/\//i.test(absoluteHref)) return null;
  if (anchor.hostname !== 't.co') return absoluteHref;

  // 旧版 X 将协议和网址末尾藏在独立的 span 中，最后一个省略号仅用于展示。
  let text = anchor.textContent?.trim() ?? '';
  const marker = anchor.lastElementChild;
  if (
    marker?.textContent === '…' &&
    marker.previousElementSibling?.matches('[aria-hidden="true"]') &&
    marker.previousElementSibling !== anchor.firstElementChild
  ) {
    text = text.replace(/…$/, '');
  }
  for (const value of [anchor.dataset.expandedUrl, anchor.dataset.fullUrl, anchor.title, text]) {
    const url = value?.trim();
    if (!url || !/^https?:\/\/\S+$/i.test(url) || /…|\.\.\.$/.test(url)) continue;
    if (URL.canParse(url) && new URL(url).hostname !== 't.co') return url;
  }
  return absoluteHref;
}

function extractNodeText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const element = node as HTMLElement;
  if (element.nodeName === 'BR') return '\n';
  if (element.nodeName === 'IMG') return (element as HTMLImageElement).alt;
  if (element.nodeName === 'A') {
    const link = normalizeExternalLinkText(element as HTMLAnchorElement);
    if (link) return link;
    return element.textContent ?? '';
  }

  let text = '';
  for (const child of Array.from(element.childNodes)) {
    text += extractNodeText(child);
  }
  return text;
}

export function extractTweetTextContent(tweetTextElement: HTMLElement): string {
  let textContent = '';
  for (const node of Array.from(tweetTextElement.childNodes)) {
    textContent += extractNodeText(node);
  }
  return textContent;
}

export function getTweetTextElement(article: HTMLElement): HTMLElement | null {
  const newText = getTweetPart(article, '-text');
  if (newText) return newText;

  if (!isNewTwitterDom(article)) {
    const oldText = article.querySelector('div[data-testid="tweetText"]') as HTMLElement | null;
    if (!oldText) return null;

    // 旧版 DOM 中引用推文的文本位于 div[aria-labelledby] 内，需要跳过
    const oldMediaContainer = article.querySelector('div[aria-labelledby]');
    if (oldMediaContainer?.contains(oldText)) return null;

    return oldText;
  }

  // 新版推文详情页的主推文：正文由包含 text-[length:inherit] 的 span 组成
  const textSpans = Array.from(
    article.querySelectorAll<HTMLElement>('[class*="text-[length:inherit]"]'),
  );
  for (const span of textSpans) {
    if (!isOwnContentElement(span, article)) continue;
    if (span.parentElement) return span.parentElement;
  }

  // 兜底：正文容器通常带有 whitespace-pre-wrap
  const preWrapElements = Array.from(article.querySelectorAll<HTMLElement>('div'));
  for (const element of preWrapElements) {
    if (!isOwnContentElement(element, article)) continue;
    if (
      element.classList.contains('whitespace-pre-wrap') &&
      element.classList.contains('text-primary')
    ) {
      return element;
    }
  }

  return null;
}

function getElementLines(element: HTMLElement): string[] {
  const text = element.innerText || element.textContent || '';
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function getTweetUserScreenName(article: HTMLElement): string {
  if (!isNewTwitterDom(article)) {
    const userInfoElement = article.querySelector(
      'div[data-testid="User-Name"]',
    ) as HTMLElement | null;
    if (!userInfoElement) {
      return 'unknown';
    }
    const userNameText = userInfoElement.children?.[1]?.textContent;
    if (typeof userNameText !== 'string') {
      return 'unknown';
    }
    return userNameText.split('·')[0];
  }

  const authorElement = getTweetAuthorElement(article);
  if (authorElement) {
    const lines = getElementLines(authorElement);
    const handleLine = lines.find((line) => line.startsWith('@'));
    if (handleLine) return handleLine.split('·')[0].trim();
    if (lines[1]) return lines[1].split('·')[0].trim();
    if (lines[0]) return lines[0].split('·')[0].trim();
  }

  // 新版详情页的主推文没有 -author 节点，从头像 alt 或用户链接中提取
  const avatars = Array.from(article.querySelectorAll<HTMLImageElement>('img[alt^="@"]'));
  for (const avatar of avatars) {
    if (isOwnContentElement(avatar, article) && avatar.alt) return avatar.alt;
  }

  const links = Array.from(article.querySelectorAll<HTMLAnchorElement>('a[href]'));
  for (const link of links) {
    if (!isOwnContentElement(link, article)) continue;
    const href = link.getAttribute('href') || '';
    const text = (link.innerText || link.textContent || '').trim().split('\n')[0];
    if (text.startsWith('@') && /^\/[^/]+\/?$/.test(href)) return text;
  }

  return 'unknown';
}

export function getTweetUserName(article: HTMLElement): string {
  if (!isNewTwitterDom(article)) {
    const userInfoElement = article.querySelector(
      'div[data-testid="User-Name"]',
    ) as HTMLElement | null;
    if (!userInfoElement) {
      return 'unknown';
    }
    const userNameText = userInfoElement.children?.[0]?.textContent;
    const userNameElement = Array.from(userInfoElement.querySelectorAll('span')).find(
      (item) => item.textContent === userNameText,
    );
    if (!userNameElement) {
      return 'unknown';
    }
    return extractTweetTextContent(userNameElement as HTMLElement);
  }

  const authorElement = getTweetAuthorElement(article);
  if (authorElement) {
    const lines = getElementLines(authorElement);
    const displayName = lines.find((line) => !line.startsWith('@') && !line.startsWith('·'));
    if (displayName) return displayName;
  }

  const screenName = getTweetUserScreenName(article);
  if (screenName === 'unknown') return 'unknown';

  // 详情页头像、昵称和账号分别链接到同一主页，昵称位于 dir="auto" 中。
  const handle = screenName.replace(/^@/, '');
  for (const link of article.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    if (link.pathname.replace(/\/$/, '').toLowerCase() !== `/${handle.toLowerCase()}`) continue;
    if (!isOwnContentElement(link, article)) continue;
    const name = link.querySelector<HTMLElement>('[dir="auto"]');
    if (!name) continue;
    const displayName = extractTweetTextContent(name).trim();
    if (displayName && displayName !== screenName) return displayName;
  }
  return handle;
}

export function getTweetStatusId(article: HTMLElement): string | null {
  const timeElement = getTweetPart(article, '-time');
  const href =
    timeElement?.getAttribute('href') ?? findOwnStatusLink(article)?.getAttribute('href') ?? null;

  if (!href) return null;
  const match = href.match(/\/status\/(\d+)/);
  return match ? match[1] : null;
}

function getDateFromSnowflake(statusId: string): Date | null {
  // 2006 年等早期推文 ID 不是 snowflake，长度明显较短
  if (statusId.length < 15) return null;

  try {
    const timestamp = Number(BigInt(statusId) >> 22n) + TWITTER_SNOWFLAKE_EPOCH;
    const date = new Date(timestamp);
    if (isNaN(date.getTime()) || timestamp <= TWITTER_SNOWFLAKE_EPOCH) {
      return null;
    }
    return date;
  } catch {
    return null;
  }
}

function parseTimeText(text: string): Date | null {
  const normalized = text.trim();
  if (!normalized) return null;

  const zhFull = normalized.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (zhFull) {
    return new Date(Number(zhFull[1]), Number(zhFull[2]) - 1, Number(zhFull[3]));
  }

  const zhShort = normalized.match(/(\d{1,2})月(\d{1,2})日/);
  if (zhShort) {
    const now = new Date();
    return new Date(now.getFullYear(), Number(zhShort[1]) - 1, Number(zhShort[2]));
  }

  const enFull = normalized.match(/([A-Za-z]{3,})\s+(\d{1,2}),?\s+(\d{4})/);
  if (enFull) {
    const parsed = new Date(`${enFull[1]} ${enFull[2]}, ${enFull[3]}`);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  const enShort = normalized.match(/([A-Za-z]{3,})\s+(\d{1,2})/);
  if (enShort) {
    const now = new Date();
    const parsed = new Date(`${enShort[1]} ${enShort[2]}, ${now.getFullYear()}`);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  const fallback = new Date(normalized);
  return isNaN(fallback.getTime()) ? null : fallback;
}

export function getTweetTime(article: HTMLElement): Date {
  const legacyTimeElement = Array.from(article.querySelectorAll('a > time[datetime]')).find(
    (time) => isOwnContentElement(time, article),
  );
  if (legacyTimeElement) {
    const datetime = legacyTimeElement.getAttribute('datetime');
    if (datetime) {
      const parsed = new Date(datetime);
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  const statusId = getTweetStatusId(article);
  if (statusId) {
    const snowflakeDate = getDateFromSnowflake(statusId);
    if (snowflakeDate) return snowflakeDate;
  }

  const timeElement = getTweetPart(article, '-time') ?? findOwnStatusLink(article);
  if (timeElement) {
    const textDate = parseTimeText(timeElement.innerText || timeElement.textContent || '');
    if (textDate) return textDate;
  }

  return new Date();
}

export function getTweetName(article: HTMLElement): string {
  const userName = getTweetUserName(article);
  const date = getTweetTime(article);
  const timeStr = formatDateForFilename(date);

  return `${userName}_${timeStr}`;
}

export function getOwnArticleVideos(article: HTMLElement): HTMLVideoElement[] {
  if (isNewTwitterDom(article)) {
    return Array.from(article.querySelectorAll('video')).filter((video) =>
      isOwnContentElement(video, article),
    );
  }

  const mediaContainer = article.querySelector('div[aria-labelledby]')?.children?.[0];
  if (!mediaContainer || mediaContainer.querySelector('time')) return [];

  return Array.from(mediaContainer.querySelectorAll('video'));
}
