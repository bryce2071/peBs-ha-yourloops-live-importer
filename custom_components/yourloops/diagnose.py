"""Diagnose: Welche Datenarten und Felder liefert YourLoops? – reines Python ohne Home Assistant.

Gibt je Datenart die Feldnamen mit einem Beispielwert zurück. Kennungen, Seriennummern und Adressen werden nicht
gezeigt. Gedacht, um nachzusehen, ob YourLoops etwas Neues überträgt (z. B. Batterie oder Füllstand der Pumpe).
"""

from __future__ import annotations

import re
from typing import Any

_VERDECKT = re.compile(r"(serial|imei|guid|mail|identifier|token|userid|^id$|Id$|^_id$)")
NAMEN_MAX = 120


def _eintragen(pfad: str, wert: Any, ziel: dict[str, Any], namen: dict[str, list[str]]) -> None:
    if isinstance(wert, dict):
        for k, w in wert.items():
            _eintragen(f"{pfad}.{k}" if pfad else str(k), w, ziel, namen)
    elif isinstance(wert, list):
        for w in wert:
            _eintragen(pfad + "[]", w, ziel, namen)
    else:
        letzter = pfad.replace("[]", "").rsplit(".", 1)[-1]
        if letzter in ("name", "subType", "type", "alarmCode", "eventType") and isinstance(wert, (str, int)):
            liste = namen.setdefault(pfad, [])
            if str(wert) not in liste and len(liste) < NAMEN_MAX:
                liste.append(str(wert))
        if pfad not in ziel:
            ziel[pfad] = "…" if _VERDECKT.search(letzter) else str(wert)[:60]


def felder(daten: Any) -> dict[str, Any]:
    """Je Datenart: Anzahl, Feldnamen mit Beispiel, bei Namens-Feldern alle vorkommenden Werte."""
    if not isinstance(daten, dict):
        return {"hinweis": "unerwartete Antwort: " + type(daten).__name__}
    aus: dict[str, Any] = {}
    for art, wert in daten.items():
        ziel: dict[str, Any] = {}
        namen: dict[str, list[str]] = {}
        _eintragen("", wert, ziel, namen)
        aus[str(art)] = {
            "anzahl": len(wert) if isinstance(wert, list) else 1,
            "felder": {k.removeprefix("[]."): v for k, v in ziel.items()},
            **({"werte": {k.removeprefix("[]."): v for k, v in namen.items()}} if namen else {}),
        }
    return aus
