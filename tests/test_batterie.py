"""Pumpenbatterie: Schätzung, Eintragen, Zurücknehmen, Dienst und Sensor (erfundene Zeiten)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta, timezone

from conftest import datei_lesen, datei_schreiben, dienst, einrichten, token

from custom_components.yourloops import batterie

ZONE = timezone(timedelta(hours=1))
T0 = datetime(2026, 3, 1, 12, tzinfo=UTC)


def tag(n: float) -> datetime:
    return T0 + timedelta(days=n)


def archiv(*tage: float) -> dict:
    return {str(n): {"k": "alarm", "code": "51001", "t": tag(n).isoformat()} for n in tage}


def test_leer_bis_zum_eintrag() -> None:
    a = archiv(0, 20, 40)
    s = batterie.stand(a, {}, tag(40.1))
    assert s["leer"] and s["wert"] == 0 and s["haelt_tage"] == 20
    e = batterie.eintragen({}, None, tag(40.1), ZONE)
    s = batterie.stand(a, e["ablage"], tag(40.1))
    assert not s["leer"] and s["wert"] == 100 and not s["wechsel_angenommen"]
    assert batterie.stand(a, e["ablage"], tag(50.1))["wert"] == 50
    assert batterie.stand(a, e["ablage"], tag(70))["wert"] == 0
    # erneute Meldung nach dem Eintrag: wieder leer
    assert batterie.stand(archiv(0, 20, 40, 40.2), e["ablage"], tag(40.3))["leer"]


def test_ohne_eintrag_nach_zwoelf_stunden_angenommen() -> None:
    s = batterie.stand(archiv(0, 20, 20.1), {}, tag(30))
    assert not s["leer"] and s["wechsel_angenommen"] and s["haelt_tage"] == 20 and 50 <= s["wert"] <= 51
    leer = batterie.stand({}, {}, tag(0))
    assert leer["wert"] is None and leer["gewechselt"] is None and leer["leer"] is False
    assert batterie.stand(archiv(0), {}, tag(5))["wert"] is None  # noch keine Laufzeit bekannt


def test_eintragen_berichtigen_zuruecknehmen() -> None:
    a = batterie.eintragen({}, None, tag(1), ZONE)["ablage"]
    b = batterie.eintragen(a, "2026-03-02T11:30", tag(1), ZONE)  # Ortszeit, berichtigt den ersten
    assert b["ablage"]["wechsel"] == ["2026-03-02T10:30:00+00:00"] and "11:30" in b["text"]
    assert not batterie.eintragen(a, "2026-03-05T11:30", tag(1), ZONE)["ok"]
    assert not batterie.eintragen(a, "2025-03-05T11:30", tag(1), ZONE)["ok"]
    assert not batterie.eintragen(a, "Unsinn", tag(1), ZONE)["ok"]
    assert batterie.zuruecknehmen(a)["ablage"] == {"wechsel": []}
    assert not batterie.zuruecknehmen({})["ok"]


async def test_dienst_und_sensor(hass, netz_attrappe) -> None:
    datei_schreiben(hass, "token.json", token())
    datei_schreiben(hass, "archiv.json", {"x|1": {"k": "alarm", "code": "51001", "t": "2026-11-25T08:30:00.000Z"}})
    await einrichten(hass)
    kern = hass.config_entries.liste[0].runtime_data
    assert kern.werte["pumpenbatterie"]["attr"]["leer"] is True
    assert (await dienst(hass, "batterie"))["ok"]
    assert kern.werte["pumpenbatterie"]["attr"]["leer"] is False
    assert len(datei_lesen(hass, "batterie.json")["wechsel"]) == 1
    assert (await dienst(hass, "batterie", aktion="zuruecknehmen"))["ok"]
    assert kern.werte["pumpenbatterie"]["attr"]["leer"] is True


async def test_felder_diagnose(hass, netz_attrappe) -> None:
    from custom_components.yourloops import diagnose

    datei_schreiben(hass, "token.json", token())
    await einrichten(hass)
    await hass.spaeter_ausloesen()
    r = await dienst(hass, "abrufen", felder_tage=2)
    assert r["ergebnis"] == "felder" and r["arten"]["cbg"]["anzahl"] > 0 and "value" in r["arten"]["cbg"]["felder"]
    d = diagnose.felder({"x": [{"id": "geheim", "pump": {"serialNumber": "123", "name": "P"}, "liste": [{"name": "A"}, {"name": "B"}]}]})
    assert d["x"]["felder"] == {"id": "…", "pump.serialNumber": "…", "pump.name": "P", "liste[].name": "A"}
    assert d["x"]["werte"]["liste[].name"] == ["A", "B"]
