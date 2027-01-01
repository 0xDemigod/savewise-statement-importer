import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Inspect the entire lock, including binaries for platforms other than the CI host.
export function queriesFor(lock) {
  if (lock.lockfileVersion !== 3 || !lock.packages?.[""]) throw Error("Expected an npm v3 lockfile");
  const queries = [];
  for (const [path, item] of Object.entries(lock.packages)) {
    if (!path) continue;
    const name = path.split("node_modules/").at(-1);
    const version = item.version;
    if (!/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(name) ||
        (item.name && item.name !== name) || !/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(version) ||
        item.resolved !== "https://registry.npmjs.org/" + name + "/-/" + name.split("/").at(-1) + "-" + version + ".tgz" ||
        !/^sha512-[A-Za-z0-9+/]{86}==$/.test(item.integrity)) {
      throw Error("Review unexpected package name, source, version or integrity at " + path);
    }
    if (item.hasInstallScript && name !== "esbuild") throw Error("Review new install hook for " + name);
    queries.push({ package: { name, ecosystem: "npm" }, version });
  }
  if (!queries.length) throw Error("Empty dependency set");
  return queries;
}

export function checkResults(queries, results) {
  if (!Array.isArray(results) || results.length !== queries.length) throw Error("Incomplete OSV response");
  for (const [i, result] of results.entries()) {
    if (!result || typeof result !== "object" || Array.isArray(result) || result.next_page_token ||
        result.error || (result.vulns !== undefined && !Array.isArray(result.vulns))) {
      throw Error("Invalid or incomplete OSV result");
    }
    for (const { id } of result.vulns ?? []) {
      if (typeof id !== "string") throw Error("Invalid OSV advisory");
      if (id.startsWith("MAL-")) throw Error(queries[i].package.name + " matches " + id);
    }
  }
}

async function scan(queries) {
  for (let attempt = 1; ; attempt++) {
    let data;
    try {
      const response = await fetch("https://api.osv.dev/v1/querybatch", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ queries }), signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw Error("OSV HTTP " + response.status);
      data = await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
      continue;
    }
    checkResults(queries, data.results);
    console.log("Checked " + queries.length + " locked entries against OSV malicious package reports.");
    return;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await scan(queriesFor(JSON.parse(readFileSync("package-lock.json", "utf8"))));
}
