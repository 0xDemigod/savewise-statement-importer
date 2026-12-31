import test from "node:test";
import assert from "node:assert/strict";
import {convert,fixture} from "./convert.mjs";
for (const [name,count,end] of [["mtn",24,"5266.25"],["telecel",8,"808.50"]]) {
  test(name+" retains amounts and references",()=>{
    const file=convert(fixture(name));
    assert.equal(file.split(" ! ").length-1,count);
    assert.equal(file.split("  reference: ").length-1,count);
    assert.ok(file.endsWith(" balance Assets:Wallet "+end+" GHS\n"));
  });
}
test("rejects duplicate references",()=>assert.throws(()=>convert(fixture("mtn").replace("SYN-MTN-002","SYN-MTN-001")),/repeated/));
test("rejects an inconsistent balance",()=>assert.throws(()=>convert(fixture("mtn").replace("3200.00","3201.00"))));
