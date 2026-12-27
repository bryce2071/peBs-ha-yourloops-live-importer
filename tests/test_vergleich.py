"""Vergleich zweier Zeiträume (vergleich.py, Dienst yourloops.vergleich, Karte) – nur erfundene Werte."""

from __future__ import annotations

from datetime import UTC, date, datetime

from conftest import datei_lesen, datei_schreiben, dienst, einrichten
import pytest

from custom_components.yourloops import const, vergleich
from custom_components.yourloops.karte import ORDNER

HEUTE = date(2026, 11, 25)  # Uhr der Tests
ZR = {"a_von": "2026-08-01", "a_bis": "2026-08-31", "b_von": "2026-10-01", "b_bis": "2026-10-31"}
GRENZE = datetime(2026, 9, 15, tzinfo=UTC).timestamp() * 1000


def _werte(t: int) -> int:
    """Erste Hälfte: jede 2. Stunde 200, sonst 120. Danach: jede 4. Stunde 200, sonst 120."""
    stunde = t // 3600000
    return 200 if stunde % (2 if t < GRENZE else 4) == 0 else 120


async def test_starten_speichern_auffrischen(hass, netz_attrappe) -> None:
    netz_attrappe.sgv = _werte
    await einrichten(hass)
    r = await dienst(hass, "vergleich", aktion="starten", **ZR, a_name="Alt", b_name="Neu")
    assert r["ergebnis"] == "ok" and r["lauf"]["phase"] == "fertig" and not r["lauf"]["ersetzt"]
    (e,) = r["auswertungen"]
    a, b, u = e["ergebnis"]["a"], e["ergebnis"]["b"], e["ergebnis"]["unterschied"]
    assert (a["ziel"], b["ziel"], a["ueber180"], b["ueber180"]) == (50.0, 75.0, 50.0, 25.0)
    assert (a["mittel"], b["mittel"], a["tage"], b["tage"]) == (160, 140, 31, 31)
    assert u["ziel"]["diff"] == 25.0 and u["ziel"]["sicher"] and not u["unter70"]["sicher"]
    assert [m["gruppe"] for m in e["ergebnis"]["monate"]] == ["a", "", "b"]
    assert e["auftrag"]["name"] == "Alt und Neu" and a["quellen"] == ["Sensor"]
    # noch einmal dasselbe: keine Dublette, nichts neu geladen
    vorher = netz_attrappe.anzahl("ns")
    r = await dienst(hass, "vergleich", aktion="starten", **ZR, a_name="Anders")
    assert len(r["auswertungen"]) == 1 and r["lauf"]["ersetzt"] and r["auswertungen"][0]["id"] == e["id"]
    assert netz_attrappe.anzahl("ns") == vorher
    await dienst(hass, "vergleich", aktion="starten", **ZR, neu_laden=True)
    assert netz_attrappe.anzahl("ns") > vorher
    # nur gelesen
    assert not [x for x in netz_attrappe.aufrufe if x[0] == "ns" and x[1] != "GET"]


async def test_loeschen_und_zurueckholen(hass, netz_attrappe) -> None:
    await einrichten(hass)
    r = await dienst(hass, "vergleich", aktion="starten", **ZR)
    kennung = r["auswertungen"][0]["id"]
    assert (await dienst(hass, "vergleich", aktion="loeschen", id=kennung))["auswertungen"] == []
    assert datei_lesen(hass, "vergleich.json")["papierkorb"][0]["id"] == kennung
    assert (await dienst(hass, "vergleich", aktion="zurueckholen", id=kennung))["auswertungen"][0]["id"] == kennung
    assert (await dienst(hass, "vergleich", aktion="loeschen", id="fehlt"))["ergebnis"] == "fehler"


async def test_nightscout_fehler_und_hintergrund(hass, netz_attrappe) -> None:
    await einrichten(hass)
    netz_attrappe.sgv_status = 401
    r = await dienst(hass, "vergleich", aktion="starten", **ZR)
    assert r["ergebnis"] == "fehler" and "401" in r["text"] and "example" not in r["text"]
    netz_attrappe.sgv_status = 200
    await dienst(hass, "vergleich", aktion="starten", warten=False, **ZR)
    r = await dienst(hass, "vergleich")
    assert r["lauf"]["phase"] == "fertig" and len(r["auswertungen"]) == 1 and r["nightscout"]


