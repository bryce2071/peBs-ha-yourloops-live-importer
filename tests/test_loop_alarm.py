"""Alarm „Loop unterbrochen“: Stufen, Ruhe, Später, Entwarnung und der Weg über Dienst und Push-Knopf."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from conftest import datei_lesen, dienst, einrichten, push

from custom_components.yourloops import loop_alarm as la

T0 = datetime(2026, 12, 25, 9, 44, tzinfo=UTC)
E = la.einstellungen({"an": True})


def lauf_bis(minuten: int, einst=E, an=False, lauf=None, ab=0):
    lauf, alle = dict(lauf or {}), []
    for m in range(ab, minuten + 1):
        lauf, x = la.pruefen(einst, lauf, an, T0.isoformat(), T0 + timedelta(minutes=m))
        if x:
            alle.append((m, x))
    return lauf, alle


def test_stufen() -> None:
    _l, alle = lauf_bis(60)
    assert [(m, x["laut"]) for m, x in alle] == [(10, False), (25, False), (40, True), (55, True)]


def test_ende_nach_hoechstdauer_und_ohne_wiederholung() -> None:
    _l, alle = lauf_bis(600, la.einstellungen(E, {"dauer_min": 30, "wdh_min": 10}))
    assert [m for m, _x in alle] == [10, 20, 30, 40]
    _l, alle = lauf_bis(600, la.einstellungen(E, {"wdh_min": 0}))
    assert [m for m, _x in alle] == [10]


def test_ruhe_spaeter_und_neue_unterbrechung() -> None:
    lauf, _a = lauf_bis(12)
    ruhe = la.antwort(E, lauf, "ruhe", T0 + timedelta(minutes=12))
    assert lauf_bis(300, lauf=ruhe, ab=13)[1] == []
    spaeter = la.antwort(E, lauf, "spaeter", T0 + timedelta(minutes=12))
    assert [m for m, _x in lauf_bis(60, lauf=spaeter, ab=13)[1]] == [42, 57]
    # Der Loop lief kurz und fällt wieder aus: Ruhe gilt nicht mehr
    neu = T0 + timedelta(minutes=100)
    l2, x = la.pruefen(E, ruhe, False, neu.isoformat(), neu + timedelta(minutes=10))
    assert x["wiederholung"] == 0 and "ruhe" not in l2


def test_entwarnung_nur_nach_nachricht() -> None:
    kurz, _a = lauf_bis(5)
    assert la.pruefen(E, kurz, True, None, T0 + timedelta(minutes=6)) == ({}, None)
    lauf, _a = lauf_bis(12)
    leer, x = la.pruefen(E, lauf, True, None, T0 + timedelta(minutes=75))
    assert leer == {} and x["art"] == "zurueck" and la.dauer_text(x["minuten"]) == "1 Std. 15 Min."
    assert la.pruefen(la.einstellungen(E, {"an": False}), lauf, False, T0.isoformat(), T0)[1] == {"art": "weg"}
    assert la.pruefen(E, lauf, None, None, T0) == (lauf, None)  # Stand unbekannt: nichts tun


def test_einstellungen_in_grenzen() -> None:
    e = la.einstellungen({"erste_min": 1, "wdh_min": "x", "laut_art": "?"}, {"dauer_min": 9999, "handys": ["notify.mobile_app_a"]})
    assert (e["erste_min"], e["wdh_min"], e["laut_art"], e["dauer_min"], e["handys"]) == (5, 15, "ansage", 720, ["mobile_app_a"])


def test_kanaele_und_ansage() -> None:
    m = {"art": "alarm", "wiederholung": 2, "laut": True, "seit": T0, "minuten": 40}
    laut = la.nachrichten(E, m, "10:44")
    assert laut[0]["data"]["channel"] == la.KANAL_LAUT and laut[0]["data"]["when"] == int(T0.timestamp())
    assert laut[1]["message"] == "TTS" and "40 Minuten" in laut[1]["data"]["tts_text"]
    leise = la.nachrichten(E, {**m, "laut": False}, "10:44")
    assert len(leise) == 1 and leise[0]["data"]["channel"] == la.KANAL
    assert la.nachrichten({**E, "laut_art": "wecker"}, m, "10:44")[0]["data"]["channel"] == "alarm_stream"


async def test_dienst_push_und_knopf(hass, netz_attrappe) -> None:
    import ha_attrappe  # noqa: PLC0415

    entry = await einrichten(hass)
    kern = entry.runtime_data
    seit = ha_attrappe.UHR.utcnow().isoformat()
    erg = await dienst(hass, "loop_alarm", aktion="setzen", an=True, erste_min=5)
    assert erg["einst"]["an"] is True and datei_lesen(hass, "loop_alarm.json")["einst"]["erste_min"] == 5
    kern.werte["loop_aktiv"] = {"wert": "OFF", "attr": {"seit": seit}, "seit": 0}
    ha_attrappe.UHR.vor(minutes=6)
    await kern._loop_takt()
    assert push(hass) == []  # Stand von vor dem Neustart zählt nicht
    kern._sensoren_setzen({"loop_aktiv": {"wert": "OFF", "seit": seit}})
    await kern._loop_takt()
    assert len(push(hass)) == 1 and la.KANAL in str(push(hass)[0])
    hass.bus.async_fire("mobile_app_notification_action", {"action": la.AKTION_RUHE})
    await hass.warten()
    assert datei_lesen(hass, "loop_alarm.json")["lauf"]["ruhe"]
    ha_attrappe.UHR.vor(minutes=60)
    n = len(push(hass))
    await kern._loop_takt()
    assert len(push(hass)) == n
    assert (await dienst(hass, "loop_alarm", aktion="test", laut=True))["gesendet"] == 1
