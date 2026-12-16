export const JSON_SYSTEM_MESSAGE =
  '你接收的是一个 JSON 字符串数组，你必须根据前面的要求将数组中的每条字符串逐条翻译，并且只返回一个有效的 JSON 字符串数组，元素数量和顺序必须与输入完全一致。严禁返回 Markdown 代码块（如 ```json ... ```）、解释、注释或任何额外文本。';

export const BATCH_TRANSLATION_SYSTEM_MESSAGE =
  '你接收的是一个 JSON 字符串数组。请逐条翻译数组中的每个字符串，保持元素数量和顺序与输入完全一致，并严格保留每条字符串原有的换行和空行格式，不要额外添加或删除换行。';

export const TRANSLATION_FORMAT_SYSTEM_MESSAGE =
  '必须严格保持原文的换行、空行和段落结构：原文有几行就输出几行，不要额外添加或删除换行、空行。';
