import { appState } from "../store";
import { JSON_SCHEMA_SYSTEM_MESSAGE } from "../../options/types";

export interface TranslationEntry {
    header: string;
    content: string;
}

interface ChatMessage {
    role: "system" | "user" | "assistant";
    content: string;
}

function buildChatRequest(
    messages: ChatMessage[],
    extra: Record<string, unknown> = {},
) {
    return {
        headers: {
            "content-type": "application/json",
            Authorization: "Bearer " + appState.options.apiKey,
        },
        method: "POST",
        body: JSON.stringify({
            ...appState.options.otherParam,
            model: appState.options.model,
            messages,
            ...extra,
            stream: false,
        }),
    };
}

async function requestChatCompletion(
    messages: ChatMessage[],
    extra: Record<string, unknown> = {},
) {
    return sendChromeMessage("GMFetch", {
        url: appState.options.baseUrl + "/chat/completions",
        option: buildChatRequest(messages, extra),
        formatType: "json",
    });
}

function stripCodeFence(text: string): string {
    let result = text.trim();
    if (result.startsWith("```")) {
        result = result
            .replace(/^```(?:json)?\s*/i, "")
            .replace(/\s*```$/, "")
            .trim();
    }
    return result;
}

function getAssistantContent(response: any): string {
    const content = response?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
        throw new Error("模型未返回有效译文");
    }
    return content;
}

function parseTranslationArray(text: string, expectedLength: number): string[] {
    const parsed = JSON.parse(stripCodeFence(text));
    const list = Array.isArray(parsed) ? parsed : parsed?.translations;
    if (
        !Array.isArray(list) ||
        list.length !== expectedLength ||
        list.some((item) => typeof item !== "string")
    ) {
        throw new Error("返回格式或元素数量不匹配");
    }
    return list;
}

async function translateSingleText(text: string): Promise<string> {
    if (!text || !text.trim()) return text;
    const response = await requestChatCompletion([
        { role: "system", content: appState.options.systemMessage },
        { role: "user", content: text },
    ]);
    return getAssistantContent(response);
}

async function translateTextsConcurrently(
    texts: string[],
    concurrency = 4,
): Promise<string[]> {
    const results = [...texts];
    for (let start = 0; start < texts.length; start += concurrency) {
        const chunk = texts.slice(start, start + concurrency);
        const translated = await Promise.all(
            chunk.map((text) =>
                text.trim() ? translateSingleText(text) : Promise.resolve(text),
            ),
        );
        results.splice(start, translated.length, ...translated);
    }
    return results;
}

export async function translateEntries(
    entries: TranslationEntry[],
    translate: boolean,
    separator: string,
): Promise<string> {
    if (entries.length === 0) return "";

    let contents = entries.map((entry) => entry.content);

    if (translate) {
        if (!(appState.options.batchTranslation && entries.length > 1)) {
            contents = await translateTextsConcurrently(contents);
        } else if (appState.options.enableJsonSchema) {
            const response = await requestChatCompletion(
                [
                    { role: "system", content: appState.options.systemMessage },
                    { role: "system", content: JSON_SCHEMA_SYSTEM_MESSAGE },
                    { role: "user", content: JSON.stringify(contents) },
                ],
                { response_format: { type: "json_object" } },
            );
            try {
                contents = parseTranslationArray(getAssistantContent(response), entries.length);
            } catch (error) {
                throw new Error(
                    `LLM 结构化输出解析失败: ${error instanceof Error ? error.message : String(error)}`,
                );
            }
        } else {
            const response = await requestChatCompletion([
                { role: "system", content: appState.options.systemMessage },
                { role: "system", content: appState.options.jsonSystemMessage },
                { role: "user", content: JSON.stringify(contents) },
            ]);
            try {
                contents = parseTranslationArray(getAssistantContent(response), entries.length);
            } catch (error) {
                throw new Error(
                    `LLM 返回 JSON 格式错误: ${error instanceof Error ? error.message : String(error)}`,
                );
            }
        }
    }

    const text = entries
        .map(
            (entry, index) =>
                `${entry.header}${contents[index] ? `\n` : ""}${contents[index]}`,
        )
        .join(separator);

    const suffix = appState.options.suffix?.trim();
    return translate && suffix ? `${text}\n${suffix}` : text;
}

