"""Create a new test-only Money Manager Ex file using its published schema."""

import datetime
import hashlib
import sqlite3
from pathlib import Path

from wallet import D, wallets

schema = Path("tables.sql").read_bytes()
assert (
    hashlib.sha256(schema).hexdigest()
    == "a3a870a429d666930c9aad969bfffc4f3d93f1f0bf9e69f570bab26734d5de9d"
)
file = Path("SaveWise.mmb")
with file.open("xb"):
    pass
db = sqlite3.connect(file)
db.executescript(schema.decode())
# dbLatestVersion from src/table/_TableUpgrade.h at v1.9.5.
db.execute("PRAGMA user_version=21")
with db:
    (currency,) = db.execute(
        "SELECT currencyid FROM currencyformats_v1 WHERE currency_symbol='GHS'"
    ).fetchone()
    db.execute(
        "INSERT INTO INFOTABLE_V1(INFONAME,INFOVALUE) VALUES('BASECURRENCYID',?)",
        (str(currency),),
    )
    for acc, (key, rows) in enumerate(wallets(), 1):
        db.execute(
            "INSERT INTO ACCOUNTLIST_V1(ACCOUNTID,ACCOUNTNAME,ACCOUNTTYPE,STATUS,INITIALBAL,INITIALDATE,FAVORITEACCT,CURRENCYID) VALUES(?,?,'Cash','Open',0,?,'TRUE',?)",
            (acc, key, rows[0][0].isoformat(), currency),
        )
        for date, desc, amount, ref in rows:
            db.execute(
                "INSERT OR IGNORE INTO PAYEE_V1(PAYEENAME,ACTIVE) VALUES(?,1)", (desc,)
            )
            (payee,) = db.execute(
                "SELECT PAYEEID FROM PAYEE_V1 WHERE PAYEENAME=?", (desc,)
            ).fetchone()
            db.execute(
                """INSERT INTO CHECKINGACCOUNT_V1(ACCOUNTID,TOACCOUNTID,PAYEEID,TRANSCODE,TRANSAMOUNT,STATUS,TRANSACTIONNUMBER,NOTES,CATEGID,TRANSDATE,FOLLOWUPID,TOTRANSAMOUNT) VALUES(?,-1,?,?,?,'',?,'',?,?,0,?)""",
                (
                    acc,
                    payee,
                    "Deposit" if amount > 0 else "Withdrawal",
                    str(abs(amount)),
                    ref,
                    55 if amount > 0 else 56,
                    date.isoformat(),
                    str(abs(amount)),
                ),
            )
db.close()
db = sqlite3.connect("file:SaveWise.mmb?mode=ro", uri=True)
assert db.execute("PRAGMA user_version").fetchone() == (21,)
assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
assert not db.execute("PRAGMA foreign_key_check").fetchall()
for key, rows in wallets():
    actual = db.execute(
        """SELECT transdate,payeename,transamount,transcode,transactionnumber FROM CHECKINGACCOUNT_V1 JOIN PAYEE_V1 USING(PAYEEID) JOIN ACCOUNTLIST_V1 USING(ACCOUNTID) WHERE accountname=? ORDER BY transid""",
        (key,),
    ).fetchall()
    assert [
        (
            datetime.date.fromisoformat(d),
            p,
            D(str(a)) * (1 if kind == "Deposit" else -1),
            ref,
        )
        for d, p, a, kind, ref in actual
    ] == rows
    print(
        "Money Manager Ex schema",
        key,
        len(rows),
        "signed amounts, dates, descriptions and references matched",
    )
