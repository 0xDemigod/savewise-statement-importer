# Test a Ghana wallet import in Actual Budget or Actual Bench

These [invented CSVs from MoMo Lens](https://github.com/KingEmma7/momo-lens/tree/6aa1191e61248b51f1afeaa43df7c383686a1c9b/fixtures) are distributed under the [original MIT license](LICENSE). Both layouts are provisional. No provider has confirmed them. Use a disposable budget with two separate empty GHS accounts starting at zero.

From the repository root with Node 22 or newer, run

```sh
npm ci
npm test
node dist/cli.js examples/momo-lens/mtn-synthetic.csv --format actual-csv --verify-balances > mtn-actual.csv
node dist/cli.js examples/momo-lens/telecel-synthetic.csv --format actual-csv --verify-balances > telecel-actual.csv
```

Continue only if both commands succeed. Shell redirection overwrites an existing output file.

| File | Rows | Consecutive balances checked | Net movement (GHS) |
| --- | ---: | ---: | ---: |
| mtn-actual.csv | 24 | 23 | +5,266.25 |
| telecel-actual.csv | 8 | 7 | +808.50 |

## Actual Budget

Open the matching test account and choose the transaction file import. Choose the CSV, comma delimiter and header row. Map Date to date (YYYY-MM-DD), Description to payee and Amount to a single signed amount. Keep the decimal point and leave sign reversal off. Map Reference to notes if desired. Check the preview and totals above before importing.

## Actual Bench

Open [Bank Reconciliation](https://x-rous.github.io/actual-bench/user-guide/bank-reconciliation/) with the matching test account and load the same CSV. Select the date, description, signed amount and reference fields. If you already imported that file into Actual Budget, review the matches instead of adding the same transactions again.

## Check the amounts

In the MTN example the second transaction deducts 450.00 plus 3.00 in fees. Look for one movement of -453.00. In the Telecel example look for two separate movements of -200.00 and -1.50. The fee already has its own row.

The balance check compares adjacent rows. It cannot verify the opening balance, missing transactions outside the file, or the meaning of a provider's columns. These examples were checked against both projects' CSV reading code. Screen-level imports and real provider statements remain unverified.
