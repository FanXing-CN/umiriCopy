<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import PlatformShell from '../../shared/platform/PlatformShell.vue';
import { exitPlatformSession } from '../../shared/platform/platformSession';
import { bilibiliPlatform } from './platform';
import { postSelector } from './articleCollector';

// 个人空间的路由切换不刷新网页；只在有动态的页面显示入口。
const visible = ref(false);
let lastUrl = location.href;
const observer = new MutationObserver(refresh);
function refresh() {
  if (location.href !== lastUrl && bilibiliPlatform.state.configBar.visible) {
    exitPlatformSession(bilibiliPlatform.state, bilibiliPlatform.observer);
  }
  lastUrl = location.href;
  visible.value =
    !!document.querySelector(postSelector) || bilibiliPlatform.state.configBar.visible;
}
onMounted(() => {
  refresh();
  observer.observe(document.querySelector('#app') ?? document.body, {
    childList: true,
    subtree: true,
  });
});
onUnmounted(() => observer.disconnect());
</script>

<template>
  <PlatformShell v-if="visible" :platform="bilibiliPlatform" />
</template>
