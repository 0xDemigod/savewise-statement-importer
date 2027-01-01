import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { auditRunningBalances, importCsv, parseCsv, parseStatementDate } from "../dist/index.js";

const dates = ["0100-01-01", "0400-02-29", "0999-01-01", "0999-12-31", "1000-01-01", "2024-02-29", "9999-12-31"];
const csv = ["Date,Description,Amount", ...dates.map(date => date + ",Demo,30")].join("\n");

test("date parsing pads accepted early years in every format", () => {
  const cases = [
    ["0100-01-01", "YYYY-MM-DD", "0100-01-01"],
    ["0999-01-01", "YYYY-MM-DD", "0999-01-01"],
    ["1000-01-01", "YYYY-MM-DD", "1000-01-01"],
    ["29/02/0400", "DD/MM/YYYY", "0400-02-29"],
    ["02/29/0400", "MM/DD/YYYY", "0400-02-29"],
    ["31-Dec-0999", "DD-MMM-YYYY", "0999-12-31"],
    ["29-Feb-24", "DD-MMM-YYYY", "2024-02-29"],
    ["9999-12-31", "YYYY-MM-DD", "9999-12-31"],
  ];
  for (const [value, format, expected] of cases) {
    const result = parseStatementDate(value, format);
    assert.equal(result?.localDate, expected, value);
    assert.equal(result?.at.toISOString(), expected + "T12:00:00.000Z", value);
  }
  for (const invalid of ["0000-01-01", "0099-01-01", "0100-02-29", "1000-02-29", "2023-02-29"]) {
    assert.equal(parseStatementDate(invalid, "YYYY-MM-DD"), null, invalid);
  }
});

test("CSV import preserves four-digit years and orders them chronologically", () => {
  const result = importCsv(csv + "\n1000-02-29,Invalid,30");
  assert.deepEqual(result.errors.map(row => row.rowNumber), [dates.length + 1]);
  assert.deepEqual(result.parsed.map(row => [row.localDate, row.signedAmountMinor]),
    dates.map(date => [date, 3000n]));

  const ordered = importCsv("Date,Description,Amount,Balance\n0999-12-31,Demo,10,110\n1000-01-01,Demo,10,120");
  assert.equal(auditRunningBalances(ordered.parsed).order, "oldest-first");
  assert.equal(auditRunningBalances(ordered.parsed).status, "balanced");
});

test("CLI exports four-digit years in JSON and both CSV formats", t => {
  const directory = mkdtempSync(join(tmpdir(), "savewise-date-years-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const statement = join(directory, "statement.csv");
  const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
  const run = format => spawnSync(process.execPath, [cli, statement, "--format", format], { encoding: "utf8" });
  writeFileSync(statement, csv);

  for (const format of ["json", "csv", "actual-csv"]) {
    const result = run(format);
    assert.equal(result.status, 0, result.stderr);
    const exported = format === "json"
      ? JSON.parse(result.stdout).transactions.map(row => row.localDate)
      : parseCsv(result.stdout).slice(1).map(row => row[format === "csv" ? 1 : 0]);
    assert.deepEqual(exported, dates, format);
  }

  writeFileSync(statement, csv + "\n1000-02-29,Invalid,30");
  const invalid = run("json");
  assert.equal(invalid.status, 2);
  assert.deepEqual(JSON.parse(invalid.stdout).errors.map(row => row.rowNumber), [dates.length + 1]);
  const strict = run("actual-csv");
  assert.equal(strict.status, 2);
  assert.equal(strict.stdout, "");
});
