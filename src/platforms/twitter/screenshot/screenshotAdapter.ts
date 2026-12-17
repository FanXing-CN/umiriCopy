import { waitATick } from '../../../shared/utils';
import { captureAndMergeScreenshots } from '../../../shared/copy/screenshot';

export function getTwitterScreenshotTarget(article: HTMLElement): HTMLElement {
  const parent = article.parentElement;
  if (
    parent?.matches('div[data-navigation-stop], div[role="article"]') &&
    parent.childElementCount === 1 &&
    parent.classList.contains('px-horizontal') &&
    parent.classList.contains('py-vertical')
  ) {
    return parent;
  }
  return article;
}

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

// X 的输入文字是透明的，截图副本不会自动继承网页的 ::placeholder 样式。
function replyPlaceholderStyle(target: HTMLElement): string {
  const selector = '[data-composer] textarea[placeholder]';
  const field = target.querySelector<HTMLTextAreaElement>(selector);
  if (!field || field.value || !field.placeholder) return '';
  const { color } = getComputedStyle(field, '::placeholder');
  return color
    ? `${selector}::placeholder { color: ${color}; -webkit-text-fill-color: ${color}; }`
    : '';
}

export async function captureTwitterScreenshots(articles: HTMLElement[]): Promise<string> {
  await waitATick();
  const targets = articles.map(getTwitterScreenshotTarget);
  const restoreIcons = inlineSvgUseElements(targets);
  try {
    return await captureAndMergeScreenshots(targets, replyPlaceholderStyle);
  } finally {
    restoreIcons();
  }
}
