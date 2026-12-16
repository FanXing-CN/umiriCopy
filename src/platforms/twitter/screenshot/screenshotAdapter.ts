import { waitATick } from '../../../shared/utils';
import { captureAndMergeScreenshots } from '../../../shared/copy/screenshot';

function inlineSvgUseElements(articles: HTMLElement[]): () => void {
  const replacements: Array<{ group: SVGGElement; use: SVGUseElement }> = [];
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const xlinkNamespace = 'http://www.w3.org/1999/xlink';

  for (const article of articles) {
    for (const use of Array.from(article.querySelectorAll('use'))) {
      const href =
        use.getAttribute('href') ??
        use.getAttribute('xlink:href') ??
        use.getAttributeNS(xlinkNamespace, 'href');
      if (!href || !href.startsWith('#')) continue;

      const definition = document.getElementById(href.slice(1));
      const parent = use.parentNode;
      if (!definition || !parent) continue;

      const group = document.createElementNS(svgNamespace, 'g');
      for (const attribute of Array.from(use.attributes)) {
        if (attribute.name === 'href' || attribute.name === 'xlink:href') continue;
        group.setAttribute(attribute.name, attribute.value);
      }
      for (const child of Array.from(definition.childNodes)) {
        group.appendChild(child.cloneNode(true));
      }

      parent.replaceChild(group, use);
      replacements.push({ group, use });
    }
  }

  return () => {
    for (const { group, use } of replacements.reverse()) {
      group.parentNode?.replaceChild(use, group);
    }
  };
}

async function addVideoPosterOverlays(articles: HTMLElement[]) {
  const overlays: HTMLDivElement[] = [];
  for (const article of articles)
    for (const video of Array.from(article.querySelectorAll('video'))) {
      video.pause();
      video.currentTime = 0;
      if (!video.poster || !video.parentElement) continue;
      const parent = video.parentElement;
      if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
      const overlay = document.createElement('div');
      overlay.style.cssText =
        'position:absolute;top:0;left:0;width:100%;height:100%;display:flex;justify-content:center;align-items:center;background-color:black;z-index:1;';
      const image = document.createElement('img');
      image.src = video.poster;
      image.style.cssText = 'object-fit:contain;width:100%;height:100%;';
      overlay.appendChild(image);
      parent.appendChild(overlay);
      overlays.push(overlay);
    }
  await waitATick();
  return async () => {
    overlays.forEach((overlay) => overlay.remove());
    await waitATick();
  };
}

export function captureTwitterScreenshots(articles: HTMLElement[]): Promise<string> {
  return captureAndMergeScreenshots(articles, {
    before: async () => {
      const restoreSvgUseElements = inlineSvgUseElements(articles);
      const removeOverlays = await addVideoPosterOverlays(articles);
      return async () => {
        await removeOverlays();
        restoreSvgUseElements();
      };
    },
  });
}
