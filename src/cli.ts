#!/usr/bin/env node
import { open, readFile } from "node:fs/promises";
import { extname } from "node:path";
import { parseArgs } from "node:util";
import {
  auditRunningBalances, importCsv, importPdf, MAX_STATEMENT_BYTES, toActualCsv, toCsv,
  type BalanceOrder, type ColumnMapping, type DateFormat, type RowError,
} from "./index.js";

const usage = `Usage: statement-importer <file.csv|file.pdf> [options]

  --format json|csv|actual-csv   Output format (default: json)
  --mapping PATH                 JSON file with an explicit zero-based column mapping
  --date-format FORMAT           Override inferred date order
  --delimiter CHAR               CSV input only (default: comma). Quote ';' in your shell.
  --no-header                    CSV input has no header (requires --mapping)
  --verify-balances              Export only if consecutive balances reconcile
  --balance-order ORDER          oldest-first or newest-first (with --verify-balances)
  --version                      Show the installed version
  --help                         Show this help

For password-protected PDFs, set STATEMENT_PDF_PASSWORD.
Exit codes: 0 success, 1 input or configuration error, 2 rejected rows, 3 balance verification failed.
`;

async function readStatement(path: string): Promise<Uint8Array> {
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    if (!stat.isFile()) throw new Error("Provide a regular statement file.");
    if (stat.size > MAX_STATEMENT_BYTES) throw new Error("Statement exceeds 20 MiB.");
    // Bound the read even if the file grows after stat.
    const buffer = Buffer.allocUnsafe(MAX_STATEMENT_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length > MAX_STATEMENT_BYTES) throw new Error("Statement exceeds 20 MiB.");
    return buffer.subarray(0, length);
  } finally {
    await file.close();
  }
}

function reportRejectedRows(errors: readonly RowError[]): void {
  const rowNumbers = errors.slice(0, 10).map(({ rowNumber }) => rowNumber).join(", ");
  process.stderr.write(`Rejected ${errors.length} data row(s). First rejected row numbers: ${rowNumbers}.\n`);
  process.exitCode = 2;
}

function readDateFormat(value: string | undefined): DateFormat | undefined {
  switch (value) {
    case undefined:
    case "YYYY-MM-DD":
    case "DD/MM/YYYY":
    case "MM/DD/YYYY":
    case "DD-MMM-YYYY":
      return value;
    default:
      throw new Error("--date-format must be YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, or DD-MMM-YYYY.");
  }
}

