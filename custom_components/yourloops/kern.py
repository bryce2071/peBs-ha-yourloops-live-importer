"""Kern der Integration: Anmeldung mit Sperrschutz und E-Mail-Code, Abruf alle 5 Minuten, Tageswerte und
Langzeitstatistik, Sensorwerte, Nightscout, Reservoir-Eingaben und Dienste.

Ablauf und Regeln 1:1 wie in der Pyscript-Fassung 2.2.0 (pyscript/yourloops.py), mit denselben Dateien unter
``<config>/yourloops/``. Statt MQTT hält der Kern die Werte selbst (``werte``) und meldet Änderungen per
Dispatcher an die Entitäten. Unterschiede zur Pyscript-Fassung:
- Zugangsdaten stehen in der Integration (Einrichtung/Optionen) statt in secrets.yaml.
- Benachrichtigungen, Dashboard-Seite und Nightscout sind Optionen statt Konstanten im Code.
- Läuft ein Abruf noch, fällt der nächste 5-Minuten-Takt aus (statt den laufenden abzubrechen).
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Coroutine
import datetime
import hashlib
import json
import logging
import re
import time
from typing import Any
import uuid

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.util import dt as dt_util

from . import archiv, batterie, diagnose, logik, loop_alarm, netz, speicher, vergleich
from .beschreibung import PARAMETER, SENSOREN
from .const import (
    AKTION_CODE,
    AKTION_NEU,
    ANMELDEN_AB_STUNDE,
    ANMELDEN_BIS_STUNDE,
    BLOCK_TAGE,
    CODE_GUELTIG_MIN,
    CONF_EMAIL,
    CONF_PASSWORT,
    DATEN_MAX_STUNDEN,
    DOMAIN,
    ERSTER_ABRUF_STUNDEN,
    FENSTER_STUNDEN,
    GERAET_ID,
    GLUKOSE_GUELTIG_GRENZEN,
    GLUKOSE_GUELTIG_MIN,
    HERSTELLER,
    KONF,
    MAX_BLOECKE,
    MAX_CODE_VERSUCHE,
    MAX_RUECKBLICK_TAGE,
    MODELL,
    NAME,
    OPT_DASHBOARD,
    OPT_MELDEN,
    OPT_NS_AKTIV,
    OPT_NS_TOKEN,
    OPT_NS_URL,
    ORDNER,
    RUECKBLICK_TAGE,
    SIGNAL_PARAMETER,
    SIGNAL_WERTE,
    STANDARD,
    START_VERZOEGERUNG_S,
    TAGE_FORMAT,
    VERSION,
)

_LOGGER = logging.getLogger(__name__)

KNOPF_CODE = [{"action": AKTION_CODE, "title": "Code eingeben", "behavior": "textInput"}]
KNOPF_NEU = [{"action": AKTION_NEU, "title": "Neuen Code anfordern"}]
# Eingabefelder nach jeder Eingabe neu setzen (zeigen sonst den getippten Wert statt der Schätzung)
EINGABEFELDER = ("reservoir_korrektur", "reservoir_fuellmenge")


def geraet_suchen(register: Any, kennung: tuple[str, str]) -> Any:
    """Gerät mit dieser Kennung in der Geräteliste von Home Assistant.

    Die Liste wird durchlaufen und nicht wie ein Wörterbuch gelesen: ``devices.values()`` ist veraltet und fällt
    mit Home Assistant 2027.9 weg, ``async_get_device`` ist seit 2026 veraltet. Neuere Versionen liefern beim
    Durchlaufen die Geräte selbst, ältere die Geräte-IDs – beides geht.
    """
    for eintrag in list(register.devices):
        geraet = register.async_get(eintrag) if isinstance(eintrag, str) else eintrag
        if geraet is not None and kennung in geraet.identifiers:
            return geraet
    return None


def _hash(*teile: Any) -> str:
    return hashlib.sha256("\x1f".join([str(t) for t in teile]).encode("utf-8")).hexdigest()[:24]


def _jwt_inhalt(token: str) -> dict[str, Any]:
    import base64  # noqa: PLC0415

    try:
        teil = token.split(".")[1]
        teil += "=" * (-len(teil) % 4)
        return json.loads(base64.urlsafe_b64decode(teil.encode()).decode("utf-8"))
    except Exception:  # noqa: BLE001
        return {}


def _iso_utc(t: datetime.datetime) -> str:
    return t.astimezone(datetime.UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def _utc_jetzt() -> str:
    return dt_util.utcnow().isoformat()


def _jetzt_iso() -> str:
    return dt_util.now().isoformat(timespec="seconds")


def _vergleich(wert: Any, attr: dict[str, Any]) -> list[str]:
    """Wie die Pyscript-Fassung: gesendet wurde nur, was sich als Text geändert hat."""
    return ["None" if wert is None else str(wert), json.dumps(attr, ensure_ascii=False, default=str, sort_keys=True)]


class YourLoopsKern:
    """Hält Zugang, Werte und Zeitplan; die Entitäten lesen ``werte`` und ``status_*``."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.opt: dict[str, Any] = {**STANDARD, **dict(entry.options or {})}
        self.ordner = hass.config.path(ORDNER)
        self.zone = str(hass.config.time_zone or "Europe/Berlin")
        # Schlüssel → {"wert", "attr", "seit"} (seit = Zeitpunkt der letzten Änderung, für „nicht verfügbar“)
        self.werte: dict[str, dict[str, Any]] = {}
        self._vergleiche: dict[str, list[str]] = {}
        self.status_wert: str | None = None
        self.status_attr: dict[str, Any] = {}
        self.parameter: dict[str, dict[str, Any]] = {}  # einst_<name> → Beschreibung (Sensoren nach Bedarf)
        self.sw_version: str | None = None
        self.glukose_gueltig_min = GLUKOSE_GUELTIG_MIN  # so alt darf die Messung höchstens sein (anzeige.json)
        self._token: dict[str, Any] | None = None
        self._spur: str | None = None
        self._ns_ok: bool | None = None
        self._tage: dict[str, Any] | None = None
        self._status_attr_letzt: dict[str, Any] = {}
        self._abruf_sperre = asyncio.Lock()
        self._tage_sperre = asyncio.Lock()
        self._token_sperre = asyncio.Lock()
        self._code_sperre = asyncio.Lock()
        self._anmelden_sperre = asyncio.Lock()
        self._reservoir_sperre = asyncio.Lock()
        self._archiv: dict[str, Any] | None = None
        self._archiv_sperre = asyncio.Lock()
        self._batterie_sperre = asyncio.Lock()
        self._vergleich_sperre = asyncio.Lock()
        self._vergleich_lauf: dict[str, Any] | None = None  # Stand der laufenden bzw. letzten Auswertung
        self._loop_alarm: dict[str, Any] | None = None  # {"einst": …, "lauf": …} aus loop_alarm.json
        self._loop_sperre = asyncio.Lock()
        self._loop_bekannt = False  # erst nach dem ersten echten Abruf, nicht mit dem Stand von vor dem Neustart
        self._abmelden: list[Callable[[], None]] = []
        self._gestoppt = False

    # ------------------------------------------------------------------ Start und Stopp

    async def async_vorbereiten(self) -> None:
        """Bekannte Parameter (für die Sensoren) und DBLG1-Software (für das Gerät) aus den Dateien."""
        ein = await self._json("einstellungen.json", {})
        for e in ein.get("entdecken") or []:
            if isinstance(e, dict) and str(e.get("key") or "").startswith("einst_"):
                self.parameter[e["key"]] = e
        self.sw_version = self._sw_version(ein, await self._zustand())
        anzeige = await self._json("anzeige.json", {})
        self._glukose_gueltig(anzeige.get("glukose_gueltig_min") if isinstance(anzeige, dict) else None)

    async def async_start(self) -> None:
        """Nach dem Anlegen der Entitäten: Zeitplan, Push-Antworten, sofort Info/Zeitwerte, Abruf nach 30 s."""
        self._abmelden.append(async_track_time_change(self.hass, self._takt, minute="/5", second=0))
        self._abmelden.append(async_track_time_change(self.hass, self._loop_takt, second=40))
        self._abmelden.append(self.hass.bus.async_listen("mobile_app_notification_action", self._push_antwort))
        await self._info_sensoren()
        await self._zeit_sensoren()
        self._abmelden.append(async_call_later(self.hass, START_VERZOEGERUNG_S, self._start_abruf))

    @callback
    def async_stop(self) -> None:
        self._gestoppt = True
        while self._abmelden:
            self._abmelden.pop()()

    def _hintergrund(self, ziel: Coroutine[Any, Any, Any], name: str) -> None:
        if self._gestoppt:
            ziel.close()
            return
        self.entry.async_create_background_task(self.hass, ziel, f"{DOMAIN}_{name}")

    async def _start_abruf(self, _jetzt: Any = None) -> None:
        async with self._abruf_sperre:
            erg = await self._abruf("start", erzwingen=True)
        if isinstance(erg, dict) and erg.get("ergebnis") == "ok":
            self._hintergrund(self._tage_pflegen(), "tage")

    async def _takt(self, _jetzt: Any = None) -> None:
        if not self._abruf_sperre.locked():
            async with self._abruf_sperre:
                erg = await self._abruf("takt")
            if isinstance(erg, dict) and erg.get("ergebnis") == "ok":
                self._hintergrund(self._tage_pflegen(), "tage")
        await self._zeit_sensoren()

    # ------------------------------------------------------------------ Dateien und Executor

    async def _json(self, name: str, standard: Any) -> Any:
        return await self.hass.async_add_executor_job(speicher.json_lesen, self.ordner, name, standard)

    async def _json_schreiben(self, name: str, daten: Any) -> None:
        await self.hass.async_add_executor_job(speicher.json_schreiben, self.ordner, name, daten)

    async def _json_loeschen(self, name: str) -> None:
        await self.hass.async_add_executor_job(speicher.json_loeschen, self.ordner, name)

    async def _zustand(self) -> dict[str, Any]:
        z = await self._json("zustand.json", {})
        return z if isinstance(z, dict) else {}

    async def _kern(self, aktion: str, a: dict[str, Any]) -> dict[str, Any]:
        return await self.hass.async_add_executor_job(logik.kern, aktion, a)

    async def _api(self, s: dict[str, Any], pfad: str, params: dict[str, Any] | None) -> dict[str, Any]:
        return await self.hass.async_add_executor_job(netz.api_get, s["token"], pfad, params, s["spur"], KONF)

    async def _auth(self, aktion: str, a: dict[str, Any]) -> dict[str, Any]:
        return await self.hass.async_add_executor_job(netz.auth, aktion, a, KONF)

    async def _ns(self, basis: str, token: str, methode: str, pfad: str, daten: Any = None) -> dict[str, Any]:
        return await self.hass.async_add_executor_job(netz.ns, basis, token, methode, pfad, daten)

    async def _ereignisse_mischen(self, neu: dict[str, Any] | None) -> dict[str, Any]:
        return await self.hass.async_add_executor_job(speicher.ereignisse_mischen, self.ordner, neu)

    async def _archivieren(
        self, eintraege: dict[str, Any], zeiten: list[list[str]] | None = None, geraet: dict[str, Any] | None = None
    ) -> None:
        """Meldungen und Wechsel dauerhaft in archiv.json sammeln (für yourloops.meldungen und die Karte)."""
        async with self._archiv_sperre:
            if self._archiv is None:
                alt = await self._json("archiv.json", {})
                self._archiv = alt if isinstance(alt, dict) else {}
            neu = await self.hass.async_add_executor_job(
                archiv.mischen, self._archiv, eintraege, zeiten or [], geraet or {}, _utc_jetzt()
            )
            if neu != self._archiv:
                await self._json_schreiben("archiv.json", neu)
                self._archiv = neu

    # ------------------------------------------------------------------ Werte für die Entitäten

    def _sensoren_setzen(self, werte: dict[str, Any] | None, immer: tuple[str, ...] = ()) -> None:
        """Wie die MQTT-Übertragung der Pyscript-Fassung: nur was sich geändert hat.

        Fehlt ein Wert (None), bleibt der alte; {"wert": None} macht den Sensor „unbekannt“.
        """
        geaendert: set[str] = set()
        jetzt = dt_util.utcnow().timestamp()
        if (werte or {}).get("loop_aktiv"):
            self._loop_bekannt = True
        for key, w in (werte or {}).items():
            if key == "status" or w is None or (key not in SENSOREN and not key.startswith("einst_")):
                continue
            attr: dict[str, Any] = {}
            if isinstance(w, dict):
                attr = {k2: v2 for k2, v2 in w.items() if k2 != "wert"}
                w = w.get("wert")
            vergleich = _vergleich(w, attr)
            if self._vergleiche.get(key) != vergleich or key in immer:
                if self._vergleiche.get(key) != vergleich:
                    self.werte[key] = {"wert": w, "attr": attr, "seit": jetzt}
                self._vergleiche[key] = vergleich
                geaendert.add(key)
        if geaendert:
            async_dispatcher_send(self.hass, SIGNAL_WERTE, geaendert)

    def _glukose_gueltig(self, minuten: Any) -> None:
        """Frist übernehmen (in den Grenzen) und in der Zahlen-Entität zeigen; Unsinn lässt sie, wie sie ist."""
        try:
            self.glukose_gueltig_min = min(max(int(minuten), GLUKOSE_GUELTIG_GRENZEN[0]), GLUKOSE_GUELTIG_GRENZEN[1])
        except (TypeError, ValueError):
            pass
        self._sensoren_setzen({"glukose_gueltig": self.glukose_gueltig_min}, immer=("glukose_gueltig",))

    async def glukose_gueltig_setzen(self, minuten: Any) -> None:
        """Eingabe aus ``number.yourloops_glukose_gueltig``: dauerhaft ablegen, der Glukose-Sensor prüft sofort neu."""
        self._glukose_gueltig(minuten)
        await self._json_schreiben("anzeige.json", {"glukose_gueltig_min": self.glukose_gueltig_min})

    @callback
    def wert_wiederherstellen(self, key: str, wert: Any, attr: dict[str, Any], seit: float) -> None:
        """Letzten Stand einer Entität nach dem Start übernehmen (wie die retained MQTT-Werte)."""
        if key in self.werte:
            return
        self.werte[key] = {"wert": wert, "attr": attr, "seit": seit}
        self._vergleiche[key] = _vergleich(wert, attr)

    @callback
    def status_wiederherstellen(self, wert: str, attr: dict[str, Any]) -> None:
        if self.status_wert is None:
            self.status_wert = wert
            self.status_attr = dict(attr)

    def _status(self, wert: Any, **attr: Any) -> None:
        alt = dict(self.status_attr)
        alt.update(attr)
        alt["aktualisiert"] = _jetzt_iso()
        self.status_wert = str(wert)
        self.status_attr = alt
        async_dispatcher_send(self.hass, SIGNAL_WERTE, {"status"})

    def _status_attr(self, **attr: Any) -> None:
        if all(self._status_attr_letzt.get(k) == v for k, v in attr.items()):
            return
        self._status_attr_letzt.update(attr)
        self._status(self.status_wert or "ok", **attr)

    def _status_aus(self, r: dict[str, Any]) -> None:
        e = r.get("ergebnis")
        wert = {
            "code_noetig": "code_noetig",
            "anmeldung_noetig": "anmeldung_noetig",
            "keine_zugangsdaten": "keine_zugangsdaten",
            "gesperrt_lokal": "anmeldung_fehlgeschlagen",
            "abgelehnt": "anmeldung_fehlgeschlagen",
            "captcha": "anmeldung_fehlgeschlagen",
            "gesperrt": "anmeldung_fehlgeschlagen",
            "unerwartet": "anmeldung_fehlgeschlagen",
        }.get(str(e), "fehler")
        self._status(wert, fehler=r.get("text"))

    # ------------------------------------------------------------------ Gerät und Parameter-Sensoren

    def geraet_info(self) -> DeviceInfo:
        # Alles beim Anlegen angeben: nachträgliches Setzen mit eckigen Klammern entfällt mit Home Assistant 2027.12
        version = {"sw_version": self.sw_version} if self.sw_version else {}
        return DeviceInfo(identifiers={(DOMAIN, GERAET_ID)}, name=NAME, manufacturer=HERSTELLER, model=MODELL, **version)

    @staticmethod
    def _sw_version(ein: dict[str, Any] | None, z: dict[str, Any] | None) -> str | None:
        sw = (((ein or {}).get("einstellungen") or {}).get("info") or {}).get("software") or {}
        version = str(sw.get("version") or ((z or {}).get("geraet") or {}).get("system") or "").replace("DBLG1 ", "")
        return version.split("-")[0] if version else None

    def _geraet_aktualisieren(self, ein: dict[str, Any], z: dict[str, Any]) -> None:
        version = self._sw_version(ein, z)
        if not version or version == self.sw_version:
            return
        self.sw_version = version
        register = dr.async_get(self.hass)
        geraet = geraet_suchen(register, (DOMAIN, GERAET_ID))
        if geraet is not None:
            register.async_update_device(geraet.id, sw_version=version)

    def _parameter_entdecken(self, liste: list[dict[str, Any]] | None) -> None:
        neu = []
        for e in liste or []:
            key = str((e or {}).get("key") or "")
            if key.startswith("einst_") and self.parameter.get(key) != e:
                self.parameter[key] = e
                neu.append(key)
        if neu:
            async_dispatcher_send(self.hass, SIGNAL_PARAMETER, neu)

    # ------------------------------------------------------------------ Benachrichtigungen

    async def _meldung(self, aktion: str, **daten: Any) -> None:
        try:
            await self.hass.services.async_call("persistent_notification", aktion, daten, blocking=True)
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("YourLoops: Meldung %s fehlgeschlagen: %s", aktion, err)

    async def _push(
        self,
        titel: str,
        text: str,
        aktionen: list[dict[str, str]] | None = None,
        tag: str = "yourloops",
        dauerhaft: bool = False,
    ) -> None:
        # Hohe Priorität und ttl 0, sonst hält Android die Push im Ruhemodus zurück.
        daten: dict[str, Any] = {"tag": tag}
        seite = str(self.opt.get(OPT_DASHBOARD) or "").strip()
        if seite:
            daten.update({"clickAction": seite, "url": seite})
        daten.update({"channel": "YourLoops", "group": "yourloops", "importance": "high", "priority": "high", "ttl": 0})
        if aktionen:
            daten["actions"] = aktionen
        if dauerhaft:
            daten["sticky"] = "true"
        ziele = [str(z).removeprefix("notify.") for z in (self.opt.get(OPT_MELDEN) or []) if str(z).strip()]
        for geraet in ziele:
            try:
                await self.hass.services.async_call(
                    "notify", geraet, {"title": titel, "message": text, "data": daten}, blocking=True
                )
            except Exception as err:  # noqa: BLE001
                _LOGGER.warning("YourLoops: Push an %s fehlgeschlagen: %s", geraet, err)
        if not ziele:
            await self._meldung("create", notification_id=tag, title=titel, message=text)

    async def _push_code(self, email: str, hinweis: str = "") -> None:
        text = (
            "YourLoops hat einen Code an " + email + " geschickt. Tippe auf „Code eingeben“ und trag ihn ein "
            "(gilt etwa " + str(CODE_GUELTIG_MIN) + " Minuten)."
        )
        if hinweis:
            text = hinweis + " " + text
        await self._push("YourLoops: Code eingeben", text, KNOPF_CODE, tag="yourloops_code", dauerhaft=True)
        await self._meldung(
            "create",
            notification_id="yourloops_code",
            title="YourLoops: Code eingeben",
            message="Code aus der E-Mail an " + email + " über die Push-Nachricht eingeben – oder unter "
            "Werkzeuge → Aktionen: `yourloops.code` mit `code: 123456`.",
        )

    @callback
    def _push_antwort(self, event: Event) -> None:
        aktion = event.data.get("action")
        if aktion == AKTION_CODE:
            self._hintergrund(self._code_einreichen(event.data.get("reply_text")), "code")
        elif aktion == AKTION_NEU:
            self._hintergrund(self._anmelden_jetzt(), "anmelden")
        elif aktion in (loop_alarm.AKTION_RUHE, loop_alarm.AKTION_SPAETER):
            self._hintergrund(self._loop_antwort("ruhe" if aktion == loop_alarm.AKTION_RUHE else "spaeter"), "loop")

    # ------------------------------------------------------------------ Alarm „Loop unterbrochen“ (loop_alarm.py)

    async def _loop_laden(self) -> dict[str, Any]:
        if self._loop_alarm is None:
            alt = await self._json("loop_alarm.json", {})
            alt = alt if isinstance(alt, dict) else {}
            self._loop_alarm = {"einst": loop_alarm.einstellungen(alt.get("einst")), "lauf": dict(alt.get("lauf") or {})}
        return self._loop_alarm

    def _loop_stand(self) -> tuple[bool | None, Any]:
        """Läuft der Loop (None = noch unbekannt) und seit wann der jetzige Zustand gilt."""
        w = self.werte.get("loop_aktiv") or {}
        an = {"on": True, "off": False}.get(str(w.get("wert") or "").lower()) if self._loop_bekannt else None
        return an, (w.get("attr") or {}).get("seit")

    def _loop_warm(self) -> tuple[datetime.datetime, datetime.datetime] | None:
        """Aufwärmphase des letzten Sensors (von, bis), auch wenn sie schon vorbei ist."""
        w = self.werte.get("sensor_gestartet") or {}
        attr = w.get("attr") or {}
        return loop_alarm.aufwaermen(w.get("wert"), attr.get("aufwaermen_bis"), attr.get("modell"))

    def _loop_daten(self) -> datetime.datetime | None:
        return loop_alarm.zeit((self.werte.get("letzte_daten") or {}).get("wert"))

    async def _loop_takt(self, _jetzt: Any = None) -> None:
        """Jede Minute: Ist eine Nachricht fällig?"""
        async with self._loop_sperre:
            stand = await self._loop_laden()
            lauf, meldung = loop_alarm.pruefen(
                stand["einst"], stand["lauf"], *self._loop_stand(), dt_util.utcnow(), self._loop_warm(), self._loop_daten()
            )
            if lauf != stand["lauf"]:
                stand["lauf"] = lauf
                await self._json_schreiben("loop_alarm.json", stand)
        if meldung:
            await self._loop_senden(stand["einst"], meldung)

    async def _loop_antwort(self, was: str) -> None:
        async with self._loop_sperre:
            stand = await self._loop_laden()
            stand["lauf"] = loop_alarm.antwort(stand["einst"], stand["lauf"], was, dt_util.utcnow())
            await self._json_schreiben("loop_alarm.json", stand)
        if was != "weiter":
            await self._loop_senden(stand["einst"], {"art": "weg"})

    def _loop_handys(self, einst: dict[str, Any]) -> list[str]:
        ziele = einst["handys"] or [str(z).removeprefix("notify.") for z in self.opt.get(OPT_MELDEN) or []]
        return [z for z in ziele if self.hass.services.has_service("notify", z)]

    async def _loop_senden(self, einst: dict[str, Any], meldung: dict[str, Any], test: bool = False) -> int:
        """An alle gewählten Handys; gibt zurück, bei wie vielen es geklappt hat."""

        def uhr(t: datetime.datetime | None) -> str:
            return dt_util.as_local(t).strftime("%H:%M") if t else ""

        liste = loop_alarm.nachrichten(
            einst, meldung, uhr(meldung.get("seit")), uhr(self._loop_daten()), test, uhr(meldung.get("nach_warm"))
        )
        seite = str(self.opt.get(OPT_DASHBOARD) or "").strip()
        geklappt = 0
        for ziel in self._loop_handys(einst):
            handy = ziel.startswith("mobile_app_")
            for i, n in enumerate(liste):
                if not handy and "title" not in n:  # Löschen und Ansage kann nur die App
                    continue
                daten = dict(n) if handy else {k: v for k, v in n.items() if k != "data"}
                if handy and seite and "title" in n:
                    daten["data"] = {**n["data"], "clickAction": seite, "url": seite}
                try:
                    await self.hass.services.async_call("notify", ziel, daten, blocking=True)
                    geklappt += i == 0
                except Exception as err:  # noqa: BLE001 - ein fehlendes Handy darf nichts aufhalten
                    _LOGGER.warning("YourLoops: Loop-Alarm an %s fehlgeschlagen: %s", ziel, err)
        if not geklappt and meldung["art"] == "alarm" and not test:
            await self._meldung("create", notification_id=loop_alarm.TAG, title=liste[0]["title"], message=liste[0]["message"])
        return geklappt

    async def _dienst_loop_alarm(self, daten: dict[str, Any]) -> dict[str, Any]:
        aktion = daten.get("aktion") or "stand"
        erg: dict[str, Any] = {"ergebnis": "ok"}
        if aktion == "setzen":
            async with self._loop_sperre:
                stand = await self._loop_laden()
                stand["einst"] = loop_alarm.einstellungen(stand["einst"], daten)
                await self._json_schreiben("loop_alarm.json", stand)
        elif aktion in ("ruhe", "spaeter", "weiter"):
            await self._loop_antwort(aktion)
        stand = await self._loop_laden()
        einst = stand["einst"]
        if aktion == "test":
            laut = bool(daten.get("laut"))
            meldung = {"art": "alarm", "wiederholung": int(laut), "laut": laut, "seit": dt_util.utcnow(), "minuten": 0}
            erg["gesendet"] = await self._loop_senden(einst, meldung, test=True)
            if not erg["gesendet"]:
                erg.update({"ergebnis": "fehler", "text": "An kein Handy gesendet. Bitte unten ein Handy auswählen."})
        an, seit = self._loop_stand()
        warm = self._loop_warm()
        return {
            **erg,
            "einst": dict(einst),
            "lauf": dict(stand["lauf"]),
            "loop": an,
            "seit": seit,
            "aufwaermen_bis": warm[1].isoformat() if warm and warm[0] <= dt_util.utcnow() < warm[1] else None,
            "ziele": self._loop_handys(einst),
            "handys": sorted(n for n in self.hass.services.async_services_for_domain("notify") if n.startswith("mobile_app_")),
            "kanaele": [loop_alarm.KANAL, loop_alarm.KANAL_LAUT],
        }

    # ------------------------------------------------------------------ Anmeldung mit Sperrschutz und E-Mail-Code

    def _zugang(self) -> dict[str, str]:
        daten = dict(self.entry.data or {})
        return {
            "email": str(daten.get(CONF_EMAIL) or "").strip(),
            "passwort": str(daten.get(CONF_PASSWORT) or ""),
            "ns_token": str(self.opt.get(OPT_NS_TOKEN) or "").strip(),
            "ns_url": str(self.opt.get(OPT_NS_URL) or "").strip(),
        }

    async def _sperren(self, z: dict[str, Any], h: str, r: dict[str, Any]) -> None:
        z["fehl_hash"] = h
        z["fehl_text"] = r.get("text") or r["ergebnis"]
        z["fehl_art"] = r["ergebnis"]
        z["fehl_zeit"] = _jetzt_iso()
        await self._json_schreiben("zustand.json", z)
        _LOGGER.warning("YourLoops: Anmeldung gestoppt (%s): %s", r["ergebnis"], r.get("text"))
        await self._push(
            "YourLoops: Anmeldung fehlgeschlagen",
            str(r.get("text") or r["ergebnis"]) + " – HA versucht es mit diesen Zugangsdaten nicht noch einmal. "
            "Passwort in den Optionen der Integration prüfen oder Dienst „yourloops.anmelden“ aufrufen.",
            tag="yourloops_code",
        )

    async def _angemeldet(self, r: dict[str, Any]) -> None:
        """Tokens und Geräte-Cookies nach erfolgreicher Anmeldung speichern."""
        await self._json_schreiben("token.json", r["token"])
        if r.get("geraet"):
            await self._json_schreiben("geraet.json", r["geraet"])
        self._token = r["token"]
        await self._json_loeschen("login_offen.json")
        z = await self._zustand()
        for key in ("fehl_hash", "fehl_text", "fehl_art", "fehl_zeit", "warte_auf_nutzer", "code_gemeldet"):
            z.pop(key, None)
        z["letzte_anmeldung"] = _jetzt_iso()
        await self._json_schreiben("zustand.json", z)
        await self._meldung("dismiss", notification_id="yourloops_code")
        _LOGGER.info("YourLoops: angemeldet (Token %s min gültig)", int(r["token"].get("laufzeit_s") or 0) / 60)

    async def _anmeldung_starten(self, zugang: dict[str, str], z: dict[str, Any], h: str) -> dict[str, Any]:
        """Volle Anmeldung (ggf. E-Mail-Code). Löst evtl. eine Code-Mail an das Hilfsperson-Konto aus."""
        r = await self._auth(
            "start",
            {"email": zugang["email"], "passwort": zugang["passwort"], "geraet": await self._json("geraet.json", [])},
        )
        if r["ergebnis"] == "ok":
            await self._angemeldet(r)
            return r
        if r["ergebnis"] == "code_noetig":
            await self._json_schreiben("login_offen.json", r["offen"])
            z.pop("warte_auf_nutzer", None)
            z["code_angefordert"] = _jetzt_iso()
            await self._json_schreiben("zustand.json", z)
            await self._push_code(zugang["email"])
            _LOGGER.info("YourLoops: E-Mail-Code angefordert (%s)", r["offen"].get("seite"))
            return {"ergebnis": "code_noetig", "text": "Code aus der E-Mail an " + zugang["email"] + " eingeben"}
        if r["ergebnis"] in ("abgelehnt", "captcha", "gesperrt", "unerwartet"):
            await self._sperren(z, h, r)
        return r

    async def _token_holen(self, zugang: dict[str, str], automatisch: bool = True) -> dict[str, Any]:
        """Gültigen Access-Token: Speicher → Refresh-Token → (falls erlaubt) neue Anmeldung."""
        async with self._token_sperre:
            jetzt = time.time()
            tok = self._token or await self._json("token.json", {})
            if tok and tok.get("access_token") and tok.get("ablauf", 0) > jetzt:
                self._token = tok
                return {"ergebnis": "ok", "token": tok}
            if tok and tok.get("refresh_token"):
                r = await self._auth("erneuern", {"refresh_token": tok["refresh_token"]})
                if r["ergebnis"] == "ok":
                    await self._json_schreiben("token.json", r["token"])
                    self._token = r["token"]
                    return r
                if r["ergebnis"] in ("netz", "fehler"):
                    return r
                _LOGGER.info("YourLoops: Refresh-Token nicht mehr gültig – neue Anmeldung nötig")
                await self._json_schreiben("token.json", {})
                self._token = None
            if not zugang.get("email") or not zugang.get("passwort"):
                return {
                    "ergebnis": "keine_zugangsdaten",
                    "text": "E-Mail oder Passwort fehlt – in den Optionen der Integration eintragen",
                }
            z = await self._zustand()
            h = _hash(zugang["email"].lower(), zugang["passwort"])
            if z.get("fehl_hash") == h:
                return {"ergebnis": "gesperrt_lokal", "text": z.get("fehl_text") or "Anmeldung fehlgeschlagen"}
            offen = await self._json("login_offen.json", {})
            if offen:
                if jetzt - float(offen.get("seit") or 0) < CODE_GUELTIG_MIN * 60:
                    return {"ergebnis": "code_noetig", "text": "Warte auf den Code aus der E-Mail"}
                await self._json_loeschen("login_offen.json")
                z["warte_auf_nutzer"] = True
                await self._json_schreiben("zustand.json", z)
                await self._push(
                    "YourLoops: Code abgelaufen",
                    "Der Code wurde nicht rechtzeitig eingegeben. Neuen anfordern?",
                    KNOPF_NEU,
                    tag="yourloops_code",
                )
                return {"ergebnis": "code_noetig", "text": "Code abgelaufen – neuen Code anfordern"}
            if z.get("warte_auf_nutzer"):
                return {"ergebnis": "code_noetig", "text": "Neuen Code anfordern (Push oder Dienst yourloops.anmelden)"}
            if automatisch:
                stunde = dt_util.now().hour
                if stunde < ANMELDEN_AB_STUNDE or stunde >= ANMELDEN_BIS_STUNDE:
                    return {"ergebnis": "anmeldung_noetig", "text": "Neue Anmeldung erst ab 7 Uhr (E-Mail-Code)"}
            return await self._anmeldung_starten(zugang, z, h)

    async def _sitzung(self, automatisch: bool = True) -> dict[str, Any]:
        zugang = self._zugang()
        r = await self._token_holen(zugang, automatisch)
        if r["ergebnis"] != "ok":
            return r
        tok = r["token"]
        inhalt = _jwt_inhalt(tok["access_token"])
        sub = str(inhalt.get("sub") or "")
        spur = self._spur or str(uuid.uuid4())
        self._spur = spur
        return {
            "ergebnis": "ok",
            "token": tok["access_token"],
            "ich": sub.split("|")[-1] if sub else "",
            "spur": spur,
            "zugang": zugang,
            "token_info": {
                "ablauf_in_min": int((tok.get("ablauf", 0) - time.time()) / 60),
                "laufzeit_min": int((tok.get("laufzeit_s") or 0) / 60),
                "scope": tok.get("scope"),
                "hat_refresh": bool(tok.get("refresh_token")),
            },
        }

    async def _code_einreichen(self, code: Any) -> dict[str, Any]:
        async with self._code_sperre:
            code = re.sub(r"\s+", "", str(code or ""))
            offen = await self._json("login_offen.json", {})
            if not offen:
                await self._push(
                    "YourLoops",
                    "Gerade ist keine Anmeldung offen. Neuen Code anfordern?",
                    KNOPF_NEU,
                    tag="yourloops_code",
                )
                return {"ergebnis": "keine_offene_anmeldung"}
            if time.time() - float(offen.get("seit") or 0) > CODE_GUELTIG_MIN * 60:
                await self._json_loeschen("login_offen.json")
                z = await self._zustand()
                z["warte_auf_nutzer"] = True
                await self._json_schreiben("zustand.json", z)
                await self._push(
                    "YourLoops: Code abgelaufen",
                    "Der Code ist zu alt. Neuen anfordern?",
                    KNOPF_NEU,
                    tag="yourloops_code",
                )
                return {"ergebnis": "abgelaufen"}
            if not re.match(r"^[0-9]{4,8}$", code):
                await self._push(
                    "YourLoops: Code eingeben",
                    "Bitte nur die Ziffern aus der E-Mail eingeben.",
                    KNOPF_CODE,
                    tag="yourloops_code",
                )
                return {"ergebnis": "ungueltig"}
            async with self._token_sperre:
                r = await self._auth("code", {"offen": offen, "code": code})
                if r["ergebnis"] == "ok":
                    await self._angemeldet(r)
            if r["ergebnis"] == "ok":
                self._status("ok", fehler=None)
                await self._push("YourLoops verbunden", "Anmeldung hat geklappt.", tag="yourloops_code")
                self._hintergrund(self._nach_anmeldung(), "abruf")
                return {"ergebnis": "ok"}
            if r["ergebnis"] == "code_falsch":
                neu = r["offen"]
                neu["versuche"] = int(offen.get("versuche") or 0) + 1
                if neu["versuche"] >= MAX_CODE_VERSUCHE:
                    await self._json_loeschen("login_offen.json")
                    z = await self._zustand()
                    z["warte_auf_nutzer"] = True
                    await self._json_schreiben("zustand.json", z)
                    await self._push(
                        "YourLoops: Code falsch",
                        str(MAX_CODE_VERSUCHE) + "× nicht angenommen. Neuen Code anfordern?",
                        KNOPF_NEU,
                        tag="yourloops_code",
                    )
                    return {"ergebnis": "code_falsch", "text": r.get("text")}
                await self._json_schreiben("login_offen.json", neu)
                await self._push(
                    "YourLoops: Code falsch",
                    str(r.get("text") or "Code nicht angenommen") + " – bitte noch einmal.",
                    KNOPF_CODE,
                    tag="yourloops_code",
                )
                return {"ergebnis": "code_falsch", "text": r.get("text")}
            if r["ergebnis"] == "code_noetig":
                await self._json_schreiben("login_offen.json", r["offen"])
                await self._push(
                    "YourLoops: Code eingeben", "YourLoops möchte noch einen Code.", KNOPF_CODE, tag="yourloops_code"
                )
                return r
            await self._json_loeschen("login_offen.json")
            if r["ergebnis"] in ("abgelehnt", "unerwartet"):
                zugang = self._zugang()
                await self._sperren(await self._zustand(), _hash(zugang["email"].lower(), zugang["passwort"]), r)
            else:
                await self._push(
                    "YourLoops: Anmeldung unterbrochen",
                    str(r.get("text") or r["ergebnis"]),
                    KNOPF_NEU,
                    tag="yourloops_code",
                )
            return r

    async def _nach_anmeldung(self) -> None:
        async with self._abruf_sperre:
            erg = await self._abruf("nach Anmeldung")
        if isinstance(erg, dict) and erg.get("ergebnis") == "ok":
            await self._tage_pflegen()

    async def _anmelden_jetzt(self) -> dict[str, Any]:
        """Von Hand: Sperre/Wartezustand aufheben und sofort neu anmelden (schickt ggf. eine Code-Mail)."""
        async with self._anmelden_sperre:
            z = await self._zustand()
            for key in ("fehl_hash", "fehl_text", "fehl_art", "fehl_zeit", "warte_auf_nutzer"):
                z.pop(key, None)
            await self._json_schreiben("zustand.json", z)
            await self._json_loeschen("login_offen.json")
            zugang = self._zugang()
            if not zugang.get("email") or not zugang.get("passwort"):
                self._status(
                    "keine_zugangsdaten",
                    fehler="E-Mail oder Passwort fehlt – in den Optionen der Integration eintragen",
                )
                return {"ergebnis": "keine_zugangsdaten"}
            async with self._token_sperre:
                r = await self._anmeldung_starten(zugang, z, _hash(zugang["email"].lower(), zugang["passwort"]))
            if r["ergebnis"] == "ok":
                self._status("ok", fehler=None)
                self._hintergrund(self._nach_anmeldung(), "abruf")
            else:
                self._status_aus(r)
            return {"ergebnis": r["ergebnis"], "text": r.get("text")}

    # ------------------------------------------------------------------ Abruf → Sensoren und Nightscout

    async def _ns_pruefen(self, basis: str, token: str) -> dict[str, Any]:
        r = await self._ns(basis, token, "GET", "/api/v1/verifyauth")
        m = (r.get("daten") or {}).get("message") if isinstance(r.get("daten"), dict) else None
        if r["status"] == 200 and isinstance(m, dict):
            if m.get("canWrite"):
                return {"ok": True, "text": "Schreibrecht ok"}
            return {"ok": False, "text": "Token ohne Schreibrecht (Rolle careportal fehlt)"}
        return {"ok": False, "text": "Nightscout-Prüfung: HTTP " + str(r["status"])}

    async def _abruf(  # noqa: C901, PLR0911, PLR0912, PLR0915
        self, grund: str = "takt", automatisch: bool = True, probelauf: bool = False, erzwingen: bool = False
    ) -> dict[str, Any]:
        jetzt = dt_util.utcnow()
        s = await self._sitzung(automatisch)
        if s["ergebnis"] != "ok":
            self._status_aus(s)
            return {"ergebnis": s["ergebnis"], "text": s.get("text")}
        z = await self._zustand()
        pid = z.get("patient_id")
        if not pid:
            p = await self._api(s, "/bff/v1/caregivers/" + s["ich"] + "/patients-info", None)
            if p["status"] != 200:
                self._status("fehler", fehler="Patientenliste: HTTP " + str(p["status"]))
                return {"ergebnis": "fehler", "status": p["status"]}
            patienten = [
                x
                for x in (p.get("daten") or [])
                if isinstance(x, dict) and x.get("invitationStatus", "accepted") == "accepted"
            ]
            if not patienten:
                self._status("kein_patient", fehler="Dem Hilfsperson-Konto ist (noch) niemand freigegeben")
                return {"ergebnis": "kein_patient"}
            pid = patienten[0].get("userid") or patienten[0].get("userId")
            z["patient_id"] = pid
            await self._json_schreiben("zustand.json", z)
        # Günstige Vorprüfung: bis wann liegen Daten vor? Nichts Neues → kein großer Abruf.
        r = await self._api(s, "/data/v2/range/" + pid, None)
        if r["status"] == 401:
            async with self._token_sperre:
                self._token = None
                tok = await self._json("token.json", {})
                if tok:
                    tok["ablauf"] = 0
                    await self._json_schreiben("token.json", tok)
            s = await self._sitzung(automatisch)
            if s["ergebnis"] != "ok":
                self._status_aus(s)
                return {"ergebnis": s["ergebnis"]}
            r = await self._api(s, "/data/v2/range/" + pid, None)
        if r["status"] in (403, 404):
            z.pop("patient_id", None)
            await self._json_schreiben("zustand.json", z)
            self._status(
                "kein_zugriff", fehler="Kein Zugriff auf die Daten (HTTP " + str(r["status"]) + ") – Freigabe prüfen"
            )
            return {"ergebnis": "kein_zugriff"}
        bereich_ende = (
            r["daten"][1] if r["status"] == 200 and isinstance(r.get("daten"), list) and len(r["daten"]) == 2 else None
        )
        alt_ts = float(z.get("voll_abruf_ts") or 0)
        nachladen = z.get("nachladen") if isinstance(z.get("nachladen"), dict) else None
        if (
            bereich_ende
            and bereich_ende == z.get("bereich_ende")
            and not erzwingen
            and not probelauf
            and not nachladen
            and jetzt.timestamp() - alt_ts < 30 * 60
        ):
            self._status("ok", fehler=None, letzter_abruf=_jetzt_iso(), neue_daten=False)
            return {"ergebnis": "ok", "neue_daten": False, "letzte_daten": bereich_ende}
        speicher_alt = await self._json("speicher.json", {})
        letzte = z.get("letzte_daten")
        start = jetzt - datetime.timedelta(hours=FENSTER_STUNDEN)
        if letzte:
            try:
                start = min(
                    start,
                    datetime.datetime.fromisoformat(str(letzte).replace("Z", "+00:00"))
                    - datetime.timedelta(minutes=30),
                )
            except ValueError:
                pass
        if not speicher_alt:
            start = min(start, jetzt - datetime.timedelta(hours=ERSTER_ABRUF_STUNDEN))
        if nachladen:  # Abgaben seit dem Reservoirwechsel fehlen im Speicher (z. B. erster Start)
            try:
                start = min(start, datetime.datetime.fromisoformat(str(nachladen.get("ab")).replace("Z", "+00:00")))
            except ValueError:
                pass
        start = max(start, jetzt - datetime.timedelta(days=MAX_RUECKBLICK_TAGE))
        ein = await self._json("einstellungen.json", {})
        mit_geraet = jetzt.timestamp() - float(z.get("geraet_ts") or 0) > 3600 or not ein.get("einstellungen")
        params = {
            "startDate": _iso_utc(start),
            "endDate": _iso_utc(jetzt + datetime.timedelta(minutes=5)),
            "bgUnits": "mg/dL",
        }
        if mit_geraet:
            params["withPumpSettings"] = "true"
        d = await self._api(s, "/data/v2/all/" + pid, params)
        if d["status"] != 200 or not isinstance(d.get("daten"), dict):
            self._status("fehler", fehler="Daten: HTTP " + str(d["status"]))
            return {"ergebnis": "fehler", "status": d["status"]}
        hochgeladen = await self._json("hochgeladen.json", {})
        ns_ab = jetzt - datetime.timedelta(hours=ERSTER_ABRUF_STUNDEN)
        erg = await self._kern(
            "verarbeiten",
            {
                "daten": d["daten"],
                "speicher": speicher_alt,
                "hochgeladen": hochgeladen,
                "jetzt": jetzt.isoformat(),
                "zone": self.zone,
                "ns_ab": ns_ab.isoformat(),
                "ereignisse": await self._json("ereignisse.json", {}),
                "reservoir": await self._json("reservoir.json", {}),
                "tage": await self._letzte_tage(),
                "nachgeladen_fuer": nachladen.get("fuer") if nachladen else z.get("nachgeladen_fuer"),
            },
        )
        if probelauf:
            beispiele: dict[str, Any] = {}
            for x in erg["ns"]:
                et = x["doc"]["eventType"]
                beispiele.setdefault(et, {"anzahl": 0, "beispiel": x["doc"]})
                beispiele[et]["anzahl"] += 1
            return {
                "ergebnis": "probelauf",
                "arten": erg["arten"],
                "sensoren": erg["sensoren"],
                "geraet": erg["geraet"],
                "nightscout_neu": beispiele,
                "abdeckung": erg["abdeckung"],
                "bereich_ende": bereich_ende,
            }
        await self._json_schreiben("speicher.json", erg["speicher"])
        await self._ereignisse_mischen(erg["ereignisse"])
        await self._archivieren(erg["speicher"], geraet=((erg.get("einstellungen") or {}).get("info") or {}).get("cgm"))
        if erg.get("einstellungen") or erg.get("aenderungen"):
            await self._einstellungen_merken(erg.get("einstellungen"), erg.get("aenderungen"))
        if mit_geraet or not (await self._json("einstellungen.json", {})).get("profil"):
            await self._profil_holen(s, z)
        hochgeladen = erg["hochgeladen"]
        ns_info = "kein Nightscout-Token (Optionen der Integration)"
        zugang = s["zugang"]
        if zugang.get("ns_token") and not self.opt.get(OPT_NS_AKTIV, True):
            ns_info = "Übertragung ausgeschaltet"
        elif zugang.get("ns_token") and not zugang.get("ns_url"):
            ns_info = "keine Nightscout-Adresse (Optionen der Integration)"
        elif zugang.get("ns_token"):
            basis = zugang["ns_url"]
            if not self._ns_ok:
                pr = await self._ns_pruefen(basis, zugang["ns_token"])
                self._ns_ok = pr["ok"]
                if not pr["ok"]:
                    ns_info = pr["text"]
                    if not z.get("ns_fehler_gemeldet"):
                        z["ns_fehler_gemeldet"] = True
                        await self._json_schreiben("zustand.json", z)
                        await self._push(
                            "YourLoops → Nightscout",
                            pr["text"] + ". Insulin und KH werden nicht nach Nightscout übertragen.",
                        )
            if self._ns_ok:
                gesendet = 0
                fehler = None
                liste = erg["ns"]
                for i in range(0, len(liste), 150):
                    teil = liste[i : i + 150]
                    antwort = await self._ns(
                        basis, zugang["ns_token"], "POST", "/api/v1/treatments", [x["doc"] for x in teil]
                    )
                    if antwort["status"] == 200:
                        for x in teil:
                            hochgeladen[x["key"]] = x["sig"]
                        gesendet += len(teil)
                    else:
                        fehler = "HTTP " + str(antwort["status"])
                        if antwort["status"] in (401, 403):
                            self._ns_ok = False
                        break
                ns_info = (
                    ("ok" + (", " + str(gesendet) + " übertragen" if gesendet else ""))
                    if not fehler
                    else ("Fehler " + fehler)
                )
                if not fehler and z.get("ns_fehler_gemeldet"):
                    z.pop("ns_fehler_gemeldet", None)
                    await self._json_schreiben("zustand.json", z)
        await self._json_schreiben("hochgeladen.json", hochgeladen)
        letzte_daten = bereich_ende or erg["sensoren"].get("letzte_daten")
        g = erg.get("geraet") or z.get("geraet") or {}
        erg["sensoren"]["sensor_ende"] = g.get("sensor_ende")
        erg["sensoren"]["transmitter_ende"] = g.get("transmitter_ende")
        if letzte_daten:
            erg["sensoren"]["letzte_daten"] = letzte_daten
        self._sensoren_setzen(erg["sensoren"])
        await self._info_sensoren()
        z = await self._zustand()
        z["letzte_daten"] = letzte_daten or z.get("letzte_daten")
        z["bereich_ende"] = bereich_ende
        z["voll_abruf_ts"] = jetzt.timestamp()
        if nachladen:
            z["nachgeladen_fuer"] = nachladen.get("fuer")
        if erg.get("nachladen"):
            z["nachladen"] = erg["nachladen"]
        else:
            z.pop("nachladen", None)
        if erg.get("geraet"):
            z["geraet"] = erg["geraet"]
            z["geraet_ts"] = jetzt.timestamp()
        await self._json_schreiben("zustand.json", z)
        attr: dict[str, Any] = {
            "fehler": None,
            "letzter_abruf": _jetzt_iso(),
            "neue_daten": True,
            "nightscout": ns_info,
            "letzte_daten": letzte_daten,
        }
        attr.update(z.get("geraet") or {})
        self._status("ok", **attr)
        return {
            "ergebnis": "ok",
            "grund": grund,
            "arten": erg["arten"],
            "nightscout": ns_info,
            "letzte_daten": attr.get("letzte_daten"),
            "sensoren": erg["sensoren"],
        }

    async def _letzte_tage(self) -> dict[str, Any]:
        """Tageswerte der letzten 8 Tage (für die Reservoir-Prognose: Ø Insulin pro Tag)."""
        tage = (self._tage or await self._json("tage.json", {})).get("tage") or {}
        return {k: tage[k] for k in sorted(tage.keys())[-8:]}

    async def _einstellungen_merken(
        self, einstellungen: Any = None, aenderungen: Any = None, profil: Any = None
    ) -> None:
        """Einstellungen (pumpSettings), Änderungsverlauf und Profil (patients-info) in einstellungen.json."""
        ein = await self._json("einstellungen.json", {})
        if einstellungen:
            ein["einstellungen"] = einstellungen
        if aenderungen:
            ein["aenderungen"] = aenderungen
        if profil:
            ein["profil"] = profil
        ein["stand"] = _jetzt_iso()
        await self._json_schreiben("einstellungen.json", ein)

    async def _profil_holen(self, s: dict[str, Any], z: dict[str, Any]) -> None:
        """HbA1c-Eintrag, Grenzen der Fernüberwachung und Datenbeginn (stündlich mit den Geräteinfos)."""
        p = await self._api(s, "/bff/v1/caregivers/" + s["ich"] + "/patients-info", None)
        if p["status"] != 200:
            return
        for x in p.get("daten") or []:
            if isinstance(x, dict) and (x.get("userid") or x.get("userId")) == z.get("patient_id"):
                st = x.get("settings") if isinstance(x.get("settings"), dict) else {}
                md = x.get("medicalData") if isinstance(x.get("medicalData"), dict) else {}
                bereich = md.get("range") if isinstance(md.get("range"), dict) else {}
                await self._einstellungen_merken(
                    profil={
                        "a1c": st.get("a1c"),
                        "ueberwachung": x.get("monitoringAlertsParameters"),
                        "daten_seit": bereich.get("startDate"),
                        "kennzahlen": x.get("glycemiaIndicators"),
                    }
                )
                return

    async def _info_sensoren(self) -> None:
        """Einstellungen, Geräte und Profil → Sensoren (Parameter-Sensoren entstehen bei Bedarf)."""
        ein = await self._json("einstellungen.json", {})
        r = await self._kern(
            "info",
            {
                "einstellungen": ein.get("einstellungen"),
                "aenderungen": ein.get("aenderungen"),
                "profil": ein.get("profil"),
                "parameter_namen": PARAMETER,
                "zone": self.zone,
            },
        )
        if r["entdecken"] != (ein.get("entdecken") or []):
            ein["entdecken"] = r["entdecken"]
            await self._json_schreiben("einstellungen.json", ein)
        self._parameter_entdecken(r["entdecken"])
        self._geraet_aktualisieren(ein, await self._zustand())
        self._sensoren_setzen(r["werte"])

    async def _zeit_sensoren(self) -> None:
        """Werte, die sich mit der Uhr ändern: Modi, Aufwärmen, Sport, Sicherheitsbasal jetzt (alle 5 Minuten)."""
        ein = await self._json("einstellungen.json", {})
        self._sensoren_setzen(
            await self._kern(
                "zeitwerte",
                {
                    "ereignisse": await self._json("ereignisse.json", {}),
                    "einstellungen": ein.get("einstellungen"),
                    "jetzt": _utc_jetzt(),
                    "zone": self.zone,
                },
            )
        )
        await self._batterie_sensor()

    @callback
    def _lz_import(self, metriken: list[dict[str, Any]]) -> int:
        """Tageswerte als externe Langzeitstatistik (yourloops:<name>, ein Wert je Tag) an den Recorder geben.

        Läuft in der Event-Loop (async_add_external_statistics ist ein Callback); vorhandene Tage werden ersetzt.
        """
        from homeassistant.components.recorder.statistics import (  # noqa: PLC0415
            STATISTIC_UNIT_TO_UNIT_CONVERTER,
            async_add_external_statistics,
        )

        try:
            from homeassistant.components.recorder.models import StatisticMeanType  # noqa: PLC0415

            mittel: Any = StatisticMeanType.ARITHMETIC
        except Exception:  # noqa: BLE001
            mittel = 1
        anzahl = 0
        for m in metriken:
            konv = STATISTIC_UNIT_TO_UNIT_CONVERTER.get(m.get("einheit"))
            meta = {
                "mean_type": mittel,
                "has_sum": False,
                "name": m["name"],
                "source": DOMAIN,
                "statistic_id": DOMAIN + ":" + m["id"],
                "unit_class": konv.UNIT_CLASS if konv else None,
                "unit_of_measurement": m.get("einheit"),
            }
            zeilen = [
                {"start": datetime.datetime.fromisoformat(z[0]), "mean": z[1], "min": z[1], "max": z[1]}
                for z in m["zeilen"]
            ]
            if zeilen:
                async_add_external_statistics(self.hass, meta, zeilen)  # type: ignore[arg-type]
                anzahl += len(zeilen)
        return anzahl

    async def _tage_pflegen(self, erzwingen: bool = False, vorrang: bool = False) -> dict[str, Any]:
        """Tageswerte seit Datenbeginn nachladen und unfertige Tage aktualisieren → 7/14-Tage-Sensoren und
        Langzeitstatistik (yourloops:<name>, ein Wert je Tag)."""
        if self._tage_sperre.locked() and not vorrang:
            return {"ergebnis": "laeuft_schon"}
        async with self._tage_sperre:
            return await self._tage_pflegen_innen(erzwingen)

    async def _tage_pflegen_innen(self, erzwingen: bool) -> dict[str, Any]:  # noqa: PLR0912
        s = await self._sitzung(True)
        if s["ergebnis"] != "ok":
            return {"ergebnis": s["ergebnis"]}
        z = await self._zustand()
        pid = z.get("patient_id")
        if not pid:
            return {"ergebnis": "kein_patient"}
        tage = self._tage or await self._json("tage.json", {})
        ein = await self._json("einstellungen.json", {})
        beginn = (ein.get("profil") or {}).get("daten_seit") or z.get("daten_seit")
        if not beginn:
            r = await self._api(s, "/data/v2/range/" + pid, None)
            if r["status"] == 200 and isinstance(r.get("daten"), list) and r["daten"]:
                beginn = r["daten"][0]
                z = await self._zustand()
                z["daten_seit"] = beginn
                await self._json_schreiben("zustand.json", z)
        plan = await self._kern(
            "tage_plan",
            {
                "tage": tage.get("tage") or {},
                "beginn": beginn,
                "jetzt": _utc_jetzt(),
                "zone": self.zone,
                "format": TAGE_FORMAT,
                "erzwingen": bool(erzwingen),
                "block": BLOCK_TAGE,
                "max_tage": RUECKBLICK_TAGE,
            },
        )
        neu = 0
        fehler = None
        bloecke = plan["bloecke"][:MAX_BLOECKE]
        for i, b in enumerate(bloecke):
            d = await self._api(
                s, "/data/v2/all/" + pid, {"startDate": b["start"], "endDate": b["ende"], "bgUnits": "mg/dL"}
            )
            if d["status"] != 200 or not isinstance(d.get("daten"), dict):
                fehler = "Tageswerte: HTTP " + str(d["status"])
                break
            r = await self._kern(
                "tage_berechnen",
                {
                    "daten": d["daten"],
                    "tage": b["tage"],
                    "zone": self.zone,
                    "jetzt": _utc_jetzt(),
                    "format": TAGE_FORMAT,
                },
            )
            tage.setdefault("tage", {}).update(r["tage"])
            neu += len(r["tage"])
            await self._ereignisse_mischen(r["ereignisse"])
            await self._archivieren(r["eintraege"], r["zeiten"])
            if i + 1 < len(bloecke):
                await asyncio.sleep(2)
        tage["format"] = TAGE_FORMAT
        if neu:
            await self._json_schreiben("tage.json", tage)
        self._tage = tage
        zeilen = 0
        lz = await self._kern(
            "lz_zeilen", {"tage": tage.get("tage") or {}, "importiert": tage.get("lz") or {}, "zone": self.zone}
        )
        if lz["metriken"]:
            try:
                zeilen = self._lz_import(lz["metriken"])
                tage["lz"] = lz["signaturen"]
                await self._json_schreiben("tage.json", tage)
            except Exception as err:  # noqa: BLE001
                fehler = fehler or ("Langzeitstatistik: " + str(err))
        self._sensoren_setzen(
            await self._kern("zeitraeume", {"tage": tage.get("tage") or {}, "jetzt": _utc_jetzt(), "zone": self.zone})
        )
        alle = sorted((tage.get("tage") or {}).keys())
        offen = max(plan["anzahl_tage"] - neu, 0)
        if fehler:
            _LOGGER.warning("YourLoops: %s", fehler)
        self._status_attr(
            tageswerte=len(alle),
            tageswerte_ab=alle[0] if alle else None,
            tageswerte_offen=offen,
            tageswerte_fehler=fehler,
        )
        if neu or zeilen:
            _LOGGER.info("YourLoops: %s Tageswerte berechnet, %s Statistikzeilen importiert", neu, zeilen)
        return {
            "ergebnis": "fehler" if fehler else "ok",
            "neu_berechnet": neu,
            "offen": offen,
            "statistikzeilen": zeilen,
            "fehler": fehler,
        }

    # ------------------------------------------------------------------ Reservoir

    async def reservoir_eintragen(
        self, fuellstand: Any = None, fuellmenge: Any = None, zeit: Any = None, quelle: str = "Dienst"
    ) -> dict[str, Any]:
        """Pumpenwert oder Füllmenge für das aktuelle Reservoir übernehmen → reservoir.json und Sensoren."""
        async with self._reservoir_sperre:
            erg = await self._kern(
                "reservoir",
                {
                    "speicher": await self._json("speicher.json", {}),
                    "ereignisse": await self._json("ereignisse.json", {}),
                    "reservoir": await self._json("reservoir.json", {}),
                    "tage": await self._letzte_tage(),
                    "jetzt": _utc_jetzt(),
                    "zone": self.zone,
                    "fuellstand": fuellstand,
                    "fuellmenge": fuellmenge,
                    "zeit": zeit,
                },
            )
            if erg.get("ok"):
                await self._json_schreiben("reservoir.json", erg["reservoir"])
                _LOGGER.info("YourLoops: %s", erg["text"])
            else:
                _LOGGER.warning("YourLoops (Reservoir): %s", erg.get("text"))
                if quelle == "Dashboard":
                    await self._meldung(
                        "create",
                        notification_id="yourloops_reservoir",
                        title="YourLoops: Reservoir",
                        message=str(erg.get("text")),
                    )
            self._sensoren_setzen(erg.get("sensoren") or {}, immer=EINGABEFELDER)
            return {k: v for k, v in erg.items() if k not in ("sensoren", "reservoir")}

    # ------------------------------------------------------------------ Pumpenbatterie

    async def _batterie_sensor(self) -> None:
        """Geschätzter Stand der Pumpenbatterie aus den Leer-Meldungen im Archiv und den eingetragenen Wechseln."""
        if self._archiv is None:
            await self._archivieren({})
        ablage = await self._json("batterie.json", {})
        self._sensoren_setzen({"pumpenbatterie": batterie.stand(self._archiv or {}, ablage, dt_util.utcnow())})

    async def _dienst_batterie(self, daten: dict[str, Any]) -> dict[str, Any]:
        """Batteriewechsel eintragen (auch nachträglich) oder den letzten Eintrag zurücknehmen → batterie.json."""
        async with self._batterie_sperre:
            ablage = await self._json("batterie.json", {})
            if daten.get("aktion") == "zuruecknehmen":
                erg = batterie.zuruecknehmen(ablage)
            else:
                erg = batterie.eintragen(ablage, daten.get("zeit"), dt_util.utcnow(), dt_util.now().tzinfo)
            if erg["ok"]:
                await self._json_schreiben("batterie.json", erg["ablage"])
            await self._batterie_sensor()
        return {"ok": erg["ok"], "text": erg["text"]}

    # ------------------------------------------------------------------ Dienste

    async def async_dienst(self, name: str, daten: dict[str, Any]) -> dict[str, Any]:
        if name == "abrufen":
            return await self._dienst_abrufen(
                probelauf=bool(daten.get("probelauf")),
                token_erneuern=bool(daten.get("token_erneuern")),
                rueckblick_neu=bool(daten.get("rueckblick_neu")),
                felder_tage=int(daten.get("felder_tage") or 0),
            )
        if name == "reservoir":
            return await self.reservoir_eintragen(
                fuellstand=daten.get("fuellstand"), fuellmenge=daten.get("fuellmenge"), zeit=daten.get("zeit")
            )
        if name == "anmelden":
            return await self._anmelden_jetzt()
        if name == "code":
            return await self._code_einreichen(daten.get("code"))
        if name == "daten":
            return await self._dienst_daten(daten.get("stunden", 30), daten.get("arten"))
        if name == "meldungen":
            return await self._dienst_meldungen(daten.get("tage", 0))
        if name == "vergleich":
            return await self._dienst_vergleich(daten)
        if name == "batterie":
            return await self._dienst_batterie(daten)
        if name == "loop_alarm":
            return await self._dienst_loop_alarm(daten)
        return {"ergebnis": "fehler", "text": "unbekannter Dienst"}

    async def _dienst_daten(self, stunden: Any, arten: Any) -> dict[str, Any]:
        """Die gespeicherten Einträge (Glukose, Boli, Mahlzeiten, Extra-KH, Basal, Alarme …) für andere Integrationen.

        Liefert, was der letzte Abruf in speicher.json abgelegt hat – ohne neuen Abruf bei YourLoops. Glukose reicht
        50 Stunden zurück, Insulinabgaben bis zum letzten Reservoirwechsel (höchstens 7 Tage). Zeiten in UTC (ISO),
        ``id`` ist der Schlüssel im Speicher (z. B. ``bolus-<id>``; Mahlzeiten verweisen mit ``ids`` auf ihre Boli).
        """
        try:
            stunden = min(max(float(stunden), 0.5), float(DATEN_MAX_STUNDEN))
        except (TypeError, ValueError):
            stunden = 30.0
        gewuenscht = {str(a) for a in (arten or []) if a}
        grenze = _iso_utc(dt_util.utcnow() - datetime.timedelta(hours=stunden))
        sp = await self._json("speicher.json", {})
        eintraege = sorted(
            (
                dict(e, id=key)
                for key, e in (sp.items() if isinstance(sp, dict) else [])
                if isinstance(e, dict)
                and str(e.get("t") or "") >= grenze
                and (not gewuenscht or e.get("k") in gewuenscht)
            ),
            key=lambda e: str(e["t"]),
        )
        z = await self._zustand()
        ein = await self._json("einstellungen.json", {})
        parameter = (ein.get("einstellungen") or {}).get("parameter") if isinstance(ein, dict) else None
        return {
            "ergebnis": "ok" if sp else "leer",
            "zone": self.zone,
            "ab": grenze,
            "letzte_daten": z.get("letzte_daten"),
            "anzahl": len(eintraege),
            "eintraege": eintraege,
            "ereignisse": await self._json("ereignisse.json", {}),
            "parameter": parameter or {},
        }

    async def _dienst_meldungen(self, tage: Any) -> dict[str, Any]:
        """Alle gesammelten Meldungen, Wechsel, Extra-KH, Modi und Einstellungsänderungen seit Datenbeginn."""
        if self._archiv is None:
            await self._archivieren({})
        z = await self._zustand()
        ein = await self._json("einstellungen.json", {})
        if not isinstance(ein, dict):
            ein = {}
        werte = self._tage or await self._json("tage.json", {})
        vorhanden = sorted(k for k, v in (werte.get("tage") or {}).items() if v.get("f") == TAGE_FORMAT)
        eintraege = await self.hass.async_add_executor_job(
            archiv.liste, self._archiv, ein, PARAMETER, int(tage or 0), _utc_jetzt()
        )
        return {
            "ergebnis": "ok",
            "version": VERSION,
            "zone": self.zone,
            "daten_ab": vorhanden[0] if vorhanden else None,
            "daten_seit": (ein.get("profil") or {}).get("daten_seit") or z.get("daten_seit"),
            "tage_offen": self.status_attr.get("tageswerte_offen"),
            "letzte_daten": z.get("letzte_daten"),
            "codes": archiv.CODES,
            "anzahl": len(eintraege),
            "eintraege": eintraege,
        }

    # ------------------------------------------------------------------ Vergleich zweier Zeiträume

    async def _vergleich_stand(self) -> dict[str, Any]:
        daten = await self._json("vergleich.json", {})
        werte = self._tage or await self._json("tage.json", {})
        mit = sorted(k for k, v in (werte.get("tage") or {}).items() if (v.get("n") or 0) > 0)
        return {
            "ergebnis": "ok",
            "version": VERSION,
            "heute": dt_util.now().date().isoformat(),
            "nightscout": bool(self._zugang()["ns_url"]),
            "erster_tag": mit[0] if mit else None,  # erster Tag mit DBLG1-Zuckerwerten
            "lauf": self._vergleich_lauf,
            "auswertungen": daten.get("auswertungen") or [],
        }

    async def _dienst_vergleich(self, d: dict[str, Any]) -> dict[str, Any]:
        """Zwei Zeiträume vergleichen, Ergebnisse speichern, löschen und zurückholen."""
        aktion = d.get("aktion") or "stand"
        try:
            if aktion in ("loeschen", "zurueckholen"):
                async with self._vergleich_sperre:
                    daten = await self._json("vergleich.json", {})
                    await self._json_schreiben("vergleich.json", getattr(vergleich, aktion)(daten, str(d.get("id") or "")))
            elif aktion == "starten":
                if self._vergleich_lauf and self._vergleich_lauf["phase"] == "laeuft":
                    raise vergleich.Eingabefehler("Es läuft schon eine Auswertung.")
                if not self._zugang()["ns_url"]:
                    raise vergleich.Eingabefehler("In der Integration ist keine Nightscout-Adresse eingetragen.")
                a = vergleich.auftrag(d, dt_util.now().date())
                self._vergleich_lauf = {"phase": "laeuft", "fertig": 0, "gesamt": 0, "name": a["name"]}
                lauf = self._vergleichen(a, bool(d.get("neu_laden")))
                if d.get("warten", True):
                    await lauf
                    if self._vergleich_lauf["phase"] == "fehler":
                        raise vergleich.Eingabefehler(self._vergleich_lauf["text"])
                else:
                    self._hintergrund(lauf, "vergleich")
        except vergleich.Eingabefehler as err:
            return {"ergebnis": "fehler", "text": str(err)}
        return await self._vergleich_stand()

    async def _vergleichen(self, a: dict[str, Any], neu_laden: bool) -> None:
        """Fehlende Tage aus Nightscout holen (nur lesen), rechnen, dauerhaft in vergleich.json ablegen."""
        lauf = self._vergleich_lauf
        try:
            async with self._vergleich_sperre:
                zugang, heute = self._zugang(), dt_util.now().date()
                puffer = await self._json("vergleich_tage.json", {})
                gut = isinstance(puffer, dict) and puffer.get("f") == vergleich.FORMAT and puffer.get("zone") == self.zone
                tage = dict(puffer.get("tage") or {}) if gut else {}
                von, bis = vergleich.grenzen(a)
                bloecke = vergleich.fehlende({} if neu_laden else tage, von, bis, heute)
                lauf["gesamt"] = len(bloecke)
                try:
                    for i, (x, y) in enumerate(bloecke):
                        r = await self._ns(
                            zugang["ns_url"], zugang["ns_token"] or None, "GET", vergleich.pfad(x, y, self.zone)
                        )
                        if r["status"] != 200 or not isinstance(r.get("daten"), list):
                            grund = f"HTTP {r['status']}" if r["status"] else r.get("text") or "keine Verbindung"
                            raise vergleich.Eingabefehler(f"Nightscout hat nicht geantwortet ({grund}). Bitte später noch einmal.")
                        if len(r["daten"]) >= vergleich.MAX_WERTE:
                            raise vergleich.Eingabefehler("Nightscout liefert ungewöhnlich viele Werte, Auswertung abgebrochen.")
                        tage.update(
                            await self.hass.async_add_executor_job(vergleich.tage_bilden, r["daten"], x, y, self.zone)
                        )
                        lauf["fertig"] = i + 1
                finally:
                    if lauf["fertig"]:
                        await self._json_schreiben(
                            "vergleich_tage.json", {"f": vergleich.FORMAT, "zone": self.zone, "tage": tage}
                        )
                ergebnis = await self.hass.async_add_executor_job(vergleich.auswerten, tage, a)
                daten = await self._json("vergleich.json", {})
                daten, kennung, alt = vergleich.ablegen(daten, a, ergebnis, uuid.uuid4().hex[:12], _utc_jetzt())
                await self._json_schreiben("vergleich.json", daten)
            lauf.update(phase="fertig", id=kennung, ersetzt=alt)
        except vergleich.Eingabefehler as err:
            lauf.update(phase="fehler", text=str(err))
        except Exception as err:  # noqa: BLE001 – Karte soll nicht ewig „läuft“ zeigen; Text ohne Adresse und Token
            _LOGGER.error("Vergleich fehlgeschlagen: %s", type(err).__name__)
            lauf.update(phase="fehler", text=f"Unerwarteter Fehler ({type(err).__name__}).")
        finally:
            if lauf["phase"] == "laeuft":  # abgebrochen, z. B. beim Beenden
                lauf.update(phase="fehler", text="Die Auswertung wurde abgebrochen.")

    async def _felder(self, tage: int) -> dict[str, Any]:
        """Diagnose: Datenarten und Feldnamen der letzten Tage, wie YourLoops sie liefert. Speichert nichts."""
        async with self._abruf_sperre:
            s = await self._sitzung(True)
            if s["ergebnis"] != "ok":
                return {"ergebnis": s["ergebnis"], "text": s.get("text")}
            pid = (await self._zustand()).get("patient_id")
            if not pid:
                return {"ergebnis": "fehler", "text": "Erst einmal normal abrufen"}
            jetzt = dt_util.utcnow()
            d = await self._api(
                s,
                "/data/v2/all/" + pid,
                {
                    "startDate": _iso_utc(jetzt - datetime.timedelta(days=tage)),
                    "endDate": _iso_utc(jetzt + datetime.timedelta(minutes=5)),
                    "bgUnits": "mg/dL",
                    "withPumpSettings": "true",
                },
            )
        if d["status"] != 200:
            return {"ergebnis": "fehler", "status": d["status"]}
        return {"ergebnis": "felder", "tage": tage, "arten": await self.hass.async_add_executor_job(diagnose.felder, d.get("daten"))}

    async def _dienst_abrufen(
        self, probelauf: bool, token_erneuern: bool, rueckblick_neu: bool, felder_tage: int = 0
    ) -> dict[str, Any]:
        """Jetzt Daten von YourLoops holen (sonst alle 5 Minuten)."""
        if felder_tage:
            return await self._felder(felder_tage)
        if token_erneuern:
            async with self._token_sperre:
                tok = await self._json("token.json", {})
                if tok.get("refresh_token"):
                    tok["ablauf"] = 0
                    await self._json_schreiben("token.json", tok)
                    self._token = None
        async with self._abruf_sperre:
            erg = await self._abruf("von Hand", automatisch=True, probelauf=probelauf, erzwingen=True)
        if token_erneuern and isinstance(erg, dict):
            tok = await self._json("token.json", {})
            erg["token_erneuert_um"] = dt_util.as_local(
                dt_util.utc_from_timestamp(float(tok.get("erneuert") or 0))
            ).isoformat(timespec="seconds")
        if not probelauf and isinstance(erg, dict) and erg.get("ergebnis") == "ok":
            erg["tageswerte"] = await self._tage_pflegen(erzwingen=rueckblick_neu, vorrang=True)
            await self._zeit_sensoren()
        return erg
