export const DEFAULT_PRIMARY_EDITOR_WIDTH_RATIO = 0.5;
export const MIN_PRIMARY_EDITOR_WIDTH_RATIO = 0.25;
export const MAX_PRIMARY_EDITOR_WIDTH_RATIO = 0.75;
export const PRIMARY_EDITOR_WIDTH_RATIO_STORAGE_KEY = "notepad.primaryEditorWidthRatio";
export const PRIMARY_EDITOR_HEIGHT_RATIO_STORAGE_KEY = "notepad.primaryEditorHeightRatio";
const RESIZE_HANDLE_SIZE = "10px";

export const EditorLayout = Object.freeze({
  single: "single",
  columns: "columns",
  rows: "rows",
  grid: "grid",
});

export function clampPrimaryEditorWidthRatio(value) {
  if (!Number.isFinite(value)) {
    return DEFAULT_PRIMARY_EDITOR_WIDTH_RATIO;
  }
  return Math.min(
    Math.max(value, MIN_PRIMARY_EDITOR_WIDTH_RATIO),
    MAX_PRIMARY_EDITOR_WIDTH_RATIO
  );
}

export function primaryEditorRatioFromHandleClientX(clientX, groupRect) {
  if (!groupRect || !Number.isFinite(groupRect.width) || groupRect.width <= 0) {
    return DEFAULT_PRIMARY_EDITOR_WIDTH_RATIO;
  }

  const rawRatio = (clientX - groupRect.left) / groupRect.width;
  return clampPrimaryEditorWidthRatio(roundRatio(rawRatio));
}

export function primaryEditorRatioFromHandleClientY(clientY, groupRect) {
  if (!groupRect || !Number.isFinite(groupRect.height) || groupRect.height <= 0) {
    return DEFAULT_PRIMARY_EDITOR_WIDTH_RATIO;
  }

  const rawRatio = (clientY - groupRect.top) / groupRect.height;
  return clampPrimaryEditorWidthRatio(roundRatio(rawRatio));
}

export function normalizeEditorLayout(value) {
  return Object.values(EditorLayout).includes(value) ? value : EditorLayout.single;
}

/** Number of editor groups shown, counting the primary editor as group 1. */
export function groupCountForLayout(layout) {
  switch (normalizeEditorLayout(layout)) {
    case EditorLayout.columns:
    case EditorLayout.rows:
      return 2;
    case EditorLayout.grid:
      return 4;
    default:
      return 1;
  }
}

/** The smallest change of layout that makes `group` (1-based) visible. */
export function layoutShowingGroup(layout, group) {
  const current = normalizeEditorLayout(layout);
  if (group <= groupCountForLayout(current)) {
    return current;
  }
  return group === 2 ? EditorLayout.columns : EditorLayout.grid;
}

/**
 * Neighbouring groups that get diff/swap controls on the splitter between them.
 * `axis` is "column" for side-by-side groups and "row" for stacked ones; `cell` is the
 * grid cell of the splitter segment that separates the two groups.
 */
export function editorGroupPairs(layout) {
  const pair = (first, second, axis, row, column) => ({
    first,
    second,
    axis,
    cell: { gridRow: String(row), gridColumn: String(column) },
  });

  switch (normalizeEditorLayout(layout)) {
    case EditorLayout.columns:
      return [pair(1, 2, "column", 1, 2)];
    case EditorLayout.rows:
      return [pair(1, 2, "row", 2, 1)];
    case EditorLayout.grid:
      return [
        pair(1, 2, "column", 1, 2),
        pair(3, 4, "column", 3, 2),
        pair(1, 3, "row", 2, 1),
        pair(2, 4, "row", 2, 3),
      ];
    default:
      return [];
  }
}

/**
 * CSS grid placement for the editor groups. Every pane stays mounted so Monaco
 * keeps its DOM; panes outside the layout get `null` and are hidden.
 */
export function editorGroupGridStyles(layout, columnRatio, rowRatio) {
  const tracks = (ratio) => {
    const first = clampPrimaryEditorWidthRatio(ratio);
    return `minmax(0, ${first}fr) ${RESIZE_HANDLE_SIZE} minmax(0, ${roundRatio(1 - first)}fr)`;
  };
  const cell = (row, column) => ({ gridRow: String(row), gridColumn: String(column) });
  const fill = "minmax(0, 1fr)";

  switch (normalizeEditorLayout(layout)) {
    case EditorLayout.columns:
      return {
        container: { gridTemplateColumns: tracks(columnRatio), gridTemplateRows: fill },
        primary: cell(1, 1),
        groups: [cell(1, 3), null, null],
        columnHandle: cell(1, 2),
        rowHandle: null,
      };
    case EditorLayout.rows:
      return {
        container: { gridTemplateColumns: fill, gridTemplateRows: tracks(rowRatio) },
        primary: cell(1, 1),
        groups: [cell(3, 1), null, null],
        columnHandle: null,
        rowHandle: cell(2, 1),
      };
    case EditorLayout.grid:
      return {
        container: { gridTemplateColumns: tracks(columnRatio), gridTemplateRows: tracks(rowRatio) },
        primary: cell(1, 1),
        groups: [cell(1, 3), cell(3, 1), cell(3, 3)],
        columnHandle: { gridRow: "1 / 4", gridColumn: "2" },
        rowHandle: { gridRow: "2", gridColumn: "1 / 4" },
      };
    default:
      return {
        container: { gridTemplateColumns: fill, gridTemplateRows: fill },
        primary: cell(1, 1),
        groups: [null, null, null],
        columnHandle: null,
        rowHandle: null,
      };
  }
}

export function readStoredPrimaryEditorWidthRatio(
  storage,
  key = PRIMARY_EDITOR_WIDTH_RATIO_STORAGE_KEY
) {
  try {
    const stored = storage?.getItem?.(key);
    if (stored === null || stored === undefined || stored === "") {
      return DEFAULT_PRIMARY_EDITOR_WIDTH_RATIO;
    }
    return clampPrimaryEditorWidthRatio(Number(stored));
  } catch {
    return DEFAULT_PRIMARY_EDITOR_WIDTH_RATIO;
  }
}

export function writeStoredPrimaryEditorWidthRatio(
  storage,
  ratio,
  key = PRIMARY_EDITOR_WIDTH_RATIO_STORAGE_KEY
) {
  try {
    storage?.setItem?.(key, String(clampPrimaryEditorWidthRatio(ratio)));
  } catch {
    // Storage can be unavailable in restricted WebView contexts.
  }
}

function roundRatio(value) {
  return Math.round(value * 1000) / 1000;
}

export function splitEditorFlexStyles(primaryEditorWidthRatio) {
  const primaryRatio = clampPrimaryEditorWidthRatio(primaryEditorWidthRatio);
  const secondaryRatio = roundRatio(1 - primaryRatio);

  return {
    primary: { flex: `${primaryRatio} 1 0%` },
    secondary: { flex: `${secondaryRatio} 1 0%` },
  };
}
