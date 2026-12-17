import { getFontEmbedCSS, toPng } from 'html-to-image';

function articleBackground(article: HTMLElement): string {
  for (let node: HTMLElement | null = article; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)') return color;
  }
  return 'white';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('截图数据读取失败'));
    reader.readAsDataURL(blob);
  });
}

export async function captureAndMergeScreenshots(
  articles: HTMLElement[],
  getExtraCSS?: (article: HTMLElement) => string,
): Promise<string> {
  if (!articles.length) return '';
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const article of articles) {
      const extraCSS = getExtraCSS?.(article);
      // html-to-image 将这段样式嵌入副本；传入自定义样式时也要保留站点字体。
      const fontEmbedCSS = extraCSS ? `${await getFontEmbedCSS(article)}\n${extraCSS}` : undefined;
      const png = await toPng(article, {
        fontEmbedCSS,
        backgroundColor: articleBackground(article),
        pixelRatio: Math.max(2, window.devicePixelRatio || 1),
        // 头像或表情加载失败时保留原有布局，不中断整条推文的截图。
        imagePlaceholder:
          'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        onImageErrorHandler: () => undefined,
      });
      if (articles.length === 1) return png;
      bitmaps.push(await createImageBitmap(await (await fetch(png)).blob()));
    }
    const width = Math.max(...bitmaps.map((image) => image.width));
    const canvas = new OffscreenCanvas(
      width,
      bitmaps.reduce((sum, image) => sum + image.height, 0),
    );
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建截图画布');
    let y = 0;
    for (const [index, image] of bitmaps.entries()) {
      context.fillStyle = articleBackground(articles[index]);
      context.fillRect(0, y, width, image.height);
      context.drawImage(image, Math.floor((width - image.width) / 2), y);
      y += image.height;
    }
    return blobToDataUrl(await canvas.convertToBlob({ type: 'image/png' }));
  } finally {
    bitmaps.forEach((image) => image.close());
  }
}