export function createElement<T extends Element = Element>(htmlString: string): T {
    const range = document.createRange();
    return range.createContextualFragment(htmlString).children[0] as T;
}

export function waitIdleCallBack(): Promise<void> {
    return new Promise((res) => {
        requestIdleCallback(() => res());
    });
}

export function waitATick(): Promise<void> {
    return new Promise((res) => {
        requestAnimationFrame(() => res());
    });
}

export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function setElementStyle(element: HTMLElement, option: Record<string, string>) {
    const keys = Object.keys(option);
    for (const key of keys) {
        (element.style as any)[key] = option[key];
    }
}

export function sendChromeMessage<T = any>(type: string, data: Record<string, unknown>): Promise<T> {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type, ...data }, (response) => {
            if (response.isSuccess) {
                resolve(response.data ?? response.pathList?.[0]);
            } else {
                reject(response.reason);
            }
        });
    });
}

export function formatDateForFilename(date: Date): string {
    return date
        .toLocaleString()
        .split("/")
        .join("-")
        .split(":")
        .join("");
}

export async function getBase64Image(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: "fetchImageAsBase64", url }, (response) => {
            if (response.isSuccess) {
                resolve(response.data);
            } else {
                reject(response.reason);
            }
        });
    });
}

export async function getLocalImage(data: { name: string; url: string }[]): Promise<string> {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage({ type: "downloadImageList", data }, (response) => {
            if (response.isSuccess) {
                resolve(response.pathList[0]);
            } else {
                reject(response.reason);
            }
        });
    });
}

export interface ProcessImageResult {
    displaySrc: string;
    originalSrc?: string;
}

export async function processImage(
    data: { name: string; url: string },
    download: boolean,
): Promise<ProcessImageResult> {
    if (download) {
        const localPath = await getLocalImage([data]);
        if (data.url.startsWith("data:")) {
            return { displaySrc: data.url, originalSrc: localPath };
        }
        try {
            const base64 = await getBase64Image(data.url);
            return { displaySrc: base64, originalSrc: localPath };
        } catch {
            return { displaySrc: localPath, originalSrc: localPath };
        }
    }
    if (data.url.startsWith("data:")) {
        return { displaySrc: data.url };
    }
    const base64 = await getBase64Image(data.url);
    return { displaySrc: base64 };
}

export function formatImageHtml(result: ProcessImageResult): string {
    if (result.originalSrc) {
        return `<img src="${result.displaySrc}" data-original-src="${result.originalSrc}"/>`;
    }
    return `<img src="${result.displaySrc}"/>`;
}

export interface DownloadVideoOptions {
    withCredentials?: boolean;
}

export function downloadVideoWithProgress(
    url: string,
    filename: string,
    onProgress: (percent: number) => void,
    options?: DownloadVideoOptions
): Promise<void> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.responseType = 'blob';
        if (options?.withCredentials) {
            xhr.withCredentials = true;
        }

        xhr.onprogress = (e) => {
            if (e.lengthComputable) {
                const percent = (e.loaded / e.total) * 100;
                onProgress(percent);
            }
        };

        xhr.onload = () => {
            if (xhr.status === 200) {
                const blob = xhr.response;
                const downloadUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = filename;
                a.click();
                URL.revokeObjectURL(downloadUrl);
                resolve();
            } else {
                reject(new Error(`下载失败: ${xhr.status}`));
            }
        };

        xhr.onerror = () => reject(new Error('网络错误'));
        xhr.send();
    });
}
