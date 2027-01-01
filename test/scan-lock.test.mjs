import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { queriesFor, checkResults } from "../scripts/scan-lock.mjs";

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url)));
test("lock scan checks optional platforms and rejects unexpected sources, hooks and missing hashes", () => {
  const queries = queriesFor(lock);
  assert.equal(queries.length, Object.keys(lock.packages).length - 1);
  for (const change of [{resolved:"file:local"}, {integrity:""}, {hasInstallScript:true}, {name:"other"}]) {
    const changed = structuredClone(lock);
    Object.assign(changed.packages["node_modules/unpdf"], change);
    assert.throws(() => queriesFor(changed), /Review/);
  }
});
test("OSV scan refuses malware reports and incomplete results", () => {
  const query = [{package:{name:"fictional"}}];
  checkResults(query, [{}]);
  assert.throws(() => checkResults(query, [{vulns:[{id:"MAL-0000-0000"}]}]), /fictional matches MAL/);
  for (const results of [[], [null], [{next_page_token:"more"}], [{error:"failed"}]]) {
    assert.throws(() => checkResults(query, results));
  }
});
