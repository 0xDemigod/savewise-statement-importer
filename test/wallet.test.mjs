import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importCsv, auditRunningBalances, toActualCsv, parseCsv } from "@ericjunior1/statement-importer/csv";
const fixture = name => readFileSync(new URL("../examples/momo-lens/" + name + "-synthetic.csv", import.meta.url), "utf8");
const mtn = fixture("mtn"), tel = fixture("telecel");
for (const [text, count, net] of [[mtn,24,526625n],[tel,8,80850n]]) {
  test("reconciles all " + count + " synthetic transfers with or without title", () => {
    for (const input of [text, text.slice(text.indexOf("\n") + 1)]) {
      const r = importCsv(input);
      assert.deepEqual(r.errors, []);
      assert.equal(r.parsed.length, count);
      assert.equal(r.parsed.reduce((sum,row) => sum + row.signedAmountMinor,0n),net);
      assert.equal(auditRunningBalances(r.parsed).status,"balanced");
      assert.equal(toActualCsv(r).trim().split("\n").length, count + 1);
    }
  });
}
test("preserves raw withdrawals, scale and reference while deducting separate charges once", () => {
  const row = importCsv(tel).parsed[1];
  assert.equal(row.signedAmountMinor,-20000n);
  assert.equal(row.raw[6],"-200");
  assert.equal(row.reference,"SYN-TEL-002");
  assert.equal(importCsv(tel.replace(",-200,",",200,")).parsed[1].signedAmountMinor,-20000n);
  assert.equal(importCsv(mtn).parsed[1].signedAmountMinor,-45300n);
  assert.equal(importCsv(mtn.replace("3.00,0.00,2747","3.00,0.20,2747")).parsed[1].signedAmountMinor,-45320n);
});
test("checks the MTN withdrawal limit after deducting fees and tax", () => {
  const result = importCsv([
    "Date & Time,Payment Type,To/From,Account Name,Amount,Fees,Tax,Balance,Transaction ID,Reference",
    "01/04/2026,Demo,Test,A,-9999999999999.99,0.01,0,90,SYN-1,At limit",
    "02/04/2026,Demo,Test,B,-9999999999999.99,0.01,0.01,80,SYN-2,Over limit",
    "03/04/2026,Demo,Test,C,-10,0.50,0.05,69.45,SYN-3,Payment",
  ].join("\n"));

  assert.deepEqual(result.parsed.map(row => row.signedAmountMinor), [-1_000_000_000_000_000n, -1055n]);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].rowNumber, 2);
  assert.match(result.errors[0].message, /too large/i);
});
test("preserves leading zeros in a Telecel receipt ID through Actual CSV export", () => {
  const reference = "0000010000000003";
  const result = importCsv(tel.replace("SYN-TEL-001", reference));
  assert.deepEqual(result.errors, []);
  assert.equal(result.parsed[0].reference, reference);

  const [header, firstRow] = parseCsv(toActualCsv(result));
  assert.equal(header[3], "Reference");
  assert.equal(firstRow[3], reference);
});
test("bad rows stop Actual exports", () => {
  for (const text of [tel.replace("Completed","Failed"),tel.replace(",0,-200,",",3,-200,"),
    mtn.replace(",3.00,0.00,",",oops,0.00,"),mtn.replace(",2747.00,",",missing,")]) {
    const result = importCsv(text);
    assert.equal(result.errors.length,1);
    assert.throws(()=>toActualCsv(result));
  }
  assert.throws(()=>importCsv(mtn.replace("MTN MoMo Ghana","Telecel Cash")),/disagree/);
});
