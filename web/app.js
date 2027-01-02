import {
  importCsv,
  normalize,
  parseCsv,
  readPdfStatement,
  guessMapping,
  auditRunningBalances,
  toActualCsv,
  toCsv,
} from "../src/index";
import { minorToDecimalString as decimal } from "../src/money";
import { zipSync, strToU8 } from "fflate";
import { excelText } from "./excel.js";
import mtn from "../examples/momo-lens/mtn-synthetic.csv";
import tel from "../examples/momo-lens/telecel-synthetic.csv";
const $ = (id) => document.getElementById(id);
const show = (id, value) => ($(id).hidden = !value);
const text = (id, value) => ($(id).textContent = value);
const el = (tag, str) =>
  Object.assign(document.createElement(tag), { textContent: str });
let source,
  table,
  parsed,
  page,
  version = 0;
function reset() {
  $("apply").onclick = $("auto").onclick = null;
  version++;
  source = table = parsed = null;
  for (const id of ["review", "unlock", "result", "mapper"]) show(id, false);
  for (const id of [
    "columns",
    "rows",
    "totals",
    "sample",
    "message",
    "filename",
    "audit",
    "count",
  ])
    text(id, "");
  $("pw").value = $("file").value = "";
  show("start", true);
}
$("reset").onclick = reset;
$("help").onclick = () => $("guide").showModal();
$("close").onclick = () => $("guide").close();
$("choose").onclick = () => $("file").click();
$("file").onchange = (e) => load(e.target.files[0]);
$("mtn").onclick = () => load(new File([mtn], "MTN · synthetic.csv"));
$("tel").onclick = () => load(new File([tel], "Telecel · synthetic.csv"));
for (const event of ["dragover", "dragleave", "drop"])
  document.addEventListener(event, (e) => {
    e.preventDefault();
    $("drop").classList.toggle("over", event === "dragover");
    if (event === "drop" && !$("start").hidden) load(e.dataTransfer.files[0]);
  });
