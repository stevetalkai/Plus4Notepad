import test from "node:test";
import assert from "node:assert/strict";
import { createChartBuilder, chartSeries } from "./aggregate.js";

function build(text, value = -1, group = 0, header = true, delimiter = ",") {
  const append = createChartBuilder(delimiter, { group, value, header });
  for (let i = 0; i < text.length - 1; i++) {
    const result = append(text[i], false);
    if (result) return result;
  }
  return append(text.slice(-1), true);
}

test("all chunk boundaries, BOM, CRLF, quoted separators, escapes and embedded lines", () => {
  assert.deepEqual(build('\uFEFFname;value\r\n"a;""b";2\r\n"多\r\n行";-1.5e2\r\n"a;""b";.5', 1, 0, true, ";"), {
    groups: [{ label: 'a;"b', sum: 2.5, count: 2 }, { label: "多\n行", sum: -150, count: 1 }],
    used: 3, skipped: 0,
  });
});

test("numeric totals skip missing, blank, hex and nonnumeric cells while counts include them", () => {
  const text = "k,v\n001,0\n001,4\n001,\n001,0x10\n1,NA\n,3\n1\n1, -1";
  const out = build(text, 1);
  assert.equal(out.used, 3);
  assert.equal(out.skipped, 5);
  assert.deepEqual(chartSeries(out.groups,"bar",true).items.map(i => i.value), [2, -1]);
  assert.equal(build(text).used, 7);
  assert.equal(chartSeries(out.groups, "pie").error, "positive");
  assert.equal(chartSeries(build("a,0",1,0,false).groups, "pie").error, "positive");
});

test("header off, empty fields, same column and numeric ordering", () => {
  const out = build("a\t10\nx\t2\nx\t2\n", 1, 1, false, "\t");
  assert.deepEqual(chartSeries(out.groups, "line").items, [{label: "2",value:4},{label:"10",value:10}]);
  assert.equal(build('a,b\n1,"x').error, "invalid");
  assert.equal(chartSeries(build("a,b\n").groups, "bar").error, "empty");
});

test("pie preserves all counts, never sums averages, bars report limits", () => {
  const data = Array.from({ length: 42 }, (_, i) => ({ label: String(i), count: 1, sum: 2 }));
  const slices = chartSeries(data, "pie", false);
  assert.equal(slices.items.length, 10);
  assert.equal(slices.items.at(-1).value, 66);
  assert.equal(slices.total, 84);
  assert.equal(chartSeries(data, "pie", true).error, "pie_average");
  assert.equal(chartSeries(data, "bar").limited, true);
  assert.equal(chartSeries(data, "line").items.length, 20);
});

test("bounded state rejects excessive groups, long fields and totals without truncating", () => {
  assert.equal(build("id\n" + "a".repeat(513)).error, "too_long");
  assert.equal(build("k,n\na,2" + " ".repeat(512) + "3", 1).error, "too_long");
  const scan = createChartBuilder(",", {group:0,value:-1,header:false});
  assert.equal(scan(Array.from({length:10001}, (_,i)=>String(i)).join("\n"), true).error, "too_many");
  assert.equal(build("k,n\na,1e308\na,1e308",1).error, "overflow");
});

test("sorting changes presentation without mutating totals or losing the pie remainder", () => {
  const groups = Array.from({length: 12}, (_, i) => ({label: String(i), sum: 12 - i, count: 1}));
  assert.equal(chartSeries(groups, "bar", false, "asc").items[0].value, 1);
  assert.equal(chartSeries(groups, "line", false, "desc").items[0].value, 12);
  const pie = chartSeries(groups, "pie", false, "asc");
  assert.equal(pie.items.find(item => item.label === null).value, 6);
  assert.equal(pie.total, 78);
  assert.equal(groups[0].sum, 12);
});
