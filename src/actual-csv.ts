import { toCsv } from "./csv.js";
import type { ImportResult } from "./index.js";
import { minorToDecimalString } from "./money.js";

/** Produce a CSV for Actual Budget or Actual Bench, using decimal major units. */
export function toActualCsv(result: Pick<ImportResult, "parsed" | "errors">): string {
  if (result.errors.length > 0) {
    throw new Error("Actual CSV requires every source row to pass. Review rejected rows with JSON output.");
  }
  if (result.parsed.length === 0) throw new Error("Actual CSV requires at least one transaction.");

  for (const row of result.parsed) {
    if (row.description.includes("\0")) {
      throw new Error(`Actual CSV cannot contain NUL. Check Description in data row ${row.rowNumber}.`);
    }
    if (row.reference?.includes("\0")) {
      throw new Error(`Actual CSV cannot contain NUL. Check Reference in data row ${row.rowNumber}.`);
    }
  }

  return toCsv([
    ["Date", "Description", "Amount", "Reference"],
    ...result.parsed.map((row) => [
      row.localDate,
      row.description,
      { number: minorToDecimalString(row.signedAmountMinor) },
      row.reference ?? "",
    ]),
  ]) + "\r\n";
}
