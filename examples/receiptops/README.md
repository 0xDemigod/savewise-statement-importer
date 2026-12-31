# Preview Ghana wallet credits for ReceiptOps

This independent compatibility example uses the two fictional [MoMo Lens statements](../momo-lens/). It runs outside [ReceiptOps](https://github.com/MrrAmissah/ReceiptOps-Ghana-commercial-workflow) and adds no dependencies to that project. It never writes to a shop’s books.

From the SaveWise repository root with Node 22 or newer, run

```sh
npm ci
npm run build
node examples/receiptops/check.mjs
```

The preview reads 32 transactions, checks running balances and keeps seven incoming payments. The method, date, integer pesewas and transaction ID are the only fields carried forward. Missing or repeated IDs within a file stop the preview. Debits are skipped.

## Check against ReceiptOps

For an optional integration test, pass a trusted checkout of ReceiptOps. The check imports and executes its local JavaScript module. The following commands reproduce the revision tested here.

```sh
git clone https://github.com/MrrAmissah/ReceiptOps-Ghana-commercial-workflow.git ../receiptops-check
git -C ../receiptops-check checkout --detach 8197f87e541756e7ef07c10c78efefba173f1645
node examples/receiptops/check.mjs ../receiptops-check
```

All seven drafts pass validatePaymentDraft. In a temporary state with no receipts, reconciliationRows shows two unmatched payments in July, one in August and four in September. None is marked reconciled.

A credit could be a personal transfer or a refund. Review the reference, amount and receipt before recording a sale. This example only handles the bundled sample layouts. It does not match real receipts, detect duplicates across files or provide a production import screen.
