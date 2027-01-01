# Contributing to SaveWise

Start with an [open starter issue](https://github.com/EricJunior1/savewise-statement-importer/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) or report a statement layout with a fictional example. Check the issue discussion and open pull requests for work already in progress.

## Protect financial data

Use invented names, numbers, dates, references and amounts. Never attach a real statement, screenshot, password or customer record. PDF samples must be generated from fictional data and contain no private metadata. Check error messages, logs and file paths before sharing them.

## Run a first test

Fork the repository, clone your fork and run these commands from the root with Node.js 22 or 24 and npm.

```sh
npm ci --ignore-scripts
npm test
node dist/cli.js examples/headerless.csv --no-header --mapping examples/mapping.json
```

The first row is a debit of 1,250 pesewas on 3 April 2026. The second row is a credit of 200 pesewas. The mapping uses zero-based column positions. Omitting the header flag skips the first transaction.

To try a change, edit the description in a local copy of the example and compare it with the assertions in [the quickstart test](test/quickstart.test.mjs). Rebuild after editing TypeScript.

```sh
npm run build
node --test test/quickstart.test.mjs
node dist/cli.js examples/mobile-money.csv --format actual-csv --verify-balances
```

The second command exercises the mapped example. The final command verifies one balance transition and exports two transactions. Run the full suite again before submitting.

## Find the code

| Area | Implementation | Tests |
| --- | --- | --- |
| CSV fields, amounts and dates | src/csv.ts, src/money.ts | test/importer.test.mjs |
| MTN and Telecel examples | src/wallet-csv.ts | test/wallet.test.mjs |
| Balance checks and strict exports | src/balance-audit.ts, src/actual-csv.ts | test/integrity.test.mjs |
| Text PDFs | src/pdf.ts, src/pdf-table.ts | test/importer.test.mjs, test/integrity.test.mjs |
| Command line | src/cli.ts | test/integrity.test.mjs |

## Submit a focused change

1. Create a branch from main. Link the issue or describe the failing case.
2. For parser changes, demonstrate the failure with a small synthetic test. Check exact dates, signed integer amounts, fees and rejected rows where applicable. Cover an invalid input too.
3. Run `npm test`. CI runs the suite and a package dry run on Node 22 and 24. Mention any checks you could not run.
4. Open a pull request with the behavior before and after, test evidence and any compatibility concerns. Update the README if usage changes.

## Release checks for maintainers

Run `npm test` and `npm pack --dry-run`, inspect package contents and verify the npm scope. Test the tarball in a clean install before publishing.

## Security and financial review

Use the maintainer section of the [pull request template](.github/PULL_REQUEST_TEMPLATE.md) when reviewing. Submit a GitHub review identifying the commit, tests run and outstanding risks. Review any new commits before merging. For first-time contributors, inspect the workflow and scripts before authorizing the run.

Run these checks from the repository root on Node 24 after inspecting the diff.

```sh
node scripts/scan-lock.mjs
npm ci --ignore-scripts
npm audit signatures
npm audit --audit-level=moderate
npm test
npm run build:web
npm pack --dry-run
```

The scanner sends only locked npm package names and versions to [OSV](https://osv.dev/). It rejects known MAL reports, missing SHA-512 integrity, unexpected tarball sources and new install hooks. The existing esbuild hook is recognized but install scripts stay disabled in CI. Review changes to that exception. A missing response must be retried before merging. Registry signatures establish provenance and do not guarantee safe behavior.

Each PR also receives GitHub dependency review. CI rechecks main after merges and runs a weekly scan. For a financial change, calculate expected values separately from the parser, then run `npm run build` and `node --test test/financial-accuracy.test.mjs`. Keep all examples fictional.

## Maintenance and security

[Report a vulnerability privately](SECURITY.md) · [Maintenance and release checklist](MAINTENANCE.md)

## Security checks on pull requests

CodeQL scans JavaScript/TypeScript and GitHub Actions on pull requests to main,
including those from forks. First-time contributors may need a maintainer to
approve the workflow run. No secrets or local CodeQL installation are needed.
If checks are missing, please leave the branch available for review.
