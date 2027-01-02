import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
function walletLinebreakCases(line, leading = false) {
  const broken = amount => leading ? line + amount : amount + line;
  return [
    { text: mtn.replace(",3.00,0.00,2747.00,", `,"${broken("3.00")}",0.00,2747.00,`), index: 5, raw: broken("3.00"), count: 24 },
    { text: mtn.replace(",3.00,0.00,2747.00,", `,3.00,"${broken("0.00")}",2747.00,`), index: 6, raw: broken("0.00"), count: 24 },
    { text: tel.replace(",0,-200,1300,", `,0,"${broken("-200")}",1300,`), index: 6, raw: broken("-200"), count: 8 },
  ];
}

test("wallet amount cells reject CR and LF before trimming charges or withdrawals", () => {
  for (const line of ["\r", "\n", "\r\n"]) {
    for (const leading of [false, true]) {
      for (const { text, index, raw, count } of walletLinebreakCases(line, leading)) {
        const result = importCsv(text);
        assert.equal(result.parsed.length, count - 1);
        assert.deepEqual(result.errors.map(row => [row.rowNumber, row.message]), [[2, "Amount must be on one line"]]);
        assert.equal(result.errors[0].raw[index], raw);
        assert.equal(result.parsed.some(row => row.rowNumber === 2), false);
        assert.throws(() => toActualCsv(result), /requires every source row/);
      }
    }
  }
});

test("wallet amount validation preserves ordinary spaces, negative withdrawals and multiline descriptions", () => {
  const mtnResult = importCsv(mtn
    .replace(",3.00,0.00,2747.00,", '," 3.00 "," 0.20 ",2747.00,')
    .replace("Kofi Boateng", '"Kofi\nBoateng"'));
  assert.deepEqual(mtnResult.errors, []);
  assert.equal(mtnResult.parsed[1].signedAmountMinor, -45320n);
  assert.equal(mtnResult.parsed[1].description, "Kofi\nBoateng");
  assert.deepEqual(mtnResult.parsed[1].raw.slice(5, 7), [" 3.00 ", " 0.20 "]);

  for (const withdrawal of [" -200 ", " 200 "]) {
    const telResult = importCsv(tel
      .replace(",0,-200,1300,", `,0,"${withdrawal}",1300,`)
      .replace("GhIPSS P2P transfer to 0240000012", '"GhIPSS P2P\ntransfer"'));
    assert.deepEqual(telResult.errors, []);
    assert.equal(telResult.parsed[1].signedAmountMinor, -20000n);
    assert.equal(telResult.parsed[1].description, "GhIPSS P2P\ntransfer");
    assert.equal(telResult.parsed[1].raw[6], withdrawal);
  }
});