$("unlock").onsubmit = (e) => {
  e.preventDefault();
  load(source, $("pw").value);
};
async function load(file, password) {
  if (!file) return;
  reset();
  const id = version;
  source = file;
  show("start", false);
  show("review", true);
  text("filename", file.name);
  text("message", "Reading on this device…");
  try {
    if (file.size > 20971520) throw Error("Choose a file up to 20 MB.");
    const pdf = /\.pdf$/i.test(file.name);
    if (!pdf && !/\.csv$/i.test(file.name))
      throw Error("Choose a CSV or text PDF.");
    const buf = new Uint8Array(await file.arrayBuffer());
    if (id !== version) return;
    const data = pdf
      ? await readPdfStatement(buf, password)
      : new TextDecoder("utf8", { fatal: true }).decode(buf);
    if (id !== version) return;
    table = pdf ? [data.header, ...data.rows] : parseCsv(data);
    if (table.length < 2)
      throw Error("Include a header and at least one transaction.");
    const start =
      table[0].length === 1 &&
      table[1].length > 1 &&
      /^(MTN MoMo Ghana|Telecel Cash)\b/i.test(table[0][0])
        ? 1
        : 0;
    const header = table[start];
    if (header.length > 150)
      throw Error("Choose a table with 150 columns or fewer.");
    const fields = [
      "date",
      "description",
      "amount",
      "debit",
      "credit",
      "balance",
      "reference",
      "dateFormat",
    ];
    const guessed = guessMapping(header, table.slice(start + 1, start + 25));
    text(
      "sample",
      "First data row · " + (table[start + 1] || []).join(" · ").slice(0, 400),
    );
    for (const k of fields) {
      const label = el(
        "label",
        k === "dateFormat" ? "Date format" : k[0].toUpperCase() + k.slice(1),
      );
      const s = el("select", "");
      s.id = "c" + k;
      if (k === "dateFormat")
        for (const f of [
          "DD/MM/YYYY",
          "MM/DD/YYYY",
          "YYYY-MM-DD",
          "DD-MMM-YYYY",
        ])
          s.add(new Option(f, f));
      else {
        s.add(new Option("Unused", ""));
        header.forEach((h, i) =>
          s.add(new Option(i + 1 + " · " + h.slice(0, 90), String(i))),
        );
      }
      if (guessed[k] != null) s.value = guessed[k];
      s.onchange = () => {
        show("result", false);
        parsed = null;
        text("message", "Apply your changes to update the preview.");
      };
      label.append(s);
      $("columns").append(label);
    }
    show("mapper", true);
    function run(manual) {
      parsed = null;
      show("result", false);
      text("message", "");
      try {
        const mapping = {};
        for (const k of fields) {
          const v = $("c" + k).value;
          if (v !== "") mapping[k] = k === "dateFormat" ? v : Number(v);
        }
        const r = manual
          ? normalize(table.slice(start), { mapping })
          : pdf
            ? normalize(table, {})
            : importCsv(data);
        if (r.errors.length)
          throw Error(
            r.errors.length +
              " rejected row(s). " +
              r.errors
                .slice(0, 4)
                .map(
                  (e) => "Row " + e.rowNumber + " · " + e.message.slice(0, 130),
                )
                .join(" / ") +
              ". Check mapping or fix the source before exporting.",
          );
        if (!r.parsed.length) throw Error("No transactions found.");
        const audit = auditRunningBalances(r.parsed);
        $("audit").className = audit.status === "balanced" ? "" : "warn";
        text(
          "audit",
          (manual
            ? "Manual mapping · "
            : r.derivedAmounts
              ? "Amounts from balance changes · "
              : "Automatic mapping · ") +
            (audit.status === "balanced"
              ? audit.checkedTransitions +
                " consecutive balances match. Check the opening amount."
              : audit.status === "mismatch"
                ? "Balance mismatch at row " +
                  audit.mismatches[0].rowNumber +
                  ". Resolve it before exporting."
                : "Balances unverified. Review every amount and date before exporting."),
        );
        $("download").disabled = audit.status === "mismatch";
        const incoming = r.parsed.reduce(
          (v, x) => v + (x.signedAmountMinor > 0n ? x.signedAmountMinor : 0n),
          0n,
        );
        const net = r.parsed.reduce((v, x) => v + x.signedAmountMinor, 0n);
        text("totals", "");
        for (const [label, val] of [
          ["Transactions", r.parsed.length],
          ["Money in", decimal(incoming)],
          ["Money out", decimal(incoming - net)],
          ["Net change", decimal(net)],
        ]) {
          const d = el("div", label);
          d.append(el("b", val));
          $("totals").append(d);
        }
        parsed = r;
        page = 0;
        render();
        show("result", true);
        $("mapper").open = false;
      } catch (e) {
        $("mapper").open = true;
        text("message", e.message);
      }
    }
    const defaults = [...$("columns").querySelectorAll("select")].map(
      (s) => s.value,
    );
    $("auto").onclick = () => {
      fields.forEach((k, i) => ($("c" + k).value = defaults[i]));
      run(false);
    };
    $("apply").onclick = () => run(true);
    run(false);
  } catch (e) {
    if (id !== version) return;
    show("unlock", /password/.test(e.message));
    text("message", e.message);
  }
}
const values = (r) => [
  r.localDate,
  r.description,
  r.reference ?? "",
  decimal(r.signedAmountMinor),
  r.balanceMinor == null ? "" : decimal(r.balanceMinor),
];
function render() {
  const a = parsed.parsed;
  text("rows", "");
  for (const r of a.slice(page * 25, page * 25 + 25)) {
    const tr = el("tr", "");
    values(r).forEach((v) => tr.append(el("td", v)));
    $("rows").append(tr);
  }
  text("count", page + 1 + " / " + Math.ceil(a.length / 25));
  $("prev").disabled = !page;
  $("next").disabled = (page + 1) * 25 >= a.length;
}
$("prev").onclick = () => {
  page--;
  render();
};
$("next").onclick = () => {
  page++;
  render();
};
function workbook(rows) {
  const ns = "http://schemas.openxmlformats.org/",
    rel = ns + "officeDocument/2006/relationships",
    main = ns + "spreadsheetml/2006/main";
  const link = (type, target) =>
    strToU8(
      '<Relationships xmlns="' +
        ns +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        rel +
        "/" +
        type +
        '" Target="' +
        target +
        '"/></Relationships>',
    );
  const data = rows
    .map(
      (row, i) =>
        "<row>" +
        row
          .map((v, j) =>
            i && j > 2 && v !== ""
              ? "<c><v>" + v + "</v></c>"
              : '<c t="inlineStr"><is><t xml:space="preserve">' +
                excelText(v, i + 1, rows[0][j]) +
                "</t></is></c>",
          )
          .join("") +
        "</row>",
    )
    .join("");
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="' +
        ns +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": link("officeDocument", "xl/workbook.xml"),
    "xl/_rels/workbook.xml.rels": link("worksheet", "worksheets/sheet1.xml"),
    "xl/workbook.xml": strToU8(
      '<workbook xmlns="' +
        main +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      '<worksheet xmlns="' +
        main +
        '"><cols><col min="1" max="5" width="24" customWidth="1"/></cols><sheetData>' +
        data +
        "</sheetData></worksheet>",
    ),
  });
}
$("download").onclick = () => {
  if (!parsed || $("download").disabled) return;
  const format = $("format").value,
    headers = ["Date", "Description", "Reference", "Amount", "Balance"],
    data = parsed.parsed.map(values);
  const amount = (number) => (number ? { number } : "");
  let content;
  text("message", "");
  if (format === "xlsx") {
    try {
      content = workbook([headers, ...data]);
    } catch (e) {
      text("message", e.message);
      return;
    }
  } else if (format === "json")
    content = JSON.stringify(
      data.map((row) => Object.fromEntries(headers.map((k, i) => [k, row[i]]))),
      null,
      2,
    );
  else if (format === "actual") content = toActualCsv(parsed);
  else if (format === "firefly")
    content = toCsv([
      ["Date", "Description", "Amount", "External ID"],
      ...data.map(([d, t, r, a]) => [d, t, amount(a), r]),
    ]);
  else
    content = toCsv([
      headers,
      ...data.map(([d, t, r, a, b]) => [d, t, r, amount(a), amount(b)]),
    ]);
  const url = URL.createObjectURL(new Blob([content]));
  const a = el("a", "");
  a.href = url;
  a.download =
    "savewise-" +
    format +
    "." +
    (["json", "xlsx"].includes(format) ? format : "csv");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
