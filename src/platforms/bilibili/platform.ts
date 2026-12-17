import { DEFAULT_PLATFORM_CONFIGS } from '../../options/types';
import { createPlatform } from '../../shared/platform/createPlatform';
import { appState } from '../../shared/store';
import { collectArticleData, postSelector } from './articleCollector';

export const bilibiliPlatform = createPlatform({
  id: 'bilibili',
  defaults: DEFAULT_PLATFORM_CONFIGS.bilibili,
  capabilities: {
    copy: true,
    videoDownload: false,
    screenshot: false,
    imageAlt: false,
    developerTools: false,
  },
  observer: {
    articleSelector: postSelector,
    articleFilter: (post) => !post.parentElement?.closest(postSelector),
    getObserverTarget: () => document.querySelector<HTMLElement>('#app') ?? document.body,
  },
  copy: {
    adapter: {
      platform: 'bilibili',
      capabilities: {},
      async collectArticlesData(articles, options) {
        return articles.map((article) => collectArticleData(article, options));
      },
    },
    getOptions: ({ configBar }) => ({
      translate: configBar.translate,
      copyImages: configBar.copyImages,
      download: configBar.download,
      suffix: appState.options.suffix,
    }),
  },
  ui: { floatingButtonLabel: '复制动态', submitLabel: '复制', selectedCountLabel: '已选中动态' },
});
