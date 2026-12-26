const ENGLISH = Object.freeze({
  title: "CSV Table",
  delimiterLabel: "Delimiter",
  delimiterAuto: name => `Auto (${name})`,
  delimiterNames: Object.freeze({
    ",": "Comma (,)",
    ";": "Semicolon (;)",
    "\t": "Tab (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Comma",
    ";": "Semicolon",
    "\t": "Tab",
  }),
  headerRowLabel: "First row as header",
  rowNumberHeader: "#",
  columnHeader: index => `Col ${index}`,
  emptyHeaderPlaceholder: index => `(Col ${index})`,
  summary: ({ rows, columns }) => `${rows} rows · ${columns} columns`,
  emptyTitle: "Empty CSV document",
  emptyBody: "Enter or open CSV rows on the left to preview them as a table.",
  noDataRows: "Header row only — no data rows yet.",
  formatIssueTitle: "CSV format issue",
  formatIssueEditableHint: "Source text on the left remains readable and editable.",
  locateIssue: "Locate issue",
  moreIssues: count => `+${count} more`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Unclosed double quote starting at line ${issue.line}, column ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Unexpected characters after closing quote at line ${issue.line}, column ${issue.column}.`;
      case "unescaped_quote":
        return `Unescaped double quote in unquoted field at line ${issue.line}, column ${issue.column}.`;
      default:
        return `Malformed CSV syntax near line ${issue?.line || 1}, column ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(
        `Preview limited: showing first ${shownRows} rows (first ${maxKilobytes} KB of ${totalSourceLines} source lines)`
      );
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Preview limited: showing first ${shownRows} of ${totalRows} rows`);
    } else {
      parts.push(`Preview limited: showing ${shownRows} rows`);
    }
    if (truncatedByColumns) {
      parts.push(`first ${shownColumns} of ${totalColumns} columns`);
    }
    return parts.join(" · ");
  },
});
const SIMPLIFIED_CHINESE = Object.freeze({
  title: "CSV 表格",
  delimiterLabel: "分隔符",
  delimiterAuto: name => `自动（${name}）`,
  delimiterNames: Object.freeze({
    ",": "逗号 (,)",
    ";": "分号 (;)",
    "\t": "制表符 (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "逗号",
    ";": "分号",
    "\t": "制表符",
  }),
  headerRowLabel: "首行作为表头",
  rowNumberHeader: "#",
  columnHeader: index => `列 ${index}`,
  emptyHeaderPlaceholder: index => `（列 ${index}）`,
  summary: ({ rows, columns }) => `${rows} 行 · ${columns} 列`,
  emptyTitle: "CSV 内容为空",
  emptyBody: "在左侧输入或打开 CSV 内容后，即可在右侧按行列编辑。",
  noDataRows: "当前仅有表头行，暂无数据行。",
  formatIssueTitle: "CSV 格式异常",
  formatIssueEditableHint: "左侧原文仍可正常阅读和编辑。",
  locateIssue: "定位问题",
  moreIssues: count => `另有 ${count} 处`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `第 ${issue.line} 行第 ${issue.column} 列开始的双引号未闭合。`;
      case "unexpected_char_after_quote":
        return `第 ${issue.line} 行第 ${issue.column} 列的闭合双引号后存在多余字符。`;
      case "unescaped_quote":
        return `第 ${issue.line} 行第 ${issue.column} 列的未加引号字段中出现了未转义的双引号。`;
      default:
        return `第 ${issue?.line || 1} 行第 ${issue?.column || 1} 列附近存在 CSV 格式问题。`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`大文件预览已限制范围：当前显示前 ${shownRows} 行（前 ${maxKilobytes} KB / 原文共 ${totalSourceLines} 行）`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`大文件预览已限制范围：当前显示前 ${shownRows} / ${totalRows} 行`);
    } else {
      parts.push(`大文件预览已限制范围：当前显示 ${shownRows} 行`);
    }
    if (truncatedByColumns) {
      parts.push(`前 ${shownColumns} / ${totalColumns} 列`);
    }
    return parts.join("，");
  },
});
const TRADITIONAL_CHINESE = Object.freeze({
  title: "CSV 表格",
  delimiterLabel: "分隔符",
  delimiterAuto: name => `自動（${name}）`,
  delimiterNames: Object.freeze({
    ",": "逗號 (,)",
    ";": "分號 (;)",
    "\t": "定位字元 (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "逗號",
    ";": "分號",
    "\t": "定位字元",
  }),
  headerRowLabel: "首列作為標題",
  rowNumberHeader: "#",
  columnHeader: index => `欄 ${index}`,
  emptyHeaderPlaceholder: index => `（欄 ${index}）`,
  summary: ({ rows, columns }) => `${rows} 列 · ${columns} 欄`,
  emptyTitle: "CSV 內容為空",
  emptyBody: "在左側輸入或開啟 CSV 內容後，即可在右側依列與欄編輯。",
  noDataRows: "目前僅有標題列，尚無資料列。",
  formatIssueTitle: "CSV 格式異常",
  formatIssueEditableHint: "左側原文仍可正常閱讀與編輯。",
  locateIssue: "定位問題",
  moreIssues: count => `另有 ${count} 處`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `第 ${issue.line} 列第 ${issue.column} 字元開始的雙引號未閉合。`;
      case "unexpected_char_after_quote":
        return `第 ${issue.line} 列第 ${issue.column} 字元的閉合雙引號後存在多餘字元。`;
      case "unescaped_quote":
        return `第 ${issue.line} 列第 ${issue.column} 字元的未加引號欄位中出現未跳脫的雙引號。`;
      default:
        return `第 ${issue?.line || 1} 列第 ${issue?.column || 1} 字元附近存在 CSV 格式問題。`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`大型檔案預覽已限制範圍：目前顯示前 ${shownRows} 列（前 ${maxKilobytes} KB / 原文共 ${totalSourceLines} 列）`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`大型檔案預覽已限制範圍：目前顯示前 ${shownRows} / ${totalRows} 列`);
    } else {
      parts.push(`大型檔案預覽已限制範圍：目前顯示 ${shownRows} 列`);
    }
    if (truncatedByColumns) {
      parts.push(`前 ${shownColumns} / ${totalColumns} 欄`);
    }
    return parts.join("，");
  },
});
const JAPANESE = Object.freeze({
  title: "CSV テーブル",
  delimiterLabel: "区切り文字",
  delimiterAuto: name => `自動（${name}）`,
  delimiterNames: Object.freeze({
    ",": "カンマ (,)",
    ";": "セミコロン (;)",
    "\t": "タブ (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "カンマ",
    ";": "セミコロン",
    "\t": "タブ",
  }),
  headerRowLabel: "1 行目をヘッダーにする",
  rowNumberHeader: "#",
  columnHeader: index => `列 ${index}`,
  emptyHeaderPlaceholder: index => `（列 ${index}）`,
  summary: ({ rows, columns }) => `${rows} 行 · ${columns} 列`,
  emptyTitle: "CSV が空です",
  emptyBody: "左側で CSV を入力するか開くと、ここで表として編集できます。",
  noDataRows: "ヘッダー行のみで、データ行はまだありません。",
  formatIssueTitle: "CSV 形式の問題",
  formatIssueEditableHint: "左側の元テキストはそのまま閲覧・編集できます。",
  locateIssue: "問題箇所を表示",
  moreIssues: count => `ほか ${count} 件`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `${issue.line} 行 ${issue.column} 列から始まる二重引用符が閉じられていません。`;
      case "unexpected_char_after_quote":
        return `${issue.line} 行 ${issue.column} 列の閉じ引用符の直後に予期しない文字があります。`;
      case "unescaped_quote":
        return `${issue.line} 行 ${issue.column} 列の引用符なしフィールド内にエスケープされていない二重引用符があります。`;
      default:
        return `${issue?.line || 1} 行 ${issue?.column || 1} 列付近に CSV 形式の問題があります。`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`大容量ファイルのため先頭 ${shownRows} 行（先頭 ${maxKilobytes} KB / 全 ${totalSourceLines} 行）のみ表示中`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`大容量ファイルのため先頭 ${shownRows} / ${totalRows} 行のみ表示中`);
    } else {
      parts.push(`プレビュー範囲制限：${shownRows} 行を表示中`);
    }
    if (truncatedByColumns) {
      parts.push(`先頭 ${shownColumns} / ${totalColumns} 列`);
    }
    return parts.join(" · ");
  },
});
const GERMAN = Object.freeze({
  ...ENGLISH,
  title: "CSV-Tabelle",
  delimiterLabel: "Trennzeichen",
  delimiterAuto: name => `Automatisch (${name})`,
  delimiterNames: Object.freeze({
    ",": "Komma (,)",
    ";": "Semikolon (;)",
    "\t": "Tabulator (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Komma",
    ";": "Semikolon",
    "\t": "Tabulator",
  }),
  headerRowLabel: "Erste Zeile als Kopfzeile",
  columnHeader: index => `Spalte ${index}`,
  emptyHeaderPlaceholder: index => `(Spalte ${index})`,
  summary: ({ rows, columns }) => `${rows} Zeilen · ${columns} Spalten`,
  emptyTitle: "Leeres CSV-Dokument",
  emptyBody: "Geben Sie links CSV-Daten ein oder öffnen Sie eine Datei, um die Tabelle anzuzeigen.",
  noDataRows: "Nur Kopfzeile vorhanden — noch keine Datenzeilen.",
  formatIssueTitle: "CSV-Formatproblem",
  formatIssueEditableHint: "Der Quelltext links bleibt lesbar und bearbeitbar.",
  locateIssue: "Stelle anzeigen",
  moreIssues: count => `+${count} weitere`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Nicht geschlossenes Anführungszeichen ab Zeile ${issue.line}, Spalte ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Unerwartete Zeichen nach schließendem Anführungszeichen in Zeile ${issue.line}, Spalte ${issue.column}.`;
      case "unescaped_quote":
        return `Nicht maskiertes Anführungszeichen in Zeile ${issue.line}, Spalte ${issue.column}.`;
      default:
        return `Ungültige CSV-Syntax nahe Zeile ${issue?.line || 1}, Spalte ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Vorschau begrenzt: erste ${shownRows} Zeilen (erste ${maxKilobytes} KB von ${totalSourceLines} Quellzeilen)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Vorschau begrenzt: erste ${shownRows} von ${totalRows} Zeilen`);
    } else {
      parts.push(`Vorschau begrenzt: ${shownRows} Zeilen angezeigt`);
    }
    if (truncatedByColumns) {
      parts.push(`erste ${shownColumns} von ${totalColumns} Spalten`);
    }
    return parts.join(" · ");
  },
});
const SPANISH = Object.freeze({
  ...ENGLISH,
  title: "Tabla CSV",
  delimiterLabel: "Delimitador",
  delimiterAuto: name => `Automático (${name})`,
  delimiterNames: Object.freeze({
    ",": "Coma (,)",
    ";": "Punto y coma (;)",
    "\t": "Tabulador (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Coma",
    ";": "Punto y coma",
    "\t": "Tabulador",
  }),
  headerRowLabel: "Primera fila como encabezado",
  columnHeader: index => `Col. ${index}`,
  emptyHeaderPlaceholder: index => `(Col. ${index})`,
  summary: ({ rows, columns }) => `${rows} filas · ${columns} columnas`,
  emptyTitle: "Documento CSV vacío",
  emptyBody: "Escribe o abre contenido CSV a la izquierda para previsualizar la tabla.",
  noDataRows: "Solo fila de encabezado — aún no hay filas de datos.",
  formatIssueTitle: "Problema de formato CSV",
  formatIssueEditableHint: "El texto original a la izquierda sigue siendo legible y editable.",
  locateIssue: "Localizar problema",
  moreIssues: count => `+${count} más`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Comilla doble sin cerrar desde la línea ${issue.line}, columna ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Caracteres inesperados tras la comilla de cierre en la línea ${issue.line}, columna ${issue.column}.`;
      case "unescaped_quote":
        return `Comilla doble sin escapar en la línea ${issue.line}, columna ${issue.column}.`;
      default:
        return `Sintaxis CSV no válida cerca de la línea ${issue?.line || 1}, columna ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Vista previa limitada: primeras ${shownRows} filas (primeros ${maxKilobytes} KB de ${totalSourceLines} líneas)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Vista previa limitada: primeras ${shownRows} de ${totalRows} filas`);
    } else {
      parts.push(`Vista previa limitada: mostrando ${shownRows} filas`);
    }
    if (truncatedByColumns) {
      parts.push(`primeras ${shownColumns} de ${totalColumns} columnas`);
    }
    return parts.join(" · ");
  },
});
const FRENCH = Object.freeze({
  ...ENGLISH,
  title: "Tableau CSV",
  delimiterLabel: "Délimiteur",
  delimiterAuto: name => `Auto (${name})`,
  delimiterNames: Object.freeze({
    ",": "Virgule (,)",
    ";": "Point-virgule (;)",
    "\t": "Tabulation (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Virgule",
    ";": "Point-virgule",
    "\t": "Tabulation",
  }),
  headerRowLabel: "Première ligne comme en-tête",
  columnHeader: index => `Col. ${index}`,
  emptyHeaderPlaceholder: index => `(Col. ${index})`,
  summary: ({ rows, columns }) => `${rows} lignes · ${columns} colonnes`,
  emptyTitle: "Document CSV vide",
  emptyBody: "Saisissez ou ouvrez des données CSV à gauche pour afficher le tableau.",
  noDataRows: "Ligne d’en-tête uniquement — aucune ligne de données.",
  formatIssueTitle: "Problème de format CSV",
  formatIssueEditableHint: "Le texte source à gauche reste lisible et modifiable.",
  locateIssue: "Localiser le problème",
  moreIssues: count => `+${count} autres`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Guillemet double non fermé à partir de la ligne ${issue.line}, colonne ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Caractères inattendus après le guillemet fermant à la ligne ${issue.line}, colonne ${issue.column}.`;
      case "unescaped_quote":
        return `Guillemet double non échappé à la ligne ${issue.line}, colonne ${issue.column}.`;
      default:
        return `Syntaxe CSV incorrecte près de la ligne ${issue?.line || 1}, colonne ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Aperçu limité : ${shownRows} premières lignes (${maxKilobytes} premiers Ko sur ${totalSourceLines} lignes)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Aperçu limité : ${shownRows} premières lignes sur ${totalRows}`);
    } else {
      parts.push(`Aperçu limité : ${shownRows} lignes affichées`);
    }
    if (truncatedByColumns) {
      parts.push(`${shownColumns} premières colonnes sur ${totalColumns}`);
    }
    return parts.join(" · ");
  },
});
const ITALIAN = Object.freeze({
  ...ENGLISH,
  title: "Tabella CSV",
  delimiterLabel: "Delimitatore",
  delimiterAuto: name => `Auto (${name})`,
  delimiterNames: Object.freeze({
    ",": "Virgola (,)",
    ";": "Punto e virgola (;)",
    "\t": "Tabulazione (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Virgola",
    ";": "Punto e virgola",
    "\t": "Tabulazione",
  }),
  headerRowLabel: "Prima riga come intestazione",
  columnHeader: index => `Col. ${index}`,
  emptyHeaderPlaceholder: index => `(Col. ${index})`,
  summary: ({ rows, columns }) => `${rows} righe · ${columns} colonne`,
  emptyTitle: "Documento CSV vuoto",
  emptyBody: "Inserisci o apri contenuti CSV a sinistra per visualizzare la tabella.",
  noDataRows: "Solo riga di intestazione — nessuna riga di dati.",
  formatIssueTitle: "Problema di formato CSV",
  formatIssueEditableHint: "Il testo sorgente a sinistra resta leggibile e modificabile.",
  locateIssue: "Individua problema",
  moreIssues: count => `+${count} altri`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Virgolette doppie non chiuse dalla riga ${issue.line}, colonna ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Caratteri imprevisti dopo le virgolette di chiusura alla riga ${issue.line}, colonna ${issue.column}.`;
      case "unescaped_quote":
        return `Virgolette doppie non codificate alla riga ${issue.line}, colonna ${issue.column}.`;
      default:
        return `Sintassi CSV non valida vicino alla riga ${issue?.line || 1}, colonna ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Anteprima limitata: prime ${shownRows} righe (primi ${maxKilobytes} KB di ${totalSourceLines} righe)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Anteprima limitata: prime ${shownRows} di ${totalRows} righe`);
    } else {
      parts.push(`Anteprima limitata: ${shownRows} righe visualizzate`);
    }
    if (truncatedByColumns) {
      parts.push(`prime ${shownColumns} di ${totalColumns} colonne`);
    }
    return parts.join(" · ");
  },
});
const KOREAN = Object.freeze({
  ...ENGLISH,
  title: "CSV 표",
  delimiterLabel: "구분자",
  delimiterAuto: name => `자동 (${name})`,
  delimiterNames: Object.freeze({
    ",": "쉼표 (,)",
    ";": "세미콜론 (;)",
    "\t": "탭 (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "쉼표",
    ";": "세미콜론",
    "\t": "탭",
  }),
  headerRowLabel: "첫 행을 헤더로 사용",
  columnHeader: index => `열 ${index}`,
  emptyHeaderPlaceholder: index => `(열 ${index})`,
  summary: ({ rows, columns }) => `${rows}행 · ${columns}열`,
  emptyTitle: "빈 CSV 문서",
  emptyBody: "왼쪽에서 CSV 내용을 입력하거나 열면 여기에서 표로 편집할 수 있습니다.",
  noDataRows: "헤더 행만 있으며 데이터 행이 없습니다.",
  formatIssueTitle: "CSV 형식 문제",
  formatIssueEditableHint: "왼쪽 원본 텍스트는 그대로 읽고 편집할 수 있습니다.",
  locateIssue: "문제 위치 찾기",
  moreIssues: count => `외 ${count}건`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `${issue.line}행 ${issue.column}열에서 시작된 큰따옴표가 닫히지 않았습니다.`;
      case "unexpected_char_after_quote":
        return `${issue.line}행 ${issue.column}열의 닫는 따옴표 뒤에 예상치 못한 문자가 있습니다.`;
      case "unescaped_quote":
        return `${issue.line}행 ${issue.column}열의 따옴표 없는 필드에 이스케이프되지 않은 큰따옴표가 있습니다.`;
      default:
        return `${issue?.line || 1}행 ${issue?.column || 1}열 근처에 CSV 형식 문제가 있습니다.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`대용량 미리보기 제한: 처음 ${shownRows}행 표시 (전체 ${totalSourceLines}줄 중 처음 ${maxKilobytes} KB)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`대용량 미리보기 제한: 전체 ${totalRows}행 중 처음 ${shownRows}행 표시`);
    } else {
      parts.push(`미리보기 범위 제한: ${shownRows}행 표시`);
    }
    if (truncatedByColumns) {
      parts.push(`전체 ${totalColumns}열 중 처음 ${shownColumns}열`);
    }
    return parts.join(" · ");
  },
});
const BRAZILIAN_PORTUGUESE = Object.freeze({
  ...ENGLISH,
  title: "Tabela CSV",
  delimiterLabel: "Delimitador",
  delimiterAuto: name => `Automático (${name})`,
  delimiterNames: Object.freeze({
    ",": "Vírgula (,)",
    ";": "Ponto e vírgula (;)",
    "\t": "Tabulação (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Vírgula",
    ";": "Ponto e vírgula",
    "\t": "Tabulação",
  }),
  headerRowLabel: "Primeira linha como cabeçalho",
  columnHeader: index => `Col. ${index}`,
  emptyHeaderPlaceholder: index => `(Col. ${index})`,
  summary: ({ rows, columns }) => `${rows} linhas · ${columns} colunas`,
  emptyTitle: "Documento CSV vazio",
  emptyBody: "Digite ou abra dados CSV à esquerda para visualizar como tabela.",
  noDataRows: "Apenas linha de cabeçalho — nenhuma linha de dados.",
  formatIssueTitle: "Problema de formato CSV",
  formatIssueEditableHint: "O texto original à esquerda continua legível e editável.",
  locateIssue: "Localizar problema",
  moreIssues: count => `+${count} mais`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Aspas duplas não fechadas a partir da linha ${issue.line}, coluna ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Caracteres inesperados após aspas de fechamento na linha ${issue.line}, coluna ${issue.column}.`;
      case "unescaped_quote":
        return `Aspas duplas sem escape na linha ${issue.line}, coluna ${issue.column}.`;
      default:
        return `Sintaxe CSV inválida perto da linha ${issue?.line || 1}, coluna ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Visualização limitada: primeiras ${shownRows} linhas (primeiros ${maxKilobytes} KB de ${totalSourceLines} linhas)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Visualização limitada: primeiras ${shownRows} de ${totalRows} linhas`);
    } else {
      parts.push(`Visualização limitada: exibindo ${shownRows} linhas`);
    }
    if (truncatedByColumns) {
      parts.push(`primeiras ${shownColumns} de ${totalColumns} colunas`);
    }
    return parts.join(" · ");
  },
});
const RUSSIAN = Object.freeze({
  ...ENGLISH,
  title: "Таблица CSV",
  delimiterLabel: "Разделитель",
  delimiterAuto: name => `Авто (${name})`,
  delimiterNames: Object.freeze({
    ",": "Запятая (,)",
    ";": "Точка с запятой (;)",
    "\t": "Табуляция (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Запятая",
    ";": "Точка с запятой",
    "\t": "Табуляция",
  }),
  headerRowLabel: "Первая строка как заголовок",
  columnHeader: index => `Столбец ${index}`,
  emptyHeaderPlaceholder: index => `(Столбец ${index})`,
  summary: ({ rows, columns }) => `${rows} строк · ${columns} столбцов`,
  emptyTitle: "Пустой документ CSV",
  emptyBody: "Введите или откройте данные CSV слева для просмотра в виде таблицы.",
  noDataRows: "Только строка заголовка — строк данных пока нет.",
  formatIssueTitle: "Проблема формата CSV",
  formatIssueEditableHint: "Исходный текст слева остаётся читаемым и доступным для редактирования.",
  locateIssue: "Показать в тексте",
  moreIssues: count => `ещё ${count}`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Незакрытая двойная кавычка со строки ${issue.line}, столбца ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Неожиданные символы после закрывающей кавычки в строке ${issue.line}, столбце ${issue.column}.`;
      case "unescaped_quote":
        return `Неэкранированная двойная кавычка в строке ${issue.line}, столбце ${issue.column}.`;
      default:
        return `Ошибка синтаксиса CSV около строки ${issue?.line || 1}, столбца ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Предпросмотр ограничен: показаны первые ${shownRows} строк (первые ${maxKilobytes} КБ из ${totalSourceLines} строк)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Предпросмотр ограничен: показаны первые ${shownRows} из ${totalRows} строк`);
    } else {
      parts.push(`Предпросмотр ограничен: показано ${shownRows} строк`);
    }
    if (truncatedByColumns) {
      parts.push(`первые ${shownColumns} из ${totalColumns} столбцов`);
    }
    return parts.join(" · ");
  },
});
const SWEDISH = Object.freeze({
  ...ENGLISH,
  title: "CSV-tabell",
  delimiterLabel: "Avgränsare",
  delimiterAuto: name => `Auto (${name})`,
  delimiterNames: Object.freeze({
    ",": "Komma (,)",
    ";": "Semikolon (;)",
    "\t": "Tabb (⇥)",
  }),
  delimiterShortNames: Object.freeze({
    ",": "Komma",
    ";": "Semikolon",
    "\t": "Tabb",
  }),
  headerRowLabel: "Första raden som rubrik",
  columnHeader: index => `Kol ${index}`,
  emptyHeaderPlaceholder: index => `(Kol ${index})`,
  summary: ({ rows, columns }) => `${rows} rader · ${columns} kolumner`,
  emptyTitle: "Tomt CSV-dokument",
  emptyBody: "Skriv eller öppna CSV-innehåll till vänster för att visa tabellen.",
  noDataRows: "Endast rubrikrad — inga datarader ännu.",
  formatIssueTitle: "CSV-formatproblem",
  formatIssueEditableHint: "Källtexten till vänster förblir läsbar och redigerbar.",
  locateIssue: "Visa plats",
  moreIssues: count => `+${count} till`,
  issueMessage: issue => {
    switch (issue?.code) {
      case "unclosed_quote":
        return `Oavslutat citattecken från rad ${issue.line}, kolumn ${issue.column}.`;
      case "unexpected_char_after_quote":
        return `Oväntade tecken efter avslutande citattecken på rad ${issue.line}, kolumn ${issue.column}.`;
      case "unescaped_quote":
        return `Oescapeat citattecken på rad ${issue.line}, kolumn ${issue.column}.`;
      default:
        return `Ogiltig CSV-syntax nära rad ${issue?.line || 1}, kolumn ${issue?.column || 1}.`;
    }
  },
  truncationNotice: ({
    shownRows,
    totalRows,
    shownColumns,
    totalColumns,
    truncatedByChars,
    truncatedByColumns,
    maxKilobytes,
    totalSourceLines,
  }) => {
    const parts = [];
    if (truncatedByChars) {
      parts.push(`Förhandsgranskning begränsad: visar första ${shownRows} rader (första ${maxKilobytes} KB av ${totalSourceLines} rader)`);
    } else if (typeof totalRows === "number" && totalRows > shownRows) {
      parts.push(`Förhandsgranskning begränsad: visar första ${shownRows} av ${totalRows} rader`);
    } else {
      parts.push(`Förhandsgranskning begränsad: visar ${shownRows} rader`);
    }
    if (truncatedByColumns) {
      parts.push(`första ${shownColumns} av ${totalColumns} kolumner`);
    }
    return parts.join(" · ");
  },
});
export const CSV_PREVIEW_LOCALIZATIONS = Object.freeze({
  de: GERMAN,
  en: ENGLISH,
  es: SPANISH,
  fr: FRENCH,
  it: ITALIAN,
  ja: JAPANESE,
  ko: KOREAN,
  "pt-br": BRAZILIAN_PORTUGUESE,
  ru: RUSSIAN,
  sv: SWEDISH,
  "zh-hans": SIMPLIFIED_CHINESE,
  "zh-hant": TRADITIONAL_CHINESE,
});
export const CSV_PREVIEW_LANGUAGE_KEYS = Object.freeze(
  Object.keys(CSV_PREVIEW_LOCALIZATIONS)
);
export function resolveCSVPreviewLocalization(languages = browserLanguages()) {
  const values = Array.isArray(languages) ? languages : [languages];
  for (const value of values) {
    const language = String(value || "").toLowerCase().replace(/_/gu, "-");
    if (
      language.startsWith("zh-tw")
      || language.startsWith("zh-hk")
      || language.startsWith("zh-mo")
      || language.startsWith("zh-hant")
    ) {
      return TRADITIONAL_CHINESE;
    }
    if (language.startsWith("zh")) {
      return SIMPLIFIED_CHINESE;
    }
    if (language.startsWith("pt")) {
      return BRAZILIAN_PORTUGUESE;
    }
    const localization = CSV_PREVIEW_LOCALIZATIONS[language]
      || CSV_PREVIEW_LOCALIZATIONS[language.split("-")[0]];
    if (localization) {
      return localization;
    }
  }
  return ENGLISH;
}
function browserLanguages() {
  const documentLanguage = globalThis.document?.documentElement?.lang;
  if (documentLanguage) {
    return [documentLanguage];
  }
  const navigatorLanguages = globalThis.navigator?.languages;
  return Array.isArray(navigatorLanguages) && navigatorLanguages.length > 0
    ? navigatorLanguages
    : [globalThis.navigator?.language || "en"];
}
