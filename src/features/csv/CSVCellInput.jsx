import { useCallback, useLayoutEffect, useRef, useState } from "react";
import "./CSVCellInput.css";

function focusCellInput(input) {
  const scroller = input.closest(".csv-preview-table-wrap");
  const corner = scroller.querySelector(".csv-preview-corner");
  const inset = 3; // Keep the focus outline inside the scrollable area.
  input.style.maxWidth = Math.max(1, scroller.clientWidth - corner.offsetWidth - 2 * inset) + "px";
  input.focus({ preventScroll: true });
  input.select();
  input.scrollIntoView({ block: "nearest", inline: "nearest" });
  // WebKit considers space behind sticky headers visible when revealing a field.
  const field = input.getBoundingClientRect();
  const sticky = corner.getBoundingClientRect();
  scroller.scrollLeft += Math.min(0, field.left - sticky.right - inset);
  if (input.closest("tbody")) scroller.scrollTop += Math.min(0, field.top - sticky.bottom - inset);
}

export function CSVCellInput({ cell, edits, labels, accessibleName, onMove, sourceChanged }) {
  const inputRef = useRef(null);
  const finished = useRef(false);
  const composing = useRef(false);
  const typed = useRef(false);
  const [conflict, setConflict] = useState(false);

  const leave = useCallback(next => {
    finished.current = true;
    const input = inputRef.current;
    // WebKit may omit focusout when React removes the focused textarea.
    // Return keyboard commands to this document before unmounting it.
    if (!next && input && input.ownerDocument.activeElement === input) {
      edits.focusDocument(cell);
    }
    onMove(next);
  }, [cell, edits, onMove]);

  const finish = useCallback((key, backwards = false) => {
    if (finished.current) return true;
    const input = inputRef.current;
    if (!input || composing.current) return false;
    if (!edits.commit(cell, input.value)) {
      setConflict(true);
      return false;
    }
    leave(key ? edits.adjacent(cell, key, backwards) : null);
    return true;
  }, [cell, edits, leave]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    focusCellInput(input);
    return edits.attach({
      cell, finish,
      canUndoDocument: () => !finished.current && !typed.current && !composing.current
        && input === input.ownerDocument.activeElement && input.value === cell.value,
    });
  }, [cell, edits, finish]);

  function keyDown(event) {
    if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      if (edits.handleHistory(event.shiftKey ? "redo" : "undo")) event.preventDefault();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      leave(null);
    } else if (event.key === "Tab" || event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      finish(event.key, event.shiftKey);
    }
  }

  return (
    <div className="csv-cell-editor" onClick={event => event.stopPropagation()}>
      <textarea
        ref={inputRef}
        aria-label={accessibleName}
        aria-invalid={conflict || sourceChanged || undefined}
        data-testid="csv-cell-input"
        rows={Math.min(5, cell.value.split("\n", 5).length)}
        defaultValue={cell.value}
        spellCheck={false}
        onInput={() => { typed.current = true; }}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; }}
        onKeyDown={keyDown}
        onBlur={() => finish()}
      />
      {(conflict || sourceChanged) && <span className="csv-cell-conflict" role="alert">{labels.conflict}</span>}
    </div>
  );
}
