// Check the size on the editor side before allocating a copy or opening a floating window.
export function prompterText(editor, source = "auto", maxLength = 100000) {
  const model = editor?.getModel();
  if (!model || model.isDisposed?.()) return { error: "empty" };
  if (source === "cursor") {
    const position = editor.getPosition();
    if (!position) return { error: "empty" };
    const last = model.getLineCount();
    const range = {
      startLineNumber: position.lineNumber, startColumn: position.column,
      endLineNumber: last, endColumn: model.getLineMaxColumn(last),
    };
    const size = model.getValueLengthInRange(range);
    if (!size) return { error: "empty" };
    if (size > maxLength) return { error: "limit" };
    return { text: model.getValueInRange(range) };
  }
  const selections = (editor.getSelections() ?? []).filter(s => !s.isEmpty());
  if (source === "selection" && !selections.length) return { error: "empty" };
  if (!selections.length) {
    if (model.getValueLength() > maxLength) return { error: "limit" };
    return { text: model.getValue(), wholeDocument: true };
  }
  let size = selections.length - 1;
  for (const range of selections) {
    size += model.getValueLengthInRange(range);
    if (size > maxLength) return { error: "limit" };
  }
  return { text: selections.map(s => model.getValueInRange(s)).join("\n") };
}
