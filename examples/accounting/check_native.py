"""Read a disposable copy of the generated book using GnuCash Python bindings."""

from pathlib import Path
from shutil import copyfile
from tempfile import TemporaryDirectory

from gnucash import Session, SessionOpenMode
from wallet import D, wallets

with TemporaryDirectory() as tmp:
    target = Path(tmp) / "demo.gnucash"
    copyfile("SaveWise.gnucash", target)
    session = Session("xml://" + str(target), SessionOpenMode.SESSION_NORMAL_OPEN)
    try:
        for key, rows in wallets():
            a = session.book.get_root_account().lookup_by_name(key)
            assert a.GetCommodity().get_mnemonic() == "GHS"
            got = []
            for split in a.GetSplitList():
                t = split.GetParent()
                v = split.GetValue()
                assert t.IsBalanced()
                got.append(
                    (
                        t.GetDate().date(),
                        t.GetDescription(),
                        D(v.num()) / v.denom(),
                        t.GetNum(),
                    )
                )
            assert sorted(got) == sorted(rows), (got[:1], rows[:1])
            print("Native GnuCash", key, len(got), sum(r[2] for r in got), "GHS")
    finally:
        session.end()
        session.destroy()
