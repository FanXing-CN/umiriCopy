import { appState } from "../../shared/store";
import { createPlatformStore } from "../../shared/composables/createPlatformStore";
import { createArticleSelectorObserver } from "../../shared/composables/createArticleSelectorObserver";
import { isNestedArticle } from "./utils";

export const { platformState, configItems, updateConfig, loadPlatformConfig } =
    createPlatformStore("twitter");

export const observer = createArticleSelectorObserver({
    prefix: "tweet-copy",
    articleIdPrefix: "article",
    articleSelector: "article",
    articleFilter: (article) => !isNestedArticle(article),
    getObserverTarget: () => {
        const main = document.querySelector("main");
        if (main) return main;

        let currElement: HTMLElement | null = document.querySelector("article");
        while (currElement) {
            if (currElement.dataset.testid === "cellInnerDiv") {
                return currElement.parentElement;
            }
            currElement = currElement.parentElement;
        }
        return document.body;
    },
    onObserverChange: () => {
        const currentArticleIds = new Set<string>();
        const articleList = Array.from(document.querySelectorAll("article"));
        for (const article of articleList) {
            const articleEl = article as HTMLElement;
            if (isNestedArticle(articleEl)) continue;
            const id = articleEl.dataset.selectorId;
            if (id) currentArticleIds.add(id);
        }
        for (const selectedId of appState.selectedArticles) {
            if (!currentArticleIds.has(selectedId)) {
                appState.selectedArticles.delete(selectedId);
            }
        }
    },
});
