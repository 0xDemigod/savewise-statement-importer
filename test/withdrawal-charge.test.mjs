import assert from "node:assert/strict";
import { test } from "node:test";
import { importCsv, toActualCsv } from "../dist/index.js";

test("withdrawal charges do not replace a signed payment", () => {
  for (const label of ["Withdrawal Charge", "Withdrawal Charges", "Withdrawal Charge Amount", "Withdrawal_Charge", "WithdrawalCharge", "Withdrawal Charge (GHS)"]) {
    for (const [columns, values] of [[label + ",Amount", "2,-100"], ["Amount," + label, "-100,2"]]) {
      const result = importCsv(`Date,Description,${columns}\n2027-01-01,Shop,${values}`);
      assert.deepEqual(result.errors, []);
      assert.equal(result.parsed[0].signedAmountMinor, -10000n);
      assert.equal(toActualCsv(result).split("\r\n")[1], "2027-01-01,Shop,-100.00,");
    }
  }
});

test("real withdrawals and explicit charge mappings remain available", () => {
  const csv = "Date,Description,Withdrawal Charge,Withdrawal\n2027-01-01,Shop,2,100";
  assert.equal(importCsv(csv).parsed[0].signedAmountMinor, -10000n);
  const mapping = { date: 0, description: 1, debit: 2, dateFormat: "YYYY-MM-DD" };
  assert.equal(importCsv(csv, { mapping }).parsed[0].signedAmountMinor, -200n);
  assert.throws(() => importCsv("Date,Description,Withdrawal Charge\n2027-01-01,Shop,2"), /Provide a mapping/);
});
