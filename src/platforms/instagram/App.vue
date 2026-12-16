<script setup lang="ts">
import { computed } from "vue";
import LoadingPanel from "../../shared/components/LoadingPanel.vue";
import ActionBar from "../../shared/components/ActionBar.vue";
import PreviewDialog from "../../shared/components/PreviewDialog.vue";
import Toast from "../../shared/components/Toast.vue";
import FloatingCopyButton from "../../shared/components/FloatingCopyButton.vue";
import ConfigBar from "../../shared/components/ConfigBar.vue";
import { appState, refreshProvidersFromStorage } from "../../shared/store";
import { usePlatformCopy } from "../../shared/composables/usePlatformCopy";
import { platformState, configItems, updateConfig, observer, loadPlatformConfig } from "./platform";
import { copyInstagram } from "./composables/useCopyInstagram";
import { handleDownloadVideo } from "./composables/videoHandler";

const { handleCancel, handleSubmit, handleUpdateItem } = usePlatformCopy({
  platformState,
  updateConfig,
  getSelectedArticleElements: observer.getSelectedArticleElements,
  unmountAllSelectors: observer.unmountAllSelectors,
  copyArticles: copyInstagram,
});

const handleFloatingButtonClick = async () => {
  await refreshProvidersFromStorage();
  await loadPlatformConfig();
  platformState.configBar.visible = true;
  appState.selectMode.active = true;
  observer.mountSelectorsToAllArticles();
};

const showDownloadVideo = computed(() => {
  if (appState.selectedArticles.size !== 1) return false;
  const selectedArticles = observer.getSelectedArticleElements();
  const article = selectedArticles[0];
  return article.querySelector("video") != null;
});
</script>

<template>
  <Toast />
  <LoadingPanel />
  <ActionBar />
  <FloatingCopyButton label="复制" visible @click="handleFloatingButtonClick" />
  <ConfigBar
    :visible="platformState.configBar.visible"
    :items="configItems"
    :selected-count="appState.selectedArticles.size"
    submit-label="复制"
    selected-count-label="已选中帖子"
    :show-download-video="showDownloadVideo"
    @cancel="handleCancel"
    @submit="handleSubmit"
    @update:item="handleUpdateItem"
    @download-video="handleDownloadVideo"
  />
  <PreviewDialog />
</template>
