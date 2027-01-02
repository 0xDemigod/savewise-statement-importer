export function excelText(value, row, field) {
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/u.test(value)) {
    throw Error(
      `Excel row ${row} · ${field} contains a character Excel cannot store. Choose JSON to keep the original text.`,
    );
  }
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
