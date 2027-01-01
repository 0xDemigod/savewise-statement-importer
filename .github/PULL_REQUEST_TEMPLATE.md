## What changed and why

Link an issue if applicable. Describe the behavior before and after.

## Verification

- [ ] I ran npm test or explained what prevented it.
- [ ] I covered the changed behavior with a test where relevant.
- [ ] All fixtures, output and examples contain only fictional data.

Mention any compatibility concerns or checks that still need review.

## Risk and compatibility

Describe changes to dependencies, install scripts, permissions, network access or exported data. For financial changes, show the independently calculated expected amount in minor units.

## Maintainer review

Leave this section for the reviewer. Record the reviewed commit and explain any inapplicable checks in the GitHub review.

- [ ] Inspected the full diff, including workflow permissions, lockfile changes and generated files.
- [ ] Reproduced the original problem and checked a valid example plus a malformed or boundary case.
- [ ] Verified signs, dates, fees, tax, reconciliation and exported values where affected.
- [ ] Checked that diagnostics and fixtures expose no private financial data.
- [ ] Confirmed the current commit passed dependency checks, CodeQL, Node 22 and 24, browser build, package dry run and financial tests.
- [ ] Recorded unresolved risks or requested changes before merge.
