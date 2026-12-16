export interface CustomVariable {
  name: string;
  value: string;
}

export interface ProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemMessage: string;
  jsonSystemMessage: string;
  suffix: string;
  batchTranslation: boolean;
  enableJsonSchema: boolean;
  customVariables: CustomVariable[];
}

export type PlatformKey = "twitter" | "instagram";

export interface PlatformConfig {
  translate: boolean;
  captureScreenshot?: boolean;
  copyImages: boolean;
  download: boolean;
  providerId: string | null;
}

export interface PlatformConfigs {
  twitter: PlatformConfig;
  instagram: PlatformConfig;
}

export interface OptionsData {
  providers: ProviderConfig[];
  defaultProviderId: string | null;
  platformConfigs: PlatformConfigs;
}

export const JSON_SCHEMA_SYSTEM_MESSAGE =
  "你接收的是一个 JSON 字符串数组。请逐条翻译数组中的每个字符串，保持元素数量和顺序与输入完全一致。";

export const DEFAULT_SYSTEM_MESSAGE =
  "将提供的推特内容翻译为中文，只翻译原文，不要加入任何的注释和说明，保留原文的emoji、hashtag与特殊字符";

export const DEFAULT_JSON_SYSTEM_MESSAGE =
  "你接收的是一个 JSON 字符串数组，你必须根据前面的要求将数组中的每条字符串逐条翻译，并且只返回一个有效的 JSON 字符串数组，元素数量和顺序必须与输入完全一致。严禁返回 Markdown 代码块（如 ```json ... ```）、解释、注释或任何额外文本。";

export const DEFAULT_PLATFORM_CONFIGS: PlatformConfigs = {
  twitter: {
    translate: true,
    captureScreenshot: true,
    copyImages: true,
    download: false,
    providerId: null,
  },
  instagram: {
    translate: true,
    copyImages: true,
    download: false,
    providerId: null,
  },
};

export const createDefaultProvider = (): ProviderConfig => ({
  id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
  name: "DeepSeek",
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "",
  model: "deepseek-v4-flash",
  systemMessage: DEFAULT_SYSTEM_MESSAGE,
  jsonSystemMessage: DEFAULT_JSON_SYSTEM_MESSAGE,
  suffix: "【由 deepseek-v4-flash 翻译，仅供参考】",
  batchTranslation: true,
  enableJsonSchema: true,
  customVariables: [{ name: "stream", value: "false" }],
});

export function normalizeProviderConfig(raw: unknown): ProviderConfig {
  const defaults = createDefaultProvider();
  const source = (
    raw && typeof raw === "object" ? raw : {}
  ) as Partial<ProviderConfig> & Record<string, unknown>;

  const customVariables: CustomVariable[] = [];
  if (Array.isArray(source.customVariables)) {
    for (const item of source.customVariables) {
      if (item && typeof item === "object" && "name" in item && "value" in item) {
        const variable = item as { name?: unknown; value?: unknown };
        customVariables.push({
          name: String(variable.name ?? ""),
          value: String(variable.value ?? ""),
        });
      }
    }
  } else {
    customVariables.push(...defaults.customVariables.map((item) => ({ ...item })));
  }

  const batchTranslation =
    typeof source.batchTranslation === "boolean"
      ? source.batchTranslation
      : defaults.batchTranslation;

  return {
    id: typeof source.id === "string" && source.id.trim() ? source.id : defaults.id,
    name:
      typeof source.name === "string" && source.name.trim()
        ? source.name
        : defaults.name,
    baseUrl: typeof source.baseUrl === "string" ? source.baseUrl : defaults.baseUrl,
    apiKey: typeof source.apiKey === "string" ? source.apiKey : defaults.apiKey,
    model: typeof source.model === "string" ? source.model : defaults.model,
    systemMessage:
      typeof source.systemMessage === "string"
        ? source.systemMessage
        : defaults.systemMessage,
    jsonSystemMessage:
      typeof source.jsonSystemMessage === "string"
        ? source.jsonSystemMessage
        : defaults.jsonSystemMessage,
    suffix: typeof source.suffix === "string" ? source.suffix : defaults.suffix || "",
    batchTranslation,
    enableJsonSchema:
      batchTranslation &&
      (typeof source.enableJsonSchema === "boolean"
        ? source.enableJsonSchema
        : defaults.enableJsonSchema),
    customVariables,
  };
}

export function getDefaultPlatformConfig(platformKey: PlatformKey): PlatformConfig {
  return { ...DEFAULT_PLATFORM_CONFIGS[platformKey] };
}

export function normalizePlatformConfig(
  platformKey: PlatformKey,
  raw: unknown,
): PlatformConfig {
  const defaults = DEFAULT_PLATFORM_CONFIGS[platformKey];
  const source = (raw && typeof raw === "object" ? raw : {}) as Partial<PlatformConfig>;

  const config: PlatformConfig = {
    translate:
      typeof source.translate === "boolean" ? source.translate : defaults.translate,
    copyImages:
      typeof source.copyImages === "boolean" ? source.copyImages : defaults.copyImages,
    download:
      typeof source.download === "boolean" ? source.download : defaults.download,
    providerId:
      typeof source.providerId === "string" || source.providerId === null
        ? source.providerId
        : defaults.providerId,
  };

  if (platformKey === "twitter") {
    config.captureScreenshot =
      typeof source.captureScreenshot === "boolean"
        ? source.captureScreenshot
        : defaults.captureScreenshot ?? true;
  }

  return config;
}

export function normalizeOptionsData(raw: unknown): OptionsData {
  const createEmpty = (): OptionsData => ({
    providers: [],
    defaultProviderId: null,
    platformConfigs: {
      twitter: getDefaultPlatformConfig("twitter"),
      instagram: getDefaultPlatformConfig("instagram"),
    },
  });

  if (!raw || typeof raw !== "object") return createEmpty();

  const container = raw as { data?: unknown };
  const source = (
    container.data && typeof container.data === "object" ? container.data : raw
  ) as {
    providers?: unknown;
    defaultProviderId?: unknown;
    platformConfigs?: Record<string, unknown> | null;
  };

  let providers: ProviderConfig[] = [];
  if (Array.isArray(source.providers)) {
    providers = source.providers.map((item) => normalizeProviderConfig(item));
  } else if (source.providers && typeof source.providers === "object") {
    providers = Object.values(source.providers as Record<string, unknown>).map((item) =>
      normalizeProviderConfig(item),
    );
  }

  const platformConfigs: PlatformConfigs = {
    twitter: normalizePlatformConfig("twitter", source.platformConfigs?.twitter),
    instagram: normalizePlatformConfig("instagram", source.platformConfigs?.instagram),
  };

  const defaultProviderId =
    typeof source.defaultProviderId === "string" &&
    providers.some((provider) => provider.id === source.defaultProviderId)
      ? source.defaultProviderId
      : providers[0]?.id ?? null;

  return { providers, defaultProviderId, platformConfigs };
}
