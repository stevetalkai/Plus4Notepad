import { test } from "node:test";
import assert from "node:assert/strict";
import { prompterText } from "./prompterText.js";

function editor(text, selections = []) {
  return {
    getModel: () => ({
      getValueLength: () => text.length,
      getValue: () => text,
      getValueLengthInRange: r => r.value.length,
      getValueInRange: r => r.value,
    }),
    getSelections: () => selections.map(value => ({ value, isEmpty: () => !value })),
  };
}
test("提词器优先读取选区，空选区可用全文，右键仅限选区", () => {
  assert.deepEqual(prompterText(editor("全文", [""])), {text:"全文", wholeDocument:true});
  assert.deepEqual(prompterText(editor("全文"), "selection"), {error:"empty"});
  assert.deepEqual(prompterText(editor("全文", ["甲", "乙"])), {text:"甲\n乙"});
  assert.deepEqual(prompterText(editor("全文", ["甲", "乙"]), "selection", 2), {error:"limit"});
});
test("大文件先检查长度，不从编辑器复制整份文件", () => {
  const model = { getValueLength: () => 2 ** 31, getValue: () => assert.fail("读取了全文") };
  assert.deepEqual(prompterText({getModel:()=>model, getSelections:()=>[]}), {error:"limit"});
  assert.deepEqual(prompterText(editor("x".repeat(100001), ["台词"])), {text:"台词"});
});
test("从光标到文末只读取指定范围，先检查剩余长度", () => {
  let count = 4;
  const model = {
    getLineCount: () => 102,
    getLineMaxColumn: row => row === 102 ? 6 : assert.fail(),
    getValueLengthInRange(range) {
      assert.deepEqual(range, {startLineNumber:102,startColumn:2,endLineNumber:102,endColumn:6});
      return count;
    },
    getValueInRange: () => count === 4 ? "读到结尾" : assert.fail(),
    getValue: () => assert.fail("不应读取全文"),
  };
  const e = {getModel:()=>model, getPosition:()=>({lineNumber:102,column:2})};
  assert.deepEqual(prompterText(e, "cursor"), {text:"读到结尾"});
  count = 100001;
  assert.deepEqual(prompterText(e, "cursor"), {error:"limit"});
  count = 0;
  assert.deepEqual(prompterText(e, "cursor"), {error:"empty"});
});
