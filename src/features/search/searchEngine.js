import { findDocumentMatches } from './documentSearchIndex.js';
import { replaceIndexedMatches } from './documentReplaceAll.js';
import { documentReplacement } from "./searchReplacement.js";
import { buildSearchRow, RESULT_ROWS } from "./searchResultRow.js";
import { createStreamedSearchSession } from './streamed/streamedSearchSession.js';
// Migrated from main de52d6964f6fe4254d6d852ae4e07829a6ee6ac0, WebApp/src/searchEngine.js.
import { isMultiKeywordMode, containsAllTokens, findMultiKeywordLineMatch, findMultiKeywordParagraphMatch, findMultiKeywordHighlightRanges, splitParagraphs } from "./multiKeywordSearch.js";
import { buildSearchConfig, buildMultiKeywordHighlightConfig } from "./searchMatchConfig.js";
import { createSearchLifecycle } from "./searchEngineLifecycle.js";
export { MULTI_KEYWORD_MIN_TOKENS, MULTI_KEYWORD_MAX_TOKENS, MULTI_KEYWORD_HIGHLIGHT_MAX_RANGES, parseMultiKeywordTokens, findMultiKeywordLineMatch, findMultiKeywordParagraphMatch, findMultiKeywordHighlightRanges, splitParagraphs } from "./multiKeywordSearch.js";

function areRangesEqual(left, right) {
  if (!left || !right) {
    return false;
  }

  return (
    left.startLineNumber === right.startLineNumber &&
    left.startColumn === right.startColumn &&
    left.endLineNumber === right.endLineNumber &&
    left.endColumn === right.endColumn
  );
}