async def test_erster_tag_mit_glukose(hass, netz_attrappe) -> None:
    datei_schreiben(hass, "tage.json", {"tage": {"2026-10-01": {"n": 0}, "2026-10-02": {"n": 40}, "2026-10-03": {"n": 288}}})
    await einrichten(hass)
    assert (await dienst(hass, "vergleich"))["erster_tag"] == "2026-10-02"


async def test_ohne_nightscout(hass, netz_attrappe) -> None:
    await einrichten(hass, nightscout_url="")
    r = await dienst(hass, "vergleich", aktion="starten", **ZR)
    assert r["ergebnis"] == "fehler" and "Nightscout" in r["text"]


async def test_eingrenzen(hass, netz_attrappe) -> None:
    """Nachts 60, sonst 120: Uhrzeit, Wochentage und ausgelassene Tage wirken auf beide Zeiträume."""
    netz_attrappe.sgv = lambda t: 60 if datetime.fromtimestamp(t / 1000, vergleich.ZoneInfo("Europe/Berlin")).hour < 6 else 120
    await einrichten(hass)
    r = await dienst(
        hass, "vergleich", aktion="starten", **ZR, stunden=[0, 1, 2, 3, 4, 5], wochentage=[5, 6],
        ohne=[{"von": "2026-10-03", "bis": "2026-10-04", "grund": "krank"}],
    )
    e = r["auswertungen"][0]["ergebnis"]
    assert e["a"]["unter70"] == e["b"]["unter70"] == 100.0
    assert e["a"]["tage"] == 10 and e["b"]["tage"] == 7 and e["wenig"]
    assert e["a"]["profil"][5] == 60 and e["a"]["profil"][6] is None


@pytest.mark.parametrize(
    ("aenderung", "text"),
    [
        ({"a_bis": "2026-07-01"}, "Ende liegt vor"),
        ({"a_bis": "2026-10-05"}, "überschneiden"),
        ({"b_von": "2027-01-01", "b_bis": "2027-01-02"}, "Zukunft"),
        ({"a_von": "2020-01-01"}, "zu weit"),
        ({"a_von": ""}, "Datum wählen"),
        ({"stunden": [24]}, "Uhrzeit"),
    ],
)
def test_eingaben(aenderung: dict, text: str) -> None:
    with pytest.raises(vergleich.Eingabefehler, match=text):
        vergleich.auftrag({**ZR, **aenderung}, HEUTE)


def test_tage_mit_zu_wenig_werten_und_doppelte() -> None:
    t0 = int(datetime(2026, 8, 1, 0, 0, tzinfo=vergleich.ZoneInfo("Europe/Berlin")).timestamp() * 1000)
    doppelt = [{"date": t0 + i * 300000 + j, "sgv": 100 + j, "device": "x"} for i in range(199) for j in (0, 20)]
    tage = vergleich.tage_bilden([*doppelt, {"date": t0, "sgv": 10}, {"date": None}, None], "2026-08-01", "2026-08-02", "Europe/Berlin")
    assert sum(x[0] for x in tage["2026-08-01"]["h"] if x) == 199
    a = vergleich.auftrag({**ZR, "a_bis": "2026-08-02"}, HEUTE)
    assert vergleich._gueltige(tage, ["2026-08-01", "2026-08-02"], a) == ({}, 2)
    # Lücken werden nachgesehen, solange der Tag jung genug ist
    assert vergleich.fehlende(tage, date(2026, 8, 1), date(2026, 8, 2), date(2026, 8, 20)) == [["2026-08-01", "2026-08-02"]]
    assert vergleich.fehlende(tage, date(2026, 8, 1), date(2026, 8, 2), HEUTE) == []


def test_karte_vorhanden() -> None:
    assert "pebs-yourloops-vergleich-karte" in (ORDNER / const.VERGLEICH_KARTE_DATEI).read_text(encoding="utf-8")
