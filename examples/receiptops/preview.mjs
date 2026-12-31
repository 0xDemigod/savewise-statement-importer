// Run from a built SaveWise checkout. Only the two bundled fictional layouts are used.
import { readFileSync } from "node:fs";
import { importCsv, auditRunningBalances } from "../../dist/browser.js";

export function candidates(method, csv) {
  const titles = { mtn: "MTN MoMo Ghana", telecel: "Telecel Cash" };
  if (!Object.hasOwn(titles, method) ||
      csv.split(/\r?\n/, 1)[0] !== titles[method] + " - SYNTHETIC EXAMPLE") {
    throw Error("Expected the corresponding synthetic wallet file");
  }
  const { parsed, errors } = importCsv(csv);
  const audit = auditRunningBalances(parsed);
  if (errors.length || audit.status !== "balanced" || audit.uncheckedTransitions) {
    throw Error("Check rows and balances before previewing payments");
  }
  const seen = new Set();
  const result = [];
  for (const { reference, signedAmountMinor, localDate } of parsed) {
    if (!reference || seen.has(reference)) throw Error("Missing or duplicate transaction ID");
    seen.add(reference);
    if (signedAmountMinor <= 0n) continue;
    const amountPesewas = Number(signedAmountMinor);
    if (!Number.isSafeInteger(amountPesewas)) throw Error("Amount exceeds safe range");
    result.push({ date: localDate, method, amountPesewas, reference });
  }
  return result;
}

export function sample(method) {
  if (!["mtn","telecel"].includes(method)) throw Error("Unknown wallet");
  const path = new URL("../momo-lens/" + method + "-synthetic.csv", import.meta.url);
  return candidates(method, readFileSync(path, "utf8"));
}
