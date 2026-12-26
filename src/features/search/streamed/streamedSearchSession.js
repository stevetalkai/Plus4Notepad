// 流式文档的搜索 / 替换会话：把 searchEngine 的各个对外操作改成分片异步执行，并按现有消息格式回报。
// 由 searchEngine.js 在模型是流式模型时调用；普通文档完全不经过这里。
//
// 回报格式沿用 searchResult / searchMatches，新增字段都是可选的：
//   searchResult  + isStreamed, isTruncated, totalIsKnown, outcome("complete" | "tooManyMatches" | "stale"), matchLimit, scan
//   searchMatches + isStreamed, limitReached, matchLimit, scan；每行可带 previewColumnOffset（行预览被截取时）
//   searchProgress（新消息）{ action, scannedLines, totalLines, matchesFound, finished? }
//
// 同一时刻只有一个任务：新操作、取消、面板关闭、文档切换 / 关闭都会作废旧任务。被作废的任务不再回报
// searchResult / searchMatches；若它已经让界面 显示过进度，或因切换文档、模型释放而中止，则补一条
// searchProgress { finished: true } 让界面 收起进度条。
import { replacementTemplate } from "../searchReplacement.js";
import { buildSearchRow, RESULT_ROWS } from "../searchResultRow.js";
import {
  STREAMED_SEARCH_MAX_MATCHES,
  ScanStatus,
  comparePositions,
  createFindMatchesMatcher,
  createLineMatcher,
  indexOfRange,
  rangeEnd,
  rangeStart,
  rangesEqual,
  scanBackward,
  scanForward,
} from "./streamedSearch.js";

/** 「选中所有匹配」的上限：与 Monaco 的 multiCursorLimit 默认值一致。 */
export const STREAMED_SELECT_ALL_MAX_MATCHES = 10000;
/** 「选中所有匹配」的搜索文本长度上限。 */
const SELECT_ALL_MAX_TEXT_LENGTH = 10000;
/** 判断「当前选区是否就是一条命中」时最多看的行数。 */
const SELECTION_PROBE_MAX_LINES = 1000;
const PROGRESS_INTERVAL_MS = 100;
const MAX_RESTARTS = 3;
const CHECKPOINT_STRIDE = 2048;
const RESTART = Symbol("restart");
const ABORTED = Symbol("aborted");
const USUAL_WORD_SEPARATORS = "`~!@#$%^&*()-=+[{]}\\|;:'\",.<>/?";

