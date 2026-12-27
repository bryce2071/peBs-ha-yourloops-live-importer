"""Vergleich zweier Zeiträume (Dienst yourloops.vergleich, Karte „peBs YourLoops Vergleich“).

Grundlage sind die Zuckerwerte aus Nightscout – für beide Zeiträume dieselbe Quelle und dieselbe Rechnung, auch für
die Zeit vor dem DBLG1. Hier steht nur die Rechnung (ohne Home Assistant und ohne Netz), laden und speichern macht
``kern.py``. Je Tag bleibt eine Stundentabelle in ``vergleich_tage.json``, damit alte Tage nicht neu geladen werden:
``h[stunde] = [Anzahl, <54, 54–69, 70–180, 181–250, >250, Summe, Summe der Quadrate]`` oder ``None``.
"""

from __future__ import annotations

from collections.abc import Iterable
import datetime
import math
import random
from typing import Any
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

FORMAT = 1
BLOCK_TAGE = 7  # Tage je Nightscout-Abruf
MAX_WERTE = 20000  # je Abruf (7 Tage haben bei einem Wert alle 5 min rund 2.000)
MIN_WERTE_TAG = 200  # von 288 – Tage mit weniger Werten zählen nicht (bei Uhrzeit-Auswahl anteilig)
MAX_SPANNE = 1100  # Tage vom frühesten Anfang bis zum spätesten Ende
FERTIG_NACH = 3  # Tage; danach gilt ein Tag mit genug Werten als vollständig
NACHSEHEN_BIS = 60  # so lange wird bei lückenhaften Tagen noch einmal nachgesehen
WENIG_TAGE = 14
MAX_GESPEICHERT = 200
MAX_PAPIERKORB = 20
RUNDEN = 1000


class Eingabefehler(ValueError):
    """Verständlicher Text für die Karte."""


def _tag(text: Any, name: str) -> datetime.date:
    try:
        return datetime.date.fromisoformat(str(text or "").strip()[:10])
    except ValueError:
        raise Eingabefehler(f"{name}: Bitte ein Datum wählen.") from None


def spanne(von: datetime.date, bis: datetime.date) -> list[str]:
    return [(von + datetime.timedelta(days=i)).isoformat() for i in range((bis - von).days + 1)]


def _auswahl(werte: Any, hoechst: int, name: str) -> list[int]:
    try:
        aus = sorted({int(w) for w in werte or []})
    except (TypeError, ValueError):
        raise Eingabefehler(f"{name}: ungültige Auswahl.") from None
    if any(w < 0 or w > hoechst for w in aus):
        raise Eingabefehler(f"{name}: ungültige Auswahl.")
    return [] if len(aus) == hoechst + 1 else aus


def auftrag(d: dict[str, Any], heute: datetime.date) -> dict[str, Any]:
    """Eingaben prüfen und vereinheitlichen. Leere Auswahl bei Stunden/Wochentagen heißt „alle“."""
    aus: dict[str, Any] = {}
    for k, name in (("a", "Zeitraum A"), ("b", "Zeitraum B")):
        von, bis = _tag(d.get(f"{k}_von"), f"{name}, von"), _tag(d.get(f"{k}_bis"), f"{name}, bis")
        if bis < von:
            raise Eingabefehler(f"{name}: Das Ende liegt vor dem Anfang.")
        if von > heute:
            raise Eingabefehler(f"{name}: Der Zeitraum liegt in der Zukunft.")
        aus[k] = {
            "von": von.isoformat(),
            "bis": min(bis, heute).isoformat(),
            "name": str(d.get(f"{k}_name") or "").strip()[:40] or name,
        }
    if aus["a"]["von"] <= aus["b"]["bis"] and aus["b"]["von"] <= aus["a"]["bis"]:
        raise Eingabefehler("Die beiden Zeiträume überschneiden sich.")
    von, bis = grenzen(aus)
    if (bis - von).days >= MAX_SPANNE:
        raise Eingabefehler("Die Zeiträume liegen zu weit auseinander (höchstens drei Jahre).")
    aus["stunden"] = _auswahl(d.get("stunden"), 23, "Uhrzeit")
    aus["wochentage"] = _auswahl(d.get("wochentage"), 6, "Wochentage")
    ohne = []
    for e in d.get("ohne") or []:
        if not isinstance(e, dict):
            raise Eingabefehler("Tage auslassen: ungültige Angabe.")
        v = _tag(e.get("von"), "Tage auslassen")
        b = _tag(e.get("bis") or e.get("von"), "Tage auslassen")
        if b < v:
            raise Eingabefehler("Tage auslassen: Das Ende liegt vor dem Anfang.")
        ohne.append({"von": v.isoformat(), "bis": b.isoformat(), "grund": str(e.get("grund") or "").strip()[:60]})
    aus["ohne"] = sorted(ohne, key=lambda e: (e["von"], e["bis"]))[:50]
    aus["name"] = str(d.get("name") or "").strip()[:80] or f"{aus['a']['name']} und {aus['b']['name']}"
    return aus


