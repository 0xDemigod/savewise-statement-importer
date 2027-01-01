# Ghana mobile money imports

Use these [fictional MTN-style and Telecel-style statements](momo-lens/) to check how your finance app handles fees, signs and references. Both layouts are provisional. A successful trial says nothing about other exports from the same provider. Keep customer statements, phone numbers and transaction IDs out of public issues.

[Check the same wallet samples in GnuCash, hledger and Money Manager Ex](accounting/).

## Make the CSV files

Start in a fresh checkout with Node.js 22 or newer. Use a different output path if either CSV already exists. Shell redirection overwrites files.

```sh
npm ci --ignore-scripts
npm test
node dist/cli.js examples/momo-lens/mtn-synthetic.csv --format actual-csv --verify-balances > mtn-import.csv
node dist/cli.js examples/momo-lens/telecel-synthetic.csv --format actual-csv --verify-balances > telecel-import.csv
```

Stop on any error. Use two disposable GHS accounts, each starting at zero. Choose a comma delimiter and header row. Map Date as YYYY-MM-DD, Description as text, Amount as a signed decimal with a decimal point and Reference as text. Keep leading zeros. Disable sign reversal.

| Sample | Transactions | Adjacent balances checked | Net change in GHS | Spot check |
| --- | ---: | ---: | ---: | --- |
| MTN | 24 | 23 | +5,266.25 | The second debit is −453.00 including a 3.00 fee. |
| Telecel | 8 | 7 | +808.50 | The −200.00 withdrawal and −1.50 fee stay separate. |

If the totals differ, check for a second fee deduction, a reversed sign or a skipped row before saving. Adjacent balances alone cannot establish the opening balance or prove the statement is complete.

## Choose an app

| Destination | How to try it | What was checked with SaveWise 0.3.0 |
| --- | --- | --- |
| [Actual Budget](momo-lens/README.md#actual-budget) | Map Description to payee, Amount to one signed amount and Reference to notes. | CSV reading for both samples. Verify the account and preview in the app. |
| [Aurum](https://github.com/Zproger/Aurum/issues/82) | Preserve Reference in notes. Review identical same-day transactions before accepting duplicates. | The [CSV helpers](https://github.com/Zproger/Aurum/blob/fa873abdecb382e08d6498cd82f553cd391c49b7/frontend/src/lib/csv.ts) produced 24 and 8 distinct duplicate keys. Reference is excluded from that key. |
| [MoneyMatter](https://github.com/letehaha/moneymatter) | Check the account currency and signed amount in preview. Keep the original references for reconciliation. | The [isolated parser](https://github.com/letehaha/moneymatter/blob/185898326521dbf756aa32fedcd229332d031e46/packages/backend/src/services/import-export/csv-import/csv-parser.service.ts) read both samples with configuration and error helpers replaced for testing. |
| [Beancount](beancount/) | Follow the demo using the original fixtures. Open each generated journal separately because both use Assets:Wallet. | Both journals passed bean-check 3.2.3 with closing balance assertions. |

These checks cover sample data and specific code paths. They leave the full app screens, saved transactions and repeat imports unverified. If you try a different layout, reproduce any problem with invented rows and include the expected total.
