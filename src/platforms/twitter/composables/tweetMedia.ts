import { appState } from "../../../shared/store";
import { platformState } from "../platform";
import { toPng } from "html-to-image";
import { processImage, formatImageHtml, sleep } from "../../../shared/utils";
import {
  getTweetName,
  getTweetPart,
  isNewTwitterDom,
  isOwnContentElement,
} from "../utils";

const ORIG_IMAGE_PARAM = "orig";

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function captureScreenshots(articleList: HTMLElement[], tweetName: string): Promise<string> {
  appState.loading.text = "正在获取截图";

  const screenshots: string[] = [];
  for (const article of articleList) {
    const dataUrl = await toPng(article, { backgroundColor: "white" });
    screenshots.push(dataUrl);
  }

  const imageElements = await Promise.all(screenshots.map(loadImage));
  const totalHeight = imageElements.reduce((sum, img) => sum + img.naturalHeight, 0);
  const maxWidth = Math.max(...imageElements.map((img) => img.naturalWidth));

  const canvas = document.createElement("canvas");
  canvas.width = maxWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let yOffset = 0;
  for (const img of imageElements) {
    const x = (maxWidth - img.naturalWidth) / 2;
    ctx.drawImage(img, x, yOffset);
    yOffset += img.naturalHeight;
  }

  const mergedBase64 = canvas.toDataURL("image/png");
  const result = await processImage({ name: `${tweetName}.jpg`, url: mergedBase64 }, platformState.configBar.download);
  return formatImageHtml(result);
}

function getImgElementList(divList: HTMLElement[]): HTMLImageElement[] {
  const ariaLabelledbyDiv = divList.find((item) => item.getAttribute("aria-labelledby"));
  const extraElement = ariaLabelledbyDiv?.children[0] as HTMLElement | undefined;
  const span = extraElement?.querySelector("span");

  if (!ariaLabelledbyDiv || !extraElement) return [];
  if (span && span.textContent !== "ALT" && span.parentElement?.nodeName !== "A") return [];

  return Array.from(extraElement.querySelectorAll("img"));
}

function getNewDomMediaImages(article: HTMLElement): HTMLImageElement[] {
  const attachments = getTweetPart(article, "-attachments") ?? article;
  return Array.from(attachments.querySelectorAll("img")).filter((img) => {
    // 排除引用推文中的图片/头像
    if (!isOwnContentElement(img, article)) return false;

    const src = img.currentSrc || img.src || "";
    if (!/pbs\.twimg\.com\/media\//.test(src)) return false;

    // 排除视频缩略图（与 video 处于同一媒体容器中）
    let parent = img.parentElement;
    while (parent && parent !== article) {
      const hasOwnVideo = Array.from(parent.querySelectorAll("video")).some(
        (video) => isOwnContentElement(video, article),
      );
      if (hasOwnVideo) return false;
      parent = parent.parentElement;
    }

    return true;
  });
}

function getOwnMediaImages(article: HTMLElement): HTMLImageElement[] {
  if (isNewTwitterDom(article)) {
    return getNewDomMediaImages(article);
  }
  const divList = Array.from(article.querySelectorAll("div")) as HTMLElement[];
  return getImgElementList(divList);
}

async function extractTweetImages(article: HTMLElement, tweetName: string, startIndex: number, totalCount: number): Promise<string[]> {
  const imgElementList = getOwnMediaImages(article);
  const images: string[] = [];
  let index = startIndex;

  for (const imgElement of imgElementList) {
    appState.loading.text = `正在获取图片（${index++}/${totalCount}）`;
    const [baseUrl, search] = imgElement.src.split("?");
    const searchParam = new URLSearchParams(search);
    searchParam.set("name", ORIG_IMAGE_PARAM);
    const imgUrl = baseUrl + "?" + searchParam.toString();

    const result = await processImage({ name: `${tweetName}_${baseUrl.split("/").pop()}.jpg`, url: imgUrl }, platformState.configBar.download);
    images.push(formatImageHtml(result));
  }

  return images;
}

async function extractAllTweetImages(articleList: HTMLElement[]): Promise<string[]> {
  const allImages: string[] = [];
  let globalIndex = 1;
  let totalCount = 0;

  for (const article of articleList) {
    totalCount += getOwnMediaImages(article).length;
  }

  for (const article of articleList) {
    article.scrollIntoView({ behavior: "instant", block: "center" });
    await sleep(200);
    const tweetName = getTweetName(article);
    const images = await extractTweetImages(article, tweetName, globalIndex, totalCount);
    globalIndex += images.length;
    allImages.push(...images);
  }

  return allImages;
}

export { captureScreenshots, extractAllTweetImages };
