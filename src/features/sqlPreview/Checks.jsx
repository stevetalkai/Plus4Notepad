import React, { useMemo } from "react";
import { checkSQL, applyFormat } from "./sqlTools.js";

export function Checks({ snapshot, t, editor, line, jump, valid }) {
  const issues = useMemo(() => checkSQL(snapshot), [snapshot]);
  return (
    <div className="sql-scroll">
      <strong>{t.editScope}</strong>
      <div className="sql-actions">
        {["format", "compact", "upper", "lower"].map((key) => (
          <button
            key={key}
            disabled={!!editor.getRawOptions().readOnly}
            data-testid={"sql-" + key}
            onClick={() => valid() && applyFormat(editor, snapshot.model, key)}
          >
            {t[key]}
          </button>
        ))}
      </div>
      <h4>
        {t.check} · {issues.length}
      </h4>
      <p>{t.checkNote}</p>
      {issues.slice(0, 200).map((issue, i) => (
        <button className="sql-issue" key={i} onClick={() => jump(issue.offset)}>
          {t.line} {line(issue.offset)} · {t[issue.key]}
        </button>
      ))}
      {issues.length > 200 && <p>{t.limit}</p>}
    </div>
  );
}
