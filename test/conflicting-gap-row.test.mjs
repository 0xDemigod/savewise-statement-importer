import assert from "node:assert/strict";
import { test } from "node:test";
import { mapRows, parseCsv, withSignedAmount } from "../dist/index.js";

const HEADER = "Date,Description,Amount,Balance Before,Balance After";
const UNLISTED = "Balance change not listed on the statement";
const infer = (lines, header = HEADER) =>
  withSignedAmount(parseCsv([header, ...lines].join("\n")), { inferBalanceGaps: true });

/** Balances run 100, 110, 120, then the next row starts at `next`. */
const around = (row, next, after) => [
  "2027-01-01,A,10,100,110",
  "2027-01-02,B,10,110,120",
  row,
  `2027-01-04,D,10,${next},${after}`,
];

test("a payment that conflicts with the balance gap is left unassigned", () => {
  const rows = infer(around("2027-01-03,C,999,0,0", 130, 140));
  assert.deepEqual(rows.slice(3), [
    ["2027-01-03", "C", "999", "0", "0", ""],
    ["2027-01-04", UNLISTED, "", "120.00", "130.00", "10.00"],
    ["2027-01-04", "D", "10", "130", "140", "10.00"],
  ]);

  // 100.00 to 140.00 is a movement of 4,000 minor units. C's 999 must not be part of it.
  const { parsed, errors } = mapRows(
    rows, { date: 0, description: 1, amount: 5, balance: 4, dateFormat: "YYYY-MM-DD" }, { derivedAmounts: true });
  assert.deepEqual(parsed.map(({ description, signedAmountMinor }) => [description, signedAmountMinor]),
    [["A", 1000n], ["B", 1000n], [UNLISTED, 1000n], ["D", 1000n]]);
  assert.deepEqual(errors.map(({ rowNumber, raw }) => [rowNumber, raw[1]]), [[3, "C"]]);
});

test("the conflicting row stays unassigned in a newest-first statement", () => {
  const rows = infer(around("2027-01-03,C,999,0,0", 130, 140).reverse());
  assert.deepEqual(rows.slice(1, 4), [
    ["2027-01-04", "D", "10", "130", "140", "10.00"],
    ["2027-01-04", UNLISTED, "", "120.00", "130.00", "10.00"],
    ["2027-01-03", "C", "999", "0", "0", ""],
  ]);
});

test("a matching amount or a zero placeholder still receives the gap", () => {
  for (const [amount, next, after, signed] of [
    ["10", 130, 140, "10.00"],
    ["10", 110, 120, "-10.00"], // Wallets print money out unsigned too.
    ["-10", 110, 120, "-10.00"],
    ["0", 130, 140, "10.00"],
    ["", 130, 140, "10.00"],
  ]) {
    const rows = infer(around(`2027-01-03,C,${amount},0,0`, next, after));
    assert.equal(rows.length, 5, amount);
    assert.deepEqual(rows[3], ["2027-01-03", "C", amount, "120.00", `${next}.00`, signed]);
  }
});

test("an amount printed as money out does not receive an incoming gap", () => {
  const rows = infer(around("2027-01-03,C,-10,0,0", 130, 140));
  assert.equal(rows[3][5], "");
  assert.deepEqual(rows[4].slice(1), [UNLISTED, "", "120.00", "130.00", "10.00"]);
});

test("a zero placeholder receives the gap when another row conflicts with it", () => {
  const rows = infer(around("2027-01-03,C,999,0,0\n2027-01-03,Placeholder,0,0,0", 130, 140));
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[3], ["2027-01-03", "C", "999", "0", "0", ""]);
  assert.deepEqual(rows[4], ["2027-01-03", "Placeholder", "0", "120.00", "130.00", "10.00"]);
});

test("the row's own fees explain a gap, and any other difference is a conflict", () => {
  const header = (fee, levy) => `Date,Description,Amount,${fee},${levy},Balance Before,Balance After`;
  const lines = (row, next, after) => [
    "2027-01-01,A,10,0,0,100,110",
    "2027-01-02,B,10,0,0,110,120",
    row,
    `2027-01-04,D,10,0,0,${next},${after}`,
  ];
  for (const [fee, levy] of [
    ["Fees", "E-Levy"], ["Withdrawal_Charge", "Tax"], ["TransferFee", "Levy"],
    ["Fee Amount", "Tax (GHS)"], ["Service Charges (GH₵)", "Withholding Tax Value"],
  ]) {
    for (const [row, next, signed] of [
      ["50,1.50,0.50", 68, "-52.00"],
      ["50,-1.50,-0.50", 68, "-52.00"],
      ["50,1.50,0.50", 168, "48.00"],
      ["50,1.50,0.50", 70, "-50.00"],
    ]) {
      const rows = infer(lines(`2027-01-03,C,${row},0,0`, next, next + 10), header(fee, levy));
      assert.equal(rows.length, 5, `${fee} ${row} ${next}`);
      assert.deepEqual(rows[3].slice(5), ["120.00", `${next}.00`, signed]);
    }
    // 120 - 67 = 53 out, but the row accounts for only 52. 120 + 52 would need the fees paid in.
    for (const next of [67, 172]) {
      const rows = infer(lines("2027-01-03,C,50,1.50,0.50,0,0", next, next + 10), header(fee, levy));
      assert.equal(rows.length, 6, `${fee} ${next}`);
      assert.deepEqual(rows[3].slice(5), ["0", "0", ""]);
      assert.equal(rows[4][1], UNLISTED);
    }
  }
});

test("a number that is not a fee does not explain a gap", () => {
  // 120 - 47 = 73 out. C shows 50, and 50 + 23 = 73 is a coincidence.
  for (const heading of [
    "Tax ID", "TaxID", "tax_id", "Fee Code", "Charge Number", "Levy Ref", "Tax Rate", "Tax (%)", "Fee Type",
    "Tax Year", "Amount before tax", "Total incl. fees", "Net of charges",
  ]) {
    const rows = infer([
      "2027-01-01,A,10,0,100,110",
      "2027-01-02,B,10,0,110,120",
      "2027-01-03,C,50,23,0,0",
      "2027-01-04,D,10,0,47,57",
    ], `Date,Description,Amount,${heading},Balance Before,Balance After`);
    assert.deepEqual(rows.slice(3, 5), [
      ["2027-01-03", "C", "50", "23", "0", "0", ""],
      ["2027-01-04", UNLISTED, "", "", "120.00", "47.00", "-73.00"],
    ], heading);
  }
});

test("the conflicting row is unchanged when inference is off", () => {
  const input = parseCsv([HEADER, ...around("2027-01-03,C,999,0,0", 130, 140)].join("\n"));
  const rows = withSignedAmount(input);
  assert.equal(rows.length, input.length);
  assert.deepEqual(rows[3], ["2027-01-03", "C", "999", "0", "0", ""]);
});
