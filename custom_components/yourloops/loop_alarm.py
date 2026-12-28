"""Alarm „Loop unterbrochen“: Einstellungen prüfen und entscheiden, wann welche Nachricht fällig ist (ohne Home Assistant).

Stufen: erste Nachricht nach ``erste_min`` Minuten Unterbrechung, danach alle ``wdh_min`` Minuten, ab der
``laut_ab``. Wiederholung laut. Schluss, sobald der Loop wieder läuft, der Nutzer „Ruhe“ wählt oder ``dauer_min``
seit der ersten Nachricht um sind. Während ein neuer Sensor aufwärmt, kommt nichts: Der Loop kann dann gar nicht
laufen. Ablage: ``loop_alarm.json`` = {"einst": …, "lauf": …}.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

# Kanäle der Android-App: Der Nutzer wählt den Ton am Handy je Kanal – Namen deshalb nicht ändern.
KANAL = "Loop unterbrochen"
KANAL_LAUT = "Loop unterbrochen – Alarm"
KANAL_WECKER = "alarm_stream"  # Vorgabe der Home-Assistant-App: Wecker-Lautstärke
TAG = "yourloops_loop"
AKTION_RUHE = "YOURLOOPS_LOOP_RUHE"
AKTION_SPAETER = "YOURLOOPS_LOOP_SPAETER"

LAUT_ARTEN = ("ton", "ansage", "wecker")
STANDARD: dict[str, Any] = {
    "an": False,
    "erste_min": 10,
    "wdh_min": 15,  # 0 = nicht wiederholen
    "laut_ab": 2,  # ab dieser Wiederholung laut, 0 = nie
    "laut_art": "ansage",
    "dauer_min": 240,
    "spaeter_min": 30,
    "zurueck": True,  # kurze Nachricht, wenn der Loop wieder läuft
    "handys": [],  # leer = dieselben wie für die übrigen YourLoops-Nachrichten
}
GRENZEN = {"erste_min": (5, 120), "wdh_min": (0, 120), "laut_ab": (0, 10), "dauer_min": (30, 720), "spaeter_min": (10, 120)}
TOLERANZ = timedelta(seconds=30)  # der Takt läuft jede Minute
AUFWAERMEN_MAX = timedelta(hours=3)  # länger schweigt der Alarm nie, auch nicht bei einer falschen Endzeit
DATEN_WARTEN = timedelta(minutes=30)  # so lange höchstens nach dem Aufwärmen auf neue Daten von YourLoops warten


def zeit(text: Any) -> datetime | None:
    try:
        t = datetime.fromisoformat(str(text).replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else None


def aufwaermen(beginn: Any, ende: Any, modell: Any = None) -> tuple[datetime, datetime] | None:
    """Aufwärmphase des letzten Sensors; ohne Endzeit von YourLoops gilt die übliche Dauer des Modells."""
    von, bis = zeit(beginn), zeit(ende)
    if von is None:
        return None
    if bis is None or bis <= von:
        bis = von + timedelta(minutes=30 if "G7" in str(modell or "").upper() else 120)
    return von, min(bis, von + AUFWAERMEN_MAX)


def einstellungen(alt: Any, neu: Any = None) -> dict[str, Any]:
    """Gespeicherte und neue Angaben über die Vorgaben legen; Unsinn wird übergangen, Zahlen bleiben in den Grenzen."""
    e = {**STANDARD, "handys": []}
    for quelle in (alt, neu):
        for key, wert in (quelle.items() if isinstance(quelle, dict) else []):
            if key in GRENZEN:
                try:
                    e[key] = min(max(int(wert), GRENZEN[key][0]), GRENZEN[key][1])
                except (TypeError, ValueError):
                    continue
            elif key in ("an", "zurueck"):
                e[key] = bool(wert)
            elif key == "laut_art" and wert in LAUT_ARTEN:
                e[key] = wert
            elif key == "handys" and isinstance(wert, list):
                e[key] = [str(x).removeprefix("notify.") for x in wert if str(x).strip()]
    return e


def dauer_text(minuten: float) -> str:
    m = max(0, int(minuten))
    if m < 60:
        return f"{m} {'Minute' if m == 1 else 'Minuten'}"
    std, rest = divmod(m, 60)
    return f"{std} Std." + (f" {rest} Min." if rest else "")


def pruefen(
    einst: dict[str, Any],
    lauf: dict[str, Any] | None,
    an: bool | None,
    seit: Any,
    jetzt: datetime,
    warm: tuple[datetime, datetime] | None = None,
    daten: datetime | None = None,
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    """Neuer Stand der Unterbrechung und was zu senden ist: None oder {"art": "alarm"|"zurueck"|"weg", …}.

    ``warm`` = Aufwärmphase des letzten Sensors (von, bis), ``daten`` = Zeitpunkt der neuesten Daten von YourLoops.
    """
    lauf = dict(lauf or {})
    if an is None:
        return lauf, None
    beginn = zeit(lauf.get("seit"))
    if an or not einst["an"]:
        if not lauf.get("n"):
            return {}, None
        if an and einst["an"] and einst["zurueck"] and beginn:
            return {}, {"art": "zurueck", "minuten": (jetzt - beginn).total_seconds() / 60}
        return {}, {"art": "weg"}
    start = zeit(seit)
    if start is None:
        return lauf, None
    if beginn is None or start > beginn:  # der Loop lief zwischendurch: neue Unterbrechung
        lauf, beginn = {"seit": start.isoformat(), "n": 0}, start
    if warm and warm[0] <= jetzt < warm[1]:  # der Sensor wärmt auf: still sein, schon Gesendetes wegnehmen
        neu = {"seit": lauf["seit"], "n": 0, **({"ruhe": lauf["ruhe"]} if lauf.get("ruhe") else {})}
        return neu, {"art": "weg"} if lauf.get("n") else None
    if lauf.get("ruhe"):
        return lauf, None
    nach_warm = warm[1] if warm and beginn < warm[1] <= jetzt else None
    n, spaeter = int(lauf.get("n") or 0), zeit(lauf.get("spaeter"))
    if n == 0:
        ab = (nach_warm or beginn) + timedelta(minutes=einst["erste_min"])
        faellig = jetzt >= ab
        if faellig and nach_warm and (daten is None or daten < ab):
            # YourLoops hinkt oft hinterher: Der Loop kann längst wieder laufen, ohne dass es hier schon zu sehen ist
            faellig = jetzt >= ab + DATEN_WARTEN
    elif spaeter is not None:
        faellig = jetzt >= spaeter - TOLERANZ
    else:
        erste, zuletzt = zeit(lauf.get("erste")) or jetzt, zeit(lauf.get("zuletzt")) or jetzt
        faellig = (
            einst["wdh_min"] > 0
            and jetzt - zuletzt >= timedelta(minutes=einst["wdh_min"]) - TOLERANZ
            and jetzt - erste <= timedelta(minutes=einst["dauer_min"]) + TOLERANZ
        )
    if not faellig:
        return lauf, None
    lauf.pop("spaeter", None)
    lauf.update({"n": n + 1, "zuletzt": jetzt.isoformat(), "erste": lauf.get("erste") or jetzt.isoformat()})
    laut = einst["laut_ab"] > 0 and n >= einst["laut_ab"]
    meldung = {"art": "alarm", "wiederholung": n, "laut": laut, "seit": beginn, "minuten": (jetzt - beginn).total_seconds() / 60}
    if nach_warm:
        meldung["nach_warm"] = nach_warm
    return lauf, meldung


def antwort(einst: dict[str, Any], lauf: dict[str, Any] | None, was: str, jetzt: datetime) -> dict[str, Any]:
    """Knopf in der Nachricht oder in der Karte: ruhe, spaeter oder weiter (Ruhe aufheben)."""
    lauf = dict(lauf or {})
    if not lauf.get("seit"):
        return lauf
    lauf.pop("spaeter", None)
    lauf.pop("ruhe", None)
    if was == "ruhe":
        lauf["ruhe"] = jetzt.isoformat()
    elif was == "spaeter":
        lauf["spaeter"] = (jetzt + timedelta(minutes=einst["spaeter_min"])).isoformat()
    return lauf


def nachrichten(
    einst: dict[str, Any], m: dict[str, Any], uhr: str, stand: str = "", test: bool = False, warm_bis: str = ""
) -> list[dict[str, Any]]:
    """Inhalt der Push-Nachrichten (title, message, data) für ein Android-Handy."""
    if m["art"] == "weg":
        return [{"message": "clear_notification", "data": {"tag": TAG}}]
    data: dict[str, Any] = {"tag": TAG, "group": "yourloops", "ttl": 0, "priority": "high"}
    if m["art"] == "zurueck":
        data.update({"channel": "YourLoops", "notification_icon": "mdi:sync-circle", "color": "#2e7d32", "timeout": 3600})
        return [{"title": "Loop läuft wieder", "message": f"Unterbrochen waren es {dauer_text(m['minuten'])}.", "data": data}]
    laut, art = m["laut"], einst["laut_art"]
    dauer = dauer_text(m["minuten"])
    text = f"Seit {uhr} Uhr ({dauer}) läuft nur die Sicherheitsbasalrate. Bitte Handset, Pumpe und Sensor prüfen."
    if warm_bis:
        text += f" Der neue Sensor ist seit {warm_bis} Uhr aufgewärmt."
    if stand:
        text += f" Stand der Daten: {stand} Uhr."
    data.update(
        {
            "channel": (KANAL_WECKER if art == "wecker" else KANAL_LAUT) if laut else KANAL,
            "importance": "high",
            "notification_icon": "mdi:sync-alert",
            "color": "#c62828" if laut else "#ef6c00",
            "ledColor": "red",
            "vibrationPattern": "100, 400, 200, 400, 200, 800" if laut else "100, 300, 200, 300",
            "sticky": "true",
            "chronometer": True,  # laufende Uhr in der Nachricht: so lange ist der Loop schon unterbrochen
            "when": int(m["seit"].timestamp()),
            "actions": [
                {"action": AKTION_RUHE, "title": "Weiß ich – Ruhe"},
                {"action": AKTION_SPAETER, "title": f"In {einst['spaeter_min']} Min. erinnern"},
            ],
        }
    )
    if test:
        data["tag"] = TAG + "_test"
        data.pop("actions")
        data["chronometer"] = False
        data.pop("when")
        text = "Nur ein Test. Lange auf diese Nachricht drücken, um den Ton für diese Stufe auszuwählen."
    titel = ("Test: " if test else "") + ("⚠️ Loop immer noch unterbrochen" if m["wiederholung"] else "Loop unterbrochen")
    liste = [{"title": titel, "message": text, "data": data}]
    if laut and art == "ansage":
        gesprochen = dauer.replace("Std.", "Stunde" if dauer.startswith("1 Std") else "Stunden").replace("Min.", "Minuten")
        ansage = "Test. So klingt der Loop-Alarm." if test else f"Achtung! Der Loop ist seit {gesprochen} unterbrochen."
        liste.append({"message": "TTS", "data": {"tts_text": ansage, "media_stream": "alarm_stream", "ttl": 0, "priority": "high"}})
    return liste
