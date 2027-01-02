import assert from "node:assert/strict";
import { test } from "node:test";
import { importCsv } from "../dist/index.js";

test("an invisible-only reference is missing, while a formatted one stays as written", () => {
  const raw = "Date,Description,Amount,Reference\n2026-01-01,Demo,10,\u200B\n2026-01-02,Demo,10, INV 2026-001 \n2026-01-03,Demo,10,\uFEFF\u200B\n";
  const result = importCsv(raw);
  assert.deepEqual(result.parsed.map(row => row.reference), [null, "INV 2026-001", null]);
  assert.deepEqual(result.parsed.map(row => row.raw[3]), ["\u200B", " INV 2026-001 ", "\uFEFF\u200B"]);
  assert.equal(result.parsed[0].raw.join(","), raw.split("\n")[1]);
});
