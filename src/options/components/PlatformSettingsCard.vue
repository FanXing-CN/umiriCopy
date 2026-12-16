<script setup lang="ts">
import type { PlatformConfig, ProviderConfig } from "../types";

const props = defineProps<{
  title: string;
  platformKey: string;
  modelValue: PlatformConfig;
  providers: ProviderConfig[];
  hasScreenshot?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: PlatformConfig];
  change: [];
}>();

const updateField = <K extends keyof PlatformConfig>(
  key: K,
  value: PlatformConfig[K],
) => {
  const next: PlatformConfig = { ...props.modelValue, [key]: value };
  if (key === "copyImages" && !value) {
    next.download = false;
  }
  emit("update:modelValue", next);
  emit("change");
};
</script>

<template>
  <div class="platform-settings-card">
    <div class="card-header">
      <span class="platform-title">{{ title }}</span>
    </div>
    <div class="card-body">
      <div class="setting-row">
        <div class="setting-info">
          <span class="setting-label">默认开启翻译</span>
          <span class="setting-desc">点击复制时默认启用 AI 翻译</span>
        </div>
        <button
          type="button"
          class="toggle-btn"
          :class="{ active: modelValue.translate }"
          @click="updateField('translate', !modelValue.translate)"
        >
          <span class="toggle-indicator"></span>
        </button>
      </div>

      <div v-if="modelValue.translate" class="setting-row">
        <div class="setting-info">
          <span class="setting-label">默认翻译服务</span>
          <span class="setting-desc">未指定时跟随全局默认服务</span>
        </div>
        <select
          class="select-input"
          :value="modelValue.providerId ?? ''"
          @change="updateField('providerId', ($event.target as HTMLSelectElement).value || null)"
        >
          <option value="">跟随全局默认</option>
          <option v-for="provider in providers" :key="provider.id" :value="provider.id">
            {{ provider.name }}
          </option>
        </select>
      </div>

      <div v-if="hasScreenshot" class="setting-row">
        <div class="setting-info">
          <span class="setting-label">默认截取原推文图片</span>
          <span class="setting-desc">生成推文视觉卡片并置入剪贴板</span>
        </div>
        <button
          type="button"
          class="toggle-btn"
          :class="{ active: modelValue.captureScreenshot }"
          @click="updateField('captureScreenshot', !modelValue.captureScreenshot)"
        >
          <span class="toggle-indicator"></span>
        </button>
      </div>

      <div class="setting-row">
        <div class="setting-info">
          <span class="setting-label">默认复制图片</span>
          <span class="setting-desc">获取帖子附带的媒体图片</span>
        </div>
        <button
          type="button"
          class="toggle-btn"
          :class="{ active: modelValue.copyImages }"
          @click="updateField('copyImages', !modelValue.copyImages)"
        >
          <span class="toggle-indicator"></span>
        </button>
      </div>

      <div v-if="modelValue.copyImages" class="setting-row">
        <div class="setting-info">
          <span class="setting-label">默认图片下载到本地</span>
          <span class="setting-desc">复制时将图片自动保存到浏览器下载目录</span>
        </div>
        <button
          type="button"
          class="toggle-btn"
          :class="{ active: modelValue.download }"
          @click="updateField('download', !modelValue.download)"
        >
          <span class="toggle-indicator"></span>
        </button>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
$bg-white: rgb(255, 255, 255);
$bg-input: rgb(247, 249, 249);
$border-color: rgb(239, 243, 244);
$text-primary: rgb(15, 20, 25);
$text-secondary: rgb(113, 118, 123);
$accent: rgb(15, 20, 25);

.platform-settings-card {
  background: $bg-white;
  border: 1px solid $border-color;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 0 6px rgba(0, 0, 0, 0.1);
}

.card-header {
  padding: 16px 20px;
  border-bottom: 1px solid $border-color;
}

.platform-title {
  font-size: 16px;
  font-weight: 700;
  color: $text-primary;
}

.card-body {
  padding: 4px 20px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid $border-color;

  &:last-child {
    border-bottom: none;
  }
}

.setting-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.setting-label {
  font-size: 15px;
  font-weight: 600;
  color: $text-primary;
}

.setting-desc {
  font-size: 13px;
  color: $text-secondary;
}

.select-input {
  background-color: $bg-input;
  color: $text-primary;
  border: 1px solid $border-color;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 14px;
  cursor: pointer;
  min-width: 150px;
  outline: none;

  &:focus {
    border-color: $accent;
  }
}

.toggle-btn {
  width: 44px;
  height: 24px;
  border-radius: 12px;
  border: none;
  background-color: rgb(207, 217, 222);
  cursor: pointer;
  position: relative;
  transition: background-color 0.2s;
  flex-shrink: 0;

  &.active {
    background-color: $accent;
  }
}

.toggle-indicator {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background-color: rgb(255, 255, 255);
  transition: transform 0.2s;

  .toggle-btn.active & {
    transform: translateX(20px);
  }
}
</style>
