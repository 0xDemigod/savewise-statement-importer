"""Build a separate GnuCash book with the native Python bindings."""

from pathlib import Path

from gnucash import (
    ACCT_TYPE_ASSET,
    ACCT_TYPE_EQUITY,
    Account,
    GncNumeric,
    Session,
    SessionOpenMode,
    Split,
    Transaction,
)
from wallet import wallets

path = Path("SaveWise.gnucash").resolve()
if path.exists():
    raise FileExistsError(path)
session = Session("xml://" + str(path), SessionOpenMode.SESSION_NEW_STORE)
try:
    book = session.book
    ghs = book.get_table().lookup("CURRENCY", "GHS")

    def account(name, kind):
        a = Account(book)
        a.SetName(name)
        a.SetType(kind)
        a.SetCommodity(ghs)
        book.get_root_account().append_child(a)
        return a

    clearing = account("Unclassified", ACCT_TYPE_EQUITY)
    for key, rows in wallets():
        wallet = account(key, ACCT_TYPE_ASSET)
        for date, desc, amount, ref in rows:
            t = Transaction(book)
            t.BeginEdit()
            t.SetCurrency(ghs)
            t.SetDate(date.day, date.month, date.year)
            t.SetDescription(desc)
            t.SetNum(ref)
            for a, v in [(wallet, amount), (clearing, -amount)]:
                s = Split(book)
                s.SetParent(t)
                s.SetAccount(a)
                n = GncNumeric(int(v * 100), 100)
                s.SetValue(n)
                s.SetAmount(n)
            t.CommitEdit()
    session.save()
finally:
    session.end()
    session.destroy()
