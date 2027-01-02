# Hinweise für Claude

**Erster Schritt bei jeder Änderung** (Regel des Nutzers vom 2.1.2027): die Prüfliste durchgehen – `docs/pruefliste.md` im Repo
peBs-ha-assistent. Sind alle festen Regeln in dieser Karte enthalten und richtig umgesetzt, und stimmen die Hilfetexte hinter dem
Fragezeichen noch? Was fehlt oder falsch ist, gleich mit ändern und ihm danach sagen. Schnellprüfung (zeigt nur Abweichungen):
`python werkzeuge/karten_pruefen.py <Repo-Ordner>` im Repo peBs-ha-assistent.

## Überblick

Domain `yourloops`, Karten `custom:pebs-yourloops-meldungen-karte`, `custom:pebs-yourloops-daten-karte` und
`custom:pebs-yourloops-vergleich-karte`,
Daten in `<config>/yourloops/`. Nur Anzeige und Auswertung.

- Abruf alle 5 Minuten: aktuelle Werte, Summen, Statistik, Wechsel, Modi, Therapie-Einstellungen, Reservoir-Schätzung.
- Anmeldung mit E-Mail-Code und Sperrschutz, auf Wunsch Weitergabe an Nightscout.
- Meldungen dauerhaft gesammelt, mit Suche, Statistiken und Diagrammen.
- Loop-Alarm (seit 3.8.0): Nachrichten in Stufen aufs Handy, wenn der Loop unterbrochen ist.
- Vergleich zweier Zeiträume (seit 3.6.0) aus den Zuckerwerten in Nightscout (nur lesen): Auswertungen in `vergleich.json`
  (mit Papierkorb), geladene Tage als Stundentabellen in `vergleich_tage.json`. Gleiche Zeiträume und Eingrenzung = vorhandene
  Auswertung auffrischen, keine zweite anlegen.
- Dienst `daten` ist die Quelle für peBs Diabetes-Live-Auswertung (`yourloops.daten`) – ändern sich Felder, dort mitziehen.

## Thema → Datei

Zuerst hier nachsehen und nur die genannten Dateien öffnen. Pfade unter `custom_components/yourloops/`. „Einstieg“ sind Klassen und Funktionen
zum Suchen mit `grep`. Kommt eine Funktion dazu oder zieht sie um, Überblick und Tabelle mitpflegen.

| Thema | Dateien | Einstieg |
| --- | --- | --- |
| Ablauf, Abruf, Dienste, Push | `kern.py` | `YourLoopsKern`, `_takt`, `_push` |
| Anmeldung, E-Mail-Code, Sperrschutz | `kern.py`, `netz.py` | `_zugang`, `_sperren`, `auth` |
| Zugriff auf YourLoops und Nightscout | `netz.py` | `api_get`, `ns` |
| Auswertung der Daten | `logik.py` | `kern` |
| Sammlung der Meldungen und Wechsel, Bedeutung der Codes | `archiv.py`, `kern.py` | `CODES`, `mischen`, `liste`, `_archivieren`, `_dienst_meldungen` |
| Vergleich: Eingaben prüfen, Rechnung, Ablage | `vergleich.py` | `auftrag`, `auswerten`, `ablegen` |
| Vergleich: Dienst, Laden aus Nightscout, Fortschritt | `kern.py` | `_dienst_vergleich`, `_vergleichen` |
| Karte Vergleich: Formular, Vorlagen, Ergebnis | `www/vergleich-karte.js` | `_vorlagen`, `_pruefen`, `_warten`, `_ergebnis` |
| Loop-Alarm: Stufen, Texte, Kanäle (ohne Home Assistant) | `loop_alarm.py` | `pruefen`, `aufwaermen`, `antwort`, `nachrichten` |
| Loop-Alarm: Minutentakt, Senden, Dienst | `kern.py` | `_loop_takt`, `_loop_senden`, `_dienst_loop_alarm` |
| Loop-Alarm: Bedienung in der Karte | `www/daten-karte.js` | `_loopalarm`, `_laKlick`, `LA` |
| Entitäten: Namen, Einheiten, Symbole | `beschreibung.py` | `SENSOREN` |
| Entitäten: Werte | `entitaet.py`, `sensor.py`, `binary_sensor.py`, `number.py` | `YourLoopsEntitaet`, `YourLoopsSensor`, `StatusSensor`, `YourLoopsZahl` |
| Pumpenbatterie: Wechsel eintragen, Stand schätzen | `batterie.py`, `kern.py`, `www/daten-karte.js` | `stand`, `eintragen`, `_dienst_batterie`, Karte `_batterie`, `_batSpeichern` |
| Diagnose: welche Felder liefert YourLoops | `diagnose.py`, `kern.py` | `felder`, `_felder` (Dienst `yourloops.abrufen` mit `felder_tage`) |
| Glukose gilt höchstens … Minuten | `kern.py`, `sensor.py`, `number.py` | `glukose_gueltig_setzen`, `_rest_s`, Karte `_frist` |
| Dateien | `speicher.py` | `json_schreiben`, `ereignisse_mischen` |
| Einrichtung | `config_flow.py` | `async_step_anmelden`, `async_step_code` |
| Karten ausliefern | `karte.py` | `async_registrieren` |
| Karte Meldungen: Liste, Suche, Diagramme | `www/meldungen-karte.js` | `_aufbereiten`, `_wechsel`, `_kennzahlen`, `_diagramme`, `_alter`, `_raster`, `_tabelle` |
| Karte Daten: Verläufe | `www/daten-karte.js` | `_verlauf`, `_verlaufLaden`, `_diagramm`, `_zeiger` |
| Karte Daten: Reservoir-Eingabe, Therapie-Einstellungen, Geräte | `www/daten-karte.js` | `_einstellungen`, `_resSpeichern`, `RES` |
| Karte Daten: Kopf mit Aktualisieren-Knopf, Jetzt, Heute, Statistik, Technik | `www/daten-karte.js` | `_kopf`, `_abrufen`, `PebsAktualisieren` (gemeinsamer Baustein aller peBs-Karten, unverändert lassen), `_jetzt`, `_heute`, `_statistik`, `_technik` |