export function createSearchEngine(editor, postToNative, options = {}) {
  const REPLACE_ALL_BATCH_SIZE = 250;
  const PREVIEW_DEBOUNCE_MS = Number.isFinite(options.previewDebounceMs)
    ? Math.max(0, options.previewDebounceMs)
    : 120;
  const notifySearchSelection = typeof options.onSearchSelection === "function"
    ? options.onSearchSelection
    : () => {};
  const lifecycle = createSearchLifecycle(editor, options);
  let multiKeywordDecorationIds = [];
  let decorationModel = null;
  let actionTarget = null;

  const cancelPendingPreview = () => {
    streamedSession.cancel();
    lifecycle.cancel();
    actionTarget = null;
  };

  const clearMultiKeywordDecorations = () => {
    if (decorationModel && !decorationModel.isDisposed() && decorationModel.deltaDecorations) {
      decorationModel.deltaDecorations(multiKeywordDecorationIds, []);
    } else if (lifecycle.isAlive() && (!decorationModel || editor.getModel() === decorationModel)) {
      editor.deltaDecorations(multiKeywordDecorationIds, []);
    }
    multiKeywordDecorationIds = [];
    decorationModel = null;
  };
  lifecycle.onInvalidate(clearMultiKeywordDecorations);

  const canEmit = () => lifecycle.isAlive() && (!actionTarget || lifecycle.isCurrent(actionTarget));

  const paragraphAroundLine = (model, lineNumber) => {
    if (!model || lineNumber < 1 || lineNumber > model.getLineCount()) {
      return null;
    }
    if (!String(model.getLineContent(lineNumber) || "").trim()) {
      return null;
    }

    let startLineNumber = lineNumber;
    while (
      startLineNumber > 1 &&
      String(model.getLineContent(startLineNumber - 1) || "").trim()
    ) {
      startLineNumber -= 1;
    }

    let endLineNumber = lineNumber;
    const lineCount = model.getLineCount();
    while (
      endLineNumber < lineCount &&
      String(model.getLineContent(endLineNumber + 1) || "").trim()
    ) {
      endLineNumber += 1;
    }

    const lines = [];
    for (let currentLine = startLineNumber; currentLine <= endLineNumber; currentLine += 1) {
      lines.push(model.getLineContent(currentLine) || "");
    }

    return { startLineNumber, lines };
  };

  const keywordHighlightRangesForTarget = (model, config, targetRange) => {
    if (!model || !config || !isMultiKeywordMode(config.mode) || !targetRange) {
      return [];
    }

    const lineNumber = Number(targetRange.startLineNumber);
    if (!Number.isInteger(lineNumber) || lineNumber < 1 || lineNumber > model.getLineCount()) {
      return [];
    }

    if (config.mode === "multiKeywordLine") {
      const line = model.getLineContent(lineNumber) || "";
      if (!containsAllTokens(line, config.tokens, config.matchCase)) {
        return [];
      }
      return findMultiKeywordHighlightRanges([line], config.tokens, config.matchCase, lineNumber);
    }

    const paragraph = paragraphAroundLine(model, lineNumber);
    if (!paragraph || !containsAllTokens(paragraph.lines.join("\n"), config.tokens, config.matchCase)) {
      return [];
    }
    return findMultiKeywordHighlightRanges(
      paragraph.lines,
      config.tokens,
      config.matchCase,
      paragraph.startLineNumber
    );
  };

  const applyMultiKeywordDecorations = (model, config, targetRange) => {
    if (!lifecycle.isCurrent(actionTarget)) return;
    const ranges = keywordHighlightRangesForTarget(model, config, targetRange);
    if (ranges.length === 0) {
      clearMultiKeywordDecorations();
      return;
    }

    if (decorationModel && decorationModel !== model) clearMultiKeywordDecorations();
    decorationModel = model;
    multiKeywordDecorationIds = editor.deltaDecorations(
      multiKeywordDecorationIds,
      ranges.map((range) => ({
        range,
        options: {
          inlineClassName: "multi-keyword-search-highlight"
        }
      }))
    );
  };

  const emitResult = (action, totalMatches, currentMatch, replacedCount = 0) => {
    if (!canEmit()) return;
    postToNative("searchResult", {
      action,
      totalMatches,
      currentMatch,
      replacedCount
    });
  };

  const emitError = (messageOrPayload) => {
    if (!canEmit()) return;
    if (typeof messageOrPayload === "string") {
      postToNative("searchError", { message: messageOrPayload });
      return;
    }
    postToNative("searchError", messageOrPayload || {});
  };

  const emitMatchRows = (totalMatches, isTruncated, matches) => {
    if (!canEmit()) return;
    postToNative("searchMatches", {
      totalMatches,
      isTruncated,
      matches
    });
  };

  const getActiveModel = (action) => {
    actionTarget = lifecycle.capture();
    if (!actionTarget) {
      emitResult(action, 0, 0, 0);
      return null;
    }
    return actionTarget.model;
  };

  const buildRegexFlags = (matchCase, includeGlobal = false) => {
    let flags = matchCase ? "" : "i";
    if (includeGlobal) {
      flags += "g";
    }
    return flags;
  };

  const findMatches = (model, config) => {
    if (config.mode === "multiKeywordLine") {
      const matches = [];
      const lineCount = model.getLineCount();
      for (let lineNumber = 1; lineNumber <= lineCount; lineNumber += 1) {
        const lineText = model.getLineContent(lineNumber) || "";
        const match = findMultiKeywordLineMatch(lineText, config.tokens, config.matchCase);
        if (!match) {
          continue;
        }

        const maxColumn = model.getLineMaxColumn(lineNumber);
        const startColumn = Math.max(1, Math.min(match.startColumn, maxColumn));
        const endColumn = Math.max(
          startColumn + 1,
          Math.min(match.endColumn, maxColumn)
        );
        matches.push({
          range: {
            startLineNumber: lineNumber,
            startColumn,
            endLineNumber: lineNumber,
            endColumn
          }
        });
      }
      return matches;
    }

    if (config.mode === "multiKeywordParagraph") {
      const matches = [];
      const lineCount = model.getLineCount();
      const lines = [];
      for (let lineNumber = 1; lineNumber <= lineCount; lineNumber += 1) {
        lines.push(model.getLineContent(lineNumber) || "");
      }

      for (const paragraph of splitParagraphs(lines)) {
        const match = findMultiKeywordParagraphMatch(
          paragraph.lines,
          config.tokens,
          config.matchCase
        );
        if (!match) {
          continue;
        }

        const lineNumber = paragraph.startLineNumber + match.lineOffset;
        const maxColumn = model.getLineMaxColumn(lineNumber);
        const startColumn = Math.max(1, Math.min(match.startColumn, maxColumn));
        const endColumn = Math.max(
          startColumn + 1,
          Math.min(match.endColumn, maxColumn)
        );
        matches.push({
          range: {
            startLineNumber: lineNumber,
            startColumn,
            endLineNumber: lineNumber,
            endColumn
          }
        });
      }
      return matches;
    }

    try {
      if (config.isRegex) new RegExp(config.query, buildRegexFlags(config.matchCase));
      return findDocumentMatches(model, config);
    } catch (error) {
      emitError(error instanceof Error ? error.message : String(error));
      return null;
    }
  };

  const matchIndexFromSelection = (matches) => {
    const selection = editor.getSelection();
    if (!selection) {
      return -1;
    }
    if (matches.indexOfSelection) return matches.indexOfSelection(selection);
    return matches.findIndex((match) => areRangesEqual(match.range, selection));
  };

  const applyDecorationsForMatch = (model, config, match) => {
    if (isMultiKeywordMode(config?.mode)) {
      applyMultiKeywordDecorations(model, config, match?.range);
      return;
    }
    clearMultiKeywordDecorations();
  };

  const revealByIndex = (model, matches, index, config) => {
    if (index < 0 || index >= matches.length) {
      clearMultiKeywordDecorations();
      return;
    }

    const match = matches.at(index);
    const targetRange = match.range;
    notifySearchSelection();
    if (!lifecycle.isCurrent(actionTarget)) return;
    editor.setSelection(targetRange);
    if (!lifecycle.isCurrent(actionTarget)) return;
    editor.revealRangeInCenter(targetRange);
    applyDecorationsForMatch(model, config, match);
  };

  const buildMatchRows = (model, matches) => {
    const visible = Array.isArray(matches) ? matches.slice(0, RESULT_ROWS) : matches.firstMatches(RESULT_ROWS);
    return visible.map(({ range }, index) => buildSearchRow(model, range, index));
  };

  const runPreview = (config, target = null) => {
    const model = target ? target.model : getActiveModel("preview");
    if (target) actionTarget = target;
    if (!lifecycle.isCurrent(actionTarget)) return;
    if (!model) {
      return;
    }

    if (model.streamed) {
      if (config.mode === "multiKeywordParagraph") { emitError({ localizationKey: "app.error.largeFileAction" }); return; }
      return streamedSession.preview(model, config);
    }
    const matches = findMatches(model, config);
    if (!matches) {
      clearMultiKeywordDecorations();
      return;
    }

    if (matches.length === 0) {
      clearMultiKeywordDecorations();
      emitResult("preview", 0, 0, 0);
      return;
    }

    let currentIndex = matchIndexFromSelection(matches);
    if (currentIndex < 0) {
      currentIndex = 0;
      revealByIndex(model, matches, currentIndex, config);
    } else {
      applyDecorationsForMatch(model, config, matches.at(currentIndex));
    }

    emitResult("preview", matches.length, currentIndex + 1, 0);
  };

  const preview = (request) => {
    cancelPendingPreview();
    const config = buildSearchConfig(request);
    if (!config) {
      clearMultiKeywordDecorations();
      emitResult("preview", 0, 0, 0);
      return;
    }

    if (config.mode === "multiKeywordParagraph" && PREVIEW_DEBOUNCE_MS > 0) {
      const target = lifecycle.capture();
      if (target) lifecycle.later(target, () => runPreview(config, target), PREVIEW_DEBOUNCE_MS);
      return;
    }

    runPreview(config);
  };

  const findNext = (request) => {
    cancelPendingPreview();
    const config = buildSearchConfig(request);
    if (!config) {
      clearMultiKeywordDecorations();
      emitResult("next", 0, 0, 0);
      return;
    }

    const model = getActiveModel("next");
    if (!model) {
      return;
    }

    if (model.streamed) {
      if (config.mode === "multiKeywordParagraph") { emitError({ localizationKey: "app.error.largeFileAction" }); return; }
      return streamedSession.findNext(model, config);
    }
    const matches = findMatches(model, config);
    if (!matches) {
      clearMultiKeywordDecorations();
      return;
    }

    if (matches.length === 0) {
      clearMultiKeywordDecorations();
      emitResult("next", 0, 0, 0);
      return;
    }

    const currentIndex = matchIndexFromSelection(matches);
    const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % matches.length;
    revealByIndex(model, matches, nextIndex, config);
    emitResult("next", matches.length, nextIndex + 1, 0);
  };

  const findPrevious = (request) => {
    cancelPendingPreview();
    const config = buildSearchConfig(request);
    if (!config) {
      clearMultiKeywordDecorations();
      emitResult("previous", 0, 0, 0);
      return;
    }

    const model = getActiveModel("previous");
    if (!model) {
      return;
    }

    if (model.streamed) {
      if (config.mode === "multiKeywordParagraph") { emitError({ localizationKey: "app.error.largeFileAction" }); return; }
      return streamedSession.findPrevious(model, config);
    }
    const matches = findMatches(model, config);
    if (!matches) {
      clearMultiKeywordDecorations();
      return;
    }

    if (matches.length === 0) {
      clearMultiKeywordDecorations();
      emitResult("previous", 0, 0, 0);
      return;
    }

    const currentIndex = matchIndexFromSelection(matches);
    const previousIndex =
      currentIndex < 0
        ? matches.length - 1
        : (currentIndex - 1 + matches.length) % matches.length;
    revealByIndex(model, matches, previousIndex, config);
    emitResult("previous", matches.length, previousIndex + 1, 0);
  };

  const replaceOne = (request) => {
    cancelPendingPreview();
    const config = buildSearchConfig(request);
    if (!config) {
      clearMultiKeywordDecorations();
      emitResult("replaceOne", 0, 0, 0);
      return;
    }
    if (isMultiKeywordMode(config.mode)) {
      emitError({ localizationKey: "app.search_multi_keyword_replace_disabled" });
      return;
    }
    clearMultiKeywordDecorations();

    const model = getActiveModel("replaceOne");
    if (!model) {
      return;
    }

    if (model.streamed) {
      if (config.mode === "multiKeywordParagraph") { emitError({ localizationKey: "app.error.largeFileAction" }); return; }
      return streamedSession.replaceOne(model, config);
    }
    const matches = findMatches(model, config);
    if (!matches) {
      clearMultiKeywordDecorations();
      return;
    }

    if (matches.length === 0) {
      emitResult("replaceOne", 0, 0, 0);
      return;
    }

    const currentIndex = matchIndexFromSelection(matches);
    const targetIndex = currentIndex < 0 ? 0 : currentIndex;
    const target = matches.at(targetIndex);
    const replacementText = documentReplacement(model, config, emitError)(target.range);
    if (replacementText === null) {
      return;
    }

    model.pushStackElement?.();
    const applied = lifecycle.edit(actionTarget, () => model.pushEditOperations(
      [], [{ range: target.range, text: replacementText }], () => null));
    if (!model.isDisposed()) model.pushStackElement?.();
    if (!applied) return;

    const updatedMatches = findMatches(model, config);
    if (!updatedMatches) {
      return;
    }

    if (updatedMatches.length > 0) {
      const nextIndex = Math.min(targetIndex, updatedMatches.length - 1);
      revealByIndex(model, updatedMatches, nextIndex, config);
      emitResult("replaceOne", updatedMatches.length, nextIndex + 1, 1);
      return;
    }

    emitResult("replaceOne", 0, 0, 1);
  };

  const replaceAll = async (request) => {
    cancelPendingPreview();
    const empty = { replacedCount: 0, cancelled: !lifecycle.isAlive() };
    const config = buildSearchConfig(request);
    if (!config) {
      clearMultiKeywordDecorations();
      emitResult("replaceAll", 0, 0, 0);
      return empty;
    }
    if (isMultiKeywordMode(config.mode)) {
      emitError({ localizationKey: "app.search_multi_keyword_replace_disabled" });
      return empty;
    }
    clearMultiKeywordDecorations();

    const model = getActiveModel("replaceAll");
    if (!model) {
      return { replacedCount: 0, cancelled: true };
    }

    if (model.streamed) {
      if (config.mode === "multiKeywordParagraph") { emitError({ localizationKey: "app.error.largeFileAction" }); return; }
      return streamedSession.replaceAll(model, config);
    }
    const matches = findMatches(model, config);
    if (!matches) {
      return empty;
    }

    if (matches.length === 0) {
      emitResult("replaceAll", 0, 0, 0);
      return empty;
    }

    const replace = documentReplacement(model, config, emitError);
    if (!Array.isArray(matches)) {
      let written = false;
      const current = lifecycle.edit(actionTarget, () => {
        written = replaceIndexedMatches(model, matches, replace, emitError);
      });
      if (!written) return empty;
      if (current) emitResult("replaceAll", 0, 0, matches.length);
      return { replacedCount: matches.length, cancelled: !current };
    }
    const edits = [];
    let length = model.getValueLength();
    for (const match of matches.slice().reverse()) {
      const replacementText = replace(match.range);
      if (replacementText === null) {
        return empty;
      }
      length += replacementText.length - model.getValueLengthInRange(match.range);
      if (length > 256 * 1024 * 1024) {
        emitError({ localizationKey: "app.search.replacement_too_large" });
        return empty;
      }
      edits.push({ range: match.range, text: replacementText });
    }

    const target = actionTarget;
    const result = await lifecycle.batch(target, edits, REPLACE_ALL_BATCH_SIZE);
    if (!result.cancelled && lifecycle.isCurrent(target)) {
      actionTarget = target;
      emitResult("replaceAll", 0, 0, result.replacedCount);
    }
    return result;
  };

  const collect = (request) => {
    cancelPendingPreview();
    const config = buildSearchConfig(request);
    if (!config) {
      clearMultiKeywordDecorations();
      emitResult("collect", 0, 0, 0);
      emitMatchRows(0, false, []);
      return;
    }
    clearMultiKeywordDecorations();

    const model = getActiveModel("collect");
    if (!model) {
      emitMatchRows(0, false, []);
      return;
    }

    if (model.streamed) {
      if (config.mode === "multiKeywordParagraph") { emitError({ localizationKey: "app.error.largeFileAction" }); return; }
      return streamedSession.collect(model, config);
    }
    const matches = findMatches(model, config);
    if (!matches) {
      return;
    }

    const currentIndex = matches.length === 0 ? 0 : Math.max(matchIndexFromSelection(matches), 0) + 1;
    emitResult("collect", matches.length, currentIndex, 0);

    const rows = buildMatchRows(model, matches);
    emitMatchRows(matches.length, matches.length > RESULT_ROWS, rows);
  };

  const reveal = (request = {}) => {
    cancelPendingPreview();
    const model = getActiveModel("reveal");
    if (!model) {
      clearMultiKeywordDecorations();
      return;
    }

    const rawLine = Number.parseInt(request.lineNumber, 10);
    const rawStart = Number.parseInt(request.startColumn, 10);
    const rawEnd = Number.parseInt(request.endColumn, 10);
    if (!Number.isFinite(rawLine) || !Number.isFinite(rawStart)) {
      emitError({ localizationKey: "app.search_error_invalid_reveal_request" });
      return;
    }

    const lineNumber = Math.max(1, Math.min(rawLine, model.getLineCount()));
    const maxColumn = model.getLineMaxColumn(lineNumber);
    const startColumn = Math.max(1, Math.min(rawStart, maxColumn));
    const endColumn = Math.max(
      startColumn,
      Math.min(Number.isFinite(rawEnd) ? rawEnd : startColumn + 1, maxColumn)
    );

    const targetRange = {
      startLineNumber: lineNumber,
      startColumn,
      endLineNumber: lineNumber,
      endColumn
    };

    notifySearchSelection();
    if (!lifecycle.isCurrent(actionTarget)) return;
    editor.setSelection(targetRange);
    if (!lifecycle.isCurrent(actionTarget)) return;
    editor.revealRangeInCenter(targetRange);
    const highlightConfig = buildMultiKeywordHighlightConfig(request);
    if (highlightConfig) {
      applyMultiKeywordDecorations(model, highlightConfig, targetRange);
    } else {
      clearMultiKeywordDecorations();
    }
    if (lifecycle.isCurrent(actionTarget)) editor.focus();
  };

  const streamedSession = createStreamedSearchSession({
    editor, postToNative, emitError,
    matchMultiKeywordLine: findMultiKeywordLineMatch,
    revealRange(model, config, range) {
      if (!range) { clearMultiKeywordDecorations(); return; }
      notifySearchSelection(); editor.setSelection(range); editor.revealRangeInCenter(range);
      applyDecorationsForMatch(model, config, { range });
    },
    options: { ...options.streamedSearch, isCurrent: options.isCurrent },
  });

  return {
    clearDecorations: clearMultiKeywordDecorations,
    cancel: (request = {}) => { streamedSession.cancel(request.actions); lifecycle.cancel(); },
    selectAllOccurrences: () => {
      const model = editor.getModel();
      if (model?.streamed) return streamedSession.selectAllOccurrences(model);
      return editor.trigger(null, 'editor.action.selectHighlights', null);
    },
    preview,
    findNext,
    findPrevious,
    replaceOne,
    replaceAll,
    collect,
    reveal,
    cancelPending: cancelPendingPreview,
    dispose: () => { streamedSession.cancel(); lifecycle.dispose(); }
  };
}
