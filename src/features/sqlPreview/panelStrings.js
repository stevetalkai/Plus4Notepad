import { sqlPreviewStrings } from "./localization.js";

const labels = {
  editScope: ["Format selection or entire file", "排版选区，未选中时处理全文"],
  checkNote: [
    "Basic checks for quotes, parentheses, VALUES and common risks. Not a database syntax check.",
    "检查引号、括号、VALUES 和常见风险。具体语法请以所用数据库为准。",
  ],
  limit: ["Showing the first 200 issues.", "仅展示前 200 项。"],
  quote: ["Unclosed quote or comment", "引号或注释未闭合"],
  paren: ["Unmatched parenthesis", "括号不匹配"],
  always: ["Condition matches all rows", "条件恒为真，可能影响全部数据"],
  drop: ["Drops a table", "删除表结构和数据"],
  truncate: ["Clears a table", "清空表数据"],
  noRefs: ["No explicit REFERENCES clauses found.", "没有找到明确的 REFERENCES 外键声明。"],
  other: ["Load another open SQL tab", "从另一个 SQL 标签载入"],
  paste: [
    "Provide CREATE TABLE in both documents. Paste the second definition here.",
    "两份脚本都需要建表语句。可在这里粘贴第二份定义。",
  ],
  changes: ["Changes from this file to the second script", "从当前文件到第二份脚本的变化"],
  restart: ["Restart scan", "重新扫描"],
  truncated: [
    "Long statement · showing up to 100 complete rows from the first 128K text units. No export.",
    "超长语句仅显示开头约 13 万个字符中最多 100 条完整记录，不提供导出。",
  ],
  tables: ["Tables", "数据表"],
  search: ["Find in rows", "搜索行内容"],
  copy: ["Copy table", "复制表格"],
  copied: ["Copied", "已复制"],
  copyFailed: ["Copy failed", "复制失败"],
  close: ["Close", "关闭"],
  empty: ["Move to a CREATE TABLE, INSERT, UPDATE or DELETE statement.", "请移到建表、插入、更新或删除语句。"],
  unsupported: [
    "Only complete INSERT … VALUES rows with literal values can be exported.",
    "仅能导出直接写明各字段值的完整 INSERT … VALUES 语句。",
  ],
  export: ["Export", "导出"],
  save: ["Save file", "保存文件"],
  cancel: ["Cancel", "取消"],
  one: ["This INSERT", "当前插入语句"],
  all: ["All inserts for this table", "同表的所有插入语句"],
  rows: ["rows", "行"],
  nulls: ["NULL becomes \\N. Empty strings stay empty.", "NULL 写为 \\N，空字符串保留为空。"],
  invalid: ["Check the source before exporting", "请先检查以下语句再导出"],
  shape: ["Check column names, counts or table changes", "请检查字段名、数量或表结构变化"],
  literal: ["Expression or ambiguous escape", "含表达式或无法确定的转义字符"],
  jsonNote: [
    "Long IDs and decimal values stay as strings to preserve precision.",
    "长编号和小数按字符串保留，避免精度损失。",
  ],
  ignoreFilter: [
    "Includes all rows in scope, even when filtered.",
    "导出所选范围的全部记录，包含筛选隐藏的行。",
  ],
  inspect: ["Data", "数据"],
  tools: ["Tools", "工具"],
  check: ["Checks", "检查"],
  busy: ["Reading SQL…", "正在读取 SQL…"],
  large: ["Large file · selected statement only", "大文件 · 仅查看选中语句"],
  format: ["Format", "格式化"],
  compact: ["Compact", "压缩"],
  upper: ["UPPERCASE", "关键字大写"],
  lower: ["lowercase", "关键字小写"],
  compare: ["Compare schemas", "对比表结构"],
  diagram: ["Relationships", "表关系"],
  more: ["More", "更多"],
  line: ["Line", "行"],
  none: ["No matching statements", "没有匹配的语句"],
};
export function panelStrings(languages) {
  const zh = [].concat(languages || []).some((s) => /^zh/i.test(s));
  return {
    ...sqlPreviewStrings(languages),
    ...Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, v[zh ? 1 : 0]])),
  };
}
