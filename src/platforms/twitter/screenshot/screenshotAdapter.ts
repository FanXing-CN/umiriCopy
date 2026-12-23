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

function replyAvatarStyle(target: HTMLElement): string {
  const article = target.matches('article') ? target : target.querySelector('article');
  const composer = article?.querySelector('[data-composer], [data-testid="tweetTextarea_0"]');
  if (!article || !composer || composer.closest('article') !== article) return '';

  // 头像可能与编辑器并列。只在回复行内查找，不上溯到作者或引用帖所在的容器。
  for (let row: Element | null = composer; row && row !== article; row = row.parentElement) {
    if (row.querySelector('article, time, [data-testid="User-Name"], [role="link"]:not(a)')) break;
    const avatar = row.querySelector(
      'img[alt^="@"]:is([src*="/profile_images/"], [srcset*="/profile_images/"], [src*="/default_profile_images/"])',
    );
    if (!avatar) continue;

    // html-to-image 会重写 src 并内联可见性。按节点位置仅在副本隐藏，保留占位。
    const path = [];
    for (let node: Element = avatar; node !== article; node = node.parentElement!) {
      let index = 1;
      for (
        let sibling = node.previousElementSibling;
        sibling;
        sibling = sibling.previousElementSibling
      ) {
        if (sibling.localName === node.localName) index++;
      }
      path.unshift(`${node.localName}:nth-of-type(${index})`);
    }
    return `article > ${path.join(' > ')} { visibility: hidden !important; }`;
  }
  return '';
}

function twitterScreenshotStyle(target: HTMLElement): string {
  return [replyPlaceholderStyle(target), replyAvatarStyle(target)].filter(Boolean).join('\n');
}

export async function captureTwitterScreenshots(articles: HTMLElement[]): Promise<string> {
  await waitATick();
  const targets = articles.map(getTwitterScreenshotTarget);
  const restoreIcons = inlineSvgUseElements(targets);
  try {
    return await captureAndMergeScreenshots(targets, twitterScreenshotStyle);
  } finally {
    restoreIcons();
  }
}
