import assert from "node:assert/strict";
import { test } from "node:test";
import { importCsv, parseCsv, toActualCsv } from "../dist/index.js";

test("an invisible-only reference is missing, while a formatted one stays as written", () => {
  const raw = "Date,Description,Amount,Reference\n2026-01-01,Demo,10,\u200B\n2026-01-02,Demo,10, INV 2026-001 \n2026-01-03,Demo,10,\uFEFF\u200B\n";
  const result = importCsv(raw);
  assert.deepEqual(result.parsed.map(row => row.reference), [null, "INV 2026-001", null]);
  assert.deepEqual(result.parsed.map(row => row.raw[3]), ["\u200B", " INV 2026-001 ", "\uFEFF\u200B"]);
  assert.equal(result.parsed[0].raw.join(","), raw.split("\n")[1]);
});

test("soft-hyphen-only references are missing without changing raw cells", () => {
  for (const reference of ["\u00ad", "\u00ad\u00ad", " \u00ad\t\u00ad ", "\u00ad\u200b\u200c\u200d\u2060\ufeff\0"]) {
    for (const field of [reference, `"${reference}"`]) {
      const result = importCsv(`Date,Description,Amount,Reference\n2027-01-01,Tea,10,${field}`);
      assert.deepEqual(result.errors, []);
      assert.deepEqual(result.parsed.map(row => [row.localDate, row.signedAmountMinor, row.reference, row.raw]), [
        ["2027-01-01", 1000n, null, ["2027-01-01", "Tea", "10", reference]],
      ]);
    }
  }
});

test("missing soft-hyphen references export as blank while visible references remain exact", () => {
  const references = [" \u00ad\r\n\u00ad ", "AC\u00adME", "\u00ad\u2060", "👩\u200d🔬\u00ad01"];
  const amounts = ["12.34", "-5.67", "20.00", "-10.00"];
  const expected = [null, references[1], null, references[3]];
  const result = importCsv(["Date,Description,Amount,Reference", ...references.map(
    (reference, index) => `2027-01-0${index + 1},Tea,${amounts[index]},"${reference}"`,
  )].join("\r\n"));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.parsed.map(row => row.reference), expected);
  assert.deepEqual(result.parsed.map(row => row.raw[3]), references);
  assert.deepEqual(result.parsed.map(row => row.signedAmountMinor), [1234n, -567n, 2000n, -1000n]);
  assert.deepEqual(parseCsv(toActualCsv(result)).slice(1), references.map((_, index) => [
    `2027-01-0${index + 1}`, "Tea", amounts[index], expected[index] ?? "",
  ]));
});

test("visible references retain internal soft hyphens and existing whitespace handling", () => {
  for (const reference of ["AC\u00adME", "క్\u200dష\u00ad01", "Café\u00ad\u2060Note"]) {
    const raw = ` ${reference} `;
    const result = importCsv(`Date,Description,Amount,Reference\n2027-01-01,Tea,10,"${raw}"`);
    assert.deepEqual(result.errors, []);
    assert.equal(result.parsed[0].reference, reference);
    assert.equal(result.parsed[0].raw[3], raw);
    assert.equal(parseCsv(toActualCsv(result))[1][3], reference);
  }
  const result = importCsv('Date,Description,Amount,Reference\n2027-01-01,Tea,10,"AC\0ME\u00ad"');
  assert.deepEqual(result.errors, []);
  assert.equal(result.parsed[0].reference, "AC\0ME\u00ad");
  assert.throws(() => toActualCsv(result), /Actual CSV cannot contain NUL. Check Reference in data row 1/);
});
