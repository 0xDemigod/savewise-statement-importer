import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importCsv } from "@ericjunior1/statement-importer/csv";

const example = name => readFileSync(new URL("../examples/" + name, import.meta.url), "utf8");

test("headerless quickstart keeps the first row and interprets day before month", () => {
  const result = importCsv(example("headerless.csv"), {
    mapping: JSON.parse(example("mapping.json")),
    hasHeader: false,
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.parsed.map(row => [
    row.localDate, row.description, row.signedAmountMinor, row.reference,
  ]), [
    ["2026-04-03", "Market, produce", -1250n, "DEMO-001"],
    ["2026-04-04", "Refund", 200n, "DEMO-002"],
  ]);
});
