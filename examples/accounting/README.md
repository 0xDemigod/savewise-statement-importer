# Verify Ghana wallet exports in three accounting tools

These examples use [fictional transactions](../momo-lens/) with zero opening balances. The signed amount includes fees. For example, a transfer of GHS 450 with a fee of 3 produces an outflow of 453. Keep these fixtures separate from personal books.

| Wallet | Rows | Net GHS | Balance transitions |
| --- | ---: | ---: | ---: |
| MTN | 24 | 5,266.25 | 23 |
| Telecel | 8 | 808.50 | 7 |

## Prepare a scratch directory

Run from the repository root with a POSIX shell, Node.js 22 or newer and Python 3.9 or newer. Leave Python assertions enabled. Use a new directory for every run.

~~~sh
set -e
npm ci --ignore-scripts
npm run build
scratch=$(mktemp -d)
cp examples/accounting/*.py examples/accounting/*.rules examples/accounting/run.sh "$scratch/"
for name in mtn telecel; do
  node dist/cli.js "examples/momo-lens/$name-synthetic.csv" \
    --format actual-csv --verify-balances > "$scratch/$name.csv"
done
cd "$scratch"
python3 wallet.py
~~~

Each file contains Date, Description, Amount and Reference. The checks assume these two samples and the amounts above. Other providers or currencies need separate review.

## GnuCash

With the native Python bindings installed, run `python3 book.py` followed by `python3 check_native.py`. The first command creates SaveWise.gnucash and refuses to overwrite an existing book. The second reopens a temporary copy and checks that every transaction balances and matches the source. Inspect the two asset accounts in a copy of the book. Unclassified is a temporary equity offset. Tested with GnuCash 4.13 on Debian.

## hledger

Run `sh run.sh` with hledger on your path. This replaces both example journals and reports in the scratch directory and verifies amounts, dates, descriptions and references. Inspect the MTN account using `hledger -f mtn.journal balance`. Its balance and temporary unclassified offset should sum to zero. Tested with hledger 1.25 and 2.0.4.

## Money Manager Ex

The example uses the public v1.9.5 database schema. Download the schema in the scratch directory. The script verifies its SHA-256 before creating a new SQLite database.

~~~sh
curl -fsSL https://raw.githubusercontent.com/moneymanagerex/moneymanagerex/v1.9.5/src/table/tables_en.sql -o tables.sql
python3 mmex.py
cp SaveWise.mmb Demo.mmb
~~~

Open Demo.mmb in Money Manager Ex. Version 1.9.5 on macOS showed 32 transactions totaling GHS 6,074.75. The script checks database integrity, foreign keys and all signed transactions. This tests opening a generated book. The separate CSV import wizard remains unverified.

SaveWise maintains these examples independently. The tests establish sample compatibility and do not imply endorsement or adoption by these projects.
