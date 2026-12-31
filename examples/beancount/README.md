# From a Ghana wallet CSV to Beancount

Try the published [SaveWise npm package](https://www.npmjs.com/package/@ericjunior1/statement-importer) with two invented statements. The ready-made ledgers in examples/ can be opened separately in Beancount. Do not combine them. Both use Assets:Wallet and assume a zero opening balance.

## Reproduce locally

Use Node.js 22 or newer and npm in the extracted folder. Dependency installation needs a connection. Conversion runs locally.

```sh
npm ci --ignore-scripts
npm test
node demo.mjs
```

The demo creates output/mtn.bean and output/telecel.bean. It refuses to overwrite existing output. Move the output folder before rerunning. To check the generated journals with the same Beancount version used here, run these commands with uv installed.

```sh
uv run --no-project --python 3.12 --with beancount==3.2.3 bean-check output/mtn.bean
uv run --no-project --python 3.12 --with beancount==3.2.3 bean-check output/telecel.bean
```

| Statement | Entries | Adjacent balances checked | Closing GHS |
|---|---:|---:|---:|
| MTN-style | 24 | 23 | 5,266.25 |
| Telecel-style | 8 | 7 | 808.50 |

The MTN-style transfer includes its fee in one movement of −453.00. The Telecel-style transfer and fee appear separately as −200.00 and −1.50. The converter keeps amounts in integer minor units until formatting. It rejects row errors, missing or repeated references and unreconciled balances. Each ledger ends with a balance assertion dated the following day.

Each ! signals that the entry needs review. Equity:Unclassified is a temporary offset. Replace it with the correct posting before using entries in your own books. These are provisional formats and test data only. The demo does not verify authentic provider statements, detect every missing transaction, or deduplicate across files.

## Feedback

If a layout fails, [report it on GitHub](https://github.com/EricJunior1/savewise-statement-importer/issues) with a made-up example and the expected result. Never post real statements, phone numbers or account details. Let the maintainer know which tool and version you tried.

The [MoMo Lens fixtures](https://github.com/KingEmma7/momo-lens/tree/6aa1191e61248b51f1afeaa43df7c383686a1c9b/fixtures) retain their MIT notice in fixtures/LICENSE. The sample code uses the included MIT license. This is an independent example without affiliation to the providers or Beancount.
