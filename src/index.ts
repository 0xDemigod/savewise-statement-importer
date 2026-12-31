import { readPdfStatement } from "./pdf.js";
import { normalize, type ImportOptions, type ImportResult } from "./browser.js";
export * from "./browser.js";
export { MAX_PDF_PAGES, MAX_STATEMENT_BYTES, readPdfStatement } from "./pdf.js";
export { tableFromPdfWords } from "./pdf-table.js";
export type { PdfTable, PdfWord } from "./pdf-table.js";

export async function importPdf(
  bytes: Uint8Array,
  options: Omit<ImportOptions, "hasHeader"> & { password?: string } = {},
): Promise<ImportResult> {
  const { header, rows } = await readPdfStatement(bytes, options.password);
  return normalize([header, ...rows], { ...options, hasHeader: true });
}
