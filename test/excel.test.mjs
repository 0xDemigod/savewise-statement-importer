import test from "node:test";
import assert from "node:assert/strict";
import { excelText } from "../web/excel.js";

test("Excel refuses a reference that would become indistinguishable from ABCD", () => {
  assert.throws(() => excelText("AB\0CD", 2, "Reference"), {
    message: "Excel row 2 · Reference contains a character Excel cannot store. Choose JSON to keep the original text.",
  });
  assert.equal(excelText("ABCD", 3, "Reference"), "ABCD");
});

test("Excel reports the row and field without showing the description", () => {
  assert.throws(() => excelText("Private\u000bmemo", 3, "Description"), {
    message: "Excel row 3 · Description contains a character Excel cannot store. Choose JSON to keep the original text.",
  });
  assert.equal(excelText("Books & supplies\t<new>\n📚", 4, "Description"), "Books &amp; supplies\t&lt;new&gt;\n📚");
});