Passwort, Token und Codes nie in Fehlertexte, Log oder Diagnose. Der Sperrschutz bei der Anmeldung darf nicht umgangen werden.

Tests: `python -m pytest -q tests`.

## Meldungen und Wechsel (seit 3.2.0)

- **Ablauf:** Jeder Abruf mischt neue Einträge in `archiv.json` (`_archivieren` → `archiv.mischen`), der Dienst
  `yourloops.meldungen` (`tage: 0` = alles) liefert sie mit Klartext (`archiv.CODES`) und den Einstellungsänderungen an die
  Karte. Der Speicher in `speicher.json` reicht nur rund zwei Tage zurück, das Archiv bis zum Datenbeginn.
- **Archiv neu aufbauen:** `TAGE_FORMAT` in `const.py` hochzählen. Dann lädt die Integration alle Tage einmal neu (einige
  Minuten, `tageswerte_offen` am Status-Sensor zählt herunter). Vollständig gelieferte Tage werden dabei ersetzt.
- **Meldungsnummern sind nicht eindeutig:** Das DBLG1 beginnt sie manchmal neu. Deshalb gehört bei Alarmen die Zeit in den
  Schlüssel (`_schluessel`). In 3.2.0 fehlte das und ältere und neuere Meldungen überschrieben sich.
  Prüfen: Zahl der Alarme je Tag im Archiv mit der Statistik `yourloops:alarme` vergleichen.
- **Bedeutung der Codes:** aus dem öffentlichen Quelltext der YourLoops-Web-App (github.com/mdblp/blip) und der Anzeige am
  Gerät. Neue Codes in `CODES` ergänzen, sonst erscheint nur „Geräte-Alarm“ o. Ä.
- **Das überträgt YourLoops nicht:** Ladestand und Wechsel der Pumpenbatterie (nur 51001 „leer“, keine Vorwarnung), ignorierte
  KH-Empfehlungen, reine Hinweise am Gerät wie 20101 und 10004.
- **Transmitter:** nur Kennung und Ablaufdatum. Der erste bekannte Start ist zurückgerechnet (Ablauf minus
  `TRANSMITTER_TAGE` = 110, `geschaetzt: true`); wechselt die Kennung, gilt der Sensorstart kurz davor.
