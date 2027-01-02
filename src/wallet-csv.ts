import { INVALID_MAPPING_MESSAGE, isDateFormat, mapRows, type ColumnMapping, type DateFormat } from "./csv.js";
import { MAX_MINOR, MoneyParseError, parseAmountToMinor } from "./money.js";
import type { ImportResult } from "./browser.js";

const mtn = "Date & Time,Payment Type,To/From,Account Name,Amount,Fees,Tax,Balance,Transaction ID,Reference";
const telecel = "Receipt NO,Completion time,Initiation Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Opposite Party";

function checkAmountLine(value: string): void {
  if (/[\r\n\v\f\u0085\u2028\u2029]/.test(value)) {
    throw new MoneyParseError("Amount must be on one line");
  }
}

// Only recognize complete layouts. Never skip a possible transaction as a preamble.
export function walletCsv(rows: string[][], dateFormat?: DateFormat): ImportResult | undefined {
  const start = rows[0]?.length === 1 && /^(MTN MoMo Ghana|Telecel Cash)\b/i.test(rows[0][0]) ? 1 : 0;
  const header = rows[start]?.map(cell => cell.trim());
  const matches = (schema: string) => schema.split(",").length === header?.length &&
    schema.split(",").every((label, i) => label.toLowerCase() === header[i].toLowerCase());
  const isMtn = matches(mtn);
  if (!isMtn && !matches(telecel)) return;
  if (start && /^MTN/i.test(rows[0][0]) !== isMtn) throw new Error("Wallet title and columns disagree.");
  if (rows.length <= start + 1) throw new Error("The statement has no transaction rows.");
  if (dateFormat !== undefined && !isDateFormat(dateFormat)) {
    throw new Error(INVALID_MAPPING_MESSAGE);
  }
  const mapping: ColumnMapping = isMtn
    ? { date: 0, description: 3, amount: 4, balance: 7, reference: 8, dateFormat: dateFormat ?? "DD/MM/YYYY" }
    : { date: 1, description: 3, credit: 5, debit: 6, balance: 7, reference: 0, dateFormat: dateFormat ?? "YYYY-MM-DD" };
  const result: ImportResult = { mapping, parsed: [], errors: [], derivedAmounts: false };
  rows.slice(start + 1).forEach((raw, i) => {
    const rowNumber = i + 1;
    const cells = raw.slice();
    try {
      if (cells.length !== header.length) throw new Error("Unexpected wallet column count");
      if (!isMtn) {
        if (cells[4].trim().toLowerCase() !== "completed") throw new Error("Transfer is not completed");
        checkAmountLine(cells[6]);
        cells[6] = cells[6].trim().replace(/^[-\u2212](?=\S)/, "");
      }
      const { parsed, errors } = mapRows([header, cells], mapping);
      if (errors.length) throw new Error(errors[0].message);
      const row = parsed[0];
      if (row.balanceMinor === null) throw new Error("Missing or invalid wallet balance");
      if (isMtn) {
        checkAmountLine(cells[5]);
        checkAmountLine(cells[6]);
        const charges = parseAmountToMinor(cells[5]) + parseAmountToMinor(cells[6]);
        if (row.signedAmountMinor > 0n && charges >= row.signedAmountMinor)
          throw new Error("Charges equal or exceed incoming amount");
        row.signedAmountMinor -= charges;
        if (row.signedAmountMinor < -MAX_MINOR) throw new Error("Amount is too large after fees and tax");
      }
      result.parsed.push({ ...row, rowNumber, raw });
    } catch (error) {
      result.errors.push({ rowNumber, raw, message: error instanceof Error ? error.message : "Invalid wallet row" });
    }
  });
  return result;
}
