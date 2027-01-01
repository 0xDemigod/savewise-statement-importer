import test from "node:test";
import assert from "node:assert/strict";
import { importCsv, auditRunningBalances, toActualCsv } from "@ericjunior1/statement-importer/csv";

// Expected cents are calculated independently of the importer. Fictional data only.
const bank = "Date,Description,Debit,Credit,Balance,Reference";
const rows = [
  "2027-01-01,Opening payment,,100.01,100.01,A",
  "2027-01-02,Fare,0.02,,99.99,B",
  "2027-01-03,Refund,,0.01,100.00,C",
];
const statement = data => importCsv([bank, ...data].join("\n"));

test("a one-cent discrepancy fails reconciliation in either statement order", () => {
  for (const reverse of [false, true]) {
    const arrange = values => reverse ? [...values].reverse() : values;
    const clean = statement(arrange(rows));
    assert.deepEqual(clean.errors, []);
    assert.deepEqual(clean.parsed.map(r => r.signedAmountMinor), arrange([10001n, -2n, 1n]));
    const report = auditRunningBalances(clean.parsed);
    assert.equal(report.status, "balanced");
    assert.equal(report.checkedTransitions, 2);
    assert.equal(report.order, reverse ? "newest-first" : "oldest-first");
    const changed = statement(arrange(rows.map(r => r.replace("100.00,C", "100.01,C"))));
    const bad = auditRunningBalances(changed.parsed);
    assert.equal(bad.status, "mismatch");
    assert.equal(bad.mismatches.length, 1);
    assert.equal(bad.mismatches[0].expectedBalanceMinor, 10000n);
    assert.equal(bad.mismatches[0].actualBalanceMinor, 10001n);
  }
});

test("a rejected middle row blocks Actual export and cannot certify a balance", () => {
  const result = statement([rows[0], rows[1].replace("0.02,,", "0.02,0.01,"), rows[2]]);
  assert.deepEqual(result.errors.map(r => r.rowNumber), [2]);
  assert.equal(auditRunningBalances(result.parsed).status, "inconclusive");
  assert.throws(() => toActualCsv(result), /every source row/);
});

test("MTN fees and tax are deducted once from both directions through Actual export", () => {
  const result = importCsv([
    "Date & Time,Payment Type,To/From,Account Name,Amount,Fees,Tax,Balance,Transaction ID,Reference",
    "01/01/2027,Transfer,Demo,Deposit,100,0.20,0.05,99.75,M1,Demo",
    "02/01/2027,Transfer,Demo,Shop,-10,0.30,0.02,89.43,M2,Demo",
  ].join("\n"));
  assert.deepEqual(result.errors, []);
  assert.equal(auditRunningBalances(result.parsed).status, "balanced");
  assert.equal(toActualCsv(result), [
    "Date,Description,Amount,Reference",
    "2027-01-01,Deposit,99.75,M1",
    "2027-01-02,Shop,-10.32,M2",
    "",
  ].join("\r\n"));
});

test("Telecel negative withdrawals stay negative and incomplete transfers block export", () => {
  const input = [
    "Receipt NO,Completion time,Initiation Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Opposite Party",
    "T1,2027-01-01,,Demo,Completed,50,0,50,A",
    "T2,2027-01-02,,Shop,Completed,0,-12.34,37.66,B",
  ].join("\n");
  const result = importCsv(input);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.parsed.map(r => r.signedAmountMinor), [5000n, -1234n]);
  assert.equal(auditRunningBalances(result.parsed).status, "balanced");
  const pending = importCsv(input.replace("Shop,Completed", "Shop,Pending"));
  assert.equal(pending.errors.length, 1);
  assert.throws(() => toActualCsv(pending), /every source row/);
});