- **Zählregeln der Karte:** Wechsel innerhalb einer Stunde zählen als einer, beim Sensor drei Stunden, Batterie-Meldungen zwölf
  Stunden. KH-Empfehlung = `kh_extra` mit `art` `auto` (übernommen) oder `hybrid` (Menge geändert, Empfehlung in `empf`),
  `manual` = selbst eingetragen. Zeiträume beginnen frühestens mit dem ersten echten Eintrag, sonst stimmen Schnitte nicht.
- **Diagramme (seit 3.3.0):** vier Gruppen (`verlauf`, `zeit`, `kh`, `technik`) in `_diagramme`; ob eine zugeklappt ist, merkt
  sich `_zu`. Bausteine: `_saeulen`, `_balken`, `_raster` (Wochentag × 3 Stunden), `_alter` (Meldungen je Tag Tragezeit; unter
  einem Tag Tragezeit bleibt die Säule leer). Zielbereich nach Wochentag kommt aus den Statistiken `yourloops:zeit_…`.
  Farben fest: Unterzucker `--s1`, hoher Zucker `--s2`, Gerät `--s3`, neutral `--s0`. Neue Zählregeln auch unten in der
  zugeklappten Erklärung der Karte beschreiben. Zusammenhänge zeigen, keine Ursachen oder Therapie-Tipps nennen.
- **Hängt außerhalb des Repos daran:** Hinweiskarten „Vorname: …“ auf der Startseite in Home Assistant und die Automation
  „… – Pumpenbatterie leer merken“ (ruft `yourloops.daten` auf und sucht `code` 51001). Ändern sich Feldnamen
  oder Entitäts-IDs, dort mitziehen.
- **Tests:** `tests/test_meldungen.py`.

## Code-Feld und Alarm in Home Assistant (außerhalb des Repos)

- **Code-Feld (24.12.2026):** Tab „Diabetes-Daten“ (dashboard-diabetes-live, Pfad `diabetes`), sichtbar nur, solange ein Code nötig
  ist: `input_text.yourloops_code` + `script.yourloops_code_absenden` (nimmt nur Ziffern, leert das Feld, ruft `yourloops.code`),
  dazu „Neu anmelden“ und eine zugeklappte Kurzanleitung. Dasselbe steckt in der Karte „…: YourLoops neu anmelden“ auf der
  Startseite. Codes und Passwörter gibt nur der Nutzer ein, nie automatisch aus der Mail übernehmen.
- **Alarm (27.12.2026):** „peBs Zugangs-Alarm“ meldet sich am Handy, wenn 30 Minuten keine Daten kommen
  (`binary_sensor.pebs_zugang_yourloops_daten`) oder 15 Minuten lang eine Anmeldung nötig ist
  (`binary_sensor.pebs_zugang_yourloops_anmeldung`), alle 10 Minuten und zunehmend lauter, und blendet je eine Karte auf der
  Startseite ein. Beschreibung: `www/peBs-zugaenge/README.md` in Home Assistant.
- Beides hängt an den Status-Werten (`code_noetig`, `anmeldung_noetig`, `anmeldung_fehlgeschlagen`, `keine_zugangsdaten`), an
  `sensor.yourloops_letzte_daten` und am Attribut `nightscout` („HTTP 401/403“). Nicht umbenennen, ohne dort mitzuziehen.

## Kein alter Blutzuckerwert (seit 3.12.0)

- **Wunsch des Nutzers (29.12.2026):** Kommt kein neuer Wert, darf der alte höchstens 15–20 Minuten stehen bleiben, danach überall
  „–“ oder „nicht verfügbar“, einstellbar, dazu ein Alarm mit Grund – aber nicht, während ein neuer Sensor aufwärmt.
- **Hier:** `sensor.yourloops_glukose` ist nur verfügbar, solange die **Messung** (Attribut `zeit`, nicht die Ankunft) höchstens
  `number.yourloops_glukose_gueltig` Minuten alt ist (Vorgabe 15, 5–60, Ablage `anzeige.json`). Bis 3.11 waren es fest 30 Minuten ab
  Ankunft. YourLoops hinkt nach (Messung bei Ankunft meist 3–4 Minuten alt, vor dem nächsten Wert 8–9): unter 15 wird es oft kurz leer.
- **Karte:** `_frist` gilt auch für fremde Sensoren mit Messzeit im Attribut `date` (Nightscout behält den letzten Wert ewig); die Linie endet
  bei der letzten Messung.
