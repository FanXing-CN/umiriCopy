import { sleep, waitATick } from '../../../shared/utils';
import type { ArticleData, CopyPipelineOptions } from '../../../shared/copy/types';
import {
  extractTweetTextContent,
  getTweetTextElement,
  getTweetTime,
  getTweetUserName,
  getTweetUserScreenName,
} from '../utils';
import { collectArticleImageData } from './imageCollector';

function expandTruncatedTweet(article: HTMLElement): void {
  article.querySelector<HTMLElement>('button[data-testid="tweet-text-show-more-link"]')?.click();

  const buttons = Array.from(
    article.querySelectorAll<HTMLElement>("button, [role='button']"),
  );
  for (const button of buttons) {
    if (button.closest('article') !== article) continue;
    const label = (button.innerText || button.textContent || '').trim();
    if (/^(显示更多|展开|Show more|Read more)$/i.test(label)) {
      button.click();
    }
  }
}

export async function collectArticleData(
  article: HTMLElement,
  options: Pick<CopyPipelineOptions, 'copyImages' | 'getAlt'>,
): Promise<ArticleData> {
  expandTruncatedTweet(article);
  await waitATick();
  const textElement = getTweetTextElement(article);
  const textContent = textElement ? extractTweetTextContent(textElement) : '';
  const imageDataList = options.copyImages
    ? await collectArticleImageData(article, options.getAlt ?? false)
    : [];
  return {
    userName: getTweetUserName(article),
    userScreenName: getTweetUserScreenName(article),
    time: getTweetTime(article).toISOString(),
    textContent,
    imageDataList,
  };
}

export async function collectArticlesData(
  articles: HTMLElement[],
  options: Pick<CopyPipelineOptions, 'copyImages' | 'getAlt'>,
): Promise<ArticleData[]> {
  const result: ArticleData[] = [];
  for (const article of articles) {
    article.scrollIntoView({ behavior: 'instant', block: 'center' });
    await sleep(200);
    result.push(await collectArticleData(article, options));
  }
  return result;
}
