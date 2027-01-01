from wallet import D, csv, datetime, wallets

for key, rows in wallets():
    with open(key + ".report", newline="", encoding="utf-8") as f:
        data = list(csv.DictReader(f))
    assert len(data) == 2 * len(rows)
    assert all(r["commodity"] == "GHS" for r in data)
    got = [
        (
            datetime.date.fromisoformat(r["date"]),
            r["description"],
            D(r["amount"]),
            r["code"],
        )
        for r in data
        if r["account"] == "assets:" + key
    ]
    assert sorted(got) == sorted(rows)
    assert sum(D(r["amount"]) for r in data) == 0
    print("hledger", key, len(got), "rows verified")