- **Außerhalb des Repos:** Die Sensoren `sensor.pitsbz_…` (packages/diabetes.yaml) lesen dieselbe Zahl. Den Alarm „Kein Blutzuckerwert“ mit
  Grund macht der „peBs Zugangs-Alarm“ (Schlüssel `blutzucker`), Beschreibung in `www/peBs-zugaenge/README.md` in Home Assistant.

## Pumpenbatterie (seit 3.13.0)

- **Wunsch des Nutzers (29.12.2026):** Batteriestand bei „Geräte und Profil“; nach dem Wechsel stand der Hinweis „leer“ weiter da.
- **Grenze:** YourLoops liefert nur 51001 „leer“. Deshalb trägt der Nutzer den Wechsel ein (Dienst `yourloops.batterie`, Ablage
  `batterie.json` = `{wechsel: [Zeiten]}`); ein Eintrag weniger als 12 Stunden neben einem anderen berichtigt diesen.
- **Nachgeprüft am 29.12.2026** (Nutzer: „das muss in YourLoops hinterlegt sein“) mit `yourloops.abrufen` und `felder_tage: 4`: 22 Datenarten,
  kein Feld zu Batterie, Füllstand oder Füllmenge. `reservoirChanges` enthält nur den Zeitpunkt, `pumpSettings.payload.pump` nur Hersteller,
  Modell, Firmware; eine Menge steht nur bei `primes` (Schlauch befüllen). Nennt der Nutzer eine Stelle in YourLoops, die mehr zeigt, dort suchen.
  Vom Nutzer am selben Tag bestätigt: Die YourLoops-Webseite zeigt weder Füllstand noch Batterie. Das Handset zeigt beides
  (Systemstatus → Insulinpumpe → „Mehr…“: „Insulinfüllstand“, „Batterieladestand“), holt es per Bluetooth von der Pumpe und lädt es
  nicht hoch. Vergleich 29.12.2026, 18:13 Uhr: Handset 71 U, Schätzung 70,5 IE. 11 der 22 Datenarten waren in den 4 Tagen leer.
  Die Diagnose verdeckt Kennungen nur nach Feldnamen: Werte in `history.devices` (z. B. IMEI) kommen im Klartext, nicht weitergeben.
- **Schätzung** (`batterie.stand`, alle 5 Minuten): Zeit seit dem Wechsel gegen den Median der letzten 5 Laufzeiten (3–120 Tage). Ohne
  Eintrag gilt 12 Stunden nach der Meldung der Wechsel als angenommen (`wechsel_angenommen`). Immer „geschätzt“ nennen, bewusst
  ohne `device_class: battery`, damit kein Batterie-Alarm auf eine Schätzung reagiert.
- **Außerhalb des Repos:** Die Hinweiskarte „…: Pumpenbatterie leer“ auf der Startseite verschwindet, wenn das Attribut `leer` von
  `sensor.yourloops_pumpenbatterie` `false` ist, und hat selbst einen Knopf „Gewechselt“. Tests: `tests/test_batterie.py`.

## Vergleich zweier Zeiträume (seit 3.6.0)

- **Ablauf:** Karte → Dienst `yourloops.vergleich` (`aktion: starten`, `warten: false`) → Lauf im Hintergrund; die Karte fragt
  mit `stand` alle 0,7 s den Fortschritt (`lauf`) ab. Der Lauf hängt nicht an der offenen Seite. `lauf` steht nur im
  Speicher und ist nach einem Neustart leer, die Auswertungen bleiben.
- **Quelle:** nur Nightscout (`/api/v1/entries/sgv.json`, GET), damit beide Zeiträume gleich gerechnet werden, auch die Zeit
  vor dem DBLG1. Geladen wird die ganze Spanne vom frühesten bis zum spätesten Tag, damit das Monatsdiagramm keine Lücken hat.
- **Regeln der Rechnung:** ein Wert je 5-Minuten-Raster (mehrere = Mittel); ein Tag zählt ab 200 von 288 Werten, bei gewählter
  Uhrzeit anteilig. „Klarer Unterschied“ = die 95-%-Spanne aus neu gezogenen Wochen schließt 0 aus (fester Startwert, gleiche
  Eingabe = gleiches Ergebnis). Unter 14 Tagen je Zeitraum kommt ein Hinweis. Ändert sich die Rechnung, sind alte gespeicherte
  Ergebnisse nicht mehr vergleichbar: dann in der Karte erklären.