test("CLI wallet multiline amounts refuse strict Actual export without writing transactions", t => {
  const directory = mkdtempSync(join(tmpdir(), "savewise-wallet-linebreak-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const statement = join(directory, "synthetic.csv");
  const cli = (text, ...args) => {
    writeFileSync(statement, text);
    return spawnSync(process.execPath, [fileURLToPath(new URL("../dist/cli.js", import.meta.url)), statement, ...args], { encoding: "utf8" });
  };
  for (const { text, count } of walletLinebreakCases("\n")) {
    const result = cli(text);
    assert.equal(result.status, 2, result.stderr);
    const { transactions, errors } = JSON.parse(result.stdout);
    assert.equal(transactions.length, count - 1);
    assert.deepEqual(errors, [{ rowNumber: 2, message: "Amount must be on one line" }]);
    const strict = cli(text, "--format", "actual-csv");
    assert.equal(strict.status, 2, strict.stderr);
    assert.equal(strict.stdout, "");
  }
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
test("accepts one leading ASCII or Unicode minus in Telecel Withdrawn cells", () => {
  const header = "Receipt NO,Completion time,Initiation Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Opposite Party";
  const row = (paidIn, withdrawn) => `${header}\nSYN1,2026-09-02 10:30:00,2026-09-02 10:29:55,Demo,Completed,${paidIn},${withdrawn},1300,Example`;
  for (const withdrawn of ["-200", "\u2212200", " \u2212200 "]) {
    const result = importCsv(row("0", withdrawn));
    assert.deepEqual(result.errors, [], withdrawn);
    assert.equal(result.parsed[0].signedAmountMinor, -20000n, withdrawn);
    assert.equal(result.parsed[0].raw[6], withdrawn, withdrawn);
  }
  for (const withdrawn of ["--200", "\u2212\u2212200", "-\u2212200", "\u2212-200", "+-200", "\u2212+200", "\u2212 200"]) {
    const result = importCsv(row("0", withdrawn));
    assert.equal(result.parsed.length, 0, withdrawn);
    assert.equal(result.errors.length, 1, withdrawn);
  }
  for (const withdrawn of ["\u2212", " \u2212 ", "\u2212 ", " \u2212"]) {
    const result = importCsv(`${header}\nRX1,2027-01-01,,Demo,Completed,10,${withdrawn},100,Joe`);
    assert.equal(result.parsed.length, 0, JSON.stringify(withdrawn));
    assert.equal(result.errors.length, 1, JSON.stringify(withdrawn));
    assert.throws(() => toActualCsv(result), /every source row/);
  }
  for (const withdrawn of ["", "   "]) {
    const result = importCsv(`${header}\nRX1,2027-01-01,,Demo,Completed,10,${withdrawn},100,Joe`);
    assert.deepEqual(result.errors, [], JSON.stringify(withdrawn));
    assert.equal(result.parsed[0].signedAmountMinor, 1000n, JSON.stringify(withdrawn));
  }
  assert.equal(importCsv(row("\u2212200", "0")).errors.length, 1);
  assert.equal(importCsv("Date,Description,Debit,Credit\n2026-09-02,Demo,\u2212200,").errors.length, 1);
});

test("rejects a bare ASCII minus in Telecel Withdrawn cells while keeping empty, zero and valid withdrawals", () => {
  const header = "Receipt NO,Completion time,Initiation Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Opposite Party";
  const row = (paidIn, withdrawn) => `${header}\nRX1,2027-01-01,,Demo,Completed,${paidIn},${withdrawn},100,Joe`;
  for (const withdrawn of ["-", " - ", "- ", " -", "- 200"]) {
    const result = importCsv(row("10", withdrawn));
    assert.equal(result.parsed.length, 0, JSON.stringify(withdrawn));
    assert.equal(result.errors.length, 1, JSON.stringify(withdrawn));
    assert.throws(() => toActualCsv(result), /every source row/);
  }
  for (const [paidIn, withdrawn, expected] of [
    ["10", "", 1000n],
    ["10", "   ", 1000n],
    ["10", "0", 1000n],
    ["", "-25.50", -2550n],
    ["0", "-25.50", -2550n],
    ["", " -25.50 ", -2550n],
  ]) {
    const result = importCsv(row(paidIn, withdrawn));
    assert.deepEqual(result.errors, [], JSON.stringify([paidIn, withdrawn]));
    assert.equal(result.parsed[0].signedAmountMinor, expected, JSON.stringify([paidIn, withdrawn]));
  }
});

test("rejects invalid dateFormat once on recognized MTN and Telecel layouts without echoing the option", () => {
  const telecelSample = [
    "Receipt NO,Completion time,Initiation Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Opposite Party",
    "001,2026-09-01 09:00:00,2026-09-01 08:59:55,Demo,Completed,1500,0,1500,Demo",
    "002,2026-09-02 09:00:00,2026-09-02 08:59:55,Demo,Completed,500,0,2000,Demo",
  ].join("\n");
  const expectedMessage = "Provide a mapping with date, description, date format, and amount or debit/credit columns.";
  for (const input of [telecelSample, tel, mtn]) {
    for (const dateFormat of ["typo", "", "DD-MM-YYYY", "toString", null, 123]) {
      assert.throws(
        () => importCsv(input, { dateFormat }),
        (error) => {
          assert.equal(error.message, expectedMessage);
          if (typeof dateFormat === "string" && dateFormat.length > 0) {
            assert.equal(error.message.includes(dateFormat), false);
          }
          return true;
        },
        JSON.stringify(dateFormat),
      );
    }
  }
});

test("retains valid dateFormat overrides and defaults for MTN and Telecel layouts", () => {
  const mtnHeader = "Date & Time,Payment Type,To/From,Account Name,Amount,Fees,Tax,Balance,Transaction ID,Reference";
  const mtnMonthFirst = `${mtnHeader}\n09/02/2026 10:00:00,TRANSFER,Alice,Demo,100.00,0.00,0.00,100.00,TX1,REF1`;
  const mtnOverride = importCsv(mtnMonthFirst, { dateFormat: "MM/DD/YYYY" });
  assert.deepEqual(mtnOverride.errors, []);
  assert.equal(mtnOverride.mapping.dateFormat, "MM/DD/YYYY");
  assert.equal(mtnOverride.parsed[0].localDate, "2026-09-02");
  assert.equal(mtnOverride.parsed[0].signedAmountMinor, 10000n);

  const mtnDefault = importCsv(mtnMonthFirst);
  assert.deepEqual(mtnDefault.errors, []);
  assert.equal(mtnDefault.mapping.dateFormat, "DD/MM/YYYY");
  assert.equal(mtnDefault.parsed[0].localDate, "2026-02-09");

  const telHeader = "Receipt NO,Completion time,Initiation Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Opposite Party";
  const telDayFirst = `${telHeader}\n001,02/09/2026 09:00:00,02/09/2026 08:59:55,Demo,Completed,1500,0,1500,Demo`;
  const telOverride = importCsv(telDayFirst, { dateFormat: "DD/MM/YYYY" });
  assert.deepEqual(telOverride.errors, []);
  assert.equal(telOverride.mapping.dateFormat, "DD/MM/YYYY");
  assert.equal(telOverride.parsed[0].localDate, "2026-09-02");
  assert.equal(telOverride.parsed[0].signedAmountMinor, 150000n);

  const telMonthFirst = importCsv(telDayFirst, { dateFormat: "MM/DD/YYYY" });
  assert.deepEqual(telMonthFirst.errors, []);
  assert.equal(telMonthFirst.mapping.dateFormat, "MM/DD/YYYY");
  assert.equal(telMonthFirst.parsed[0].localDate, "2026-02-09");

  const telDefault = importCsv(tel);
  assert.deepEqual(telDefault.errors, []);
  assert.equal(telDefault.mapping.dateFormat, "YYYY-MM-DD");
});
