export function EditorDiffIcon() {
  return <svg className="editor-diff-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <g className="editor-diff-frame">
      <rect x="1" y="1.5" width="8" height="17" rx="1.5" />
      <rect x="11" y="1.5" width="8" height="17" rx="1.5" />
    </g>
    <path className="editor-diff-remove" d="M3.5 10h3" />
    <path className="editor-diff-add" d="M13.5 10h3M15 8.5v3" />
  </svg>;
}