- **Zwischenspeicher:** fertige Tage werden nicht neu geladen; die letzten 3 Tage immer, lückenhafte Tage bis 60 Tage
  zurück. `neu_laden` holt alles frisch. Bei anderem Aufbau der Stundentabelle `FORMAT` in `vergleich.py` hochzählen.
- **Vorlagen:** „Seit DBLG1“ beginnt am Tag nach `erster_tag` (erster Tag mit Glukosewerten in `tage.json`, nicht der
  Datenbeginn laut YourLoops – der liegt früher). Kartenoption `vorher_name` benennt die Zeit davor.
- **Karte:** Das Formular wird nur einmal gebaut, neu gezeichnet wird nur die Ergebnisliste, und die steht unter dem
  Startknopf – so springt nichts. Texte bewerten nur den Unterschied, nennen keine Ursache und geben keine Therapie-Tipps.
- **Verschiedene Quellen** (anderer Sensor oder andere App laut Feld `device`) zeigt die Karte als Hinweis.
- **Tests:** `tests/test_vergleich.py`, nur erfundene Werte. Echte Zuckerwerte gehören nicht ins Repo.

## Loop-Alarm (seit 3.8.0)

- **Wunsch des Nutzers (27.12.2026):** eigene, sofort erkennbare Nachricht bei unterbrochenem Loop, Zeiten selbst einstellbar,
  Stufen wie bei der Tabletteneinnahme in peBs Medikamente („Wiederholen ab 1.14.0“ in deren CLAUDE.md), eigener Ton.
- **Ablauf:** `_loop_takt` läuft jede Minute und liest `werte["loop_aktiv"]`; `loop_alarm.pruefen` entscheidet. Ablage
  `loop_alarm.json` = `{einst, lauf}`, `lauf` = `{seit, n, erste, zuletzt, ruhe?, spaeter?}`. Nach einem Neustart zählt erst der
  erste echte Abruf (`_loop_bekannt`), nicht der wiederhergestellte Stand.
- **Ende:** Loop läuft, „Ruhe“ (gilt nur für diese Unterbrechung; ein späteres `seit` beginnt eine neue) oder `dauer_min` um.
- **Aufwärmen (seit 3.11.0, Wunsch vom 28.12.2026):** Während ein neuer Sensor aufwärmt, kein Alarm; Gesendetes wird gelöscht, `n` beginnt neu,
  `ruhe` bleibt. Danach zählt `erste_min` ab dem Ende des Aufwärmens. Reichen die YourLoops-Daten noch nicht so weit, wartet die
  Nachricht höchstens `DATEN_WARTEN` (30 Min.) länger, sonst käme ein Fehlalarm. Phase aus `sensor_gestartet` (`aufwaermen_bis`) über
  `_loop_warm` → `loop_alarm.aufwaermen`; ohne Endzeit 120 Min. (G7: 30), nie länger als `AUFWAERMEN_MAX` (3 Std.).
- **Kanäle:** `KANAL` und `KANAL_LAUT` nie umbenennen – der Nutzer hat am Handy je Kanal einen Ton eingestellt. Töne lassen
  sich bei Android nur am Handy wählen, nicht aus Home Assistant.
- **Laute Stufe** (`laut_art`): `ton` = eigener Alarm-Kanal, `ansage` = dazu TTS mit `media_stream: alarm_stream`, `wecker` =
  Kanal `alarm_stream` (derselbe Ton wie bei den Medikamenten).
- **Grenze:** Ohne neue Daten von YourLoops merkt der Alarm nichts, das steht auch in der Karte. Diesen Fall meldet der „peBs
  Zugangs-Alarm“ (nach 30 Minuten, siehe „Code-Feld und Alarm in Home Assistant“) – hier nicht noch einmal einbauen. Tests: `tests/test_loop_alarm.py`.

## Bildansicht der Karten (seit 3.4.0)

- **Wunsch des Nutzers (25.12.2026):** kein Fließtext, sondern Kacheln, Farben, Icons, Balken und Überschriften; das Wichtigste
  hervorgehoben. Gilt für „Meldungen“ und „Diabetes-Daten“ (und in peBs Diabetes-Live-Auswertung für „Diabetes Live“/„Verlauf“).
