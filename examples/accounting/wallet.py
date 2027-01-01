import csv
import datetime
from decimal import Decimal as D


def wallets():
    for key, count in [("mtn", 24), ("telecel", 8)]:
        with open(key + ".csv", encoding="utf8", newline="") as f:
            reader = csv.DictReader(f)
            assert reader.fieldnames == ["Date", "Description", "Amount", "Reference"]
            rows = [
                (
                    datetime.date.fromisoformat(r["Date"]),
                    r["Description"],
                    D(r["Amount"]),
                    r["Reference"],
                )
                for r in reader
            ]
        assert len(rows) == count == len({r[3] for r in rows})
        assert all(
            a and a.is_finite() and a == a.quantize(D(".01")) and ref and desc
            for _, desc, a, ref in rows
        )
        yield key, rows


if __name__ == "__main__":
    for key, rows in wallets():
        print(key, len(rows), sum(r[2] for r in rows))