def grenzen(a: dict[str, Any]) -> tuple[datetime.date, datetime.date]:
    werte = [datetime.date.fromisoformat(a[k][x]) for k in ("a", "b") for x in ("von", "bis")]
    return min(werte), max(werte)


def _kennung(a: dict[str, Any]) -> tuple[Any, ...]:
    """Woran eine wiederholte Auswertung erkannt wird: Zeiträume und Eingrenzung, nicht die Namen."""
    return (
        *(a[k][x] for k in ("a", "b") for x in ("von", "bis")),
        tuple(a["stunden"]),
        tuple(a["wochentage"]),
        tuple((e["von"], e["bis"]) for e in a["ohne"]),
    )


# ---------------------------------------------------------------------- Tage aus Nightscout


def fehlende(tage: dict[str, Any], von: datetime.date, bis: datetime.date, heute: datetime.date) -> list[list[str]]:
    """Blöcke [erster, letzter Tag], die noch zu laden sind."""
    offen = []
    for t in spanne(von, bis):
        alter = (heute - datetime.date.fromisoformat(t)).days
        n = sum(x[0] for x in (tage.get(t) or {}).get("h") or [] if x)
        if t not in tage or alter < FERTIG_NACH or (n < MIN_WERTE_TAG and alter < NACHSEHEN_BIS):
            offen.append(t)
    bloecke: list[list[str]] = []
    for t in offen:
        d = datetime.date.fromisoformat(t)
        if bloecke and (d - datetime.date.fromisoformat(bloecke[-1][0])).days < BLOCK_TAGE:
            bloecke[-1][1] = t
        else:
            bloecke.append([t, t])
    return bloecke


def pfad(von: str, bis: str, zone: str) -> str:
    tz = ZoneInfo(zone)
    a = datetime.datetime.combine(datetime.date.fromisoformat(von), datetime.time(), tz)
    b = datetime.datetime.combine(datetime.date.fromisoformat(bis) + datetime.timedelta(days=1), datetime.time(), tz)
    return "/api/v1/entries/sgv.json?" + urlencode(
        {
            "find[date][$gte]": int(a.timestamp() * 1000),
            "find[date][$lt]": int(b.timestamp() * 1000),
            "count": MAX_WERTE,
        }
    )


