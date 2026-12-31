import { readFileSync } from "node:fs";
import { importCsv, auditRunningBalances } from "@ericjunior1/statement-importer/csv";

// This example uses GHS wallets with a zero opening balance.
const amount = n => {
  const abs = n < 0n ? -n : n;
  return (n < 0n ? "-" : "") + abs / 100n + "." + String(abs % 100n).padStart(2, "0");
};
const quote = text => JSON.stringify(text.replace(/[\u0000-\u001f\u007f]/g, " "));

export function convert(csv) {
  const { parsed, errors } = importCsv(csv);
  if (errors.length || parsed.length < 2) throw Error("Need at least two clean rows");
  const audit = auditRunningBalances(parsed);
  if (audit.status !== "balanced" || audit.order !== "oldest-first" || audit.uncheckedTransitions ||
      parsed[0].balanceMinor !== parsed[0].signedAmountMinor) {
    throw Error("Expected oldest-first, reconciled GHS example with zero opening balance");
  }
  const start = parsed[0].localDate;
  const lines = [start+" open Assets:Wallet GHS", start+" open Equity:Unclassified GHS"];
  const seen = new Set();
  for (const row of parsed) {
    if (!row.reference || seen.has(row.reference)) throw Error("Missing or repeated reference");
    seen.add(row.reference);
    lines.push("", row.localDate+" ! "+quote(row.description),
      "  reference: "+quote(row.reference),
      "  Assets:Wallet  "+amount(row.signedAmountMinor)+" GHS",
      "  Equity:Unclassified  "+amount(-row.signedAmountMinor)+" GHS");
  }
  const last = parsed.at(-1);
  const next = new Date(last.localDate+"T00:00:00Z");
  next.setUTCDate(next.getUTCDate()+1);
  lines.push("",next.toISOString().slice(0,10)+" balance Assets:Wallet "+amount(last.balanceMinor)+" GHS");
  return lines.join("\n")+"\n";
}

export const fixture = name => readFileSync(new URL("./fixtures/"+name+"-synthetic.csv",import.meta.url),"utf8");
