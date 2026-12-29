"""Pumpenbatterie: letzter Wechsel und geschätzter Stand – reines Python ohne Home Assistant.

YourLoops überträgt weder Ladestand noch Wechsel, nur die Meldung 51001 „Pumpenbatterie leer“. Der Wechsel wird
deshalb eingetragen (Karte oder Dienst yourloops.batterie). Der Stand ist eine Schätzung aus der Zeit seit dem
Wechsel und der üblichen Laufzeit der bisherigen Batterien, keine Messung.
"""

from __future__ import annotations

import datetime
from statistics import median
from typing import Any

CODE_LEER = "51001"
# So lange nach der Meldung gilt die Batterie ohne eingetragenen Wechsel als leer; danach wird angenommen, dass
# sie kurz nach der Meldung gewechselt wurde (ohne Batterie läuft die Pumpe nicht weiter).
LEER_STUNDEN = 12
LAUFZEIT_TAGE = (3, 120)  # kürzere und längere Abstände zählen nicht (Fehlkontakt, verpasste Meldung)
LAUFZEITEN = 5  # Median der letzten … Batterien
AUFHEBEN = 60  # so viele eingetragene Wechsel bleiben

_STUNDEN = datetime.timedelta(hours=LEER_STUNDEN)


def _zeit(text: Any) -> datetime.datetime | None:
    try:
        t = datetime.datetime.fromisoformat(str(text).strip().replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else t.replace(tzinfo=datetime.UTC)


def _iso(t: datetime.datetime) -> str:
    return t.astimezone(datetime.UTC).isoformat(timespec="seconds")


def _eingetragen(ablage: Any) -> list[datetime.datetime]:
    liste = ablage.get("wechsel") if isinstance(ablage, dict) else None
    return sorted(t for t in (_zeit(x) for x in liste or []) if t)


def stand(archiv: dict[str, Any], ablage: Any, jetzt: datetime.datetime) -> dict[str, Any]:
    """Sensorwert „pumpenbatterie“: geschätzter Stand in Prozent, dazu Wechsel, Meldung und Laufzeit."""
    meldungen = sorted(
        t for t in (_zeit(e.get("t")) for e in archiv.values() if str(e.get("code")) == CODE_LEER) if t and t <= jetzt
    )
    eingetragen = [t for t in _eingetragen(ablage) if t <= jetzt]
    wechsel = [(t, False) for t in eingetragen]
    offen = False
    for i, t in enumerate(meldungen):
        if any(t <= w <= t + _STUNDEN for w in eingetragen):
            continue
        if jetzt - t < _STUNDEN:
            offen = True
        elif i + 1 == len(meldungen) or meldungen[i + 1] - t >= _STUNDEN:  # mehrere kurz nacheinander = eine
            wechsel.append((t, True))
    wechsel.sort()
    # Dauer jeder Batterie bis zum nächsten Wechsel bzw. bis zur offenen Meldung
    enden = [t for t, _a in wechsel[1:]] + ([meldungen[-1]] if offen else [])
    tage = [(e - w[0]).total_seconds() / 86400 for w, e in zip(wechsel, enden, strict=False)]
    tage = [d for d in tage if LAUFZEIT_TAGE[0] <= d <= LAUFZEIT_TAGE[1]][-LAUFZEITEN:]
    haelt = median(tage) if tage else None
    erg: dict[str, Any] = {
        "wert": None,
        "leer": offen,
        "leer_gemeldet": _iso(meldungen[-1]) if meldungen else None,
        "gewechselt": _iso(wechsel[-1][0]) if wechsel else None,
        "wechsel_angenommen": wechsel[-1][1] if wechsel else None,
        "haelt_tage": round(haelt) if haelt else None,
        "leer_etwa": None,
        "batterien_gezaehlt": len(tage),
    }
    if offen:
        erg["wert"] = 0
    elif wechsel and haelt:
        ende = wechsel[-1][0] + datetime.timedelta(days=haelt)
        erg["leer_etwa"] = _iso(ende)
        erg["wert"] = max(0, min(100, round((ende - jetzt).total_seconds() / 864 / haelt)))
    return erg


def eintragen(ablage: Any, zeit: Any, jetzt: datetime.datetime, zone: datetime.tzinfo) -> dict[str, Any]:
    """Wechsel eintragen (ohne Zeit: jetzt). Liegt schon einer weniger als 12 Stunden daneben, wird er berichtigt."""
    if zeit in (None, ""):
        t: datetime.datetime | None = jetzt
    else:
        try:
            t = datetime.datetime.fromisoformat(str(zeit).strip().replace("Z", "+00:00"))
        except ValueError:
            return {"ok": False, "text": "Zeitpunkt nicht verstanden"}
        if t.tzinfo is None:
            t = t.replace(tzinfo=zone)
    if t > jetzt + datetime.timedelta(minutes=1):
        return {"ok": False, "text": "Der Zeitpunkt liegt in der Zukunft"}
    if jetzt - t > datetime.timedelta(days=LAUFZEIT_TAGE[1]):
        return {"ok": False, "text": "Der Zeitpunkt liegt zu weit zurück"}
    t = min(t, jetzt)
    andere = [w for w in _eingetragen(ablage) if abs(w - t) >= _STUNDEN]
    wechsel = sorted([*andere, t])[-AUFHEBEN:]
    lokal = t.astimezone(zone)
    return {
        "ok": True,
        "text": f"Wechsel am {lokal:%d.%m.%Y} um {lokal:%H:%M} Uhr",
        "ablage": {"wechsel": [_iso(w) for w in wechsel]},
    }


def zuruecknehmen(ablage: Any) -> dict[str, Any]:
    """Den jüngsten eingetragenen Wechsel wieder entfernen."""
    wechsel = _eingetragen(ablage)
    if not wechsel:
        return {"ok": False, "text": "Kein Wechsel eingetragen"}
    return {"ok": True, "text": "Eintrag entfernt", "ablage": {"wechsel": [_iso(w) for w in wechsel[:-1]]}}