- Farben je Bedeutung gleich halten: in „Meldungen“ wie in den Diagrammen (`--s1` Unterzucker blau, `--s2` hoher Zucker orange,
  `--s3` Gerät grün), in „Daten“ Rot unter 70, Grün im Ziel, Orange darüber.
- „Diabetes-Daten“ besteht aus mehreren Karten `custom:pebs-yourloops-daten-karte` mit je einem `bereich` im Dashboard
  `dashboard-diabetes-live`, Ansicht `diabetes`; Diagramme und Eingaben daneben sind normale Home-Assistant-Karten.
- **Zeit in Bereichen, weitere Zeiträume (seit 3.9.0, Wunsch vom 28.12.2026):** gestern, vorgestern, dieser/letzter Monat, letzte und
  vorletzte 3 Monate aus `logik.weitere_zeitraeume` (Attribut `zeitraeume` an „Zeit im Zielbereich 14 Tage“), Karte `_zeitraeume`.
- **Langzeitverlauf (seit 3.9.0, Wunsch vom 28.12.2026):** `bereich: langzeit` ersetzt die Statistik-Graph-Karten; `_langLaden` holt Tageswerte
  `yourloops:*`, `_langzeit` fasst Wochen zusammen (Zuckerwerte nach Sensornutzung gewichtet), `_langKachel` zeichnet, `_wahl` liest ab.
- **Verläufe (seit 3.9.0, Wunsch vom 28.12.2026: Diagramme im Stil der Kacheln darüber):** `bereich: verlauf` mit `diagramme`,
  ersetzt die History-Graph-Karten im Tab. `_verlaufLaden` (Verlauf aus dem Recorder, alle 5 Minuten), `_diagramm`, `_zeiger`
  (Ablesen mit Finger oder Maus). Der Recorder liefert nur Änderungen – gleiche Werte sind keine Lücke; Lücke nur bei
  „nicht verfügbar“. „Insulin aktiv“ gilt nur zum Bolus (`punkte: true`). Entitäten der Installation nur in der Kartenkonfiguration.

- **Reservoir, Therapie-Einstellungen, Geräte (seit 3.10.0, Wunsch vom 28.12.2026: bunte Icons statt der Standardkarten):**
  `bereich: einstellungen` (`_einstellungen`) ersetzt die drei Entitäten-Karten unten im Tab. Die zwei Eingaben speichern über den Dienst
  `yourloops.reservoir` (`_resSpeichern`, Grenzen in `RES` wie in `beschreibung.py`), Rückmeldung direkt am Feld. Solange ein Feld
  den Fokus hat, zeichnet die Karte nicht neu; Ungespeichertes steht in `_res`.

## Versionsnummern und Releases

- Umbenannt am 28.12.2026: Das Repo hieß bis dahin `peBs-yourloops-getter`. GitHub leitet alte Adressen weiter; der Marketplace
  behält in Home Assistant Ordner, Domain und Karten-Adresse unverändert – dort heißt also nichts neu.
- Jede Änderung an `custom_components/` bekommt eine neue Versionsnummer `x.y.z`: Fehlerbehebung → z, neue Funktion → y, große Umstellung → x.
- Die Nummer steht an diesen Stellen und muss überall gleich sein:
  - `custom_components/yourloops/manifest.json` („version“)
  - `custom_components/yourloops/const.py` (`VERSION`)
- Nach dem Push auf `main` legt die Action „Release“ (`.github/workflows/release.yml`) Tag und GitHub-Release mit dieser Nummer an (ohne „v“, z. B. `1.4.0`). Die Commit-Texte seit dem letzten Release werden zu den Release-Notes, die Home Assistant im Update-Dialog zeigt – deshalb als Betreff „x.y.z: Was ist neu“ und darunter kurz auf Deutsch, was sich ändert.
- Ohne neue Nummer gibt es kein Release, und der Marketplace in Home Assistant bietet kein Update an; die Action schlägt dann fehl. Tags und Releases nicht von Hand anlegen oder verschieben.
- In Home Assistant installieren: warten, bis GitHub das Release in der Liste zeigt (`gh api repos/bryce2071/peBs-ha-yourloops-live-importer/releases --jq '.[0].tag_name'` ergibt `x.y.z`; das dauert manchmal einige Minuten, vorher sieht es der Marketplace nicht), dann im Marketplace `update_information` und `download` für dieses Repo. Den Neustart nie selbst auslösen, sondern in die Neustart-Zentrale eintragen (`pebs_logs_auswertung.neustart`: vor der Installation `aktion: arbeite`, danach `aktion: wunsch`; Regel seit 29.12.2026).

