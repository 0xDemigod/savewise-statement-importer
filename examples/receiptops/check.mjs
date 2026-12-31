import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { candidates, sample } from "./preview.mjs";

const fixture = readFileSync(new URL("../momo-lens/mtn-synthetic.csv", import.meta.url), "utf8");
assert.throws(() => candidates("telecel", fixture), /corresponding/);
assert.throws(() => candidates("mtn", fixture.replace("SYN-MTN-002", "SYN-MTN-001")), /duplicate/);
assert.throws(() => candidates("mtn", fixture.replace("2747.00", "2747.01")), /balances/);
const drafts = [...sample("mtn"), ...sample("telecel")];
assert.equal(drafts.length, 7);
assert.equal(drafts[0].amountPesewas, 320000);
console.table(drafts);

// Optional integration check against a trusted local ReceiptOps checkout.
if (process.argv[2]) {
  const core = await import(pathToFileURL(resolve(process.argv[2], "js/core.js")));
  for (const draft of drafts) assert.deepEqual(core.validatePaymentDraft(draft), {});
  const payments = drafts.map((d,i) => ({...d, id: String(i), receiptId: null, reconciled: false}));
  for (const [month, count] of [["2026-07", 2], ["2026-08", 1], ["2026-09", 4]]) {
    const rows = core.reconciliationRows({payments, receipts: []}, month);
    assert.equal(rows.length, count);
    assert.ok(rows.every(r => r.flag === "unmatched" && !r.payment.reconciled));
  }
  console.log("All seven drafts validated and stayed unmatched.");
}
