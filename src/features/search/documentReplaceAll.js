// 与 Monaco 的整篇文本操作上限一致。写入前先完成所有校验，失败时不留下部分替换。
const MAX_LENGTH = 256 * 1024 * 1024;

export function replaceIndexedMatches(model, matches, replacement, emitError) {
  const reject = () => emitError({ localizationKey: "app.search.replacement_too_large" });
  // 高频词只提交一次编辑，不创建几十万个编辑对象，也不让用户在批次间改动文档。
  const pieces = [];
  let cursor = 0, count = 0, length = 0;
  const buffer = [];
  matches.scan(0, (start, original, match) => {
    const text = replacement(null, match);
    if (text === null) return false;
    length += start - cursor + text.length;
    if (length > MAX_LENGTH) return false;
    buffer.push(matches.text.slice(cursor, start), text);
    cursor = start + original.length;
    count++;
    if (count % 4096 === 0) {
      pieces.push(buffer.join(""));
      buffer.length = 0;
    }
  });
  if (length + matches.text.length - cursor > MAX_LENGTH) { reject(); return false; }
  if (count !== matches.length) return false;
  pieces.push(buffer.join(""), matches.text.slice(cursor));
  const edits = [{ range: model.getFullModelRange(), text: pieces.join("") }];
  model.pushStackElement();
  model.pushEditOperations([], edits, () => null);
  model.pushStackElement();
  return true;
}