## Dubletten (Regel für alle peBs-Integrationen, festgelegt am 27.12.2026)

- Wunsch des Nutzers: Vor jedem automatischen Anlegen oder Übernehmen prüfen, ob es das schon gibt.
  - Sicher doppelt: das neue Exemplar von selbst weg, das ältere bleibt mit allem, was daran hängt. Nur eine Meldung
    „… war eine Dublette“ – keine Aufgabe, zählt nirgends mit –, mit „Zurückholen“, wo es geht.
  - Unsicher: eine Frage „Ist das doppelt?“ mit Ja und Nein und beiden Dokumenten bzw. Einträgen direkt darunter
    (nebeneinander, am Handy untereinander). Nur dann eine Aufgabe.
  - Anderes Datum, anderer Betrag, andere Nummer oder eine andere Person im Haushalt: kein Doppel, keine Frage.
- Dokumente (Paperless, Synology Drive) prüft und löscht nur peBs Assistent; hier geht es um die eigenen Einträge.
  Vorbild: Repo peBs-ha-assistent, `dubletten_logik.py`, `dubletten.py`, in der Karte `_dublettenHtml` und
  `_dubletteFrageHtml` (dort in der CLAUDE.md: „Dubletten ab“).
- Diese Regel ist hier nur festgehalten. Was es in dieser Integration schon gegen Doppeltes gibt, steht oben; bei der
  nächsten passenden Änderung angleichen. Verlangt eine Regel oben ausdrücklich ein OK vor dem Löschen, vorher fragen.

## Home-Assistant-Schnittstellen

- **Geräte-Angaben:** `DeviceInfo` vollständig beim Anlegen füllen, nie nachträglich mit `info["…"] = …` (entfällt mit Home Assistant 2027.12).

## Aktualisieren-Knopf und „Zuletzt aktualisiert“ (feste Regel für alle peBs-Karten, 27.12.2026)

- Jeder Knopf, der Daten neu holt, nutzt den gemeinsamen Baustein `PebsAktualisieren` (Attribut `data-pebs-ak`, unverändert
  aus den anderen Karten): Solange es läuft, dreht sich das ⟳; danach kurz ✓ (grün) oder rot mit dem Grund. Holt die
  Integration von selbst Daten, setzt die Karte `data-pebs-ak="laeuft"`.
- Beim Knopf steht immer `pebsStand(zeit)`: „Zuletzt aktualisiert: TT.MM.JJJJ, HH:MM Uhr“ – mit Datum, nicht „Stand“,
  „heute“ oder „vor 5 Min.“. `zeit` ist der letzte gelungene Abruf der Integration; lädt der Knopf nur die Ansicht neu,
  der Zeitpunkt dieses Ladens. Nach dem Aktualisieren muss dort die neue Zeit stehen.
- `pebsStand` steht direkt hinter `PebsAktualisieren` und ist in allen peBs-Karten gleich.

## Veröffentlichung: Lizenz, Haftungsausschluss, keine echten Daten

Das Repo ist öffentlich. Seit 6.12.2026 gilt (so für alle peBs-Repos festgelegt):

- Lizenz MIT (Datei `LICENSE`). Die README endet mit dem Abschnitt „Haftungsausschluss“ (privates Hobbyprojekt,
  kostenlos und ohne Gewähr, Nutzung auf eigene Gefahr, darunter eine englische Zeile) – beim Überarbeiten der
  README stehen lassen.
- Tests, Beispiele und Kommentare nur mit erfundenen Namen und Orten (z. B. „Musterstadt“): keine echten Namen,
  Adressen, Koordinaten, Kennzeichen, Vertrags- oder Versichertennummern, Zugangsdaten oder Messwerte.
- Seit 3.8.1 stehen die Nightscout-Sensoren für die Chips unter „Insulin aktiv“ nicht mehr fest in
  `www/daten-karte.js`, sondern in der Kartenkonfiguration (`nightscout_iob`, `nightscout_cob`) – keine
  Entitäts-IDs aus der eigenen Installation in den Code schreiben.

## Volle Breite (ab 3.14.0)