def tage_bilden(liste: list[Any], von: str, bis: str, zone: str) -> dict[str, Any]:
    """Werte eines Blocks in Stundentabellen. Mehrere Werte im selben 5-Minuten-Raster zählen als einer (Mittel)."""
    tz = ZoneInfo(zone)
    raster: dict[int, list[float]] = {}
    quelle: dict[int, str] = {}
    for e in liste:
        if not isinstance(e, dict):
            continue
        v, t = e.get("sgv"), e.get("date")
        if isinstance(v, bool) or not isinstance(v, int | float) or not isinstance(t, int | float) or not 39 <= v <= 500:
            continue
        k = int(t // 300000)
        raster.setdefault(k, []).append(float(v))
        quelle[k] = str(e.get("device") or "unbekannt")[:40]
    tage: dict[str, Any] = {
        t: {"h": [None] * 24, "q": {}}
        for t in spanne(datetime.date.fromisoformat(von), datetime.date.fromisoformat(bis))
    }
    for k, werte in raster.items():
        z = datetime.datetime.fromtimestamp(k * 300, tz)
        tag = tage.get(z.date().isoformat())
        if tag is None:
            continue
        v = sum(werte) / len(werte)
        x = tag["h"][z.hour]
        if x is None:
            x = tag["h"][z.hour] = [0] * 8
        x[0] += 1
        x[1 if v < 54 else 2 if v < 70 else 3 if v <= 180 else 4 if v <= 250 else 5] += 1
        x[6] = round(x[6] + v, 1)
        x[7] = round(x[7] + v * v, 1)
        tag["q"][quelle[k]] = tag["q"].get(quelle[k], 0) + 1
    return tage


# ---------------------------------------------------------------------- Rechnung


def _summe(zeilen: Iterable[list[float] | None]) -> list[float]:
    s = [0.0] * 8
    for x in zeilen:
        if x:
            for i in range(8):
                s[i] += x[i]
    return s


def _werte(s: list[float]) -> dict[str, Any]:
    n = s[0]
    if not n:
        return {}
    mittel = s[6] / n
    sd = math.sqrt(max(s[7] / n - mittel * mittel, 0))
    p = [100 * x / n for x in s[1:6]]
    return {
        "bereiche": [round(x, 1) for x in p],
        "ziel": round(p[2], 1),
        "unter70": round(p[0] + p[1], 1),
        "unter54": round(p[0], 1),
        "ueber180": round(p[3] + p[4], 1),
        "ueber250": round(p[4], 1),
        "mittel": round(mittel),
        "gmi": round(3.31 + 0.02392 * mittel, 1),
        "cv": round(100 * sd / mittel, 1),
    }


def _gueltige(tage: dict[str, Any], liste: list[str], a: dict[str, Any]) -> tuple[dict[str, list[float]], int]:
    """Tage mit genug Werten (Summe über die gewählten Stunden) und Zahl der gewählten Tage."""
    stunden = a["stunden"] or list(range(24))
    ohne = {t for t in liste for e in a["ohne"] if e["von"] <= t <= e["bis"]}
    wt = set(a["wochentage"])
    gewaehlt = [t for t in liste if t not in ohne and (not wt or datetime.date.fromisoformat(t).weekday() in wt)]
    grenze = math.ceil(len(stunden) * MIN_WERTE_TAG / 24)
    aus = {}
    for t in gewaehlt:
        h = (tage.get(t) or {}).get("h") or []
        s = _summe(h[i] for i in stunden if i < len(h))
        if s[0] >= grenze:
            aus[t] = s
    return aus, len(gewaehlt)


def _unterschied(
    a: dict[str, list[float]], b: dict[str, list[float]], felder: tuple[int, ...]
) -> dict[str, Any]:
    """B minus A in Prozentpunkten mit 95-%-Spanne (ganze Wochen neu gezogen, weil Nachbartage zusammenhängen)."""

    def wochen(d: dict[str, list[float]]) -> list[tuple[float, float]]:
        w: dict[Any, list[float]] = {}
        for t, s in d.items():
            x = w.setdefault(datetime.date.fromisoformat(t).isocalendar()[:2], [0.0, 0.0])
            x[0] += sum(s[i] for i in felder)
            x[1] += s[0]
        return [(x[0], x[1]) for x in w.values()]

    def anteil(x: list[tuple[float, float]]) -> float:
        return 100 * sum(y[0] for y in x) / sum(y[1] for y in x)

    wa, wb = wochen(a), wochen(b)
    diff = anteil(wb) - anteil(wa)
    if len(wa) < 3 or len(wb) < 3:
        return {"diff": round(diff, 1), "von": None, "bis": None, "sicher": False}
    zufall = random.Random(1)  # noqa: S311 – keine Sicherheitsfunktion, gleiche Eingabe = gleiches Ergebnis
    zieh = sorted(
        anteil(zufall.choices(wb, k=len(wb))) - anteil(zufall.choices(wa, k=len(wa))) for _ in range(RUNDEN)
    )
    u, o = zieh[int(RUNDEN * 0.025)], zieh[int(RUNDEN * 0.975) - 1]
    return {"diff": round(diff, 1), "von": round(u, 1), "bis": round(o, 1), "sicher": u > 0 or o < 0}


def auswerten(tage: dict[str, Any], a: dict[str, Any]) -> dict[str, Any]:
    """Ergebnis für beide Zeiträume: Kennzahlen, Unterschied, Tagesprofil und Monate dazwischen."""
    teile, gueltig = {}, {}
    for k in ("a", "b"):
        liste = spanne(datetime.date.fromisoformat(a[k]["von"]), datetime.date.fromisoformat(a[k]["bis"]))
        gueltig[k], gewaehlt = _gueltige(tage, liste, a)
        if not gueltig[k]:
            raise Eingabefehler(f"{a[k]['name']}: Für diese Auswahl gibt es in Nightscout keine Tage mit genug Werten.")
        q: dict[str, int] = {}
        profil = []
        for t in gueltig[k]:
            for name, n in (tage[t].get("q") or {}).items():
                q[name] = q.get(name, 0) + n
        for h in range(24):
            s = _summe(tage[t]["h"][h] for t in gueltig[k])
            profil.append(round(s[6] / s[0]) if s[0] and (not a["stunden"] or h in a["stunden"]) else None)
        teile[k] = {
            **_werte(_summe(gueltig[k].values())),
            "tage": len(gueltig[k]),
            "tage_gewaehlt": gewaehlt,
            "profil": profil,
            "quellen": [n for n, x in sorted(q.items(), key=lambda e: -e[1]) if x >= 0.1 * sum(q.values())],
        }
    monate: dict[str, dict[str, Any]] = {}
    von, bis = grenzen(a)
    for t, s in _gueltige(tage, spanne(von, bis), a)[0].items():
        m = monate.setdefault(t[:7], {"s": [], "a": 0, "b": 0})
        m["s"].append(s)
        for k in ("a", "b"):
            m[k] += t in gueltig[k]
    unterschied = {
        "ziel": _unterschied(gueltig["a"], gueltig["b"], (3,)),
        "unter70": _unterschied(gueltig["a"], gueltig["b"], (1, 2)),
        "ueber180": _unterschied(gueltig["a"], gueltig["b"], (4, 5)),
    }
    return {
        "a": teile["a"],
        "b": teile["b"],
        "unterschied": unterschied,
        "wenig": min(teile["a"]["tage"], teile["b"]["tage"]) < WENIG_TAGE,
        "monate": [
            {
                "monat": k,
                "tage": len(m["s"]),
                "gruppe": "a" if m["a"] * 2 > len(m["s"]) else "b" if m["b"] * 2 > len(m["s"]) else "",
                **{x: w for x, w in _werte(_summe(m["s"])).items() if x in ("ziel", "unter70", "ueber180", "mittel")},
            }
            for k, m in sorted(monate.items())
        ],
    }


# ---------------------------------------------------------------------- Gespeicherte Auswertungen


def ablegen(
    daten: dict[str, Any], a: dict[str, Any], ergebnis: dict[str, Any], kennung: str, jetzt: str
) -> tuple[dict[str, Any], str, bool]:
    """Neue Auswertung vorn einreihen. Gleiche Zeiträume und Eingrenzung: die vorhandene wird aufgefrischt."""
    liste = list(daten.get("auswertungen") or [])
    alt = next((e for e in liste if _kennung(e["auftrag"]) == _kennung(a)), None)
    neu = {"id": alt["id"] if alt else kennung, "erstellt": jetzt, "auftrag": a, "ergebnis": ergebnis}
    liste = [neu, *(e for e in liste if e is not alt)][:MAX_GESPEICHERT]
    return {**daten, "auswertungen": liste}, neu["id"], alt is not None


def loeschen(daten: dict[str, Any], kennung: str) -> dict[str, Any]:
    liste = list(daten.get("auswertungen") or [])
    weg = [e for e in liste if e["id"] == kennung]
    if not weg:
        raise Eingabefehler("Diese Auswertung gibt es nicht mehr.")
    return {
        **daten,
        "auswertungen": [e for e in liste if e["id"] != kennung],
        "papierkorb": [*weg, *(daten.get("papierkorb") or [])][:MAX_PAPIERKORB],
    }


def zurueckholen(daten: dict[str, Any], kennung: str) -> dict[str, Any]:
    korb = list(daten.get("papierkorb") or [])
    da = [e for e in korb if e["id"] == kennung]
    if not da:
        raise Eingabefehler("Diese Auswertung liegt nicht mehr im Papierkorb.")
    liste = sorted([*da, *(daten.get("auswertungen") or [])], key=lambda e: e["erstellt"], reverse=True)
    return {**daten, "auswertungen": liste, "papierkorb": [e for e in korb if e["id"] != kennung]}