export function createStreamedSearchSession({
  editor,
  postToNative,
  emitError,
  matchMultiKeywordLine,
  revealRange,
  options = {},
}) {
  const rowLimit = options.maxMatches ?? RESULT_ROWS;
  const maxMatches = options.maxMatches ?? STREAMED_SEARCH_MAX_MATCHES;
  const selectAllMax = options.selectAllMaxMatches ?? STREAMED_SELECT_ALL_MAX_MATCHES;
  const previewDebounceMs = options.previewDebounceMs ?? 150;
  const scheduleTimeout = options.setTimeout || setTimeout;
  const cancelTimeout = options.clearTimeout || clearTimeout;
  const now = options.now || (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const scanOptions = {
    yieldToHost: options.yieldToHost,
    now: options.now,
    sliceLines: options.sliceLines,
    minSliceLines: options.minSliceLines,
    maxSliceLines: options.maxSliceLines,
    targetSliceMs: options.targetSliceMs,
  };

  let active = null;
  let sequence = 0;
  let previewTimer = null;
  // 最近一次完整扫描（预览 / 查找全部）的命中，用于给「查找下一个」等算出「第几个 / 共几个」。
  let cache = null;

  const cancelPreviewTimer = () => {
    if (previewTimer !== null) {
      cancelTimeout(previewTimer);
      previewTimer = null;
    }
  };

  /** 作废当前任务。`actions` 给定时只作废这些动作的任务。被作废的任务不再回报。 */
  const cancel = (actions = null) => {
    if (!actions || actions.includes("preview")) {
      cancelPreviewTimer();
    }
    if (active && (!actions || actions.includes(active.action))) {
      active.cancelled = true;
      // 已经让界面 显示了进度的任务：告诉它收起（这不是结果回报）。
      if (active.progressPosted) {
        postToNative("searchProgress", { action: active.action, finished: true });
      }
      active = null;
    }
  };

  const isLive = (task) => active === task && !task.cancelled && options.isCurrent?.() !== false && editor.getModel() === task.model;

  const configKey = (config) => JSON.stringify([config.query, config.isRegex, config.matchCase, config.mode, config.tokens || null]);

  const buildMatcher = (config, expand = null) => {
    if (config.mode === "multiKeywordLine") {
      return createLineMatcher((lineText, lineNumber, model) => {
        const match = matchMultiKeywordLine(lineText, config.tokens, config.matchCase);
        if (!match) return null;
        const maxColumn = model.getLineMaxColumn(lineNumber);
        const startColumn = Math.max(1, Math.min(match.startColumn, maxColumn));
        const endColumn = Math.max(startColumn + 1, Math.min(match.endColumn, maxColumn));
        return { startLineNumber: lineNumber, startColumn, endLineNumber: lineNumber, endColumn };
      });
    }
    return createFindMatchesMatcher({ query: config.query, isRegex: config.isRegex, matchCase: config.matchCase, expand });
  };

  const postProgress = (task, scannedLines, totalLines, matchesFound) => {
    const time = now();
    if (time - task.lastProgressAt < PROGRESS_INTERVAL_MS) return;
    task.lastProgressAt = time;
    task.progressPosted = true;
    postToNative("searchProgress", { action: task.action, scannedLines, totalLines, matchesFound });
  };

  const scanSummary = (task) => ({
    elapsedMs: Math.round(now() - task.startedAt),
    maxSliceMs: Math.round(task.maxSliceMs * 10) / 10,
    slices: task.slices,
  });

  const mergeStats = (task, stats) => {
    task.slices += stats.slices;
    task.maxSliceMs = Math.max(task.maxSliceMs, stats.maxSliceMs);
  };

  /** 包一层扫描：合并统计、上报进度；中止时返回 ABORTED 或 RESTART。 */
  const forward = async (task, matcher, options, progressBase = 0, progressTotal = null) => {
    const result = await scanForward(task.model, matcher, {
      ...scanOptions,
      ...options,
      isCancelled: () => !isLive(task),
      onProgress: (scanned, total, found) => postProgress(task, progressBase + scanned, progressTotal ?? total, found),
    });
    mergeStats(task, result.stats);
    return settle(task, result);
  };

  const backward = async (task, matcher, options, progressBase = 0, progressTotal = null) => {
    const result = await scanBackward(task.model, matcher, {
      ...scanOptions,
      ...options,
      isCancelled: () => !isLive(task),
      onProgress: (scanned, total) => postProgress(task, progressBase + scanned, progressTotal ?? total, 0),
    });
    mergeStats(task, result.stats);
    return settle(task, result);
  };

  const settle = (task, result) => {
    if (result.status === ScanStatus.modelChanged) return RESTART;
    if (result.status === ScanStatus.cancelled || result.status === ScanStatus.disposed) return ABORTED;
    return result;
  };

  const emitStreamedResult = (task, fields) => {
    task.result = { replacedCount: fields.replacedCount ?? 0, cancelled: fields.outcome === "stale" };
    postToNative("searchResult", {
      action: task.action,
      totalMatches: 0,
      currentMatch: 0,
      replacedCount: 0,
      isStreamed: true,
      isTruncated: false,
      totalIsKnown: true,
      outcome: "complete",
      matchLimit: maxMatches,
      scan: scanSummary(task),
      ...fields,
    });
  };

  /** 启动任务：作废旧任务，执行 body；模型被编辑时重新执行（最多 MAX_RESTARTS 次），仍不行就回报 stale。 */
  const runTask = (action, model, body) => {
    cancel();
    const task = {
      id: (sequence += 1),
      action,
      model,
      cancelled: false,
      startedAt: now(),
      lastProgressAt: now(),
      slices: 0,
      maxSliceMs: 0,
    };
    active = task;
    const run = async () => {
      try {
        for (let attempt = 0; ; attempt += 1) {
          const outcome = await body(task);
          if (outcome !== RESTART) {
            if (outcome === ABORTED && active === task && !task.cancelled) {
              // 不是被显式取消，而是切换了文档或模型被释放：通知界面 进度可以收起了。
              postToNative("searchProgress", { action, finished: true });
            }
            return;
          }
          if (!isLive(task)) return;
          if (attempt >= MAX_RESTARTS) {
            emitStreamedResult(task, { outcome: "stale", totalIsKnown: false });
            return;
          }
        }
      } catch (error) {
        if (isLive(task)) {
          if (task.progressPosted) {
            postToNative("searchProgress", { action, finished: true });
          }
          emitError(error instanceof Error ? error.message : String(error));
        }
      } finally {
        if (active === task) active = null;
      }
    };
    return run().then(() => task.result ?? { replacedCount: 0, cancelled: task.cancelled || editor.getModel() !== model });
  };

  /** 当前选区本身是否就是一条命中（只看选区所在的若干行）。 */
  const selectedMatch = (model, matcher, selection) => {
    if (!selection) return false;
    if (selection.endLineNumber - selection.startLineNumber > SELECTION_PROBE_MAX_LINES) return false;
    const found = matcher.find(model, {
      startLineNumber: selection.startLineNumber,
      startColumn: 1,
      endLineNumber: selection.endLineNumber,
      endColumn: model.getLineMaxColumn(selection.endLineNumber),
    }, Infinity);
    for (const range of found) if (rangesEqual(range, selection)) return range;
    return null;
  };

  const currentSelection = () => {
    const selection = editor.getSelection();
    return selection ? {
      startLineNumber: selection.startLineNumber,
      startColumn: selection.startColumn,
      endLineNumber: selection.endLineNumber,
      endColumn: selection.endColumn,
    } : null;
  };

  // 完整计数只保留一页结果和稀疏定位点。即使点击结果列表之外的行，
  // 也只需要从最近的定位点起算，就能确定下一处在全文中的序号。
  const countAll = async (task, config, matcher, selection, onMatch) => {
    const checkpoints = [];
    let selected = 0;
    let last = null;
    const result = await forward(task, matcher, {
      retainLimit: rowLimit,
      onMatch(range, number) {
        if ((number - 1) % CHECKPOINT_STRIDE === 0) checkpoints.push({ range, number });
        if (rangesEqual(range, selection)) selected = number;
        last = range;
        onMatch?.(range);
      },
    });
    if (result === RESTART || result === ABORTED) return result;
    if (!isLive(task)) return ABORTED;
    const { model } = task;
    cache = {
      model, key: configKey(config), versionId: model.getVersionId(), checkpoints,
      matches: result.matches, totalMatches: result.matchCount, last,
    };
    return { matches: result.matches, total: result.matchCount, selected };
  };

  const positionInCache = async (task, config, target) => {
    const { model } = task;
    if (!cache || cache.model !== model || cache.key !== configKey(config) || cache.versionId !== model.getVersionId()) {
      return { currentMatch: 0, totalMatches: 0, totalIsKnown: false };
    }
    const { matches, totalMatches, checkpoints, last } = cache;
    let currentMatch = indexOfRange(matches, target) + 1;
    if (rangesEqual(last, target)) currentMatch = totalMatches;
    if (!currentMatch && cache.current && rangesEqual(cache.current.range, currentSelection())) {
      currentMatch = cache.current.number + (task.action === "next" ? 1 : -1);
    }
    if (!currentMatch && checkpoints.length) {
      const point = rangeStart(target);
      let low = 0, high = checkpoints.length;
      while (low + 1 < high) {
        const mid = (low + high) >>> 1;
        if (comparePositions(rangeStart(checkpoints[mid].range), point) <= 0) low = mid;
        else high = mid;
      }
      const { range, number } = checkpoints[low];
      const result = await forward(task, buildMatcher(config), {
        from: rangeStart(range), toLine: point.lineNumber, retainLimit: 0, limit: CHECKPOINT_STRIDE,
        onMatch(hit, offset) {
          if (rangesEqual(hit, target)) currentMatch = number + offset - 1;
        },
      });
      if (result === RESTART || result === ABORTED) return result;
    }
    if (isLive(task) && currentMatch > 0) cache.current = { range: target, number: currentMatch };
    return { currentMatch, totalMatches };
  };

  /** 从 `from` 向后找第一条（跳过 skipRange）；到文件尾后从头回绕到起点所在行。 */
  const findForwardWrapping = async (task, matcher, from, skipRange) => {
    const lineCount = task.model.getLineCount();
    const firstPart = await forward(task, matcher, { from, limit: 1, skipRange }, 0, lineCount);
    if (firstPart === RESTART || firstPart === ABORTED) return firstPart;
    if (firstPart.matches.length > 0) return firstPart.matches[0];
    const scannedFirst = lineCount - from.lineNumber + 1;
    const secondPart = await forward(task, matcher, { toLine: from.lineNumber, limit: 1 }, scannedFirst, lineCount);
    if (secondPart === RESTART || secondPart === ABORTED) return secondPart;
    return secondPart.matches[0] || null;
  };

  /** 从 `before` 向前找最后一条；到文件头后从文件尾回绕到起点所在行。 */
  const findBackwardWrapping = async (task, matcher, before) => {
    const lineCount = task.model.getLineCount();
    const firstPart = await backward(task, matcher, { before }, 0, lineCount);
    if (firstPart === RESTART || firstPart === ABORTED) return firstPart;
    if (firstPart.match) return firstPart.match;
    const scannedFirst = Math.min(before.lineNumber, lineCount);
    const secondPart = await backward(task, matcher, { fromLine: before.lineNumber }, scannedFirst, lineCount);
    if (secondPart === RESTART || secondPart === ABORTED) return secondPart;
    return secondPart.match;
  };

  // MARK: 预览（随输入计数）

  const preview = (model, config) => {
    cancel();
    const start = () => {
      previewTimer = null;
      runTask("preview", model, async (task) => {
        const matcher = buildMatcher(config);
        // 与普通文档一致：选区已是一条命中就停在原处，否则跳到第一条命中（找到即跳，不等扫完）。
        const selection = currentSelection();
        const keepSelection = selectedMatch(model, matcher, selection);
        let revealed = keepSelection;
        const result = await countAll(task, config, matcher, selection, (range) => {
          if (!revealed && isLive(task)) {
            revealed = true;
            revealRange(model, config, range);
          }
        });
        if (result === RESTART || result === ABORTED) return result;
        const total = result.total;
        let current = 0;
        if (total > 0) {
          current = keepSelection ? result.selected : 1;
        } else {
          revealRange(model, config, null);
        }
        emitStreamedResult(task, { totalMatches: total, currentMatch: current });
        return undefined;
      });
    };
    if (previewDebounceMs > 0) {
      previewTimer = scheduleTimeout(start, previewDebounceMs);
    } else {
      start();
    }
  };

  // MARK: 查找下一个 / 上一个（从光标出发，找到即停）

  const findNext = (model, config) => runTask("next", model, async (task) => {
    const matcher = buildMatcher(config);
    const selection = currentSelection();
    const from = selection ? rangeEnd(selection) : { lineNumber: 1, column: 1 };
    const target = await findForwardWrapping(task, matcher, from, selection);
    if (target === RESTART || target === ABORTED) return target;
    return finishNavigation(task, model, config, target);
  });

  const findPrevious = (model, config) => runTask("previous", model, async (task) => {
    const matcher = buildMatcher(config);
    const selection = currentSelection();
    const before = selection ? rangeStart(selection) : { lineNumber: 1, column: 1 };
    const target = await findBackwardWrapping(task, matcher, before);
    if (target === RESTART || target === ABORTED) return target;
    return finishNavigation(task, model, config, target);
  });

  const finishNavigation = async (task, model, config, target) => {
    if (!target) {
      revealRange(model, config, null);
      emitStreamedResult(task, { totalMatches: 0, currentMatch: 0 });
      return undefined;
    }
    const position = await positionInCache(task, config, target);
    if (position === RESTART || position === ABORTED) return position;
    if (!isLive(task)) return ABORTED;
    revealRange(model, config, target);
    emitStreamedResult(task, position);
    return undefined;
  };

  // MARK: 查找全部

  const collect = (model, config) => runTask("collect", model, async (task) => {
    const matcher = buildMatcher(config);
    const result = await countAll(task, config, matcher, currentSelection());
    if (result === RESTART || result === ABORTED) return result;
    const { total, selected } = result;
    emitStreamedResult(task, { totalMatches: total, currentMatch: selected || (total ? 1 : 0) });
    postToNative("searchMatches", {
      totalMatches: total,
      isTruncated: total > result.matches.length,
      limitReached: false,
      isStreamed: true,
      matchLimit: rowLimit,
      scan: scanSummary(task),
      matches: result.matches.map((range, rowIndex) => buildSearchRow(model, range, rowIndex)),
    });
    return undefined;
  });

  // MARK: 替换

  const rejectWhileSaving = () => {
    if (!editor.getRawOptions?.().readOnly) return false;
    emitError({ localizationKey: "app.error.largeFileAction" });
    return true;
  };

  const replaceOne = (model, config) => {
    if (rejectWhileSaving(model, "replaceOne")) return Promise.resolve();
    return runTask("replaceOne", model, async (task) => {
      const matcher = buildMatcher(config, replacementTemplate(config));
      const selection = currentSelection();
      let target = selectedMatch(model, matcher, selection);
      if (!target) {
        const found = await findForwardWrapping(task, matcher, selection ? rangeStart(selection) : { lineNumber: 1, column: 1 }, null);
        if (found === RESTART || found === ABORTED) return found;
        target = found;
      }
      if (!target) {
        emitStreamedResult(task, { totalMatches: 0, currentMatch: 0 });
        return undefined;
      }
      if (rejectWhileSaving(model, "replaceOne")) return undefined;
      const replacement = target.replacement ?? config.replaceText;
      model.pushEditOperations([], [{ range: target, text: replacement }], () => null);

      // 定位到替换点之后的下一条命中（与普通文档一样替换后停在下一条上）。
      const afterLines = replacement.split("\n");
      const after = afterLines.length === 1
        ? { lineNumber: target.startLineNumber, column: target.startColumn + replacement.length }
        : { lineNumber: target.startLineNumber + afterLines.length - 1, column: afterLines[afterLines.length - 1].length + 1 };
      const next = await findForwardWrapping(task, matcher, after, null);
      // 替换已经完成：下一条没找完（被取消 / 又被编辑）不影响结果，照常回报。
      if (next && next !== RESTART && next !== ABORTED) {
        revealRange(model, config, next);
      }
      emitStreamedResult(task, { replacedCount: 1, totalIsKnown: false });
      return undefined;
    });
  };

  /** 全部替换：先分片收集；超过上限整体拒绝（不做半截替换）；否则一次 pushEditOperations，成为单个撤销步。 */
  const replaceAll = (model, config) => {
    if (rejectWhileSaving()) return Promise.resolve({ replacedCount: 0, cancelled: true });
    return runTask("replaceAll", model, async (task) => {
      const matcher = buildMatcher(config, replacementTemplate(config));
      const result = await forward(task, matcher, { limit: maxMatches + 1 });
      if (result === RESTART || result === ABORTED) return result;
      if (result.matches.length > maxMatches) {
        emitStreamedResult(task, {
          outcome: "tooManyMatches",
          totalMatches: maxMatches,
          isTruncated: true,
          totalIsKnown: false,
        });
        return undefined;
      }
      if (result.matches.length === 0) {
        emitStreamedResult(task, { totalMatches: 0 });
        return undefined;
      }
      if (rejectWhileSaving(model, "replaceAll")) return undefined;
      const edits = result.matches.map(range => ({ range, text: range.replacement ?? config.replaceText }));
      model.pushStackElement();
      model.pushEditOperations([], edits, () => null);
      model.pushStackElement();
      emitStreamedResult(task, { replacedCount: edits.length });
      return undefined;
    });
  };

  // MARK: 选中所有匹配

  /** 流式模型上的「选中所有匹配」：分片计数，超过上限拒绝，不在主线程上一次性生成千万个光标。 */
  const selectAllOccurrences = (model) => {
    let selection = currentSelection();
    let wordSeparators = null;
    if (!selection) return Promise.resolve();
    if (selection.startLineNumber === selection.endLineNumber && selection.startColumn === selection.endColumn) {
      const word = model.getWordAtPosition?.(rangeStart(selection));
      if (!word) return Promise.resolve();
      selection = {
        startLineNumber: selection.startLineNumber,
        startColumn: word.startColumn,
        endLineNumber: selection.startLineNumber,
        endColumn: word.endColumn,
      };
      // 与 Monaco 一致：从光标处取词时按整词匹配（Monaco 默认的单词分隔符）。
      wordSeparators = USUAL_WORD_SEPARATORS;
    }
    const length = typeof model.getValueLengthInRange === "function"
      ? model.getValueLengthInRange(selection)
      : model.getValueInRange(selection).length;
    if (length > SELECT_ALL_MAX_TEXT_LENGTH) {
      emitError({ localizationKey: "app.error.largeFileAction" });
      return Promise.resolve();
    }
    const query = model.getValueInRange(selection);
    const primary = selection;
    return runTask("selectAllOccurrences", model, async (task) => {
      const matcher = createFindMatchesMatcher({ query, isRegex: false, matchCase: true, wordSeparators });
      const result = await forward(task, matcher, { limit: selectAllMax + 1 });
      if (result === RESTART || result === ABORTED) return result;
      if (result.matches.length > selectAllMax) {
        emitError({ localizationKey: "app.error.largeFileAction" });
        postToNative("searchProgress", { action: task.action, finished: true });
        return undefined;
      }
      const ranges = result.matches.slice();
      const primaryIndex = ranges.findIndex((range) => rangesEqual(range, primary));
      if (primaryIndex > 0) {
        ranges.unshift(ranges.splice(primaryIndex, 1)[0]);
      }
      if (ranges.length > 0) {
        editor.setSelections(ranges.map((range) => ({
          selectionStartLineNumber: range.startLineNumber,
          selectionStartColumn: range.startColumn,
          positionLineNumber: range.endLineNumber,
          positionColumn: range.endColumn,
        })));
      }
      postToNative("searchProgress", { action: task.action, finished: true });
      return undefined;
    });
  };

  return {
    preview,
    findNext,
    findPrevious,
    collect,
    replaceOne,
    replaceAll,
    selectAllOccurrences,
    cancel,
    /** 测试 / 诊断用：当前是否有任务在跑。 */
    isBusy: () => active !== null || previewTimer !== null,
  };
}