Regel des Nutzers (30.12.2026) für alle peBs-Karten: Die Karte nutzt immer die ganze Breite (100 %), passend zum Gerät.
Keine feste Höchstbreite (`max-width` in Pixeln) und kein `margin: 0 auto` am äußeren Rahmen der Karte (`:host`, `ha-card`,
äußerster Behälter). Begrenzt werden dürfen nur einzelne Teile im Inneren (Fenster, Hinweiszettel, Fließtext, einzelne Felder).
Im Dashboard steht eine Karte, die allein auf einer Ansicht ist, in einer Ansicht vom Typ `panel` – eine Abschnitts-Ansicht
(`sections`) begrenzt die Breite selbst. In der Karte zugeklappt erklärt („Volle Breite“).

## Fragezeichen und Zahnrad (ab 3.15.0, gemeinsamer Baustein `PebsLeiste`)

- Regel des Nutzers für alle peBs-Karten (30./31.12.2026): Erklärungen nur hinter einem Fragezeichen, Einstellungen nur hinter
  einem Zahnrad, beide rechts über der Karte; Erklärungen einzelner Abschnitte hinter einem kleinen grünen Fragezeichen.
- Bausteine `PebsKlappen` und `PebsLeiste` (unverändert aus peBs Familienaufgaben 1.25.0) stehen in `meldungen-karte.js` und
  `vergleich-karte.js` vor „Animierter Aktualisieren-Knopf“; `daten-karte.js` hat nur `PebsKlappen`.
- Meldungen und Vergleich (je allein in ihrem Tab, Gerüst wird nur einmal gebaut): `_plZeichnen()` nach dem Bauen und nach jedem
  Laden (`schonen: true`), `hilfe` = [„Zu dieser Karte“, `_hilfeKarte()`], [„Allgemein“, `_hilfeAllgemein()`]. Die Version steht
  in der Kopfzeile (`pebsVersion` aus der Antwort des Dienstes), `#ver` gibt es nicht mehr. Eigene Einstellungen haben die Karten
  nicht; `pebsEinstellungenPlatz()` für die Schalter von „peBs Menü-Zahlen“.
- Vergleich: eigene Pfeile (`.pf`) und eigene „Zuklappen“-Knöpfe sind weg – das macht `PebsKlappen`.
- Daten-Karte (steht mit je einem `bereich` mehrfach im Tab „Diabetes-Daten“): kein `PebsLeiste`, sondern `_hilfeK` – kleines
  grünes Fragezeichen in einer schmalen Zeile rechts über dem Inhalt (`.hk-zeile`), beim Loop-Alarm in dessen Überschrift.
  `kopf` hat keine Erklärung. „Zeiten, Ton und Handy einstellen“ im Loop-Alarm bleibt im Kasten (gehört zu diesem Abschnitt).
- Neue Erklärungen: Meldungen/Vergleich in `_hilfeKarte()`, Daten-Karte in `HILFE[bereich]`.
- Geprüft am 1.1.2027: `pytest`, Test-Browser (echtes Chrome, erfundene Daten, 420 px): Fragezeichen öffnet, bleibt nach dem
  Neuzeichnen offen, Zeile über Meldungen und Vergleich mit beiden Abschnitten und Version. Nicht geprüft: Bereiche verlauf,
  statistik, langzeit, technik im Bild, Karten mit echten Daten, echtes Home Assistant.

## Felder im Karten-Editor (ab 3.16.0)

- Wunsch des Nutzers (1.1.2027): alles im gewohnten Editor von Home Assistant in Feldern ändern, nie nur im Code.
- Gemeinsamer Baustein `PebsFelder` (gleich in allen peBs-Karten): Karten geben `PebsFelder.form([...])` in `getConfigForm()`
  zurück, Zeilen einer Entitäten-Karte `PebsFelder.element([...])` in `getConfigElement()`. Jede neue Einstellung dort eintragen.
- Regeln: lange Listen ans Ende, Überschriften nach oben; keine Listen in Listen (flache Felder nehmen und in `setConfig`
  umrechnen); Schalter nur so, dass „aus“ der Standard ist (`ohne_…`), weil ein fehlender Wert als „aus“ erscheint; Auswahlwerte
  als Text. `PebsFelder.sauber(config)` vor dem Mischen mit Standardwerten, geleerte Felder kommen als `undefined`.
- `ohne_hilfe: true` ersetzt im Editor das ältere `hilfe: false` (gilt weiter).
