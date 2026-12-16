// @vitest-environment jsdom

import { createApp, nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import PreviewDialog from '../src/shared/components/PreviewDialog.vue';
import { appState } from '../src/shared/store';

async function copyPreview(content: string, edit?: (editor: HTMLElement) => void) {
  const host = document.createElement('div');
  const app = createApp(PreviewDialog);
  const write = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { write } });
  vi.stubGlobal(
    'ClipboardItem',
    class {
      constructor(public data: Record<string, Blob>) {}
    },
  );
  try {
    app.mount(host);
    appState.previewDialog = { visible: true, content };
    await nextTick();
    await nextTick();
    edit?.(host.querySelector<HTMLElement>('.preview-editor')!);
    host.querySelector<HTMLButtonElement>('.copy-btn')!.click();
    expect(write).toHaveBeenCalledOnce();
    const blob = write.mock.calls[0][0][0].data['text/html'];
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
  } finally {
    app.unmount();
    appState.previewDialog.visible = false;
    vi.unstubAllGlobals();
  }
}

describe('preview clipboard HTML', () => {
  it('uses one break per source newline, without block placeholders', async () => {
    const content =
      '小原莉子 (ｺﾊﾗﾘｺ)\n#クラフィ11・5周年\n感谢观看！\n\n信息满满✨😳\n\n新语音！\n\n期待\n\n最后一行';
    expect(await copyPreview(content)).toBe(content.replaceAll('\n', '<br>'));
  });

  it('preserves intentional consecutive empty lines and image paths', async () => {
    const image = '<img src="data:image/png;base64,AA==" data-original-src="/images/a.png">';
    expect(await copyPreview(`正文\n\n\n${image}\nALT: 描述`)).toBe(
      '正文<br><br><br><img src="file:///images/a.png"><br>ALT: 描述',
    );
  });

  it('copies edited text, inline breaks and blank paragraphs rather than the input', async () => {
    const html = await copyPreview('原文', (editor) => {
      editor.innerHTML = '修改后<div>第二行<br>第三行</div><div><br></div><p>结尾</p>';
    });
    expect(html).toBe('修改后<br>第二行<br>第三行<br><br>结尾');
  });
});
