import { convert, fixture } from "./convert.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
const files = ["mtn","telecel"].map(name => [name, convert(fixture(name))]);
mkdirSync("output",{recursive:true});
for (const [name,ledger] of files) writeFileSync("output/"+name+".bean",ledger,{flag:"wx"});
