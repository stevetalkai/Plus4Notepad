import { t } from '../../../i18n/zh-Hans.js';

const keys = [
  "open",
  "bar",
  "line",
  "pie",
  "group",
  "value",
  "count",
  "sum",
  "average",
  "table",
  "used",
  "skipped",
  "loading",
  "empty",
  "positive",
  "too_many",
  "too_long",
  "overflow",
  "invalid",
  "failed",
  "pie_average",
  "others",
  "limited",
  "sort",
  "auto",
  "asc",
  "desc",
  "labels",
  "expand",
  "restore"
];

export function chartLabels() {
  return Object.fromEntries(keys.map(key => [key, t(`app.csv_chart.${key}`)]));
}