function readBalanceOrder(value: string | undefined, verify: boolean): BalanceOrder | undefined {
  if (value === undefined) return undefined;
  if (!verify) throw new Error("--balance-order requires --verify-balances.");
  if (value !== "oldest-first" && value !== "newest-first") {
    throw new Error("--balance-order must be oldest-first or newest-first.");
  }
  return value;
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      format: { type: "string", multiple: true },
      delimiter: { type: "string", multiple: true },
      mapping: { type: "string", multiple: true },
      "date-format": { type: "string", multiple: true },
      "verify-balances": { type: "boolean" },
      "balance-order": { type: "string" },
      "no-header": { type: "boolean" },
      version: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    process.stdout.write(usage);
    return;
  }
  if (values.version) {
    // package.json sits one level above dist/cli.js, in the repo and in
    // the packed tarball alike, so resolve it from this file, not the cwd.
    const metadata: unknown = JSON.parse(
      await readFile(new URL("../package.json", import.meta.url), "utf8"),
    );
    const version = (metadata as { version?: unknown }).version;
    if (typeof version !== "string" || version === "") {
      throw new Error("Package version is missing from package.json.");
    }
    process.stdout.write(`${version}\n`);
    return;
  }
  if (positionals.length !== 1) throw new Error("Provide one statement file. Use --help for options.");
  const formats = values.format ?? [];
  const format = formats[0] ?? "json";
  if (formats.some(value => value !== format)) {
    throw new Error("Conflicting --format options. Specify a single output format.");
  }
  // The error leaves the values out: they can be private paths.
  const mappingPaths = values.mapping ?? [];
  const mappingPath = mappingPaths[0];
  if (mappingPaths.some(value => value !== mappingPath)) {
    throw new Error("Conflicting --mapping options. Specify a single mapping file.");
  }
  if (format !== "json" && format !== "csv" && format !== "actual-csv") {
    throw new Error("--format must be json, csv, or actual-csv.");
  }
  const dateFormats = values["date-format"] ?? [];
  if (dateFormats.some(format => format !== dateFormats[0])) {
    throw new Error("Conflicting --date-format options. Specify a single date format.");
  }
  const dateFormat = readDateFormat(dateFormats[0]);
  const verifyBalances = values["verify-balances"] ?? false;
  const order = readBalanceOrder(values["balance-order"], verifyBalances);

  const [path] = positionals;
  const extension = extname(path).toLowerCase();
  if (extension !== ".csv" && extension !== ".pdf") throw new Error("Use a .csv or .pdf input file.");
  if (values["no-header"] && extension === ".pdf") throw new Error("--no-header is for CSV only.");
  const delimiters = values.delimiter ?? [];
  const delimiter = delimiters[0];
  if (delimiter !== undefined && extension === ".pdf") throw new Error("--delimiter is for CSV only.");
  if (delimiters.some(value => value !== delimiter)) {
    throw new Error("Conflicting --delimiter options. Specify a single delimiter.");
  }
  if (delimiter !== undefined && delimiter !== "," && delimiter !== ";") {
    throw new Error("--delimiter must be ',' or ';'.");
  }
  let mapping: ColumnMapping | undefined;
  if (mappingPath !== undefined) {
    if (mappingPath === "") {
      throw new Error("--mapping requires a non-empty file path.");
    }
    // Some editors save UTF-8 with a leading BOM, which JSON.parse rejects.
    const rawMapping = (await readFile(mappingPath, "utf8")).replace(/^\uFEFF/, "");
    let configuration: unknown;
    try {
      configuration = JSON.parse(rawMapping);
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error("--mapping file contains invalid JSON.");
      }
      throw error;
    }
    if (!configuration || typeof configuration !== "object" || Array.isArray(configuration)) {
      throw new Error("--mapping must contain a JSON object.");
    }
    const allowedKeys = {
      date: true, description: true, amount: true, debit: true, credit: true,
      reference: true, balance: true, dateFormat: true,
    } satisfies Record<keyof ColumnMapping, true>;
    if (Object.keys(configuration).some((key) => !Object.hasOwn(allowedKeys, key))) {
      throw new Error(`--mapping contains an unknown key. Allowed keys: ${Object.keys(allowedKeys).join(", ")}.`);
    }
    mapping = configuration as ColumnMapping;
  }

  const bytes = await readStatement(path);
  const result = extension === ".pdf"
    ? await importPdf(bytes, { mapping, dateFormat, password: process.env.STATEMENT_PDF_PASSWORD })
    : importCsv(new TextDecoder("utf-8", { fatal: true }).decode(bytes), { mapping, dateFormat, delimiter, hasHeader: !values["no-header"] });
  if (result.errors.length > 0 && (verifyBalances || format === "actual-csv")) {
    reportRejectedRows(result.errors);
    return;
  }

  if (verifyBalances) {
    const audit = auditRunningBalances(result.parsed, { order });
    if (audit.status !== "balanced") {
      const mismatches = audit.mismatches.slice(0, 10).map(({ rowNumber }) => rowNumber).join(", ");
      process.stderr.write(mismatches
        ? `Running balance mismatch at data row(s): ${mismatches}.\n`
        : "Running balances could not be verified. Check row order, balance columns, and missing values.\n");
      process.exitCode = 3;
      return;
    }
    process.stderr.write(`Verified ${audit.checkedTransitions} running balance transition(s).\n`);
  }

  if (format === "actual-csv") {
    process.stdout.write(toActualCsv(result));
    return;
  }

  const transactions = result.parsed.map(({ raw: _raw, occurredAt: _at, ...row }) => ({
    ...row,
    signedAmountMinor: row.signedAmountMinor.toString(),
    balanceMinor: row.balanceMinor?.toString() ?? null,
  }));
  const errors = result.errors.map(({ raw: _raw, ...error }) => error);
  if (format === "json") {
    process.stdout.write(JSON.stringify({ derivedAmounts: result.derivedAmounts, transactions, errors }, null, 2) + "\n");
  } else {
    const header = ["rowNumber", "localDate", "description", "signedAmountMinor", "reference", "balanceMinor"];
    const body = transactions.map((row) => [
      { number: String(row.rowNumber) }, row.localDate, row.description, { number: row.signedAmountMinor },
      row.reference ?? "", row.balanceMinor === null ? "" : { number: row.balanceMinor },
    ]);
    process.stdout.write(toCsv([header, ...body]) + "\r\n");
  }
  if (errors.length) reportRejectedRows(result.errors);
}

main().catch((error: unknown) => {
  process.stderr.write(`statement-importer: ${error instanceof Error ? error.message : "Unexpected error"}\n`);
  process.exitCode = 1;
});
