import { appState } from "../../../shared/store";
import { platformState } from "../platform";
import {
  translateEntries,
  waitATick,
  type TranslationEntry,
} from "../../../shared/utils";
import { captureScreenshots, extractAllTweetImages } from "./tweetMedia";
import { setVideoSize } from "./videoHandler";
import {
  getTweetName,
  getTweetTextElement,
  getTweetTime,
  getTweetUserName,
} from "../utils";

const TEXT_SEPARATOR = "\n---------------\n";

function extractTweetTextContent(tweetTextElement: HTMLElement): string {
  let textContent = "";
  for (const node of Array.from(tweetTextElement.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      textContent += node.textContent ?? "";
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;

    const element = node as HTMLElement;
    if (element.nodeName === "IMG") {
      textContent += (element as HTMLImageElement).alt;
    } else {
      textContent += element.innerText;
    }
  }
  return textContent || tweetTextElement.innerText;
}

function expandTruncatedTweet(article: HTMLElement): void {
  article
    .querySelector<HTMLElement>('button[data-testid="tweet-text-show-more-link"]')
    ?.click();

  const buttons = Array.from(
    article.querySelectorAll<HTMLElement>("button, [role='button']"),
  );
  for (const button of buttons) {
    if (button.closest("article") !== article) continue;
    const label = (button.innerText || button.textContent || "").trim();
    if (/^(显示更多|展开|Show more|Read more)$/i.test(label)) {
      button.click();
    }
  }
}

async function extractTweetTexts(articleList: HTMLElement[]): Promise<TranslationEntry[]> {
  const entries: TranslationEntry[] = [];
  for (const article of articleList) {
    const textDiv = getTweetTextElement(article);
    const content = textDiv ? extractTweetTextContent(textDiv) : "";
    entries.push({
      header: `${getTweetUserName(article)} · ${getTweetTime(article).toLocaleString()}`,
      content,
    });
  }
  return entries;
}

export async function copyTweet(articleList: HTMLElement[]): Promise<string> {
  const { removeOverlay } = await setVideoSize(articleList);

  const copyContentList: string[] = [];

  for (const article of articleList) {
    expandTruncatedTweet(article);
  }
  await waitATick();

  if (platformState.configBar.translate) {
    appState.loading.text = "正在翻译文本";
  }
  const entries = await extractTweetTexts(articleList);
  const text = await translateEntries(
    entries,
    platformState.configBar.translate,
    TEXT_SEPARATOR,
  );
  if (text) {
    copyContentList.push(text);
  }

  if (platformState.configBar.captureScreenshot !== false) {
    const screenshot = await captureScreenshots(
      articleList,
      getTweetName(articleList[0]),
    );
    copyContentList.push(screenshot);
  }

  if (platformState.configBar.copyImages) {
    const images = await extractAllTweetImages(articleList);
    copyContentList.push(...images);
  }

  await removeOverlay();

  return copyContentList.join("\n");
}
