import { reactive, computed } from "vue";
import { appState, applyProvider } from "../store";
import type { ConfigItem } from "../types";
import {
  getDefaultPlatformConfig,
  normalizePlatformConfig,
  type PlatformKey,
} from "../../options/types";

export interface PlatformState {
  configBar: {
    visible: boolean;
    translate: boolean;
    captureScreenshot?: boolean;
    copyImages: boolean;
    download: boolean;
    selectedProviderId: string | null;
  };
}

export function createPlatformStore(platformKey: PlatformKey) {
  const defaults = getDefaultPlatformConfig(platformKey);
  const platformState = reactive<PlatformState>({
    configBar: {
      visible: false,
      translate: defaults.translate,
      captureScreenshot: defaults.captureScreenshot,
      copyImages: defaults.copyImages,
      download: defaults.download,
      selectedProviderId: null,
    },
  });

  const configItems = computed<ConfigItem[]>(() => {
    const items: ConfigItem[] = [
      {
        key: "translate",
        label: "是否翻译",
        type: "toggle",
        value: platformState.configBar.translate,
      },
      {
        key: "selectedProviderId",
        label: "翻译服务",
        type: "select",
        value: platformState.configBar.selectedProviderId || "",
        dependsOn: "translate",
        options: appState.providers.map((p) => ({
          label: p.name,
          value: p.id,
        })),
      },
    ];

    if (platformKey === "twitter") {
      items.push({
        key: "captureScreenshot",
        label: "是否截图",
        type: "toggle",
        value: platformState.configBar.captureScreenshot ?? true,
      });
    }

    items.push(
      {
        key: "copyImages",
        label: "复制图片",
        type: "toggle",
        value: platformState.configBar.copyImages,
      },
      {
        key: "download",
        label: "图片下载到本地",
        type: "toggle",
        value: platformState.configBar.download,
        dependsOn: "copyImages",
      },
    );

    return items;
  });

  function updateConfig(key: string, value: boolean | string) {
    const configBar = platformState.configBar;
    switch (key) {
      case "visible":
        configBar.visible = value as boolean;
        break;
      case "translate":
        configBar.translate = value as boolean;
        break;
      case "captureScreenshot":
        configBar.captureScreenshot = value as boolean;
        break;
      case "copyImages":
        configBar.copyImages = value as boolean;
        if (!value) {
          configBar.download = false;
        }
        break;
      case "download":
        configBar.download = value as boolean;
        break;
      case "selectedProviderId":
        configBar.selectedProviderId = value as string;
        if (value) {
          const provider = appState.providers.find((p) => p.id === value);
          if (provider) {
            applyProvider(provider);
          }
        }
        break;
    }
  }

  async function loadPlatformConfig() {
    let config = getDefaultPlatformConfig(platformKey);
    try {
      const stored = (await chrome.storage.local.get("options")).options;
      const raw = stored?.platformConfigs?.[platformKey];
      if (raw && typeof raw === "object") {
        config = normalizePlatformConfig(platformKey, raw);
      }
    } catch (error) {
      console.error(
        "Failed to read platform config from storage, using defaults:",
        error,
      );
    }

    platformState.configBar.translate = config.translate;
    platformState.configBar.copyImages = config.copyImages;
    platformState.configBar.download = config.download;
    if (config.captureScreenshot !== undefined) {
      platformState.configBar.captureScreenshot = config.captureScreenshot;
    }

    const providerId = config.providerId || appState.defaultProviderId;
    const provider =
      appState.providers.find((p) => p.id === providerId) || appState.providers[0];
    if (provider) {
      platformState.configBar.selectedProviderId = provider.id;
      applyProvider(provider);
    } else {
      platformState.configBar.selectedProviderId = null;
    }
  }

  return { platformState, configItems, updateConfig, loadPlatformConfig };
}
