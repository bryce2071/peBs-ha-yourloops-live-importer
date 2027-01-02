/* peBs YourLoops Daten – aktuelle Werte, heute, Statistik und Technik als Bilder, Balken und Kacheln
 * type: custom:pebs-yourloops-daten-karte
 * bereich: jetzt        # kopf | jetzt | heute | verlauf | statistik | langzeit | technik | einstellungen | loopalarm
 * diagramme:            # nur bei „verlauf“ – je Eintrag eine Kachel mit Verlauf (ohne Angabe: Glukose, Basalrate, Insulin aktiv)
 *   - entity: sensor.…  # name, stunden (Standard 24), art: glukose | stufen | linie, farbe: blau | lila | tuerkis …, icon
 * nightscout_iob: sensor.…  # optional, bei „jetzt“: Insulin aktiv laut Nightscout (Chip unter „Insulin aktiv“)
 * nightscout_cob: sensor.…  # optional, bei „jetzt“: Kohlenhydrate aktiv laut Nightscout
 */
(() => {
  const TAG = "pebs-yourloops-daten-karte";
  if (customElements.get(TAG)) return;
  const P = "sensor.yourloops_", B = "binary_sensor.yourloops_", STD = 3600e3, TAGMS = 24 * STD;
  const BEREICHE = ["kopf", "jetzt", "heute", "verlauf", "statistik", "langzeit", "technik", "einstellungen", "loopalarm"];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const da = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
  const zahl = (v, n = 0) => (da(v) ? Number(v).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: n }) : "–");
  const icon = (i) => `<ha-icon icon="${i}"></ha-icon>`;
  const stufe = (v) => (!da(v) ? "grau" : v < 70 ? "rot" : v <= 180 ? "gruen" : v <= 250 ? "orange" : "dunkel");
  const klemme = (v, a, b) => Math.max(a, Math.min(b, v));

  const STATUS = { ok: "Verbunden", code_noetig: "Code nötig", anmeldung_noetig: "Anmeldung nötig", anmeldung_fehlgeschlagen: "Anmeldung fehlgeschlagen", keine_zugangsdaten: "Zugangsdaten fehlen", kein_patient: "Kein Patient freigegeben", kein_zugriff: "Kein Zugriff", fehler: "Fehler" };

  const FELDER_NEU = "<b>Einstellungen in Feldern (neu in 3.16):</b> So änderst du, was die Karte zeigt: Dashboard bearbeiten (Stift oben rechts), dann bei der Karte „Bearbeiten“. Alles steht dort in Feldern, ohne Code.";
  const HK_NEU = "<b>Kleines Fragezeichen (neu in 3.15):</b> Diese Erklärung steht hinter dem kleinen grünen Fragezeichen rechts oben an der Karte. Tippen öffnet sie grün umrandet, ein zweiter Tipp oder „Zuklappen“ schließt sie. Aufklappbare Zeilen zeigen rechts einen Doppelpfeil und haben am Ende die Zeile „Zuklappen“. Die Karte nutzt immer die ganze Breite des Fensters.";
  const HILFE = {
    jetzt: ["<b>Aktualisieren</b> (oben rechts) fragt YourLoops sofort ab. Der Pfeil dreht sich, bis die Antwort da ist, dann steht dort „Aktualisiert“ oder der Grund, warum es nicht ging. Links daneben steht mit Datum und Uhrzeit, wann zuletzt aktualisiert wurde, und von wann die Daten sind. <b>„Noch nichts Neues“</b> heißt: Der Abruf hat geklappt, aber YourLoops hat noch keinen neueren Wert. Von allein wird alle 5 Minuten abgerufen.",
      "Der große Kasten zeigt den letzten Wert aus YourLoops: grün = 70–180, orange = über 180, dunkelorange = über 250, rot = unter 70. Der Punkt auf dem Balken zeigt, wo der Wert im Bereich liegt. <b>Neu in 3.12:</b> Ist die letzte Messung älter als „Glukose gilt höchstens“ (Vorgabe 15 Minuten, einstellbar über die Entität number.yourloops_glukose_gueltig), steht hier „–“ statt eines alten Werts.",
      "<b>Loop:</b> grün = läuft, orange = nicht in Betrieb (dann läuft die Sicherheitsbasalrate) mit der Zeit seit dem Umschalten.",
      "<b>Insulin aktiv (DBLG1)</b> ist der Stand beim letzten Bolus und kann deshalb älter sein; Nightscout rechnet laufend selbst.",
      "<b>Reservoir</b> ist geschätzt: Füllmenge minus abgegebenes Insulin."],
    heute: ["Alles seit Mitternacht. Der Ring zeigt die Zeit im Zielbereich, der Balken darunter die Verteilung.",
      "Bei Insulin, KH und Alarmen zeigt der Balken, wie viel vom Tagesschnitt der letzten 7 Tage heute schon erreicht ist."],
    verlauf: ["<b>Neu in 3.9 – Verläufe als Kacheln:</b> Oben steht der aktuelle Wert, darunter der Verlauf, unten Tiefst- und Höchstwert. Mit dem Finger oder der Maus über das Diagramm fahren zeigt Uhrzeit und Wert an dieser Stelle. Antippen der Überschrift öffnet den Verlauf in Home Assistant.",
      "<b>Blutzucker:</b> Die Linie hat die Farbe des Bereichs: grün = 70–180, orange = über 180, dunkelorange = über 250, rot = unter 70. Der grüne Streifen ist der Zielbereich.",
      "<b>Insulin aktiv (DBLG1)</b> kennt YourLoops nur zum Zeitpunkt eines Bolus. Dazwischen bleibt die Linie auf dem letzten Stand stehen, das Insulin wirkt in Wirklichkeit weiter ab. Jeder Punkt ist ein neuer Stand.",
      "Die Kacheln holen den Verlauf alle 5 Minuten neu, der aktuelle Wert kommt sofort dazu.",
      "<b>Neu in 3.12 – kein alter Blutzucker:</b> Ist die letzte Messung zu alt, steht oben „–“ mit der Uhrzeit der letzten Messung, und die Linie hört dort auf."],
    statistik: ["<b>Neu in 3.9 – mehr Zeiträume:</b> gestern, vorgestern, dieser und letzter Monat, letzte und vorletzte 3 Monate. Alles außer „heute“ rechnet mit vollständigen Tagen bis gestern. „Letzte 3 Monate“ läuft bis gestern, „vorletzte 3 Monate“ sind die drei Monate davor. Fehlen Tage, steht in Orange dabei, wie viele vorhanden sind.",
      "7 und 14 Tage sind vollständige Tage bis gestern, „heute“ läuft noch.",
      "Haken und Ausrufezeichen beziehen sich auf die Ziele des internationalen Konsens: über 70 % im Zielbereich, unter 4 % unter 70, unter 25 % über 180, Schwankung höchstens 36 %."],
    langzeit: ["<b>Neu in 3.9 – Langzeitverlauf als Kacheln:</b> Oben vier Diagramme je Woche (Montag bis Sonntag, letzte 17 Wochen), darunter drei je Tag (letzte 30 Tage). Mit dem Finger oder der Maus auf eine Säule gehen zeigt Datum und genaue Werte.",
      "Gerechnet wird mit vollständigen Tagen bis gestern. Blasse Säulen und Punkte sind Wochen mit weniger als 5 Tagen Daten.",
      "<b>Schwankung (CV)</b> ist der Durchschnitt der einzelnen Tage und deshalb meist kleiner als der Wert über 7 oder 14 Tage weiter oben. Die gestrichelte Linie ist das Ziel von höchstens 36 %."],
    technik: ["Die Balken zeigen, wie viel der Laufzeit schon vorbei ist: beim Sensor bis zum Ablauf, beim Reservoir bis zur Prognose, wann es leer ist.",
      "Der Verlauf der Sicherheitsbasalrate kommt aus den Einstellungen des DBLG1; der farbige Balken ist die aktuelle Stunde."],
  };
  HILFE.einstellungen = ["<b>Neu in 3.10 – Reservoir, Therapie-Einstellungen und Geräte als Kacheln.</b> Antippen einer Kachel öffnet den Verlauf des Werts.",
    "<b>Pumpe zeigt gerade:</b> Den Füllstand von der Pumpe ablesen, eintragen und „Speichern“ antippen. Ab da rechnet die Schätzung mit diesem Wert weiter. <b>Füllmenge beim Wechsel</b> ist die Menge, mit der das laufende Reservoir gefüllt wurde; sie gilt auch für die nächsten Reservoirs. Beides ändert nur die Schätzung hier, nichts an der Pumpe. Das ✕ leert das Feld; bleibt es leer, steht danach wieder der bisherige Wert dort.",
    "<b>Neu in 3.13 – Pumpenbatterie:</b> YourLoops überträgt keinen Ladestand und keinen Wechsel, nur „Pumpenbatterie leer“. Nach dem Wechsel <b>„Batterie gewechselt“</b> antippen, dann verschwindet auch der Hinweis auf der Startseite. Vergessen? Unter „Anderer Zeitpunkt“ nachtragen oder berichtigen; „Rückgängig“ gibt es einen Tag lang.",
    "<b>Der Stand der Batterie ist geschätzt</b>, nicht gemessen: Zeit seit dem Wechsel, verglichen mit der üblichen Laufzeit deiner letzten Batterien. Eine schwache Batterie kann früher leer sein – es gilt immer die Anzeige der Pumpe. Ohne Eintrag wird 12 Stunden nach der Meldung angenommen, dass gewechselt wurde.",
    "<b>Abgegeben seit dem Wechsel:</b> Basal, Bolus und das Insulin zum Befüllen von Schlauch und Katheter.",
    "<b>Therapie-Einstellungen</b> kommen aus dem DBLG1 und lassen sich nur dort ändern. Bei der Aggressivität ist der Strich in der Mitte 100 %. „vorher“ zeigt den letzten anderen Wert und wann er geändert wurde."];
  HILFE.loopalarm = ["<b>Neu in 3.8 – Loop-Alarm:</b> Läuft der Loop nicht mehr, kommt nach der eingestellten Zeit eine Nachricht aufs Handy. Darin läuft eine Uhr mit, wie lange er schon steht.",
    "<b>Stufen:</b> erste Nachricht, dann Wiederholungen, ab der gewählten Wiederholung laut. Schluss ist, wenn der Loop wieder läuft, du „Weiß ich – Ruhe“ antippst oder die Höchstdauer um ist. Ruhe gilt nur für diese eine Unterbrechung.",
    "<b>Neu in 3.11 – Sensor wärmt auf:</b> Solange ein neuer Sensor aufwärmt, kommt kein Loop-Alarm, und eine schon gesendete Nachricht verschwindet. Danach beginnt die Wartezeit neu: Läuft der Loop nicht an, kommt die erste Nachricht nach der eingestellten Zeit. Hinken die Daten von YourLoops hinterher, wartet sie bis zu 30 Minuten länger, damit es keinen Fehlalarm gibt. „Ruhe“ gilt weiter.",
    "<b>Laute Stufe:</b> „Eigener Ton“ nimmt den Ton des Kanals „Loop unterbrochen – Alarm“. „Ansage“ spricht zusätzlich in Wecker-Lautstärke. „Wecker“ nutzt den Alarm-Kanal der Home-Assistant-App, denselben wie bei den Medikamenten.",
    "<b>Verzögerung:</b> YourLoops wird alle 5 Minuten abgefragt und hinkt oft einige Minuten nach. Die Nachricht kommt also etwas später als eingestellt. Kommen gar keine Daten an (Handset ohne Internet), merkt der Alarm nichts. Er ersetzt die Alarme am Handset nicht."];
  const ALLE = "<b>Neu in 3.4:</b> Bildansicht statt Text und Tabellen. Antippen einer Kachel öffnet den Verlauf des Werts. Texte und Zahlen lassen sich markieren und kopieren. Nur zur Übersicht, keine Grundlage für Therapieentscheidungen.";

  const CSS = `
  :host{display:block;color:var(--primary-text-color);-webkit-user-select:text;user-select:text;container-type:inline-size;line-height:1.4;
    --gruen:#2e9e4f;--orange:#ef6c00;--dunkel:#d84315;--rot:#d32f2f;--blau:#4269d0;--lila:#8e63c7;--tuerkis:#1c8f86;--grau:#7b8188;--t2:var(--secondary-text-color,#666);
    --fl:var(--ha-card-background,var(--card-background-color,#fff));--rand:var(--divider-color,#ddd);--leise:color-mix(in srgb,var(--primary-text-color) 6%,transparent)}
  *{box-sizing:border-box}
  .alles{display:grid;gap:12px}
  .raster{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}
  .breit{grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))}
  .k{position:relative;min-width:0;background:var(--fl);border:1px solid var(--rand);border-radius:16px;padding:14px;--f:var(--blau)}
  .k[data-e]{cursor:pointer}.k[data-e]:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
  .f-gruen{--f:var(--gruen)}.f-orange{--f:var(--orange)}.f-dunkel{--f:var(--dunkel)}.f-rot{--f:var(--rot)}.f-lila{--f:var(--lila)}.f-tuerkis{--f:var(--tuerkis)}.f-grau{--f:var(--grau)}
  .n{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:500}
  .n i{flex:none;width:36px;height:36px;border-radius:11px;display:grid;place-items:center;background:color-mix(in srgb,var(--f) 17%,transparent);color:var(--f);--mdc-icon-size:21px}
  .n small{margin-left:auto;font-size:12px;font-weight:400;color:var(--t2);text-align:right}
  .w{font-size:26px;font-weight:600;line-height:34px;margin-top:8px}.w small{font-size:14px;font-weight:400;color:var(--t2)}
  .z{font-size:13px;color:var(--t2);line-height:18px}
  .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.chips span{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;line-height:17px;padding:3px 9px;border-radius:99px;background:color-mix(in srgb,var(--f) 13%,transparent);--mdc-icon-size:15px}
  .chips span.aus{background:var(--leise);color:var(--t2)}
  .bar{position:relative;height:10px;border-radius:5px;background:var(--leise);overflow:hidden;margin:10px 0 5px}.bar i{display:block;height:100%;border-radius:5px;background:var(--f)}
  .unter{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--t2)}
  .stapel{display:flex;gap:2px;height:18px;border-radius:9px;overflow:hidden;margin-top:10px}.stapel i{min-width:3px}
  .leg{display:flex;flex-wrap:wrap;gap:3px 14px;font-size:12.5px;margin-top:7px}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
  .b1{background:#a31515}.b2{background:#e57373}.b3{background:#43a047}.b4{background:#ffb74d}.b5{background:#ef6c00}.i1{background:var(--blau)}.i2{background:var(--lila)}
  .kopf{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:2px 4px}.kopf h2{display:flex;align-items:center;gap:8px;margin:0;font-size:20px;font-weight:500;--mdc-icon-size:24px}
  .kopf .rechts{margin-left:auto;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:4px 10px;font-size:13px;color:var(--t2);text-align:right}.kopf .schlecht{color:var(--rot);font-weight:500}
  .kopf button{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:7px 11px;border:1px solid var(--rand);border-radius:10px;background:transparent;color:var(--primary-text-color);font:inherit;font-size:14px;cursor:pointer;--mdc-icon-size:18px}
  .kopf button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
  /* Glukose */
  .held{color:#fff;border:0;overflow:hidden;background:linear-gradient(125deg,#1b7a3d,#35a85c)}
  .held.f-orange{background:linear-gradient(125deg,#b34700,#e2761b)}.held.f-dunkel{background:linear-gradient(125deg,#8f2408,#cf471a)}.held.f-rot{background:linear-gradient(125deg,#8e1515,#cf3636)}.held.f-grau{background:linear-gradient(125deg,#4a5058,#6d747c)}
  .held .deko{position:absolute;right:-18px;top:-14px;--mdc-icon-size:130px;opacity:.13}.held>*{position:relative}.held>.deko{position:absolute}
  .held .z,.held .n small{color:#fff}.gross{display:flex;align-items:baseline;gap:10px;margin:4px 0 2px;text-shadow:0 1px 3px rgba(0,0,0,.35)}.gross b{font-size:54px;line-height:60px;font-weight:700}.gross span{font-size:32px}.gross em{font-style:normal;font-size:14px}
  .skala{position:relative;height:12px;border-radius:6px;margin:14px 0 4px;background:linear-gradient(90deg,#ff8a80 0 10.7%,#b9f6ca 10.7% 50%,#ffd180 50% 75%,#ff8f5c 75%)}
  .skala i{position:absolute;top:50%;width:20px;height:20px;margin:-10px;border-radius:50%;background:#fff;border:4px solid #222;box-shadow:0 1px 4px rgba(0,0,0,.5)}
  .marken{position:relative;height:16px;font-size:11px}.marken span{position:absolute;transform:translateX(-50%)}
  .warn{background:color-mix(in srgb,var(--orange) 14%,var(--fl));border-color:color-mix(in srgb,var(--orange) 55%,transparent)}
  .ok{background:color-mix(in srgb,var(--gruen) 9%,var(--fl))}
  /* Reservoir als Behälter */
  .tank{display:flex;gap:14px;align-items:center;margin-top:8px}.behaelter{position:relative;flex:none;width:52px;height:74px;border:3px solid var(--f);border-top-width:5px;border-radius:6px 6px 14px 14px;overflow:hidden}
  .behaelter i{position:absolute;left:0;right:0;bottom:0;background:color-mix(in srgb,var(--f) 55%,transparent)}.behaelter b{position:absolute;inset:0;display:grid;place-items:center;font-size:13px}
  /* Ring */
  .ringzeile{display:flex;align-items:center;gap:16px;margin-top:4px}.ring{position:relative;flex:none;width:104px;height:104px}.ring svg{width:100%;height:100%}.ring circle{fill:none;stroke-width:9}
  .ring .s{stroke:var(--leise)}.ring .b{stroke:var(--f);stroke-linecap:round}.ring div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}.ring b{font-size:24px;line-height:28px}.ring span{font-size:12px;color:var(--t2)}
  /* Verlauf */
  .n[data-e]{cursor:pointer}.n[data-e]:focus-visible{outline:2px solid var(--primary-color);outline-offset:3px;border-radius:8px}.n>ha-icon{color:var(--t2);--mdc-icon-size:20px}
  .vk{display:flex;flex-direction:column}.vk .dia{margin-top:auto}.vk .chips{margin-bottom:14px}
  .vw{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 10px}.vw .w b{color:var(--f);font-weight:700;font-size:30px}
  .dia{position:relative;height:190px;margin:12px 0 22px 34px;touch-action:pan-y;cursor:crosshair}.dia svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .dia .gitter{stroke:var(--rand);stroke-width:1;vector-effect:non-scaling-stroke;opacity:.7}.dia .grenze{stroke:var(--gruen);stroke-width:1;stroke-dasharray:4 4;vector-effect:non-scaling-stroke;opacity:.8}
  .dia .linie{fill:none;stroke-width:2.6;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
  .dia span{position:absolute;font-size:11.5px;line-height:14px;color:var(--t2);white-space:nowrap;pointer-events:none}.dia .y{right:100%;margin-right:7px;transform:translateY(-50%)}.dia .x{top:100%;margin-top:6px;transform:translateX(-50%)}
  .dia .y.ziel{color:var(--gruen);font-weight:600}.dia em{position:absolute;width:8px;height:8px;margin:-4px;border-radius:50%;background:var(--fl);border:2px solid var(--f);pointer-events:none}
  .dia em.jetzt{width:14px;height:14px;margin:-7px;background:var(--f);border:3px solid var(--fl);box-shadow:0 0 0 2px var(--f)}
  .dia .zeiger{position:absolute;top:0;bottom:0;width:0;border-left:1.5px solid var(--primary-text-color);opacity:.55;pointer-events:none}.dia .blase{top:-4px;padding:4px 9px;border-radius:9px;background:var(--primary-text-color);color:var(--fl);font-size:12.5px;line-height:17px;font-weight:600;z-index:1}
  .dia .leer{inset:0;display:grid;place-items:center;font-size:13px;white-space:normal;text-align:center}
  /* Langzeit */
  .lang{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}@container (min-width:680px){.lang{grid-template-columns:repeat(2,minmax(0,1fr))}.lang .doppelt{grid-column:span 2}}@container (min-width:1240px){.lang{grid-template-columns:repeat(4,minmax(0,1fr))}}
  .sl{position:absolute;bottom:0;display:flex;flex-direction:column-reverse;gap:1.5px;border-radius:5px 5px 0 0;overflow:hidden;pointer-events:none}.sl i{display:block;flex:none;min-height:0}.blass{opacity:.4}
  .dia em.p{width:11px;height:11px;margin:-5.5px;background:var(--p,var(--f));border:2px solid var(--fl)}.dia .blase.viel{white-space:pre;font-weight:500;line-height:18px}
  .dia .wahl{position:absolute;top:0;bottom:0;background:var(--primary-text-color);opacity:.09;border-radius:5px;pointer-events:none}
  .r1{background:var(--rot)}.r2{background:var(--orange)}.r3{background:var(--grau)}.t1{background:var(--tuerkis)}.g1{background:var(--gruen)}
  /* Statistik */
  .zeile{display:grid;grid-template-columns:64px 1fr 62px;align-items:center;gap:10px;margin-top:10px;font-size:14px}.zeile .stapel{margin:0;height:24px}.zeile b{font-size:18px;text-align:right}
  .zeile.zr{grid-template-columns:minmax(118px,auto) 1fr 62px}.zr>span:first-child{width:clamp(118px,24cqi,190px);line-height:18px}.zr small{display:block;font-size:11.5px;line-height:15px;color:var(--t2)}.zr small.knapp{color:var(--orange)}.k hr{border:0;border-top:1px solid var(--rand);margin:12px 0 2px}
  .drei{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px}.drei div{background:var(--leise);border-radius:10px;padding:6px 4px;text-align:center;min-width:0}.drei b{display:block;font-size:16px;line-height:22px}.drei span{font-size:11.5px;color:var(--t2)}
  .drei .haupt{background:color-mix(in srgb,var(--f) 14%,transparent)}
  .urteil{display:flex;align-items:center;gap:6px;margin-top:9px;font-size:12.5px;--mdc-icon-size:17px;color:var(--t2)}.urteil.ja ha-icon{color:var(--gruen)}.urteil.nein ha-icon{color:var(--orange)}
  /* Technik */
  h3{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:600;margin:0 0 10px;--mdc-icon-size:21px}h3 ha-icon{color:var(--primary-color)}
  .essen{display:grid;gap:10px}.essen>div{display:grid;grid-template-columns:34px minmax(82px,1fr) repeat(3,auto);align-items:center;gap:8px;--mdc-icon-size:22px;font-size:14px}.essen ha-icon{color:var(--orange)}
  .essen span{display:inline-grid;justify-items:center;min-width:52px;padding:4px 6px;border-radius:10px;background:color-mix(in srgb,var(--orange) var(--a),transparent);font-weight:600}.essen small{font-size:11px;font-weight:400;color:var(--t2);display:block}
  .saeulen{display:flex;align-items:flex-end;gap:2px;height:84px}.saeulen i{flex:1;border-radius:3px 3px 0 0;background:color-mix(in srgb,var(--blau) 42%,transparent)}.saeulen i.jetzt{background:var(--orange)}
  .liste{display:grid;gap:8px}.liste>div{display:flex;align-items:center;gap:10px;font-size:14px}.liste small{flex:none;width:78px;color:var(--t2);font-size:12px}.liste b{margin-left:auto;white-space:nowrap}
  details>summary{cursor:pointer;color:var(--primary-color);display:flex;align-items:center;gap:7px;list-style:none;min-height:32px;font-size:13px;--mdc-icon-size:18px}details>summary::-webkit-details-marker{display:none}summary:focus-visible{outline:2px solid var(--primary-color);border-radius:6px}
  /* Kleines Fragezeichen am Abschnitt (gleich in allen peBs-Karten mit Abschnitts-Erklärungen) */
  .hk-knopf { flex: none; align-self: center; width: 40px; height: 40px; margin: -9px -8px -9px auto; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--success-color, #43a047); cursor: pointer; display: inline-grid; place-items: center; font: inherit; vertical-align: middle; }
  .hk-knopf ha-icon, h2 .hk-knopf ha-icon, h3 .hk-knopf ha-icon, h4 .hk-knopf ha-icon { --mdc-icon-size: 22px; color: var(--success-color, #43a047); }
  .hk-knopf:hover, .hk-knopf:focus-visible { background: color-mix(in srgb, var(--success-color, #43a047) 18%, transparent); outline: none; }
  .hk-kopf { display: flex; align-items: center; gap: 6px; }
  .hk-text { margin: 6px 0 8px; border: 2px solid var(--success-color, #43a047); border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--success-color, #43a047) 9%, var(--card-background-color, #fff)); font-weight: 400; text-align: left; }
  .hk-text[hidden] { display: none; }
  .hk-inhalt { padding: 8px 12px; font-size: 13px; line-height: 1.45; color: var(--primary-text-color); }
  .hk-inhalt ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; } .hk-inhalt p { margin: 6px 0 0; } .hk-inhalt b { font-weight: 600; }
  .hk-zu { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 26px; margin: 0; padding: 2px 12px; border: 0; border-radius: 0; background: var(--success-color, #43a047); color: #fff; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; text-align: left; --mdc-icon-size: 16px; }
  .hk-zu ha-icon { color: #fff; --mdc-icon-size: 16px; }
  .hk-zeile{display:flex;justify-content:flex-end;min-height:22px;margin-bottom:-8px}.hk-zeile .hk-knopf{margin:-9px -4px}.kopf .hk-knopf{margin:0 -4px 0 0;border:0;min-height:0;padding:0}.lakopf .hk-knopf{margin:-9px 0}.alles>.hk-text{margin:0}
  .klein{font-size:12px;color:var(--t2)}
  /* Einstellungen */
  .gruppe{display:grid;gap:12px}.gruppe>h3{margin:8px 4px 0;font-size:18px;--mdc-icon-size:24px}.gruppe .breit{grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
  .bat{display:grid;gap:12px 24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));align-items:center}.bat input{max-width:100%}
  .mitte{position:relative}.mitte::after{content:"";position:absolute;left:50%;top:-3px;width:2px;height:16px;background:var(--primary-text-color);opacity:.6}
  .grenzen{position:relative;height:14px;border-radius:7px;margin:34px 0 5px;background:linear-gradient(90deg,var(--rot) 0 var(--u),var(--gruen) var(--u) var(--o),var(--orange) var(--o))}
  .grenzen b{position:absolute;bottom:100%;transform:translateX(-50%);padding-bottom:4px;font-size:13px;color:var(--gruen);white-space:nowrap}.grenzen i{position:absolute;top:50%;width:22px;height:22px;margin:-11px;border-radius:50%;background:var(--fl);border:5px solid var(--gruen);box-shadow:0 1px 4px rgba(0,0,0,.4)}
  @container (min-width:601px){.gruppe .jetztk{grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}}
  .drei b.gu{color:var(--rot)}.drei b.gz{color:var(--gruen)}.drei b.go{color:var(--orange)}
  .ein{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;padding:10px 0;font-size:14px}.ein+.ein{border-top:1px solid var(--rand)}.ein>.n{flex:1 1 170px}.ein .n small{display:block;margin:0;text-align:left}
  .eing{display:inline-flex;align-items:center;gap:8px}.eing label{position:relative;display:inline-flex;align-items:center;height:44px;border:1.5px solid color-mix(in srgb,var(--f) 55%,var(--rand));border-radius:11px;background:color-mix(in srgb,var(--f) 8%,transparent);padding-right:10px;color:var(--t2)}.eing label:focus-within{outline:2px solid var(--f);outline-offset:1px}
  .eing input{width:62px;border:0;outline:0;background:transparent;color:var(--primary-text-color);font:inherit;font-size:18px;font-weight:600;text-align:right;padding:6px}.eing .weg{border:0;background:none;color:var(--t2);font:inherit;font-size:16px;width:34px;height:42px;padding:0;cursor:pointer}.eing .kn{min-height:44px}
  .ein .sp{flex-basis:100%}.kurz .w{font-size:20px;line-height:28px;overflow-wrap:anywhere}
  /* Loop-Alarm */
  .lakopf{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.lakopf h3{margin:0;flex:1 1 150px}.lakopf .sp{order:3;flex-basis:100%}.lafest{position:sticky;bottom:10px;z-index:2;display:flex;justify-content:center;height:0;overflow:visible;pointer-events:none}.lafest .sp{align-self:flex-end;white-space:nowrap;padding:7px 14px;border-radius:99px;background:var(--fl);border:1px solid var(--rand);box-shadow:0 2px 10px rgba(0,0,0,.35)}
  .schalter{position:relative;flex:none;width:52px;height:30px;border:0;border-radius:15px;background:var(--grau);cursor:pointer;padding:0}.schalter::after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .15s}.schalter[aria-checked=true]{background:var(--gruen)}.schalter[aria-checked=true]::after{transform:translateX(22px)}
  .stufen{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px;margin-top:12px}.stufen>div{--f:var(--grau);padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--f) 13%,transparent);border-top:4px solid var(--f);font-size:12.5px;--mdc-icon-size:22px}.stufen ha-icon{color:var(--f)}.stufen b{display:block;font-size:15px;line-height:21px}
  .feld{display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--rand);font-size:14px;flex-wrap:wrap}.feld>span{flex:1 1 130px}.feld small{display:block;color:var(--t2);font-size:12px}
  .stepper{display:inline-flex;align-items:center;gap:4px}.stepper b{min-width:78px;text-align:center}
  .kn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:40px;min-height:40px;padding:6px 12px;border:1px solid var(--rand);border-radius:10px;background:transparent;color:var(--primary-text-color);font:inherit;font-size:14px;cursor:pointer;--mdc-icon-size:18px}.kn[aria-pressed=true]{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}.kn:focus-visible,.schalter:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
  .kns{display:flex;flex-wrap:wrap;gap:6px}.sp{font-size:12.5px;font-weight:600;color:var(--gruen);min-width:1em}.sp.warte{color:var(--orange);animation:lablink .8s ease-in-out infinite alternate}.sp.schlecht{color:var(--rot)}@keyframes lablink{to{opacity:.35}}@media (prefers-reduced-motion:reduce){.sp.warte{animation:none}}
  .ton{background:color-mix(in srgb,var(--blau) 10%,transparent);border-radius:12px;padding:10px 12px;margin-top:12px;font-size:13px}.ton ol{margin:4px 0 0;padding-left:20px}
  @container (max-width:600px){.jetztk{grid-template-columns:repeat(2,minmax(0,1fr))}.jetztk .k{padding:11px}.jetztk .n{font-size:13px;flex-wrap:wrap;gap:8px}.jetztk .n small{margin-left:0;flex-basis:100%;text-align:left}.jetztk .w{font-size:21px;line-height:28px}.essen span{min-width:44px}.jetztk .drei{gap:3px}.jetztk .drei div{padding:5px 1px}.jetztk .drei b{font-size:14px}.jetztk .drei span{font-size:10.5px}.jetztk .urteil{font-size:11.5px}.jetztk .unter{flex-wrap:wrap}}`;

  // ------------------------------------------------------------------ Auf- und Zuklappen (gleich in allen peBs-Karten)
  // Jeder aufklappbare Bereich (<details>) zeigt rechts in seiner Überschrift einen Doppelpfeil als Markierung: nach unten =
  // lässt sich aufklappen, nach oben = ist offen. Die ganze Zeile der Überschrift reagiert auf Tipp und Klick, ein Tipp auf
  // eine offene Überschrift klappt den Bereich wieder zu. Ist ein Bereich offen, steht an seinem Ende die Zeile „Zuklappen“
  // mit Doppelpfeil nach oben – auch sie reagiert auf ganzer Breite. Danach rollt die Überschrift wieder ins Bild, falls sie
  // nach oben hinausgeschoben war. Am Aufbau der Karte ändert sich nichts: Pfeil und Zeile unten sind reine Gestaltung
  // (::after), der Tipp auf die Zeile unten wird an der Wurzel abgefangen; die Karte erfährt das Zuklappen wie gewohnt über
  // „toggle“. Ausnehmen: <details data-pebs-klapp="aus"> (z. B. Menüs, die nur wie ein Aufklapp-Bereich gebaut sind).
  // Bereiche mit eigenem Verfahren (die Karte merkt sich selbst, was offen ist, und zeichnet neu; ab 02.01.2027): In die Zeile
  // oben kommt ${PebsKlappen.kopf(offen)} – Doppelpfeil rechts, mit kopf(offen, true) steht davor „aufklappen“ bzw.
  // „zuklappen“, mit kopf(offen, false, true) sitzt der Pfeil oben (der aufgeklappte Inhalt steckt in derselben Zeile). Ans
  // Ende des offenen Bereichs kommt ${PebsKlappen.fuss(`data-aktion="…"`)} mit genau den data-Angaben der Zeile oben: eine
  // Zeile über die ganze Breite, die dasselbe auslöst; danach rollt die Zeile oben wieder ins Bild. Ein kleiner Knopf oder Link,
  // der darunter etwas aufklappt, bekommt ${PebsKlappen.kopfKlein(offen)}: kleiner Doppelpfeil hinter dem Text.
  // Einbinden: PebsKlappen.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
  class PebsKlappen {
    static anbinden(wurzel) {
      if (!wurzel) return null;
      let k = PebsKlappen.gebunden.get(wurzel);
      if (!k) {
        k = new PebsKlappen(wurzel);
        PebsKlappen.gebunden.set(wurzel, k);
      }
      return k;
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsKlappen.stil());
        wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), blatt];
      } catch (e) {
        return; // ältere Browser oder Tests ohne echtes DOM: ohne Pfeil und ohne Zeile unten
      }
      if (typeof wurzel.addEventListener !== "function") return;
      wurzel.addEventListener("click", (e) => this.klick(e));
      wurzel.addEventListener("click", (e) => this.fussKlick(e), true);
      wurzel.addEventListener("keydown", (e) => {
        if (e.defaultPrevented || (e.key !== "Enter" && e.key !== " ") || !e.target?.classList?.contains("pebs-klapp-fuss")) return;
        e.preventDefault();
        e.target.click();
      });
    }

    // Angaben für die Zeile oben eines Bereichs mit eigenem Verfahren
    static kopf(auf, wort = false, innen = false) {
      return ` data-pebs-kopf="${auf ? "auf" : "zu"}"${wort ? " data-pebs-wort" : ""}${innen ? " data-pebs-innen" : ""}`;
    }

    // kleiner Doppelpfeil hinter einem Knopf oder Link, der darunter etwas aufklappt
    static kopfKlein(auf) {
      return ` data-pebs-auf="${auf ? "auf" : "zu"}"`;
    }

    // Zeile „Zuklappen“ unten; angaben = dieselben data-Angaben wie in der Zeile oben
    static fuss(angaben, text = "Zuklappen") {
      return `<div class="pebs-klapp-fuss" role="button" tabindex="0" ${angaben}>${text}</div>`;
    }

    // Tipp auf „Zuklappen“ unten: Die Karte klappt selbst zu (gleiche data-Angaben) – hier rollt nur die Zeile oben ins Bild
    fussKlick(e) {
      const f = e.target?.closest?.(".pebs-klapp-fuss");
      if (!f || typeof requestAnimationFrame !== "function") return;
      const daten = [...f.attributes].filter((a) => a.name.startsWith("data-") && !/^data-pebs-(kopf|auf|wort|innen|weiter)$/.test(a.name));
      if (!daten.length) return;
      const passt = (el) => daten.every((a) => el.getAttribute(a.name) === a.value);
      const wahl = daten.map((a) => `[${a.name}]`).join("");
      const zeigen = (rest) => {
        const kopf = [...this.wurzel.querySelectorAll(`[data-pebs-kopf]${wahl}, [data-pebs-auf]${wahl}`)].find(passt);
        if (kopf && (kopf.getAttribute("data-pebs-kopf") || kopf.getAttribute("data-pebs-auf")) === "zu") {
          if (typeof PebsPosition !== "undefined" && PebsPosition.zeigen) return PebsPosition.zeigen(kopf);
          const r = kopf.getBoundingClientRect();
          const hoehe = window.innerHeight || document.documentElement.clientHeight;
          if (r.top < 64 || r.top > hoehe - 40) kopf.scrollIntoView({ block: "center", behavior: "auto" });
        } else if (rest) setTimeout(() => zeigen(rest - 1), 120);
      };
      requestAnimationFrame(() => requestAnimationFrame(() => zeigen(5)));
    }

    // Ein Klick, der den Bereich selbst trifft (nicht seinen Inhalt), und zwar in der Zeile ganz unten
    klick(e) {
      const d = e.target;
      if (!d || d.localName !== "details" || !d.open || d.getAttribute("data-pebs-klapp") === "aus") return;
      if (!PebsKlappen.inZeileUnten(d, e.clientY)) return;
      e.preventDefault();
      d.open = false;
      const kopf = d.querySelector(":scope > summary") || d;
      const zeigen = () => {
        const r = kopf.getBoundingClientRect();
        const hoehe = window.innerHeight || document.documentElement.clientHeight;
        if (r.top < 64 || r.bottom > hoehe) kopf.scrollIntoView({ block: "center", behavior: "auto" });
      };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(zeigen);
      else zeigen();
    }

    static inZeileUnten(d, y) {
      const r = d.getBoundingClientRect();
      let hoehe = 40, rand = 0;
      try {
        const zeile = getComputedStyle(d, "::after"), eigen = getComputedStyle(d);
        const px = (v) => parseFloat(v) || 0;
        hoehe = (px(zeile.height) || 20) + px(zeile.paddingTop) + px(zeile.paddingBottom) + px(zeile.borderTopWidth);
        rand = px(eigen.paddingBottom) + px(eigen.borderBottomWidth);
      } catch (e) {
        /* dann mit den üblichen Maßen */
      }
      return y >= r.bottom - rand - hoehe - 1 && y <= r.bottom;
    }

    static pfeil(pfad) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#8a8a8a" d="${pfad}"/></svg>`;
      return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }

    static stil() {
      const K = `details:not([data-pebs-klapp="aus"])`;
      const runter = PebsKlappen.pfeil("M16.59,5.59L18,7L12,13L6,7L7.41,5.59L12,10.17L16.59,5.59M16.59,11.59L18,13L12,19L6,13L7.41,11.59L12,16.17L16.59,11.59Z");
      const hoch = PebsKlappen.pfeil("M7.41,18.41L6,17L12,11L18,17L16.59,18.41L12,13.83L7.41,18.41M7.41,12.41L6,11L12,5L18,11L16.59,12.41L12,7.83L7.41,12.41Z");
      return `
        ${K} > summary { cursor: pointer; list-style: none; position: relative; box-sizing: border-box; padding-right: 30px;
          min-height: 28px; -webkit-tap-highlight-color: transparent; }
        ${K} > summary::-webkit-details-marker { display: none; }
        ${K} > summary::marker { content: ""; }
        ${K} > summary::after { content: ""; position: absolute; right: 4px; top: 50%; width: 22px; height: 22px;
          margin: -11px 0 0; padding: 0; border: 0; transform: none; background: ${runter} center / 22px 22px no-repeat; }
        ${K}[open] > summary::after { background-image: ${hoch}; }
        ${K}[open]::after { content: "Zuklappen"; display: block; box-sizing: content-box; height: 20px; line-height: 20px;
          margin: 8px 0 0; padding: 10px 30px 10px 4px; border-top: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
          color: var(--secondary-text-color, #727272); font-size: 13px; font-weight: 400; text-align: left; cursor: pointer;
          background: ${hoch} right 4px center / 22px 22px no-repeat; -webkit-tap-highlight-color: transparent; }
        [data-pebs-kopf] { position: relative; box-sizing: border-box; cursor: pointer; padding-right: 34px !important;
          -webkit-tap-highlight-color: transparent; }
        [data-pebs-kopf][data-pebs-innen] { padding-right: 0 !important; }
        [data-pebs-kopf]::after { content: ""; position: absolute; right: 6px; top: 50%; width: 22px; height: 22px; margin: -11px 0 0;
          padding: 0; border: 0; transform: none; background: #8a8a8a; pointer-events: none;
          -webkit-mask: ${runter} center / 22px 22px no-repeat; mask: ${runter} center / 22px 22px no-repeat; }
        [data-pebs-kopf="auf"]::after { -webkit-mask-image: ${hoch}; mask-image: ${hoch}; }
        [data-pebs-kopf][data-pebs-innen]::after { top: 10px; margin: 0; }
        [data-pebs-kopf][data-pebs-wort] { padding-right: 112px !important; }
        [data-pebs-kopf][data-pebs-wort]::before { content: "aufklappen"; position: absolute; right: 31px; top: 50%; height: 20px;
          margin: -10px 0 0; line-height: 20px; font-size: 12px; font-weight: 600; color: var(--primary-color, #03a9f4);
          white-space: nowrap; pointer-events: none; }
        [data-pebs-kopf="auf"][data-pebs-wort]::before { content: "zuklappen"; }
        [data-pebs-kopf][data-pebs-wort]::after { background: var(--primary-color, #03a9f4); }
        [data-pebs-auf]::after { content: ""; display: inline-block; flex: none; width: 16px; height: 16px; margin: 0 -2px 0 4px; padding: 0;
          border: 0; vertical-align: -3px; background: currentColor; -webkit-mask: ${runter} center / 16px 16px no-repeat;
          mask: ${runter} center / 16px 16px no-repeat; }
        [data-pebs-auf="auf"]::after { -webkit-mask-image: ${hoch}; mask-image: ${hoch}; }
        :is(.kpi, .kachel)[data-pebs-auf] { position: relative; }
        :is(.kpi, .kachel)[data-pebs-auf]::after { position: absolute; top: 7px; right: 8px; margin: 0; background: #8a8a8a; }
        .pebs-klapp-fuss { display: block; box-sizing: border-box; width: 100%; margin: 8px 0 2px; padding: 8px 34px 8px 10px;
          min-height: 36px; line-height: 20px; border: 0; border-radius: 8px; font-size: 13px; font-weight: 600; text-align: left;
          color: var(--secondary-text-color, #727272); cursor: pointer; user-select: none; -webkit-user-select: none;
          background: ${hoch} right 6px center / 22px 22px no-repeat rgba(127, 127, 127, 0.14);
          -webkit-tap-highlight-color: transparent; }
        @media (max-width: 480px) {
          [data-pebs-kopf][data-pebs-wort] { padding-right: 34px !important; }
          [data-pebs-kopf][data-pebs-wort]::before { display: none; }
        }
      `;
    }
  }
  PebsKlappen.gebunden = new WeakMap();

  // ------------------------------------------------------------------ Animierter Aktualisieren-Knopf (gleich in allen peBs-Karten)
  // Knöpfe, die Daten neu holen, tragen data-pebs-ak. Gedrückt dreht sich das ⟳, ein Lichtstreifen läuft über den Knopf und
  // dort steht „Wird aktualisiert …“; danach steht kurz „Aktualisiert“ mit ✓ (grün) oder „Nicht aktualisiert“ (rot, Grund
  // darunter). Läuft eine Aktualisierung im Hintergrund (Zeitplan, anderes Gerät), setzt die Karte data-pebs-ak="laeuft" –
  // dann dreht sich der Knopf ebenso (ohne ✓ am Ende). Der Zustand hängt am Merkmal des Knopfs (Aktion,
  // Kennung, Beschriftung) und übersteht das Neuzeichnen der Karte; die Drehung läuft dabei ohne Sprung weiter. Eigene
  // Texte: data-pebs-ak-text="Wird eingelesen …|Eingelesen|Nicht eingelesen" am Knopf oder optionen beim Drücken.
  // Einbinden: PebsAktualisieren.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
  // Drücken: PebsAktualisieren.anbinden(wurzel).aktualisieren(knopf, arbeit, optionen). arbeit() meldet: false = nicht
  // aktualisiert, Text = nicht aktualisiert mit Grund, Fehler werfen = nicht aktualisiert mit Fehlertext, null = abgebrochen
  // (keine Anzeige), alles andere = aktualisiert. optionen: { laeuft, ok, fehler } ersetzt die Texte; warten (ms, Standard
  // 15 s): so lange weiterdrehen, wie die Karte den Knopf danach noch als laufend zeigt.
  class PebsAktualisieren {
    static anbinden(wurzel) {
      if (!wurzel) return null;
      let a = PebsAktualisieren.gebunden.get(wurzel);
      if (!a) {
        a = new PebsAktualisieren(wurzel);
        PebsAktualisieren.gebunden.set(wurzel, a);
      }
      return a;
    }

    constructor(wurzel) {
      this.wurzel = wurzel;
      this.staende = new Map(); // Merkmal → { phase, beginn, texte, grund }
      this.extern = new Map(); // Merkmal → Beginn einer Aktualisierung, die die Karte als laufend zeigt
      this.geaendert = new Set();
      try {
        const blatt = new CSSStyleSheet();
        blatt.replaceSync(PebsAktualisieren.STIL);
        wurzel.adoptedStyleSheets = [...wurzel.adoptedStyleSheets, blatt];
      } catch (e) {
        /* ohne eigenen Stil: nur Symbol und Text wechseln */
      }
      this.beobachter = typeof MutationObserver === "undefined" ? null : new MutationObserver(() => this.anwenden());
      this.anwenden();
    }

    static merkmal(knopf) {
      if (knopf._pebsAk) return knopf._pebsAk.merkmal;
      const attr = (el) => [...el.attributes]
        .filter((a) => /^(data-|id$|name$|value$|type$)/.test(a.name) && !a.name.startsWith("data-pebs-"))
        .map((a) => `${a.name}=${a.value}`).join(",");
      const teile = [`${knopf.tagName}[${attr(knopf)}]`];
      for (let el = knopf.parentElement; el; el = el.parentElement) {
        const d = el.dataset || {};
        if (d.id || d.key || d.uid) {
          teile.push(`${el.tagName}[${d.id || ""},${d.key || ""},${d.uid || ""}]`);
          break;
        }
      }
      teile.push((knopf.textContent || "").trim());
      return teile.join("|");
    }

    static texte(knopf, s) {
      const [laeuft, ok, fehler] = String(knopf.getAttribute("data-pebs-ak-text") || "").split("|");
      const eigen = Object.fromEntries(Object.entries({ laeuft, ok, fehler }).filter(([, t]) => t));
      return { ...PebsAktualisieren.TEXTE, ...eigen, ...(s ? s.texte : {}) };
    }

    // Zeigt die Karte den Knopf (nach dem Neuzeichnen) als laufend?
    laeuftExtern(merkmal) {
      if (typeof this.wurzel.querySelectorAll !== "function") return false;
      return [...this.wurzel.querySelectorAll('[data-pebs-ak="laeuft"]')].some((k) => PebsAktualisieren.merkmal(k) === merkmal);
    }

    // arbeit ausführen und den Stand am Knopf zeigen
    async aktualisieren(knopf, arbeit, optionen = {}) {
      if (!knopf || !knopf.isConnected) return arbeit();
      if (!knopf.hasAttribute("data-pebs-ak")) knopf.setAttribute("data-pebs-ak", "");
      const merkmal = PebsAktualisieren.merkmal(knopf);
      const alt = this.staende.get(merkmal);
      if (alt && alt.phase === "laeuft") return undefined; // läuft schon
      clearTimeout(alt?.uhr);
      const { warten = 15000, ...texte } = optionen || {};
      const s = { merkmal, phase: "laeuft", beginn: this.extern.get(merkmal) ?? Date.now(), grund: "", texte };
      this.staende.set(merkmal, s);
      this.anwenden();
      const start = Date.now();
      let ergebnis;
      let grund = "";
      try {
        ergebnis = await arbeit();
      } catch (e) {
        ergebnis = false;
        grund = String(e?.message || e || "");
      }
      if (ergebnis === null && !grund) {
        if (this.staende.get(merkmal) === s) this.loesen(merkmal);
        return null;
      }
      if (typeof ergebnis === "string") grund = ergebnis;
      const ok = ergebnis !== false && typeof ergebnis !== "string" && !grund;
      const rest = 1000 - (Date.now() - start); // mindestens eine Umdrehung – man sieht, dass der Druck ankam
      if (rest > 0) await new Promise((fertig) => setTimeout(fertig, rest));
      // Zeigt die Karte noch „läuft“ (Arbeit im Hintergrund), weiterdrehen, bis sie fertig meldet
      const bis = Date.now() + warten;
      while (ok && this.staende.get(merkmal) === s && Date.now() < bis && this.laeuftExtern(merkmal)) {
        await new Promise((fertig) => setTimeout(fertig, 250));
      }
      if (this.staende.get(merkmal) !== s) return ergebnis;
      this.extern.delete(merkmal); // das ✓ kommt von hier, nicht noch einmal vom Ende im Hintergrund
      s.phase = ok ? "ok" : "fehler";
      s.grund = ok ? "" : grund;
      this.anwenden();
      s.uhr = setTimeout(() => {
        if (this.staende.get(merkmal) === s) this.loesen(merkmal);
      }, ok ? 2200 : 6000);
      return ergebnis;
    }

    loesen(merkmal) {
      clearTimeout(this.staende.get(merkmal)?.uhr);
      this.staende.delete(merkmal);
      this.anwenden();
    }

    anwenden() {
      if (!this.wurzel || typeof this.wurzel.querySelectorAll !== "function") return;
      this.beobachter?.disconnect();
      try {
        const jetzt = Date.now();
        const knoepfe = [...this.wurzel.querySelectorAll("[data-pebs-ak]")];
        const gesehen = new Map(); // Merkmal → läuft laut Karte
        for (const k of knoepfe) {
          const m = PebsAktualisieren.merkmal(k);
          gesehen.set(m, gesehen.get(m) || k.getAttribute("data-pebs-ak") === "laeuft");
        }
        // Lauf im Hintergrund zu Ende (oder Knopf nicht mehr zu sehen): einfach wieder normal – das ✓ gibt es nur nach dem Drücken
        for (const m of this.extern.keys()) {
          if (!gesehen.get(m)) this.extern.delete(m);
        }
        for (const [m, laeuft] of gesehen) {
          if (laeuft && !this.extern.has(m)) this.extern.set(m, this.staende.get(m)?.beginn ?? jetzt);
        }
        for (const k of this.geaendert) {
          if (!k.isConnected) {
            k._pebsAkGrund?.remove();
            this.geaendert.delete(k);
          }
        }
        for (const k of knoepfe) {
          const m = PebsAktualisieren.merkmal(k);
          const s = this.staende.get(m);
          const phase = s ? s.phase : this.extern.has(m) ? "laeuft" : "";
          this.zeigen(k, phase, s, s?.beginn ?? this.extern.get(m) ?? jetzt);
        }
      } finally {
        this.beobachter?.observe(this.wurzel, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-pebs-ak"] });
      }
    }

    zeigen(k, phase, s, beginn) {
      if (!phase) {
        if (k._pebsAk) this.zuruecksetzen(k);
        return;
      }
      const grund = phase === "fehler" && s ? s.grund : "";
      if (!k._pebsAk) {
        k._pebsAk = {
          merkmal: PebsAktualisieren.merkmal(k), html: k.innerHTML, phase: "", grund: "",
          titel: k.getAttribute("title"), aria: k.getAttribute("aria-label"),
        };
        this.geaendert.add(k);
      }
      if (k._pebsAk.phase === phase && k._pebsAk.grund === grund) return;
      if (phase === "laeuft" && k._pebsAk.phase !== "laeuft") {
        k.style.setProperty("--pebs-ak-phase", `-${(Date.now() - beginn) % 1000}ms`); // Drehung ohne Sprung fortsetzen
      }
      k._pebsAk.phase = phase;
      k._pebsAk.grund = grund;
      const texte = PebsAktualisieren.texte(k, s);
      const vorlage = document.createElement("template");
      vorlage.innerHTML = k._pebsAk.html;
      const inhalt = vorlage.content;
      const symbol = { laeuft: "mdi:refresh", ok: "mdi:check", fehler: "mdi:alert-circle-outline" }[phase];
      let ikon = inhalt.querySelector("ha-icon");
      if (!ikon) {
        ikon = document.createElement("ha-icon");
        const anderes = inhalt.querySelector("ha-svg-icon, svg");
        if (anderes) anderes.replaceWith(ikon);
        else inhalt.prepend(ikon);
      }
      ikon.setAttribute("icon", symbol);
      ikon.classList.add("pebs-ak-ikon");
      // Beschriftung: der erste Text außerhalb des Symbols bekommt den neuen Text (Leerzeichen davor und danach bleiben),
      // weitere Texte werden leer
      let beschriftet = false;
      const gang = document.createTreeWalker(inhalt, NodeFilter.SHOW_TEXT);
      for (let t = gang.nextNode(); t; t = gang.nextNode()) {
        if (ikon.contains(t) || !t.nodeValue.trim()) continue;
        const [, vor, , nach] = t.nodeValue.match(/^(\s*)([\s\S]*?)(\s*)$/);
        t.nodeValue = beschriftet ? "" : vor + texte[phase] + nach;
        beschriftet = true;
      }
      k.replaceChildren(inhalt);
      k.classList.remove("pebs-ak-laeuft", "pebs-ak-ok", "pebs-ak-fehler");
      k.classList.add(`pebs-ak-${phase}`);
      k.classList.toggle("pebs-ak-rund", !beschriftet);
      if (phase === "laeuft") k.setAttribute("aria-busy", "true");
      else k.removeAttribute("aria-busy");
      const titel = grund ? `${texte[phase]}: ${grund}` : texte[phase];
      k.setAttribute("title", titel);
      if (!beschriftet) k.setAttribute("aria-label", titel);
      k._pebsAkGrund?.remove();
      k._pebsAkGrund = null;
      if (grund && beschriftet) {
        const g = document.createElement("span");
        g.className = "pebs-ak-grund";
        g.setAttribute("role", "alert");
        g.textContent = grund;
        if (k.parentElement) k.parentElement.appendChild(g); // unter die Knopfreihe, nicht zwischen die Knöpfe
        else k.insertAdjacentElement("afterend", g);
        k._pebsAkGrund = g;
      }
    }

    zuruecksetzen(k) {
      const a = k._pebsAk;
      k._pebsAkGrund?.remove();
      k.innerHTML = a.html;
      k.classList.remove("pebs-ak-laeuft", "pebs-ak-ok", "pebs-ak-fehler", "pebs-ak-rund");
      k.removeAttribute("aria-busy");
      k.style.removeProperty("--pebs-ak-phase");
      if (a.titel === null) k.removeAttribute("title");
      else k.setAttribute("title", a.titel);
      if (a.aria === null) k.removeAttribute("aria-label");
      else k.setAttribute("aria-label", a.aria);
      delete k._pebsAk;
      delete k._pebsAkGrund;
      this.geaendert.delete(k);
    }
  }
  PebsAktualisieren.gebunden = new WeakMap();
  PebsAktualisieren.TEXTE = { laeuft: "Wird aktualisiert …", ok: "Aktualisiert", fehler: "Nicht aktualisiert" };
  PebsAktualisieren.STIL = `
    [data-pebs-ak] { transition:transform .12s ease, background-color .25s ease, border-color .25s ease, color .25s ease; }
    [data-pebs-ak]:active { transform:scale(.94); }
    [data-pebs-ak] ha-icon { display:inline-flex; transition:transform .45s ease; }
    @media (hover: hover) {
      [data-pebs-ak]:not(.pebs-ak-laeuft, .pebs-ak-ok, .pebs-ak-fehler, :disabled):hover ha-icon { transform:rotate(180deg); }
    }
    .pebs-ak-laeuft, .pebs-ak-ok, .pebs-ak-fehler { position:relative; overflow:hidden; opacity:1 !important; }
    .pebs-ak-laeuft { pointer-events:none; cursor:progress; }
    .pebs-ak-laeuft .pebs-ak-ikon { animation:pebs-ak-drehen 1s linear infinite; animation-delay:var(--pebs-ak-phase, 0ms); }
    .pebs-ak-laeuft:not(.pebs-ak-rund)::after {
      content:""; position:absolute; inset:0; border-radius:inherit; pointer-events:none;
      background:linear-gradient(105deg, transparent 30%, rgba(255,255,255,.5) 50%, transparent 70%) no-repeat;
      background:linear-gradient(105deg, transparent 30%, color-mix(in srgb, currentColor 40%, transparent) 50%, transparent 70%) no-repeat;
      background-size:250% 100%; animation:pebs-ak-streifen 1.4s ease-in-out infinite;
    }
    .pebs-ak-laeuft.pebs-ak-rund { color:var(--primary-color, #03a9f4) !important; animation:pebs-ak-puls 1.2s ease-out infinite; }
    .pebs-ak-ok { background:var(--success-color, #43a047) !important; border-color:var(--success-color, #43a047) !important; color:#fff !important; }
    .pebs-ak-fehler { background:var(--error-color, #db4437) !important; border-color:var(--error-color, #db4437) !important; color:#fff !important;
      animation:pebs-ak-wackeln .45s ease-in-out; }
    .pebs-ak-ok .pebs-ak-ikon { animation:pebs-ak-hupf .5s cubic-bezier(.3, 1.6, .5, 1) both; }
    .pebs-ak-grund { display:block; flex-basis:100%; margin-top:4px; color:var(--error-color, #db4437); font-size:.8rem; line-height:1.3; }
    @keyframes pebs-ak-drehen { to { transform:rotate(360deg); } }
    @keyframes pebs-ak-streifen { from { background-position:130% 0; } to { background-position:-30% 0; } }
    @keyframes pebs-ak-puls {
      from { box-shadow:0 0 0 0 rgba(3, 169, 244, .45); box-shadow:0 0 0 0 color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent); }
      to { box-shadow:0 0 0 10px rgba(3, 169, 244, 0); box-shadow:0 0 0 10px color-mix(in srgb, var(--primary-color, #03a9f4) 0%, transparent); }
    }
    @keyframes pebs-ak-hupf { from { transform:scale(.2) rotate(-120deg); opacity:0; } to { transform:none; opacity:1; } }
    @keyframes pebs-ak-wackeln { 20%, 60% { transform:translateX(-3px); } 40%, 80% { transform:translateX(3px); } }
    @media (prefers-reduced-motion: reduce) {
      .pebs-ak-laeuft .pebs-ak-ikon { animation-duration:2.5s; }
      .pebs-ak-laeuft::after, .pebs-ak-laeuft.pebs-ak-rund, .pebs-ak-ok .pebs-ak-ikon, .pebs-ak-fehler { animation:none; }
    }
  `;

  // ------------------------------------------------------------------ Zeile „Zuletzt aktualisiert“ (gleich in allen peBs-Karten)
  // Steht neben jedem Aktualisieren-Knopf: immer mit Datum und Uhrzeit, z. B. „Zuletzt aktualisiert: 27.12.2026, 17:13 Uhr“.
  // zeit: ISO-Text, Millisekunden oder leer (dann „noch nie“). Reiner Text ohne HTML.
  const pebsStand = (zeit) => {
    const d = new Date(typeof zeit === "string" ? zeit.trim().replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, "$1T") : zeit || NaN);
    if (Number.isNaN(d.getTime())) return "Zuletzt aktualisiert: noch nie";
    const z = (n) => String(n).padStart(2, "0");
    return `Zuletzt aktualisiert: ${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}, ${z(d.getHours())}:${z(d.getMinutes())} Uhr`;
  };

  const dauerText = (m) => (m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ""}`);
  // Loop-Alarm: Name, Erklärung, Schritt, kleinster und größter Wert, Anzeige
  const LA = {
    erste_min: ["Erste Nachricht nach", "so lange muss der Loop stehen", 5, 5, 120, dauerText],
    wdh_min: ["Wiederholen alle", "bis der Loop läuft oder du antwortest", 5, 0, 120, (v) => (v ? dauerText(v) : "nie")],
    laut_ab: ["Laut ab", "die wievielte Wiederholung laut kommt", 1, 0, 10, (v) => (v ? `${v}. Wdh.` : "nie")],
    dauer_min: ["Höchstens erinnern", "danach ist Schluss", 30, 30, 720, dauerText],
    spaeter_min: ["Knopf „Später erinnern“", "Pause nach dem Antippen", 5, 10, 120, dauerText],
  };

  // Eingaben zum Reservoir: Entität mit dem bisherigen Wert, kleinster und größter Wert (wie number.py)
  const RES = { fuellstand: ["number.yourloops_reservoir_korrigieren", 0, 300], fuellmenge: ["number.yourloops_reservoir_fuellmenge", 20, 300] };

  // ------------------------------------------------------------------ Felder im Karten-Editor (gleich in allen peBs-Karten)
  // Macht alle Einstellungen einer Karte im Editor von Home Assistant als Felder änderbar, ohne Code. Karten geben
  // PebsFelder.form([...]) in getConfigForm() zurück, Zeilen einer Entitäten-Karte PebsFelder.element([...]) in getConfigElement()
  // (dort kennt Home Assistant getConfigForm nicht). Lange Listen immer ans Ende, Überschriften und Farben nach oben.
  // Keine Listen in Listen: Home Assistant öffnet je Eintrag ein Fenster, ein zweites darin geht nicht zuverlässig.
  class PebsFelder {
    static feld(name, label, selector, hilfe = "", mehr = {}) { return { name, label, selector, hilfe, ...mehr }; }
    static text(name, label, hilfe, mehr) { return PebsFelder.feld(name, label, { text: {} }, hilfe, mehr); }
    static langtext(name, label, hilfe) { return PebsFelder.feld(name, label, { text: { multiline: true } }, hilfe); }
    static texte(name, label, hilfe) { return PebsFelder.feld(name, label, { text: { multiple: true } }, hilfe); }
    static zahl(name, label, min, max, einheit, hilfe, step = 1) {
      return PebsFelder.feld(name, label, { number: { min, max, step, mode: "box", ...(einheit ? { unit_of_measurement: einheit } : {}) } }, hilfe);
    }
    static schalter(name, label, hilfe) { return PebsFelder.feld(name, label, { boolean: {} }, hilfe); }
    static symbol(name, label) { return PebsFelder.feld(name, label, { icon: {} }); }
    static entitaet(name, label, domain, hilfe, mehr) {
      return PebsFelder.feld(name, label, { entity: domain ? { filter: { domain } } : {} }, hilfe, mehr);
    }
    static wahl(name, label, werte, hilfe, mehr = {}) {
      return PebsFelder.feld(name, label, { select: { mode: "dropdown", options: werte.map(([value, text]) => ({ value: String(value), label: text })), ...mehr } }, hilfe);
    }
    static liste(name, label, titel, zweite, felder, hilfe) {
      const fields = Object.fromEntries(felder.map((f) => [f.name, { label: f.label, selector: f.selector, ...(f.required ? { required: true } : {}) }]));
      return PebsFelder.feld(name, label, { object: { multiple: true, label_field: titel, ...(zweite ? { description_field: zweite } : {}), fields } }, hilfe);
    }
    // Aufklappbare Gruppe; mit name liegen die Werte darin unter diesem Namen, sonst direkt in der Karte
    static gruppe(name, title, icon, schema, offen = false) {
      return { name: name || title, type: "expandable", title, icon, expanded: offen, schema, ...(name ? {} : { flatten: true }) };
    }
    static form(schema) {
      return { schema, computeLabel: (s) => s.label || s.title || s.name, computeHelper: (s) => s.hilfe || "" };
    }
    // Geleerte Felder kommen als undefined – sie sollen den Standard der Karte nicht überschreiben
    static sauber(c) { return Object.fromEntries(Object.entries(c || {}).filter(([, w]) => w !== undefined && w !== null)); }
    static element(schema) {
      if (!customElements.get("pebs-felder-editor")) customElements.define("pebs-felder-editor", class extends HTMLElement {
        set hass(h) { this._h = h; if (this._f) this._f.hass = h; }
        setConfig(c) {
          this._c = c;
          if (!this._f) {
            const f = (this._f = document.createElement("ha-form"));
            Object.assign(f, this.felder);
            f.addEventListener("value-changed", (ev) => {
              ev.stopPropagation();
              this._c = { ...this._c, ...ev.detail.value };
              for (const k of Object.keys(this._c)) if (this._c[k] === undefined) delete this._c[k];
              f.data = this._c;
              this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._c }, bubbles: true, composed: true }));
            });
            this.appendChild(f);
          }
          this._f.hass = this._h;
          this._f.data = c;
        }
      });
      const e = document.createElement("pebs-felder-editor");
      e.felder = PebsFelder.form(schema);
      return e;
    }
  }
  // ------------------------------------------------------------------ Ende „Felder im Karten-Editor“

  class Karte extends HTMLElement {
    static getConfigForm() {
      const F = PebsFelder;
      return F.form([
        F.wahl("bereich", "Was die Karte zeigt", [["kopf", "Kopfzeile mit Aktualisieren"], ["jetzt", "Jetzt"], ["heute", "Heute"], ["verlauf", "Verläufe"],
          ["statistik", "Statistik"], ["langzeit", "Langzeitverlauf"], ["technik", "Technik"], ["einstellungen", "Einstellungen des Loops"], ["loopalarm", "Loop-Alarm"]]),
        F.text("titel", "Überschrift", "Nur in der Kopfzeile. Leer = „YourLoops (DBLG1)“."),
        F.schalter("ohne_hilfe", "Kein Fragezeichen mit Erklärung zeigen"),
        F.gruppe("", "Nightscout (nur bei „Jetzt“)", "mdi:cloud-outline", [
          F.entitaet("nightscout_iob", "Insulin aktiv laut Nightscout", "sensor"),
          F.entitaet("nightscout_cob", "Kohlenhydrate aktiv laut Nightscout", "sensor"),
        ]),
        F.liste("diagramme", "Diagramme (nur bei „Verläufe“)", "name", "entity", [
          F.text("name", "Name"),
          F.entitaet("entity", "Entität", "sensor", "", { required: true }),
          F.zahl("stunden", "Zeitraum (leer = 24)", 1, 240, "h"),
          F.wahl("art", "Art", [["glukose", "Blutzucker (Farbe nach Bereich)"], ["stufen", "Stufen"], ["linie", "Linie"]]),
          F.wahl("farbe", "Farbe (nicht bei Blutzucker)", [["blau", "Blau"], ["dunkel", "Dunkelorange"], ["grau", "Grau"], ["gruen", "Grün"], ["lila", "Lila"], ["orange", "Orange"], ["rot", "Rot"], ["tuerkis", "Türkis"]]),
          F.symbol("icon", "Symbol"),
          F.schalter("punkte", "Jede Messung als Punkt zeigen"),
        ], "Je Eintrag eine Kachel. Ohne Eintrag: Glukose, Basalrate und Insulin aktiv."),
      ]);
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._offen = new Set();
      this._res = { fuellstand: { wert: null }, fuellmenge: { wert: null }, batterie: { wert: null } }; // Eingaben zum Reservoir, solange nicht gespeichert
      PebsAktualisieren.anbinden(this.shadowRoot);
      PebsKlappen.anbinden(this.shadowRoot); // Doppelpfeil und Zeile „Zuklappen“ an allem Aufklappbaren
      const w = this.shadowRoot;
      const zeig = (ev) => {
        const k = ev.target.closest?.("[data-e]");
        if (!k || String(w.getSelection?.() || document.getSelection() || "").length) return;
        this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: k.dataset.e }, bubbles: true, composed: true }));
      };
      w.addEventListener("click", (ev) => {
        const k = ev.target.closest?.("#neu");
        const la = ev.target.closest?.("[data-la]");
        if (la) return this._laKlick(la);
        const res = ev.target.closest?.("[data-res]"), weg = ev.target.closest?.("[data-res-x]");
        const bat = ev.target.closest?.("[data-bat]");
        if (bat) return this._batSpeichern(bat.dataset.bat);
        if (ev.target.dataset?.feld) return; // Tippen ins Feld öffnet keinen Verlauf
        if (res) return this._resSpeichern(res.dataset.res);
        if (weg) { const f = w.getElementById(`res-${weg.dataset.resX}`); f.value = ""; this._res[weg.dataset.resX].wert = ""; f.focus({ preventScroll: true }); return; }
        if (k && this._h) PebsAktualisieren.anbinden(w).aktualisieren(k, () => this._abrufen());
        else zeig(ev);
      });
      w.addEventListener("input", (ev) => { const k = ev.target.dataset?.feld; if (k) this._res[k].wert = ev.target.value; });
      w.addEventListener("focusout", (ev) => { const k = ev.target.dataset?.feld; if (k && ev.target.value.trim() === "" && !ev.relatedTarget?.dataset?.res) { this._res[k].wert = null; this._res[k].sp = null; setTimeout(() => this._zeichnen(true), 200); } });
      w.addEventListener("keydown", (ev) => { const k = ev.target.dataset?.feld; if (k && ev.key === "Enter") { ev.preventDefault(); if (k === "batterie") this._batSpeichern("zeit"); else this._resSpeichern(k); return; } if ((ev.key === "Enter" || ev.key === " ") && ev.target.dataset?.e) { ev.preventDefault(); zeig(ev); } });
      for (const art of ["pointermove", "pointerdown"]) w.addEventListener(art, (ev) => this._zeiger(ev));
      w.addEventListener("pointerout", (ev) => { if (ev.pointerType === "mouse" && this._zEl && !this._zEl.contains(ev.relatedTarget)) this._zeigerWeg(); });
      w.addEventListener("toggle", (ev) => { const d = ev.target.dataset?.d; if (d) this._offen[ev.target.open ? "add" : "delete"](d); }, true);
    }
    setConfig(c) {
      const b = (c && c.bereich) || "jetzt";
      if (!BEREICHE.includes(b)) throw new Error("bereich: " + BEREICHE.join(", "));
      this._c = { ...PebsFelder.sauber(c), bereich: b }; this._vorher = null; this._vd = null;
      if (this._h) this._zeichnen();
    }
    static getStubConfig() { return { bereich: "jetzt" }; }
    getCardSize() { return 6; }
    getGridOptions() { return { columns: "full", rows: "auto" }; }
    connectedCallback() { this._uhr = setInterval(() => { this._vorher = null; this._zeichnen(); }, 60000); }
    disconnectedCallback() { clearInterval(this._uhr); clearTimeout(this._weg); clearTimeout(this._laUhr); }
    set hass(h) { this._h = h; this._zeichnen(); }

    // ---------------------------------------------------------------- Werte
    _s(id) { const s = this._h.states[id]; this._gelesen.set(id, s); return s; }
    _v(id) { const s = this._s(id)?.state; return ["unknown", "unavailable", "None", undefined, ""].includes(s) ? null : s; }
    _a(id, name) { return this._s(id)?.attributes?.[name] ?? null; }
    _datum(t, opt) { const d = new Date(t || ""); return Number.isNaN(+d) ? "–" : new Intl.DateTimeFormat("de-DE", { timeZone: this._h.config?.time_zone, ...opt }).format(d); }
    _uhrzeit(t) { return this._datum(t, { hour: "2-digit", minute: "2-digit" }); }
    _tag(t, jahr) { return this._datum(t, { day: "2-digit", month: "2-digit", ...(jahr ? { year: "numeric" } : {}) }); }
    _wann(t) {
      const ms = Date.now() - new Date(t || "");
      if (Number.isNaN(ms)) return "–";
      if (ms < 60e3) return "gerade eben";
      if (ms < STD) return `vor ${Math.floor(ms / 6e4)} Min.`;
      if (ms < TAGMS) return `vor ${Math.floor(ms / STD)} Std. ${Math.floor((ms % STD) / 6e4)} Min.`;
      if (ms < 2 * TAGMS) return `vor ${Math.floor(ms / STD)} Std.`;
      return `vor ${Math.floor(ms / TAGMS)} Tagen`;
    }
    _noch(t) {
      const ms = new Date(t || "") - Date.now();
      if (Number.isNaN(ms)) return "–";
      if (ms <= 0) return "abgelaufen";
      return ms < 2 * TAGMS ? `noch ${Math.round(ms / STD)} Std.` : `noch ${Math.floor(ms / TAGMS)} Tage`;
    }

    // So lange gilt ein Blutzuckerwert nach der Messung (Millisekunden)
    _frist() { return (Number(this._v("number.yourloops_glukose_gueltig")) || 15) * 6e4; }
    _warm() { const w = B + "sensor_waermt_auf", bis = this._a(w, "bis"); return this._v(w) === "on" && new Date(bis) > Date.now() ? `Sensor wärmt auf bis ${this._uhrzeit(bis)} Uhr` : ""; }

    // ---------------------------------------------------------------- Bausteine
    _kachel(o) {
      return `<div class="k f-${o.f || "blau"} ${o.k || ""}"${o.e ? ` data-e="${o.e}" role="button" tabindex="0"` : ""}><div class="n"><i>${icon(o.i)}</i><span>${esc(o.n)}</span>${o.r ? `<small>${esc(o.r)}</small>` : ""}</div>`
        + (o.w !== undefined ? `<div class="w">${esc(o.w)}${o.u ? ` <small>${esc(o.u)}</small>` : ""}</div>` : "") + (o.t ? `<div class="z">${esc(o.t)}</div>` : "") + (o.x || "") + "</div>";
    }
    _bar(anteil, links = "", rechts = "") { return `<div class="bar"><i style="width:${klemme(anteil, 0, 100).toFixed(1)}%"></i></div>${links || rechts ? `<div class="unter"><span>${esc(links)}</span><span>${esc(rechts)}</span></div>` : ""}`; }
    _stapel(teile) { return `<div class="stapel">${teile.filter((t) => Number(t[2]) > 0.04).map((t) => `<i class="${t[0]}" style="flex:${Number(t[2])} 0 0" title="${esc(t[1])}"></i>`).join("")}</div>`; }
    _legende(teile, u, n = 1) { return `<div class="leg">${teile.filter((t) => Number(t[2]) > 0.04).map((t) => `<span><i class="${t[0]}"></i>${esc(t[1])} <b>${zahl(t[2], n)} ${u}</b></span>`).join("")}</div>`; }
    _bereiche(e) { const a = (n) => Number(this._a(e, n)) || 0; return [["b1", "unter 54", a("sehr_niedrig")], ["b2", "54–69", a("niedrig")], ["b3", "im Ziel", a("ziel")], ["b4", "181–250", a("hoch")], ["b5", "über 250", a("sehr_hoch")]]; }
    _chips(l) { const x = l.filter(Boolean); return x.length ? `<div class="chips">${x.map(([i, t, aus]) => `<span${aus ? ' class="aus"' : ""}>${icon(i)}${esc(t)}</span>`).join("")}</div>` : ""; }

    // ---------------------------------------------------------------- Kopf mit Aktualisieren-Knopf
    _kopf() {
      const st = P + "status", wert = this._v(st), ok = wert === "ok", fehler = this._a(st, "fehler"), abruf = this._a(st, "letzter_abruf");
      const stand = pebsStand(abruf), neu = this._neues || `Daten von ${this._uhrzeit(this._v(P + "letzte_daten"))} Uhr`;
      const text = ok ? `${stand} · ${neu}` : `${[STATUS[wert] || wert || "Keine Verbindung", fehler].filter(Boolean).join(": ")}${abruf ? ` · ${stand}` : ""}`;
      return `<div class="kopf"><h2>${icon("mdi:cloud-sync-outline")}${esc(this._c.titel || "YourLoops (DBLG1)")}</h2><div class="rechts"><span class="${ok ? "" : "schlecht"}" role="status">${esc(text)}</span><button type="button" id="neu" data-pebs-ak title="Jetzt bei YourLoops nachfragen">${icon("mdi:refresh")}<span>Aktualisieren</span></button></div></div>`;
    }
    async _abrufen() {
      const wann = () => this._h.states[P + "status"]?.attributes?.letzte_daten;
      const vorher = +new Date(wann() || 0);
      clearTimeout(this._weg); this._neues = null;
      const erg = (await this._h.callService("yourloops", "abrufen", {}, undefined, false, true))?.response || {};
      if (erg.ergebnis !== "ok") return `${erg.text || STATUS[erg.ergebnis] || erg.ergebnis || "Keine Antwort"}${erg.status ? ` (HTTP ${erg.status})` : ""}`;
      const bis = erg.letzte_daten || wann();
      this._neues = +new Date(bis || 0) > vorher ? `neue Daten bis ${this._uhrzeit(bis)} Uhr` : `noch nichts Neues seit ${this._uhrzeit(bis)} Uhr`;
      this._zeichnen(true);
      this._weg = setTimeout(() => { this._neues = null; this._zeichnen(true); }, 20000);
      return true;
    }

    // ---------------------------------------------------------------- Jetzt
    _jetzt() {
      const g = P + "glukose", zeit = this._a(g, "zeit"), roh = this._v(g), wert = da(roh) && !(Date.now() - new Date(zeit) > this._frist()) ? roh : null, d = this._a(g, "delta");
      const X = (v) => klemme(((v - 40) / 280) * 100, 2, 98);
      const held = `<div class="k held f-${stufe(wert)}" data-e="${g}" role="button" tabindex="0"><div class="deko">${icon("mdi:water")}</div>
        <div class="n"><span>Glukose</span><small>${da(wert) ? `${this._uhrzeit(zeit)} Uhr · ${this._wann(zeit)}` : ""}</small></div>
        ${da(wert) ? `<div class="gross"><b>${zahl(wert)}</b><span>${esc(this._a(g, "pfeil") || "")}</span><em>mg/dL</em></div><div class="z">${[this._a(g, "trend"), da(d) ? `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)} in 5 Min.` : ""].filter(Boolean).map(esc).join(" · ")}</div>
        <div class="skala"><i style="left:${X(wert)}%"></i></div><div class="marken"><span style="left:10.7%">70</span><span style="left:50%">180</span><span style="left:75%">250</span></div>` : `<div class="gross"><b>–</b></div><div class="z">${esc(["Kein aktueller Wert", this._warm()].filter(Boolean).join(" · "))}</div>`}</div>`;
      const l = B + "loop_aktiv", an = this._v(l), seit = this._a(l, "seit"), frisch = this._a(l, "daten_aktuell") !== false, basal = P + "basalrate";
      const loop = this._kachel({ e: l, f: an === "on" ? "gruen" : an === "off" ? "orange" : "grau", k: an === "on" ? "ok" : an === "off" ? "warn" : "", i: an === "on" ? "mdi:sync-circle" : "mdi:sync-alert", n: "Loop",
        w: an === "on" ? "Läuft" : an === "off" ? "Nicht in Betrieb" : "Unbekannt", t: [an === "off" ? this._a(l, "modus") : "", seit ? `seit ${this._uhrzeit(seit)} Uhr (${this._wann(seit)})` : "", frisch ? "" : "Daten nicht aktuell"].filter(Boolean).join(" · "),
        x: this._chips([["mdi:chart-bell-curve-cumulative", `Basalrate ${zahl(this._v(basal), 2)} IE/h`], this._a(basal, "modus") && [this._a(basal, "modus") === "Sicherheitsbasal" ? "mdi:shield-half-full" : "mdi:autorenew", this._a(basal, "modus")]]) });
      const r = P + "reservoir_fuellstand", pr = Number(this._a(r, "prozent")), leer = this._v(P + "reservoir_leer"), stunden = Number(this._a(r, "reicht_noch_stunden"));
      const tank = this._kachel({ e: r, f: !da(this._v(r)) ? "grau" : da(this._a(r, "reicht_noch_stunden")) && stunden < 12 ? "orange" : "tuerkis", i: "mdi:cup-water", n: "Reservoir", r: "geschätzt",
        x: `<div class="tank"><div class="behaelter"><i style="height:${klemme(pr || 0, 0, 100)}%"></i><b>${da(this._a(r, "prozent")) ? zahl(pr) + " %" : "–"}</b></div><div><div class="w" style="margin:0">${zahl(this._v(r))} <small>IE</small></div><div class="z">${leer ? `reicht bis etwa ${esc(this._datum(leer, { weekday: "short" }))} ${this._tag(leer)}<br>${this._noch(leer)}` : ""}</div></div></div>` });
      const iob = P + "insulin_aktiv", ns = (k) => (this._c[k] ? this._v(this._c[k]) : null);
      const nsIob = ns("nightscout_iob"), nsCob = ns("nightscout_cob");
      const aktiv = this._kachel({ e: iob, f: "lila", i: "mdi:needle", n: "Insulin aktiv", w: zahl(this._v(iob), 1), u: "IE", t: `laut DBLG1 beim Bolus um ${this._uhrzeit(this._a(iob, "zeit"))} Uhr`,
        x: this._chips([nsIob !== null && ["mdi:needle", `Nightscout ${zahl(nsIob, 1)} IE`], nsCob !== null && ["mdi:food-apple-outline", `KH aktiv ${zahl(nsCob)} g`]]) });

      const b = P + "letzter_bolus", m = P + "letzte_mahlzeit", x = P + "letzte_extra_kh", a = P + "letzter_alarm", art = this._a(a, "art");
      const zul = this._kachel({ e: b, f: "lila", i: "mdi:needle", n: "Letzter Bolus", r: this._wann(this._a(b, "zeit")), w: zahl(this._v(b), 2), u: "IE", t: `${this._zeitpunkt(this._a(b, "zeit"))} · ${this._a(b, "art") || "–"}`, x: this._chips([da(this._a(b, "insulin_aktiv_dabei")) && ["mdi:water-percent", `${zahl(this._a(b, "insulin_aktiv_dabei"), 1)} IE aktiv`]]) })
        + this._kachel({ e: m, f: "tuerkis", i: "mdi:silverware-fork-knife", n: "Letzte Mahlzeit", r: this._wann(this._a(m, "zeit")), w: zahl(this._v(m)), u: "g KH", t: this._zeitpunkt(this._a(m, "zeit")),
          x: this._chips([da(this._a(m, "empfohlen_ie")) && ["mdi:thumb-up-outline", `empfohlen ${zahl(this._a(m, "empfohlen_ie"), 1)} IE`], da(this._a(m, "abgegeben_ie")) && ["mdi:needle", `abgegeben ${zahl(this._a(m, "abgegeben_ie"), 1)} IE${this._a(m, "bolus") ? ` (${this._a(m, "bolus")})` : ""}`], this._a(m, "fettreich") && ["mdi:cheese", "fettreich"]]) })
        + this._kachel({ e: x, f: "orange", i: "mdi:candy-outline", n: "Letzte Extra-KH", r: this._wann(this._a(x, "zeit")), w: zahl(this._v(x)), u: "g", t: this._zeitpunkt(this._a(x, "zeit")), x: this._chips([this._a(x, "vom_system_empfohlen") && ["mdi:robot-outline", "vom System empfohlen"]]) })
        + this._kachel({ e: a, f: art === "Hypo" ? "rot" : art === "Hyper" ? "orange" : "grau", i: art === "Hypo" ? "mdi:arrow-down-bold" : art === "Hyper" ? "mdi:arrow-up-bold" : "mdi:bell-outline", n: "Letzter Alarm", r: this._a(a, "zeit") ? this._wann(this._a(a, "zeit")) : "", w: this._v(a) || "keiner", t: this._a(a, "zeit") ? this._zeitpunkt(this._a(a, "zeit")) : "",
          x: this._chips([this._a(a, "code") && ["mdi:pound", `Code ${this._a(a, "code")}`], this._a(a, "quittiert") && ["mdi:check", this._a(a, "quittiert") === "ja" ? "bestätigt" : `bestätigt: ${this._a(a, "quittiert")}`]]) });
      const st = P + "status", ab = this._a(st, "tageswerte_ab");
      return `<div class="raster breit">${held}${loop}${tank}${aktiv}</div><div class="raster jetztk">${zul}</div>`
        + `<div class="klein">Daten ${this._wann(this._v(P + "letzte_daten"))} · Nightscout: ${esc(this._a(st, "nightscout") || "–")} · Tageswerte: ${zahl(this._a(st, "tageswerte") || 0)}${ab ? ` seit ${this._tag(ab, true)}` : ""}</div>`;
    }
    _zeitpunkt(t) {
      if (Number.isNaN(+new Date(t || ""))) return "–";
      const heute = this._tag(Date.now()), tag = this._tag(t);
      return `${tag === heute ? "heute" : tag === this._tag(Date.now() - TAGMS) ? "gestern" : `am ${tag}`} um ${this._uhrzeit(t)} Uhr`;
    }

    // ---------------------------------------------------------------- Heute
    _heute() {
      const z = P + "zeit_im_ziel_heute", tir = this._v(z), t = this._bereiche(z), u = 2 * Math.PI * 44, schnitt = this._v(P + "zeit_im_ziel_7_tage");
      const f = !da(tir) ? "grau" : tir > 70 ? "gruen" : tir >= 50 ? "orange" : "rot", diff = da(tir) && da(schnitt) ? Math.round(tir - schnitt) : null;
      const ring = `<div class="k f-${f}" data-e="${z}" role="button" tabindex="0"><div class="n"><i>${icon("mdi:bullseye-arrow")}</i><span>Im Zielbereich</span></div><div class="ringzeile"><div class="ring"><svg viewBox="0 0 104 104"><circle class="s" cx="52" cy="52" r="44"/>${da(tir) && tir > 0 ? `<circle class="b" cx="52" cy="52" r="44" stroke-dasharray="${(u * tir) / 100} ${u}" transform="rotate(-90 52 52)"/>` : ""}</svg><div><b>${da(tir) ? zahl(tir) + " %" : "–"}</b><span>heute</span></div></div>
        <div><b>${!da(tir) ? "Noch keine Werte" : tir > 70 ? "Bisher über 70 %" : "Ziel: über 70 %"}</b><div class="z">${diff === null ? "" : diff === 0 ? "wie der Schnitt der letzten 7 Tage" : `${Math.abs(diff)} Punkte ${diff > 0 ? "besser als der" : "unter dem"} Schnitt der letzten 7 Tage (${zahl(schnitt)} %)`}</div></div></div>${da(tir) ? this._stapel(t) + this._legende(t, "%") : ""}</div>`;
      const ins = P + "insulin_heute", ba = this._v(P + "basal_heute"), bo = this._v(P + "bolus_heute"), im = this._v(P + "insulin_pro_tag_7_tage"), teile = [["i1", "Basal", ba], ["i2", "Bolus", bo]];
      const vgl = (w, m, n, e) => (da(w) && Number(m) > 0 ? this._bar((w / m) * 100, `${zahl((w / m) * 100)} % vom Tagesschnitt`, `Ø ${zahl(m, n)}${e}`) : "");
      const insulin = this._kachel({ e: ins, f: "lila", i: "mdi:needle", n: "Insulin", w: zahl(this._v(ins), 1), u: "IE", x: this._stapel(teile) + this._legende(teile, "IE") + vgl(this._v(ins), im, 0, " IE") });
      const k = P + "kh_heute", mz = this._a(k, "mahlzeiten"), al = P + "alarme_heute", n = this._v(al), gm = P + "glukose_mittel_heute", cv = this._v(P + "glukose_cv_heute");
      return `<div class="raster breit">${ring}${insulin}</div><div class="raster jetztk">`
        + this._kachel({ e: gm, f: stufe(this._v(gm)), i: "mdi:chart-bell-curve", n: "Ø Glukose", w: zahl(this._v(gm)), u: "mg/dL", x: this._chips([da(cv) && ["mdi:sine-wave", `Schwankung ${zahl(cv, 1)} %`]]) })
        + this._kachel({ e: k, f: "tuerkis", i: "mdi:silverware-fork-knife", n: "Kohlenhydrate", w: zahl(this._v(k)), u: "g", t: da(mz) ? `${mz} ${Number(mz) === 1 ? "Mahlzeit" : "Mahlzeiten"} eingegeben` : "", x: vgl(this._v(k), this._v(P + "kh_pro_tag_7_tage"), 0, " g") })
        + this._kachel({ e: P + "extra_kh_heute", f: Number(this._v(P + "extra_kh_heute")) > 0 ? "orange" : "gruen", i: "mdi:candy-outline", n: "Extra-KH", w: zahl(this._v(P + "extra_kh_heute")), u: "g" })
        + this._kachel({ e: al, f: Number(n) > 0 ? "orange" : "gruen", i: "mdi:bell-outline", n: "Alarme", w: zahl(n), x: this._chips([Number(this._a(al, "hypo")) > 0 && ["mdi:arrow-down-bold", `${this._a(al, "hypo")}× niedrig`], Number(this._a(al, "hyper")) > 0 && ["mdi:arrow-up-bold", `${this._a(al, "hyper")}× hoch`], Number(this._a(al, "geraet")) > 0 && ["mdi:cellphone-cog", `${this._a(al, "geraet")}× Gerät`]]) + vgl(n, this._v(P + "alarme_pro_tag_7_tage"), 1, " pro Tag") })
        + "</div>";
    }

    // ---------------------------------------------------------------- Verlauf (ab 3.9.0)
    _diagramme() {
      const l = this._c.diagramme;
      return Array.isArray(l) && l.length ? l.filter((d) => d && d.entity) : [
        { entity: P + "glukose", name: "Glukose", art: "glukose", stunden: 6 }, { entity: P + "glukose", name: "Glukose", art: "glukose", stunden: 24 },
        { entity: P + "basalrate", name: "Basalrate", art: "stufen", farbe: "blau", icon: "mdi:chart-bell-curve-cumulative" }, { entity: P + "insulin_aktiv", name: "Insulin aktiv (DBLG1)", art: "stufen", punkte: true, farbe: "lila", icon: "mdi:needle" }];
    }
    async _verlaufLaden() {
      const alt = this._vd;
      if (this._vLaedt || (alt && Date.now() - alt.zeit < (alt.fehler ? 30e3 : 3e5))) return;
      this._vLaedt = true;
      const bis = Date.now(), reihen = {}, ids = {};
      for (const d of this._diagramme()) ids[d.entity] = Math.max(ids[d.entity] || 0, Number(d.stunden) || 24);
      let fehler = "";
      try {
        const st = Math.max(...Object.values(ids));
        const r = await this._h.callWS({ type: "history/history_during_period", start_time: new Date(bis - st * STD).toISOString(), end_time: new Date(bis).toISOString(), entity_ids: Object.keys(ids), minimal_response: true, no_attributes: true, significant_changes_only: false });
        for (const id of Object.keys(ids)) reihen[id] = (r[id] || []).map((x) => [(x.lc || x.lu) * 1000, da(x.s) ? Number(x.s) : null]);
      } catch (err) { fehler = err?.message || "Verlauf nicht geladen"; }
      this._vd = { zeit: bis, reihen: fehler && alt ? alt.reihen : reihen, fehler };
      this._vLaedt = false;
      if (this.isConnected !== false) this._zeichnen(true);
    }
    _verlauf() {
      this._verlaufLaden();
      this._punkte = [];
      return `<div class="raster breit">${this._diagramme().map((d, i) => this._diagramm(d, i)).join("")}</div>`;
    }
    _diagramm(d, i) {
      const s = this._s(d.entity), roh = this._v(d.entity), jetzt = Date.now(), std = Number(d.stunden) || 24, von = jetzt - std * STD, bz = d.art === "glukose", stufen = d.art === "stufen";
      const u = d.einheit ?? s?.attributes?.unit_of_measurement ?? "", stellen = bz ? 0 : 2;
      // Blutzucker mit bekannter Messzeit (YourLoops „zeit“, Nightscout „date“): ein zu alter Wert zählt nicht mehr
      const messung = bz ? +new Date(s?.attributes?.zeit || s?.attributes?.date || NaN) : NaN, veraltet = jetzt - messung > this._frist();
      const wert = da(roh) && !veraltet ? Number(roh) : null;
      const f = bz ? stufe(wert) : d.farbe || "blau", name = d.name || s?.attributes?.friendly_name || d.entity;
      // Punkte im Zeitraum: der letzte davor gilt am linken Rand, der aktuelle Wert am rechten
      const alle = this._vd?.reihen?.[d.entity] || [], p = [];
      for (const [t, v] of alle) { if (t < von) p[0] = [von, v]; else p.push([t, v]); }
      const geaendert = +new Date(s?.last_changed || 0);
      if (wert !== null && alle.length && geaendert > (p.at(-1)?.[0] || 0) + 1000) p.push([Math.max(geaendert, von), wert]);
      if (veraltet) { while (p.length && p.at(-1)[0] > messung + 10 * 6e4) p.pop(); if (messung < von) p.length = 0; else if (p.length) p.push([Math.max(messung, p.at(-1)[0]), null]); }
      const werte = p.filter((x) => x[1] !== null), kopf = `<div class="n" data-e="${esc(d.entity)}" role="button" tabindex="0"><i>${icon(d.icon || (bz ? "mdi:water" : "mdi:chart-line"))}</i><span>${esc(name)}</span><small>letzte ${std} Std.</small>${icon("mdi:chevron-right")}</div>`;
      if (!werte.length) return `<div class="k f-${f}">${kopf}<div class="dia"><span class="leer">${esc(!this._vd ? "Verlauf wird geladen …" : this._vd.fehler || "Keine Werte in diesem Zeitraum")}</span></div></div>`;
      const min = Math.min(...werte.map((x) => x[1])), max = Math.max(...werte.map((x) => x[1]));
      let unten = 0, oben, schritt;
      if (bz) { unten = Math.min(40, Math.floor(min / 10) * 10); oben = Math.max(220, Math.ceil((max + 10) / 10) * 10); } else {
        const ziel = (max || 1) * 1.08, e = 10 ** Math.floor(Math.log10(ziel / 4)); schritt = [1, 2, 2.5, 5, 10].map((x) => x * e).find((x) => ziel / x <= 5); oben = Math.ceil(ziel / schritt) * schritt;
        if (min < 0) unten = Math.floor(min / schritt) * schritt;
      }
      const X = (t) => klemme(((t - von) / (jetzt - von)) * 100, 0, 100), Y = (v) => 100 - ((v - unten) / (oben - unten)) * 100, r = (n) => n.toFixed(2);
      // Linie: Stufen halten den Wert; sonst verbinden – lange gleiche Werte (Home Assistant merkt sich nur Änderungen) erst halten
      const teile = []; let teil = null, vor = null;
      for (const [t, v] of p) {
        if (v === null) { if (teil && vor) teil.push([t, vor[1]]); teil = null; vor = null; continue; }
        if (!teil) teile.push((teil = []));
        else if (stufen) teil.push([t, vor[1]]);
        else if (t - vor[0] > 12 * 6e4) teil.push([t - 5 * 6e4, vor[1]]);
        teil.push([t, v]); vor = [t, v];
      }
      if (teil && vor && wert !== null) teil.push([jetzt, vor[1]]);
      const weg = (l) => l.map(([t, v], n) => `${n ? "L" : "M"}${r(X(t))} ${r(Y(v))}`).join(""), linie = teile.map(weg).join(""), boden = r(Y(Math.max(0, unten)));
      const flaeche = teile.filter((l) => l.length > 1).map((l) => `${weg(l)}L${r(X(l.at(-1)[0]))} ${boden}L${r(X(l[0][0]))} ${boden}Z`).join("");
      const g = `v${i}`, st = (v, c) => `<stop offset="${r(klemme(Y(v), 0, 100))}%" stop-color="var(--${c})"/>`;
      const farben = bz ? `<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">${st(9999, "dunkel")}${st(250, "dunkel")}${st(250, "orange")}${st(180, "orange")}${st(180, "gruen")}${st(70, "gruen")}${st(70, "rot")}${st(-9999, "rot")}</linearGradient>` : "";
      const ver = `<linearGradient id="${g}f" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset="0" stop-color="var(--f)" stop-opacity=".5"/><stop offset="1" stop-color="var(--f)" stop-opacity=".07"/></linearGradient>`;
      const marken = bz ? [70, 180, ...(oben > 265 ? [250] : []), ...(oben > 330 ? [Math.floor((oben - 20) / 50) * 50] : [])] : Array.from({ length: Math.round((oben - unten) / schritt) + 1 }, (_x, n) => unten + n * schritt);
      const gitter = marken.map((m) => `<line class="${bz && m <= 180 ? "grenze" : "gitter"}" x1="0" x2="100" y1="${r(Y(m))}" y2="${r(Y(m))}"/>`).join("") + (bz ? `<line class="gitter" x1="0" x2="100" y1="100" y2="100"/>` : "");
      const yText = marken.map((m) => `<span class="y${bz && m <= 180 ? " ziel" : ""}" style="top:${r(Y(m))}%">${zahl(m, 2)}</span>`).join("") + (bz ? `<span class="y" style="top:100%">${unten}</span>` : "");
      const takt = std <= 8 ? 1 : std <= 14 ? 2 : std <= 30 ? 4 : 12; let xText = "", senk = "";
      for (let t = Math.ceil(von / STD) * STD; t <= jetzt; t += STD) {
        const h = Number(this._datum(t, { hour: "2-digit", hourCycle: "h23" }).replace(/\D/g, "")), x = X(t);
        if (h % takt) continue;
        senk += `<line class="gitter" x1="${r(x)}" x2="${r(x)}" y1="0" y2="100"/>`;
        if (x > 3 && x < 97) xText += `<span class="x" style="left:${r(x)}%">${h === 0 ? this._tag(t) : `${h}:00`}</span>`;
      }
      const mitte = this._mittel(teile, stufen), imZiel = bz ? this._anteil(teile, (v) => v >= 70 && v <= 180) : null;
      const chips = this._chips([["mdi:arrow-down", `tiefster ${zahl(min, stellen)}`], ["mdi:arrow-up", `höchster ${zahl(max, stellen)}`], !d.punkte && ["mdi:approximately-equal", `Ø ${zahl(mitte, bz ? 0 : 1)}`], bz && ["mdi:bullseye-arrow", `${zahl(imZiel)} % im Ziel`]]);
      const punkte = d.punkte ? werte.filter((x) => x[0] > von).map(([t, v]) => `<em style="left:${r(X(t))}%;top:${r(Y(v))}%"></em>`).join("") : "";
      this._punkte[i] = { von, jetzt, teile, stufen, u, stellen };
      return `<div class="k vk f-${f}">${kopf}<div class="vw"><div class="w"><b>${zahl(wert, stellen)}</b> <small>${esc(u)}</small></div>${bz && wert === null ? `<div class="z">${esc([veraltet ? `Kein aktueller Wert, letzte Messung ${this._uhrzeit(messung)} Uhr (${this._wann(messung)})` : "Kein aktueller Wert", this._warm()].filter(Boolean).join(" · "))}</div>` : ""}</div>${chips}
        <div class="dia" data-dia="${i}" role="img" aria-label="${esc(`${name}, letzte ${std} Stunden: tiefster Wert ${zahl(min, stellen)}, höchster ${zahl(max, stellen)} ${u}`)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs>${farben}${ver}</defs>${bz ? `<rect x="0" width="100" y="${r(Y(180))}" height="${r(Y(70) - Y(180))}" fill="var(--gruen)" opacity=".1"/>` : ""}${senk}${gitter}<path d="${flaeche}" fill="url(#${bz ? g : `${g}f`})"${bz ? ' opacity=".2"' : ""}/><path class="linie" d="${linie}" stroke="${bz ? `url(#${g})` : "var(--f)"}"/></svg>${yText}${xText}${punkte}${wert !== null ? `<em class="jetzt" style="left:100%;top:${r(Y(wert))}%"></em>` : ""}</div></div>`;
    }
    // Zeitgewichtet über alle Abschnitte der Linie
    _mittel(teile, stufen) { let s = 0, z = 0; for (const l of teile) for (let n = 1; n < l.length; n++) { const dt = l[n][0] - l[n - 1][0]; s += dt * (stufen ? l[n - 1][1] : (l[n][1] + l[n - 1][1]) / 2); z += dt; } return z ? s / z : teile[0]?.[0]?.[1]; }
    _anteil(teile, ok) { let s = 0, z = 0; for (const l of teile) for (let n = 1; n < l.length; n++) { const dt = l[n][0] - l[n - 1][0]; if (ok((l[n][1] + l[n - 1][1]) / 2)) s += dt; z += dt; } return z ? (100 * s) / z : null; }
    // Finger oder Maus über dem Diagramm: Uhrzeit und Wert an dieser Stelle
    _zeiger(ev) {
      const el = ev.target.closest?.("[data-dia]"), d = el && this._punkte?.[Number(el.dataset.dia)];
      if (this._zEl && this._zEl !== el) this._zeigerWeg();
      if (!d) return;
      if (d.saeulen) return this._wahl(ev, el, d);
      const k = el.getBoundingClientRect(), a = klemme((ev.clientX - k.left) / k.width, 0, 1), t = d.von + a * (d.jetzt - d.von);
      const l = d.teile.find((x) => x[0][0] <= t && x.at(-1)[0] >= t);
      let v = null;
      if (l) { const n = Math.max(1, l.findIndex((x) => x[0] >= t)), [p, q] = [l[n - 1], l[n] || l[n - 1]]; v = d.stufen || q[0] === p[0] ? p[1] : p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0]); }
      this._zMaus = ev.pointerType === "mouse";
      let z = el.querySelector(".zeiger"), b = el.querySelector(".blase");
      if (!z) { z = document.createElement("div"); z.className = "zeiger"; b = document.createElement("span"); b.className = "blase"; el.append(z, b); }
      z.style.left = `${a * 100}%`; b.style.left = `${a * 100}%`; b.style.transform = `translate(${a < 0.2 ? 0 : a > 0.8 ? -100 : -50}%,-100%)`;
      b.textContent = `${this._uhrzeit(t)} Uhr · ${v === null ? "kein Wert" : `${zahl(v, d.stellen)} ${d.u}`}`;
      this._zEl = el;
    }
    _zeigerWeg() { this._zEl?.querySelectorAll(".zeiger,.blase,.wahl").forEach((x) => x.remove()); this._zEl = null; }

    // Säule oder Punkt unter Finger bzw. Maus: Datum und alle Werte
    _wahl(ev, el, d) {
      const k = el.getBoundingClientRect(), n = d.saeulen.length, i = klemme(Math.floor(((ev.clientX - k.left) / k.width) * n), 0, n - 1), mitte = ((i + 0.5) / n) * 100;
      this._zMaus = ev.pointerType === "mouse"; this._zEl = el;
      let w = el.querySelector(".wahl"), b = el.querySelector(".blase");
      if (!w) { w = document.createElement("div"); w.className = "wahl"; b = document.createElement("span"); b.className = "blase viel"; el.prepend(w); el.append(b); }
      w.style.left = `${(i / n) * 100}%`; w.style.width = `${100 / n}%`;
      b.style.left = `${mitte}%`; b.style.transform = `translate(${mitte < 25 ? 0 : mitte > 75 ? -100 : -50}%,-100%)`; b.textContent = d.saeulen[i];
    }

    // ---------------------------------------------------------------- Langzeitverlauf aus der Langzeitstatistik (ab 3.9.0)
    async _langLaden() {
      const alt = this._ld;
      if (this._lLaedt || (alt && Date.now() - alt.zeit < (alt.fehler ? 30e3 : 18e5))) return;
      this._lLaedt = true;
      const namen = ["zeit_unter_54", "zeit_54_69", "zeit_im_ziel", "zeit_181_250", "zeit_ueber_250", "glukose_mittel", "glukose_cv", "loop_anteil", "sensornutzung", "basal", "bolus", "kh", "extra_kh", "hypo_alarme", "hyper_alarme", "geraete_alarme"];
      let tage = alt?.tage || {}, fehler = "";
      try {
        const a = await this._h.callWS({ type: "recorder/statistics_during_period", start_time: new Date(Date.now() - 125 * TAGMS).toISOString(), statistic_ids: namen.map((n) => `yourloops:${n}`), period: "day", types: ["mean"] });
        const neu = {}, f = new Intl.DateTimeFormat("sv-SE", { timeZone: this._h.config?.time_zone, year: "numeric", month: "2-digit", day: "2-digit" });
        for (const n of namen) for (const x of a[`yourloops:${n}`] || []) if (da(x.mean)) (neu[f.format(new Date(x.start))] ||= {})[n] = Number(x.mean);
        tage = neu;
      } catch (err) { fehler = err?.message || "Langzeitstatistik nicht geladen"; }
      this._ld = { zeit: Date.now(), tage, fehler }; this._lLaedt = false;
      this._zeichnen(true);
    }
    _langzeit() {
      this._langLaden(); this._punkte = [];
      const heute = new Intl.DateTimeFormat("sv-SE", { timeZone: this._h.config?.time_zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()), T = this._ld?.tage || {};
      // Kalendertage in UTC rechnen, damit die Zeitumstellung nichts verschiebt
      const plus = (t, n) => new Date(Date.parse(`${t}T00:00:00Z`) + n * TAGMS).toISOString().slice(0, 10), wt = (t) => (new Date(`${t}T00:00:00Z`).getUTCDay() + 6) % 7;
      const kurz = (t) => `${Number(t.slice(8))}.${Number(t.slice(5, 7))}.`, gestern = plus(heute, -1), montag = plus(gestern, -wt(gestern));
      const wochen = [], tage = [];
      for (let i = 16; i >= 0; i--) {
        const ab = plus(montag, -7 * i), l = Array.from({ length: 7 }, (_x, n) => plus(ab, n)).filter((t) => t < heute && T[t] && da(T[t].zeit_im_ziel)).map((t) => T[t]);
        // Zuckerwerte nach Sensornutzung gewichtet: ein halber Tag zählt halb
        const m = (n, gew) => { const x = l.filter((d) => da(d[n])), g = x.reduce((s, d) => s + (gew ? d.sensornutzung ?? 100 : 1), 0); return g ? x.reduce((s, d) => s + d[n] * (gew ? d.sensornutzung ?? 100 : 1), 0) / g : null; };
        wochen.push({ t: ab, n: l.length, name: `Woche ${kurz(ab)}–${kurz(plus(ab, 6))}${l.length && l.length < 7 ? ` (${l.length} ${l.length === 1 ? "Tag" : "Tage"})` : ""}`, m });
      }
      while (wochen.length > 1 && !wochen[0].n) wochen.shift();
      for (let i = 30; i >= 1; i--) { const t = plus(heute, -i), d = T[t] || {}; tage.push({ t, n: 7, name: `${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"][wt(t)]} ${kurz(t)}`, m: (n) => d[n] ?? null }); }
      const xw = (x, i) => (i && x[i].t.slice(5, 7) !== x[i - 1].t.slice(5, 7) ? new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" }).format(new Date(`${plus(x[i].t, 0)}T00:00:00Z`)) : ""), xt = (x, i) => (wt(x[i].t) === 0 ? kurz(x[i].t) : "");
      const W = { x: wochen, xl: xw, r: "pro Woche" }, D = { x: tage, xl: xt, r: "pro Tag · 30 Tage" };
      const o = [
        { ...W, k: "doppelt", e: "zeit_im_ziel_14_tage", i: "mdi:bullseye-arrow", f: "gruen", n: "Zeit in Bereichen", u: "%", oben: 100, gew: 1, wert: "zeit_im_ziel", zusatz: "im Ziel", hoch: "beste Woche", s: [["b1", "unter 54", "zeit_unter_54"], ["b2", "54–69", "zeit_54_69"], ["b3", "im Ziel", "zeit_im_ziel"], ["b4", "181–250", "zeit_181_250"], ["b5", "über 250", "zeit_ueber_250"]] },
        { ...W, e: "glukose_mittel_14_tage", i: "mdi:chart-bell-curve", f: "blau", n: "Ø Glukose", u: "mg/dL", gew: 1, linie: 1, spanne: 20, wert: "glukose_mittel", s: [["i1", "Ø Glukose", "glukose_mittel"]] },
        { ...W, e: "glukose_cv_14_tage", i: "mdi:sine-wave", f: "lila", n: "Schwankung (CV)", u: "%", st: 1, linie: 1, spanne: 5, ziel: 36, wert: "glukose_cv", s: [["i2", "Schwankung", "glukose_cv"]] },
        { ...W, e: "loop_anteil_14_tage", i: "mdi:sync-circle", f: "gruen", n: "Loop und Sensor", u: "%", st: 1, linie: 1, spanne: 10, deckel: 100, wert: "loop_anteil", zusatz: "Loop-Anteil", s: [["g1", "Loop-Anteil", "loop_anteil"], ["i1", "Sensornutzung", "sensornutzung"]] },
        { ...D, e: "insulin_pro_tag_14_tage", i: "mdi:needle", f: "lila", n: "Insulin", u: "IE", s: [["i1", "Basal", "basal"], ["i2", "Bolus", "bolus"]] },
        { ...D, e: "kh_pro_tag_14_tage", i: "mdi:silverware-fork-knife", f: "tuerkis", n: "Kohlenhydrate", u: "g", s: [["t1", "Mahlzeiten", "kh"], ["r2", "Extra-KH", "extra_kh"]] },
        { ...D, e: "alarme_pro_tag_14_tage", i: "mdi:bell-outline", f: "orange", n: "Alarme", u: "", st: 1, s: [["r1", "niedrig", "hypo_alarme"], ["r2", "hoch", "hyper_alarme"], ["r3", "Gerät", "geraete_alarme"]] },
      ];
      return `<div class="lang">${o.map((x, i) => this._langKachel(x, i)).join("")}</div>`;
    }
    _langKachel(o, nr) {
      const st = o.st || 0, x = o.x, u = o.u ? ` ${o.u}` : "", werte = x.map((z) => o.s.map((s) => z.m(s[2], o.gew)));
      const summe = werte.map((w) => (w.some((v) => v !== null) ? w.reduce((a, v) => a + (v || 0), 0) : null)), haupt = o.wert ? x.map((z) => z.m(o.wert, o.gew)) : summe;
      const kopf = `<div class="n" data-e="${P + o.e}" role="button" tabindex="0"><i>${icon(o.i)}</i><span>${esc(o.n)}</span><small>${esc(o.r)}</small>${icon("mdi:chevron-right")}</div>`, da2 = haupt.map((v, i) => [v, i]).filter((v) => v[0] !== null);
      if (!da2.length) return `<div class="k vk f-${o.f} ${o.k || ""}">${kopf}<div class="dia"><span class="leer">${esc(!this._ld ? "Verlauf wird geladen …" : this._ld.fehler || "Noch keine Werte")}</span></div></div>`;
      const woche = o.r === "pro Woche", [lw, li] = da2.at(-1), gut = da2.filter((v) => x[v[1]].n >= 5), basis = gut.length ? gut : da2, schnitt = basis.reduce((a, v) => a + v[0], 0) / basis.length;
      const hoch = basis.reduce((a, v) => (v[0] > a[0] ? v : a)), tief = basis.reduce((a, v) => (v[0] < a[0] ? v : a)), wann = (v) => (woche ? `${o.hoch ? "" : "Woche "}ab ${x[v[1]].name.slice(6).split("–")[0]}` : x[v[1]].name);
      const gross = woche ? lw : schnitt, zus = woche ? `${o.zusatz ? `${o.zusatz} · ` : ""}${x[li].name}` : "Ø pro Tag";
      const chips = this._chips(woche ? [["mdi:approximately-equal", `Ø ${zahl(schnitt, st)}${u}`], !o.hoch && ["mdi:arrow-down", `${zahl(tief[0], st)} · ${wann(tief)}`], ["mdi:arrow-up", `${o.hoch ? `${o.hoch} ` : ""}${zahl(hoch[0], st)} · ${wann(hoch)}`]] : [["mdi:calendar-today", `${li === x.length - 1 ? "gestern" : x[li].name} ${zahl(lw, st)}`], ["mdi:arrow-up", `höchster ${zahl(hoch[0], st)} am ${wann(hoch)}`]]);
      // Achse
      const alle = o.linie ? werte.flat().filter((v) => v !== null) : summe.filter((v) => v !== null), max = Math.max(...alle, o.ziel || 0), min = Math.min(...alle, o.ziel ?? Infinity);
      let unten = 0, oben = o.oben, schritt = o.oben ? 25 : o.spanne;
      if (!oben) {
        if (o.linie) { while ((max - min) / schritt > 5) schritt *= 2; unten = Math.max(0, Math.floor((min - schritt * 0.15) / schritt) * schritt); oben = Math.min(o.deckel || Infinity, Math.ceil((max + schritt * 0.15) / schritt) * schritt); } else {
          const ziel = (max || 1) * 1.04, e = 10 ** Math.floor(Math.log10(ziel / 4)); schritt = [1, 2, 2.5, 5, 10].map((m) => m * e).find((m) => ziel / m <= 5); if (!o.u) schritt = Math.max(1, Math.round(schritt)); oben = Math.ceil(ziel / schritt) * schritt;
        }
      }
      const n = x.length, X = (i) => (((i + 0.5) / n) * 100).toFixed(2), Y = (v) => (100 - ((v - unten) / (oben - unten)) * 100).toFixed(2), marken = [];
      for (let v = unten; v <= oben + 1e-9; v += schritt) marken.push(v);
      const linien = marken.map((v) => `<line class="gitter" x1="0" x2="100" y1="${Y(v)}" y2="${Y(v)}"/>`).join("") + (o.ziel ? `<line class="grenze" x1="0" x2="100" y1="${Y(o.ziel)}" y2="${Y(o.ziel)}"/>` : "");
      const FARBE = { i1: "blau", i2: "lila", g1: "gruen" };
      let svg = "", drauf = "";
      if (o.linie) o.s.forEach((s, j) => {
        let weg = "", vor = false; const pkt = [];
        werte.forEach((w, i) => { if (w[j] === null) { vor = false; return; } weg += `${vor ? "L" : "M"}${X(i)} ${Y(w[j])}`; vor = true; pkt.push(i); });
        if (o.s.length === 1 && pkt.length > 1) svg += `<defs><linearGradient id="l${nr}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset="0" stop-color="var(--f)" stop-opacity=".45"/><stop offset="1" stop-color="var(--f)" stop-opacity=".05"/></linearGradient></defs><path d="${weg.replace(/(?!^)M/g, "L")}L${X(pkt.at(-1))} 100L${X(pkt[0])} 100Z" fill="url(#l${nr})"/>`;
        svg += `<path class="linie" d="${weg}" stroke="var(--${FARBE[s[0]]})"/>`;
        drauf += pkt.map((i) => `<em class="p${x[i].n < 5 ? " blass" : ""}" style="--p:var(--${FARBE[s[0]]});left:${X(i)}%;top:${Y(werte[i][j])}%"></em>`).join("");
      }); else drauf = werte.map((w, i) => (summe[i] ? `<div class="sl${x[i].n < 5 ? " blass" : ""}" style="left:${((i + 0.14) / n * 100).toFixed(2)}%;width:${(72 / n).toFixed(2)}%;height:${klemme((summe[i] / oben) * 100, 0, 100).toFixed(2)}%">${w.map((v, j) => (v > 0 ? `<i class="${o.s[j][0]}" style="flex:${v} 1 0"></i>` : "")).join("")}</div>` : "")).join("");
      const xText = x.map((_z, i) => { const t = o.xl(x, i); return t ? `<span class="x" style="left:${X(i)}%">${esc(t)}</span>` : ""; }).join("");
      this._punkte[nr] = { saeulen: x.map((z, i) => [z.name, ...(summe[i] === null ? ["keine Werte"] : o.s.map((s, j) => `${s[1]}: ${zahl(werte[i][j], 1)}${u}`).reverse()), ...(!woche && summe[i] !== null ? [`zusammen: ${zahl(summe[i], 1)}${u}`] : [])].join("\n")) };
      return `<div class="k vk f-${o.f} ${o.k || ""}">${kopf}<div class="vw"><div class="w"><b>${zahl(gross, woche ? st : st || 0)}</b> <small>${esc(o.u)}</small></div><span class="z">${esc(zus)}</span></div>${chips}
        <div class="dia" data-dia="${nr}" role="img" aria-label="${esc(`${o.n} ${o.r}, Durchschnitt ${zahl(schnitt, st)}${u}`)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${linien}${svg}</svg>${marken.map((v) => `<span class="y" style="top:${Y(v)}%">${zahl(v, 2)}</span>`).join("")}${drauf}${xText}</div>${o.s.length > 1 ? `<div class="leg">${o.s.map((s) => `<span><i class="${s[0]}"></i>${esc(s[1])}</span>`).join("")}</div>` : ""}</div>`;
    }

    // ---------------------------------------------------------------- Statistik
    // Zeit in Bereichen: heute, die letzten Tage, Monate und 3-Monats-Abschnitte (Attribut zeitraeume, ab 3.9.0)
    _zeitraeume() {
      const v14 = P + "zeit_im_ziel_14_tage", mehr = Object.fromEntries((this._a(v14, "zeitraeume") || []).map((x) => [x.key, x]));
      const teile = (x) => [["b1", "unter 54", x.sehr_niedrig || 0], ["b2", "54–69", x.niedrig || 0], ["b3", "im Ziel", x.ziel || 0], ["b4", "181–250", x.hoch || 0], ["b5", "über 250", x.sehr_hoch || 0]];
      const tag = (t) => String(t || "").split("-").reverse().slice(0, 2).join(".") + ".";
      const zeile = (n, klein, wert, t, knapp) => `<div class="zeile zr"><span>${esc(n)}${klein ? `<small${knapp ? ' class="knapp"' : ""}>${esc(klein)}</small>` : ""}</span>${da(wert) ? this._stapel(t) : `<span class="z">Noch keine vollständigen Tage</span>`}<b style="color:var(--${!da(wert) ? "t2" : Number(wert) > 70 ? "gruen" : "orange"})">${zahl(wert)}${da(wert) ? " %" : ""}</b></div>`;
      const fest = (s, n) => { const e = `${P}zeit_im_ziel_${s}`; return zeile(n, s === "heute" ? "bisher" : "", this._v(e), this._bereiche(e)); };
      const extra = (key, n) => {
        const x = mehr[key]; if (!x) return "";
        const knapp = x.tage > 0 && x.tage < x.tage_soll * 0.9, spanne = !x.bis ? "" : x.von === x.bis ? tag(x.von) : `${tag(x.von)}–${tag(x.bis)}`;
        return zeile(n, knapp ? `${spanne} · nur ${x.tage} von ${x.tage_soll} Tagen` : spanne, x.ziel, teile(x), knapp);
      };
      return `<div class="k"><h3>${icon("mdi:bullseye-arrow")}Zeit in Bereichen</h3>${fest("heute", "heute")}${extra("gestern", "gestern")}${extra("vorgestern", "vorgestern")}<hr>${fest("7_tage", "7 Tage")}${fest("14_tage", "14 Tage")}${mehr.dieser_monat ? "<hr>" : ""}${extra("dieser_monat", "dieser Monat")}${extra("letzter_monat", "letzter Monat")}${extra("letzte_3_monate", "letzte 3 Monate")}${extra("vorletzte_3_monate", "vorletzte 3 Monate")}
        ${this._legende(this._bereiche(v14), "%")}<div class="klein" style="margin-top:4px">Zahlen in der Legende: 14 Tage. Rechts: Zeit im Zielbereich.</div></div>`;
    }
    _statistik() {
      const Z = [["heute", "heute"], ["7_tage", "7 Tage"], ["14_tage", "14 Tage"]];
      const tir = this._zeitraeume();
      const k = (i, f, n, ids, st, u, ziel) => {
        const werte = Z.map(([s, name], j) => [name, ids[j] ? this._v(P + ids[j]) : null, ids[j]]), v = werte[2][1];
        const urteil = ziel && da(v) ? `<div class="urteil ${ziel[0](Number(v)) ? "ja" : "nein"}">${icon(ziel[0](Number(v)) ? "mdi:check-circle" : "mdi:alert-circle-outline")}${esc(ziel[1])}</div>` : "";
        return `<div class="k f-${f}" data-e="${P + ids[2]}" role="button" tabindex="0"><div class="n"><i>${icon(i)}</i><span>${esc(n)}</span>${u ? `<small>${esc(u)}</small>` : ""}</div><div class="drei">${werte.map(([name, w, id], j) => `<div${j === 1 ? ' class="haupt"' : ""}><b>${id ? zahl(w, st) : "–"}</b><span>${name}</span></div>`).join("")}</div>${urteil}</div>`;
      };
      const d = (x, erst) => [erst || `${x}_heute`, `${x}_7_tage`, `${x}_14_tage`], seit = this._v(P + "daten_seit");
      return tir + `<div class="raster jetztk">`
        + k("mdi:arrow-down-bold", "rot", "Unter 70", d("zeit_unter_70"), 1, "%", [(v) => v < 4, "14 Tage · Ziel unter 4 %"])
        + k("mdi:arrow-up-bold", "orange", "Über 180", d("zeit_ueber_180"), 0, "%", [(v) => v < 25, "14 Tage · Ziel unter 25 %"])
        + k("mdi:chart-bell-curve", "blau", "Ø Glukose", d("glukose_mittel"), 0, "mg/dL")
        + k("mdi:sine-wave", "lila", "Schwankung (CV)", d("glukose_cv"), 1, "%", [(v) => v <= 36, "14 Tage · Ziel höchstens 36 %"])
        + k("mdi:test-tube", "tuerkis", "GMI (geschätzter HbA1c)", [null, "gmi_7_tage", "gmi_14_tage"], 1, "%")
        + k("mdi:needle", "lila", "Insulin pro Tag", d("insulin_pro_tag", "insulin_heute"), 0, "IE")
        + k("mdi:chart-bell-curve-cumulative", "blau", "Basal-Anteil", d("basal_anteil"), 0, "%")
        + k("mdi:silverware-fork-knife", "tuerkis", "KH pro Tag", d("kh_pro_tag", "kh_heute"), 0, "g")
        + k("mdi:bell-outline", "orange", "Alarme pro Tag", d("alarme_pro_tag", "alarme_heute"), 1, "")
        + k("mdi:sync-circle", "gruen", "Loop-Anteil", d("loop_anteil"), 0, "%")
        + k("mdi:access-point", "gruen", "Sensornutzung", d("sensornutzung"), 0, "%")
        + `</div><div class="klein">7 und 14 Tage = vollständige Tage bis gestern (${esc(this._a(P + "zeit_im_ziel_14_tage", "zeitraum") || "–")}), heute = bisher. GMI aus dem Mittelwert (3,31 + 0,02392 × mg/dL). Langzeitverlauf unten ab ${seit ? this._tag(seit, true) : "–"}.</div>`;
    }

    // ---------------------------------------------------------------- Technik
    _technik() {
      const tag = (t) => `${this._datum(t, { weekday: "short" })} ${this._tag(t, true)}, ${this._uhrzeit(t)} Uhr`;
      const lauf = (von, bis) => { const a = +new Date(von || ""), e = +new Date(bis || ""); return e > a ? ((Date.now() - a) / (e - a)) * 100 : 0; };
      const r = P + "reservoir_gewechselt", c = P + "katheter_gewechselt", s = P + "sensor_gestartet", se = this._v(P + "sensor_ende"), te = P + "transmitter_ende", rl = this._v(P + "reservoir_leer"), h = P + "hba1c";
      const bald = (t, std) => (t && new Date(t) - Date.now() < std * STD ? "orange" : "tuerkis");
      const leben = this._kachel({ e: r, f: bald(rl, 12), i: "mdi:cup-water", n: "Reservoir", w: this._v(r) ? this._wann(this._v(r)) : "–", t: this._v(r) ? `gewechselt ${tag(this._v(r))}` : "", x: rl ? this._bar(lauf(this._v(r), rl), `${this._noch(rl)}`, `leer etwa ${this._tag(rl)}`) : "" })
        + this._kachel({ e: c, f: "tuerkis", i: "mdi:needle", n: "Katheter", w: this._v(c) ? this._wann(this._v(c)) : "–", t: this._v(c) ? `gewechselt ${tag(this._v(c))}` : "" })
        + this._kachel({ e: P + "sensor_ende", f: bald(se, 24), i: "mdi:access-point", n: "Dexcom-Sensor", w: this._noch(se), t: se ? `läuft bis ${tag(se)}` : "", x: this._v(s) && se ? this._bar(lauf(this._v(s), se), `gestartet ${this._tag(this._v(s))}`, `Ende ${this._tag(se)}`) : "" })
        + this._kachel({ e: te, f: bald(this._v(te), 14 * 24), i: "mdi:radio-tower", n: "Transmitter", w: this._noch(this._v(te)), t: this._v(te) ? `läuft bis ${tag(this._v(te))}` : "" })
        + this._kachel({ e: h, f: "blau", i: "mdi:test-tube", n: "HbA1c (Eintrag)", w: zahl(this._v(h), 1), u: "%", t: this._a(h, "datum") ? `vom ${this._tag(this._a(h, "datum"), true)}` : "" });
      const modi = [["sport_angekuendigt", "mdi:run", "Sport"], ["zen_modus", "mdi:meditation", "Zen-Modus"], ["vertraulicher_modus", "mdi:incognito", "Vertraulich"], ["nachtmodus", "mdi:weather-night", "Nachtmodus"], ["energiesparmodus", "mdi:leaf", "Energiesparen"], ["gleich_essen", "mdi:food", "Gleich essen"]];
      const sp = P + "letzte_sportankuendigung";
      const modus = `<div class="k f-gruen"><h3>${icon("mdi:tune-variant")}Modi</h3>${this._chips(modi.map(([k, i, n]) => { const an = this._v(B + k) === "on"; return [i, `${n}: ${an ? "an" : "aus"}`, !an]; }))}${this._v(sp) ? `<div class="z" style="margin-top:10px">Letzte Sport-Ankündigung: ${tag(this._v(sp))}${da(this._a(sp, "dauer_min")) ? ` · ${zahl(this._a(sp, "dauer_min"))} Min.` : ""}${this._a(sp, "intensitaet") ? ` · ${esc(this._a(sp, "intensitaet"))}` : ""}</div>` : ""}</div>`;
      const E = P + "einstellung_", essen = `<div class="k"><h3>${icon("mdi:silverware-fork-knife")}Mahlzeitgrößen</h3><div class="essen">${[["mdi:coffee", "Frühstück", "fruehstueck"], ["mdi:silverware-fork-knife", "Mittagessen", "mittag"], ["mdi:pasta", "Abendessen", "abend"]].map(([i, n, k]) => `<div>${icon(i)}<div>${n}<small>Faktor ${zahl(this._v(`${E}mahlzeitfaktor_${k}`))} %</small></div>${[["klein", 9], ["mittel", 17], ["gross", 27]].map(([g, a]) => `<span style="--a:${a}%">${zahl(this._v(`${E}${k}_${g}`))} g<small>${g === "gross" ? "groß" : g}</small></span>`).join("")}</div>`).join("")}</div></div>`;
      const sb = P + "sicherheitsbasal", profil = Object.entries(this._a(sb, "profil") || {}).sort((a, b) => a[0].localeCompare(b[0])), max = Math.max(0.1, ...profil.map((x) => Number(x[1]))), jetzt = this._uhrzeit(Date.now()).slice(0, 2);
      const aktuell = profil.filter((x) => x[0].slice(0, 2) <= jetzt).at(-1)?.[0];
      const basal = `<div class="k"><h3>${icon("mdi:shield-half-full")}Sicherheitsbasal</h3><div class="z">jetzt <b style="color:var(--orange)">${zahl(this._v(sb), 2)} IE/h</b> · ${zahl(this._a(sb, "summe_24h"), 1)} IE pro Tag · höchster Wert ${zahl(max, 2)}</div>${profil.length ? `<div class="saeulen" style="margin-top:10px">${profil.map(([t, v]) => `<i class="${t === aktuell ? "jetzt" : ""}" style="height:${((v / max) * 100).toFixed(1)}%" title="${esc(t)} Uhr: ${zahl(v, 2)} IE/h"></i>`).join("")}</div><div class="unter" style="margin-top:3px"><span>0 Uhr</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
        <details data-d="basal"${this._offen.has("basal") ? " open" : ""}><summary>${icon("mdi:format-list-numbered")}Alle Stunden</summary><div class="z">${profil.map(([t, v]) => `${esc(t)} <b>${zahl(v, 2)}</b>`).join(" · ")}</div></details>` : ""}</div>`;
      const ae = P + "letzte_einstellungsaenderung", verlauf = (this._a(ae, "verlauf") || []).slice(0, 10).map((x) => /^(\S+)\s+(\S+)\s+(.+?):\s+(.+)$/.exec(x) || [x, "", "", x, ""]);
      const zeile = (m) => `<div><small>${esc(m[1])}<br>${esc(m[2])}</small><span>${esc(m[3])}</span><b>${esc(m[4])}</b></div>`;
      const aenderung = `<div class="k"><h3>${icon("mdi:history")}Einstellungsänderungen</h3>${verlauf.length ? `<div class="liste">${verlauf.slice(0, 4).map(zeile).join("")}</div>${verlauf.length > 4 ? `<details data-d="aend"${this._offen.has("aend") ? " open" : ""}><summary>${icon("mdi:chevron-down")}${verlauf.length - 4} weitere</summary><div class="liste">${verlauf.slice(4).map(zeile).join("")}</div></details>` : ""}` : `<div class="z">Keine Änderungen bekannt.</div>`}<div class="klein" style="margin-top:6px">${zahl(this._a(ae, "anzahl") || 0)} seit Datenbeginn</div></div>`;
      const fu = P + "fernueberwachung", fa = (n) => zahl(this._a(fu, n));
      const fern = `<div class="k"><h3>${icon("mdi:account-eye-outline")}Fernüberwachung durch das Team</h3><div class="z">Grenzen ${fa("sehr_niedrig")} / ${fa("niedrig")} / ${fa("hoch")} / ${fa("sehr_hoch")} mg/dL</div>${this._chips([["mdi:arrow-down-bold", `Warnung unter Bereich ab ${fa("warnung_zeit_unter_bereich_prozent")} %`], ["mdi:arrow-up-bold", `über Bereich ab ${fa("warnung_zeit_ueber_bereich_prozent")} %`], ["mdi:swap-vertical", `außerhalb ab ${fa("warnung_zeit_ausserhalb_prozent")} %`], ["mdi:access-point-off", `Datenlücken ab ${fa("warnung_datenluecken_prozent")} %`]])}</div>`;
      return `<div class="raster jetztk">${leben}</div><div class="raster breit">${modus}${essen}${basal}${aenderung}${fern}</div>`;
    }

    // ---------------------------------------------------------------- Reservoir, Therapie-Einstellungen, Geräte (ab 3.10.0)
    async _resSpeichern(k) {
      const r = this._res[k], [id, min, max] = RES[k];
      if (r.laeuft) return;
      const text = String(r.wert ?? this._h.states[id]?.state ?? "").trim().replace(",", "."), wert = Number(text);
      const melden = (t, art, weg) => { clearTimeout(r.uhr); r.sp = [t, art]; this._zeichnen(true); if (weg) r.uhr = setTimeout(() => { r.sp = null; this._zeichnen(true); }, 8000); };
      if (!/^\d+(\.\d+)?$/.test(text) || wert < min || wert > max) return melden(`Bitte eine Zahl von ${min} bis ${max} eintragen`, "schlecht");
      r.laeuft = true; r.wert = text.replace(".", ","); melden("Wird gespeichert …", "warte");
      try {
        const erg = (await this._h.callService("yourloops", "reservoir", { [k]: wert }, undefined, false, true))?.response || {};
        r.laeuft = false;
        if (!erg.ok) return melden(`Nicht gespeichert: ${erg.text || "keine Antwort"}`, "schlecht");
        r.wert = null; melden(`Gespeichert ✓ ${erg.text || ""}`, "", true);
      } catch (err) { r.laeuft = false; melden(`Nicht gespeichert: ${err?.message || err}`, "schlecht"); }
    }
    // ---------------------------------------------------------------- Pumpenbatterie (ab 3.13.0)
    async _batSpeichern(was) {
      const r = this._res.batterie;
      if (r.laeuft) return;
      const melden = (t, art, weg) => { clearTimeout(r.uhr); r.sp = [t, art]; this._zeichnen(true); if (weg) r.uhr = setTimeout(() => { r.sp = null; this._zeichnen(); }, 8000); };
      if (was === "zeit" && !r.wert) return melden("Bitte Tag und Uhrzeit wählen", "schlecht");
      r.laeuft = true; melden("Wird gespeichert …", "warte");
      try {
        const erg = (await this._h.callService("yourloops", "batterie", was === "weg" ? { aktion: "zuruecknehmen" } : was === "zeit" ? { zeit: r.wert } : {}, undefined, false, true))?.response || {};
        r.laeuft = false;
        if (!erg.ok) return melden(`Nicht gespeichert: ${erg.text || "keine Antwort"}`, "schlecht");
        r.wert = null; this._offen.delete("bat"); melden(`Gespeichert ✓ ${erg.text || ""}`, "", true);
      } catch (err) { r.laeuft = false; melden(`Nicht gespeichert: ${err?.message || err}`, "schlecht"); }
    }
    _batterie() {
      const id = P + "pumpenbatterie", o = this._res.batterie, a = (n) => this._a(id, n), v = this._v(id), leer = a("leer") === true, gew = a("gewechselt"), ende = a("leer_etwa"), tage = a("haelt_tage"), wenig = da(v) && Number(v) <= 15;
      const f = leer ? "rot" : !da(v) ? "grau" : wenig ? "orange" : "gruen", i = leer ? "mdi:battery-alert-variant-outline" : !da(v) ? "mdi:battery-unknown" : Number(v) >= 95 ? "mdi:battery" : `mdi:battery-${Math.max(1, Math.round(Number(v) / 10))}0`;
      const seit = gew ? (a("wechsel_angenommen") ? `vermutlich gewechselt ${this._tag(gew, true)}` : `gewechselt ${this._zeitpunkt(gew)}`) : "Wechsel nicht bekannt";
      const knopf = (was, text, sym) => `<button type="button" class="kn" data-bat="${was}"${o.laeuft ? " disabled" : ""}>${icon(sym)}${text}</button>`;
      return `<div class="k bat f-${f}${leer ? " warn" : ""}"><div><div class="n" data-e="${id}" role="button" tabindex="0"><i>${icon(i)}</i><span>Pumpenbatterie</span></div>
        <div class="w">${leer ? "Leer gemeldet" : da(v) ? `etwa ${zahl(v)} <small>% · geschätzt</small>` : "–"}</div>
        <div class="z">${leer ? `Meldung ${this._zeitpunkt(a("leer_gemeldet"))}. Schon gewechselt? Dann „Batterie gewechselt“ antippen.` : esc(seit)}</div>
        ${!leer && ende ? this._bar(Number(v), new Date(ende) > Date.now() ? `leer etwa ${this._tag(ende)}` : "bald fällig", tage ? `hält meist ${zahl(tage)} Tage` : "") : ""}</div>
        <div><div class="kns">${knopf("jetzt", "Batterie gewechselt", "mdi:battery-sync")}${gew && !a("wechsel_angenommen") && Date.now() - new Date(gew) < TAGMS ? knopf("weg", "Rückgängig", "mdi:undo") : ""}</div>
        ${o.sp ? `<div class="sp ${o.sp[1]}" role="status" style="margin-top:6px">${esc(o.sp[0])}</div>` : ""}
        <details data-d="bat"${this._offen.has("bat") ? " open" : ""}><summary>${icon("mdi:clock-edit-outline")}Anderer Zeitpunkt</summary><div class="kns"><input class="kn" id="res-batterie" data-feld="batterie" type="datetime-local" aria-label="Zeitpunkt des Batteriewechsels" value="${esc(o.wert ?? "")}">${knopf("zeit", "Speichern", "mdi:content-save-outline")}</div></details></div></div>`;
    }
    _einstellungen() {
      const E = P + "einstellung_", r = P + "reservoir_fuellstand", leer = this._v(P + "reservoir_leer"), std = this._a(r, "reicht_noch_stunden"), pr = this._a(r, "prozent"), a = (n) => this._a(r, n);
      const gruppe = (i, n, x) => `<div class="gruppe"><h3>${icon(i)}${n}</h3>${x}</div>`;
      const knapp = da(std) && Number(std) < 12, teile = [["i1", "Basal", a("davon_basal")], ["i2", "Bolus", a("davon_bolus")], ["t1", "Befüllen", a("davon_befuellen")]];
      const tank = this._kachel({ e: r, f: !da(this._v(r)) ? "grau" : knapp ? "orange" : "tuerkis", i: "mdi:cup-water", n: "Füllstand", r: "geschätzt",
        x: `<div class="tank"><div class="behaelter"><i style="height:${klemme(Number(pr) || 0, 0, 100)}%"></i><b>${da(pr) ? zahl(pr) + " %" : "–"}</b></div><div><div class="w" style="margin:0">${zahl(this._v(r))} <small>IE</small></div><div class="z">${leer ? `reicht bis etwa ${esc(this._datum(leer, { weekday: "short" }))} ${this._tag(leer)}, ${this._uhrzeit(leer)} Uhr<br>${this._noch(leer)}` : esc(a("hinweis") || "")}</div></div></div>` });
      const weg = this._kachel({ e: r, f: "lila", i: "mdi:needle", n: "Abgegeben seit dem Wechsel", w: zahl(a("verbraucht"), 1), u: "IE", t: a("gewechselt") ? `Wechsel ${this._zeitpunkt(a("gewechselt"))}` : "",
        x: (da(a("verbraucht")) ? this._stapel(teile) + this._legende(teile, "IE") : "") + this._chips([da(a("verbrauch_pro_tag")) && ["mdi:calendar-today", `etwa ${zahl(a("verbrauch_pro_tag"))} IE pro Tag`]]) });
      const feld = (k, f, i, n, klein) => {
        const o = this._res[k], id = RES[k][0], wert = o.wert ?? zahl(this._v(id), 1).replace("–", "");
        return `<div class="ein f-${f}"><div class="n"><i>${icon(i)}</i><span>${n}<small>${klein}</small></span></div><div class="eing"><label><button type="button" class="weg" data-res-x="${k}" aria-label="${n}: Feld leeren">✕</button><input id="res-${k}" data-feld="${k}" type="text" inputmode="decimal" autocomplete="off" aria-label="${n} in IE" value="${esc(wert)}">IE</label><button type="button" class="kn" data-res="${k}"${o.laeuft ? " disabled" : ""}>${icon("mdi:content-save-outline")}Speichern</button></div>${o.sp ? `<span class="sp ${o.sp[1]}" role="status">${esc(o.sp[0])}</span>` : ""}</div>`;
      };
      const ein = `<div class="k f-blau">${feld("fuellstand", "gruen", "mdi:cellphone-check", "Pumpe zeigt gerade", "Wert von der Pumpe eintragen")}${feld("fuellmenge", "blau", "mdi:cup", "Füllmenge beim Wechsel", "gilt auch für die nächsten")}${a("quelle") ? `<div class="klein">Grundlage der Schätzung: ${esc(a("quelle"))}</div>` : ""}</div>`;

      const u = this._v(E + "hypo_grenze"), o = this._v(E + "hyper_grenze"), z = this._v(E + "zielwert"), X = (v) => klemme(((Number(v) - 40) / 210) * 100, 0, 100).toFixed(1);
      const vorher = (id, einheit) => { const v = this._a(id, "vorher"); return da(v) ? `vorher ${zahl(v, 1)} ${einheit}, geändert ${this._tag(this._a(id, "geaendert"), true)}` : ""; };
      const ziel = `<div class="k f-gruen" data-e="${E}zielwert" role="button" tabindex="0"><div class="n"><i>${icon("mdi:bullseye-arrow")}</i><span>Zielwert und Grenzen</span><small>mg/dL</small></div>${da(u) && da(o) && da(z) ? `<div class="grenzen" style="--u:${X(u)}%;--o:${X(o)}%"><b style="left:${X(z)}%">Ziel ${zahl(z)}</b><i style="left:${X(z)}%"></i></div>` : ""}
        <div class="drei"><div><b class="gu">${zahl(u)}</b><span>Hypo-Grenze</span></div><div class="haupt"><b class="gz">${zahl(z)}</b><span>Zielwert</span></div><div><b class="go">${zahl(o)}</b><span>Hyper-Grenze</span></div></div><div class="z" style="margin-top:8px">${esc(vorher(E + "zielwert", "mg/dL"))}</div></div>`;
      const agg = (k, f, i, n) => { const id = `${E}aggressivitaet_${k}`, v = this._v(id); return this._kachel({ e: id, f, i, n, w: zahl(v), u: "%", x: (da(v) ? `<div class="mitte">${this._bar(Number(v) / 2)}</div><div class="unter"><span>vorsichtiger</span><span>stärker</span></div>` : "") + `<div class="z">${esc(vorher(id, "%"))}</div>` }); };
      const wert = (id, f, i, n, einheit, st = 0) => this._kachel({ e: id, f, i, n, w: zahl(this._v(id), st), u: einheit, t: vorher(id, einheit) });
      const therapie = `<div class="raster breit">${ziel}${agg("basal", "blau", "mdi:chart-bell-curve-cumulative", "Aggressivität Basal")}${agg("bolus", "lila", "mdi:speedometer", "Aggressivität Bolus")}</div><div class="raster jetztk">`
        + wert(E + "gesamtinsulin", "lila", "mdi:needle", "Gesamtinsulin 24 h", "IE", 1)
        + this._kachel({ e: P + "sicherheitsbasal", f: "orange", i: "mdi:shield-half-full", n: "Sicherheitsbasal jetzt", w: zahl(this._v(P + "sicherheitsbasal"), 2), u: "IE/h", t: da(this._a(P + "sicherheitsbasal", "summe_24h")) ? `${zahl(this._a(P + "sicherheitsbasal", "summe_24h"), 1)} IE pro Tag` : "" })
        + wert(E + "gewicht", "tuerkis", "mdi:scale-bathroom", "Gewicht", "kg", 1) + wert(E + "groesse", "blau", "mdi:human-male-height", "Größe", "cm")
        + this._kachel({ e: E + "insulintyp", f: "rot", i: "mdi:bottle-tonic-plus-outline", n: "Insulintyp", w: this._v(E + "insulintyp") ?? "–", t: "Code im DBLG1" }) + "</div>";

      const pu = P + "pumpe", cg = P + "cgm", so = P + "software", se = P + "daten_seit", st = P + "status", ok = this._v(st) === "ok", tage = Math.floor((Date.now() - new Date(this._v(se) || "")) / TAGMS);
      const geraete = this._batterie() + `<div class="raster jetztk kurz">`
        + this._kachel({ e: pu, f: "blau", i: "mdi:cellphone-information", n: "Pumpe", w: this._v(pu) ?? "–", x: this._chips([this._a(pu, "firmware") && ["mdi:chip", `Firmware ${this._a(pu, "firmware")}`]]) })
        + this._kachel({ e: cg, f: "tuerkis", i: "mdi:access-point", n: "CGM", w: this._v(cg) ?? "–", x: this._chips([this._a(cg, "transmitter_id") && ["mdi:radio-tower", `Transmitter ${this._a(cg, "transmitter_id")}`]]) })
        + this._kachel({ e: so, f: "lila", i: "mdi:cellphone-cog", n: "DBLG1-Software", w: this._v(so) ?? "–" })
        + this._kachel({ e: se, f: "orange", i: "mdi:calendar-start", n: "Daten seit", w: this._v(se) ? this._tag(this._v(se), true) : "–", t: tage >= 0 ? `${zahl(tage)} Tage` : "" })
        + this._kachel({ e: st, f: ok ? "gruen" : "rot", k: ok ? "ok" : "", i: ok ? "mdi:cloud-check-outline" : "mdi:cloud-alert-outline", n: "Status", w: STATUS[this._v(st)] || this._v(st) || "–", t: ok ? pebsStand(this._a(st, "letzter_abruf")) : this._a(st, "fehler") || "" }) + "</div>";
      return gruppe("mdi:cup-water", "Insulin-Reservoir", `<div class="raster breit">${tank}${weg}${ein}</div>`) + gruppe("mdi:tune-variant", "Therapie-Einstellungen (DBLG1)", therapie) + gruppe("mdi:devices", "Geräte und Profil", geraete);
    }

    // ---------------------------------------------------------------- Loop-Alarm
    async _laDienst(daten) {
      const erg = (await this._h.callService("yourloops", "loop_alarm", daten, undefined, false, true))?.response || {};
      if (erg.einst && !this._laOffen) this._la = erg;
      return erg;
    }
    async _laLaden() {
      if (this._laLaeuft) return;
      this._laLaeuft = true;
      try { await this._laDienst({ aktion: "stand" }); this._laFehler = null; } catch (err) { this._laFehler = err?.message || String(err); }
      this._laLaeuft = false; this._laZeit = Date.now(); this._zeichnen(true);
    }
    _laMelden(text, art, weg) { clearTimeout(this._laText); this._laSp = [text, art]; this._zeichnen(true); if (weg) this._laText = setTimeout(() => { this._laSp = null; this._zeichnen(true); }, 5000); }
    /** Geändertes gleich zeigen und kurz gesammelt speichern (mehrere Tipper = ein Speichern) */
    _laSetzen(neu) {
      this._la.einst = { ...this._la.einst, ...neu }; this._laOffen = { ...this._laOffen, ...neu };
      this._laMelden("Wird gespeichert …", "warte"); clearTimeout(this._laUhr);
      this._laUhr = setTimeout(async () => {
        const daten = this._laOffen; this._laOffen = null;
        try { await this._laDienst({ aktion: "setzen", ...daten }); if (!this._laOffen) this._laMelden("Gespeichert ✓", "", true); }
        catch (err) { this._laMelden("Nicht gespeichert: " + (err?.message || err), "schlecht"); this._laLaden(); }
      }, 600);
    }
    async _laKlick(k) {
      const was = k.dataset.la, e = this._la?.einst;
      if (was === "zu") { this._offen.delete("la"); this._zeichnen(true); return; }
      if (!e) return;
      if (LA[was]) { const [, , st, a, b] = LA[was]; this._laSetzen({ [was]: klemme(e[was] + st * Number(k.dataset.r), a, b) }); }
      else if (was === "an" || was === "zurueck") this._laSetzen({ [was]: !e[was] });
      else if (was === "laut_art") this._laSetzen({ laut_art: k.dataset.r });
      else if (was === "handy") { const alt = e.handys.length ? e.handys : this._la.ziele, h = k.dataset.r, neu = alt.includes(h) ? alt.filter((x) => x !== h) : [...alt, h]; if (neu.length) this._laSetzen({ handys: neu }); else this._laMelden("Mindestens ein Handy muss bleiben", "schlecht", true); }
      else if (["test", "ruhe", "spaeter", "weiter"].includes(was)) {
        this._laMelden(was === "test" ? "Wird gesendet …" : "Wird gespeichert …", "warte");
        try { const erg = await this._laDienst({ aktion: was, ...(was === "test" ? { laut: k.dataset.r === "laut" } : {}) }); this._laMelden(erg.ergebnis === "ok" ? (was === "test" ? "Test gesendet ✓" : "Gespeichert ✓") : erg.text, erg.ergebnis === "ok" ? "" : "schlecht", true); }
        catch (err) { this._laMelden("Hat nicht geklappt: " + (err?.message || err), "schlecht"); }
      }
    }
    _loopalarm() {
      const l = B + "loop_aktiv", an = this._v(l), seit = this._a(l, "seit"), schluessel = `${an}|${seit}`;
      if (this._laSchl !== schluessel || Date.now() - (this._laZeit || 0) > 55000) { this._laSchl = schluessel; this._laZeit = Date.now(); this._laLaden(); }
      const s = this._la, titel = `<h3>${icon("mdi:sync-alert")}Alarm: Loop unterbrochen</h3>`;
      if (!s) return `<div class="k">${titel}<div class="z">${this._laFehler ? "Konnte nicht geladen werden: " + esc(this._laFehler) : "Wird geladen …"}</div></div>`;
      const e = s.einst, lf = s.lauf || {}, aus = an === "off";
      const offen = this._offen.has("la"), sp = this._laSp ? `<span class="sp ${this._laSp[1]}" role="status">${esc(this._laSp[0])}</span>` : "";
      const knopf = (la, text, i, r = "", gedrueckt) => `<button type="button" class="kn" data-la="${la}"${r !== "" ? ` data-r="${esc(r)}"` : ""}${gedrueckt === undefined ? "" : ` aria-pressed="${gedrueckt}"`}>${i ? icon(i) : ""}${esc(text)}</button>`;
      let lage = "";
      const warm = s.aufwaermen_bis && new Date(s.aufwaermen_bis) > new Date();
      if (e.an && warm) lage = `<div class="k" style="margin-top:12px"><b>${icon("mdi:thermometer-chevron-up")} Neuer Sensor wärmt auf bis ${this._uhrzeit(s.aufwaermen_bis)} Uhr</b><div class="z">So lange kommt kein Loop-Alarm. Läuft der Loop danach nicht an, zählen die Zeiten ab dem Ende des Aufwärmens.</div></div>`;
      else if (e.an && aus) {
        const t = lf.ruhe ? `Ruhe seit ${this._uhrzeit(lf.ruhe)} Uhr, bis der Loop wieder läuft.` : lf.spaeter ? `Nächste Erinnerung um ${this._uhrzeit(lf.spaeter)} Uhr.` : lf.n ? `${lf.n} ${lf.n === 1 ? "Nachricht" : "Nachrichten"} gesendet, zuletzt um ${this._uhrzeit(lf.zuletzt)} Uhr.` : "Noch keine Nachricht gesendet.";
        lage = `<div class="k warn" style="margin-top:12px"><b>Der Loop steht seit ${this._uhrzeit(seit)} Uhr (${this._wann(seit)})</b><div class="z">${t}</div>${lf.n || lf.ruhe ? `<div class="kns" style="margin-top:8px">${lf.ruhe ? knopf("weiter", "Doch weiter erinnern", "mdi:bell-ring-outline") : knopf("ruhe", "Weiß ich – Ruhe", "mdi:bell-off-outline") + knopf("spaeter", `In ${e.spaeter_min} Min. erinnern`, "mdi:clock-outline")}</div>` : ""}</div>`;
      }
      const ART = { ton: "mit eigenem Ton", ansage: "eigener Ton + Ansage", wecker: "Wecker-Lautstärke" };
      const wdh = e.wdh_min > 0, laut = wdh && e.laut_ab > 0, min = (m) => dauerText(m);
      const stufen = `<div class="stufen"><div style="--f:var(--gruen)">${icon("mdi:sync-circle")}<b>Loop fällt aus</b>die Zeit läuft</div><div style="--f:var(--orange)">${icon("mdi:bell-outline")}<b>nach ${min(e.erste_min)}</b>erste Nachricht</div>`
        + (wdh ? `<div style="--f:var(--dunkel)">${icon("mdi:bell-ring-outline")}<b>alle ${min(e.wdh_min)}</b>Wiederholung, höchstens ${min(e.dauer_min)}</div>` : "")
        + (laut ? `<div style="--f:var(--rot)">${icon("mdi:bullhorn-outline")}<b>nach ${min(e.erste_min + e.wdh_min * e.laut_ab)}</b>laut: ${ART[e.laut_art]}</div>` : "") + "</div>";
      const feld = (k) => { const [name, klein, , , , wert] = LA[k]; return `<div class="feld"><span>${name}<small>${klein}</small></span><div class="stepper"><button type="button" class="kn" data-la="${k}" data-r="-1" aria-label="${name}: weniger">−</button><b>${wert(e[k])}</b><button type="button" class="kn" data-la="${k}" data-r="1" aria-label="${name}: mehr">+</button></div></div>`; };
      const gewaehlt = e.handys.length ? e.handys : s.ziele, name = (h) => h.replace("mobile_app_", "").replace(/_/g, " ");
      const zu = ""; // „Zuklappen“ kommt seit 3.15.0 vom Baustein PebsKlappen
      return `<div class="k"><div class="lakopf">${titel}${offen ? "" : sp}<button type="button" class="schalter" role="switch" aria-checked="${e.an}" aria-label="Loop-Alarm" data-la="an"></button></div>`
        + (e.an ? "" : `<div class="z" style="margin-top:6px">Ausgeschaltet – es kommt keine Nachricht, wenn der Loop steht.</div>`) + lage + (e.an ? stufen : "")
        + `<details data-d="la"${offen ? " open" : ""} style="margin-top:8px"><summary>${icon("mdi:cog-outline")}Zeiten, Ton und Handy einstellen</summary><div style="text-align:right">${zu}</div>`
        + ["erste_min", "wdh_min", "laut_ab"].map(feld).join("")
        + `<div class="feld"><span>Laute Stufe<small>wie sie sich meldet</small></span><div class="kns">${[["ton", "Eigener Ton"], ["ansage", "Ton + Ansage"], ["wecker", "Wecker"]].map(([k, n]) => knopf("laut_art", n, "", k, e.laut_art === k)).join("")}</div></div>`
        + ["dauer_min", "spaeter_min"].map(feld).join("")
        + `<div class="feld"><span>Entwarnung<small>kurze Nachricht, wenn der Loop wieder läuft</small></span><button type="button" class="schalter" role="switch" aria-checked="${e.zurueck}" aria-label="Entwarnung" data-la="zurueck"></button></div>`
        + `<div class="feld"><span>Handys<small>wohin die Nachricht geht</small></span><div class="kns">${s.handys.map((h) => knopf("handy", name(h), gewaehlt.includes(h) ? "mdi:check" : "", h, gewaehlt.includes(h))).join("")}</div></div>`
        + `<div class="feld"><span>Ausprobieren<small>schickt eine Probe an die gewählten Handys</small></span><div class="kns">${knopf("test", "Normale Stufe", "mdi:bell-outline", "leise")}${knopf("test", "Laute Stufe", "mdi:bullhorn-outline", "laut")}</div></div>`
        + `<div class="ton"><b>Eigenen Ton auswählen (einmal je Handy)</b><ol><li>Oben „Normale Stufe“ antippen, die Probe kommt aufs Handy.</li><li>Lange auf die Nachricht drücken, dann auf das Zahnrad bzw. „Einstellungen“.</li><li>Beim Kanal „${esc(s.kanaele[0])}“ den Ton auswählen.</li><li>Dasselbe mit „Laute Stufe“ für „${esc(s.kanaele[1])}“. Dort auf Wunsch auch „Bitte nicht stören“ übergehen lassen.</li></ol></div><div style="text-align:right;margin-top:10px">${zu}</div>${sp ? `<div class="lafest">${sp}</div>` : ""}</details></div>`;
    }

    /* Kleines Fragezeichen am Abschnitt (ab 3.15.0, Wunsch des Nutzers vom 31.12.2026, gleich in allen peBs-Karten mit
       Abschnitts-Erklärungen): Die Erklärung eines einzelnen Abschnitts steht nicht oben hinter dem großen Fragezeichen,
       sondern hinter einem kleinen grünen Fragezeichen rechts in der Überschrift des Abschnitts. Liefert { knopf, text }:
       knopf gehört in die Überschrift, text direkt darunter. Tippen öffnet und schließt ohne Neuzeichnen; was offen ist,
       bleibt beim Neuzeichnen offen (_hkOffen). */
    _hilfeK(key, titel, punkte, nachsatz = "") {
      const liste = (punkte || []).filter(Boolean);
      if (!liste.length && !nachsatz) return { knopf: "", text: "" };
      if (!this._hkOffen) {
        this._hkOffen = new Set();
        (this.shadowRoot || this).addEventListener("click", (ev) => {
          const b = ev.target && ev.target.closest ? ev.target.closest("[data-hk]") : null;
          if (!b) return;
          ev.preventDefault();
          ev.stopPropagation();
          const k = b.dataset.hk, auf = !this._hkOffen.has(k), wurzel = this.shadowRoot || this;
          if (auf) this._hkOffen.add(k); else this._hkOffen.delete(k);
          wurzel.querySelectorAll(".hk-knopf").forEach((x) => {
            if (x.dataset.hk !== k) return;
            x.classList.toggle("an", auf);
            x.setAttribute("aria-expanded", String(auf));
            const i = x.querySelector("ha-icon");
            if (i) i.setAttribute("icon", auf ? "mdi:help-circle" : "mdi:help-circle-outline");
          });
          wurzel.querySelectorAll(".hk-text").forEach((x) => { if (x.dataset.hkText === k) x.hidden = !auf; });
        }, true);
      }
      const auf = this._hkOffen.has(String(key));
      const k = String(key).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const knopf = `<button type="button" class="hk-knopf${auf ? " an" : ""}" data-hk="${k}" aria-expanded="${auf}" aria-label="Erklärung: ${titel}" title="Erklärung: ${titel}"><ha-icon icon="${auf ? "mdi:help-circle" : "mdi:help-circle-outline"}"></ha-icon></button>`;
      const text = `<div class="hk-text" data-hk-text="${k}"${auf ? "" : " hidden"}><div class="hk-inhalt"><ul>${liste.map((p) => `<li>${p}</li>`).join("")}</ul>${nachsatz ? `<p>${nachsatz}</p>` : ""}</div><button type="button" class="hk-zu" data-hk="${k}"><ha-icon icon="mdi:chevron-up"></ha-icon>Zuklappen</button></div>`;
      return { knopf, text };
    }

    // ---------------------------------------------------------------- Zeichnen
    _zeichnen(sofort) {
      if (!this._c || !this._h) return;
      if (!sofort && this._vorher && [...this._vorher].every(([id, s]) => this._h.states[id] === s)) return;
      if (!sofort && this._zMaus && this._zEl) return; // solange jemand am Diagramm abliest
      if (!sofort && this.shadowRoot.activeElement?.dataset?.feld) return; // solange jemand ein Feld ausfüllt
      const auswahl = this.shadowRoot.getSelection?.();
      if (!sofort && auswahl && String(auswahl).length) return; // Markiertes nicht wegzeichnen – kommt mit dem nächsten Wert
      this._gelesen = new Map();
      const b = this._c.bereich, inhalt = this[`_${b}`]();
      this._vorher = this._gelesen;
      // Erklärung (ab 3.15.0): kleines grünes Fragezeichen – im Kopf, in der Überschrift des Loop-Alarms, sonst in einer
      // schmalen Zeile rechts über dem Inhalt (die Karte steht mit je einem Bereich mehrfach im selben Tab)
      const hk = this._c.hilfe === false || this._c.ohne_hilfe === true || !HILFE[b] ? { knopf: "", text: "" } : this._hilfeK(b, "So funktioniert's", [...HILFE[b], ALLE, FELDER_NEU, HK_NEU]);
      let mitte = inhalt, oben = hk.knopf ? `<div class="hk-zeile">${hk.knopf}</div>` : "";
      if (hk.knopf && b === "kopf" && mitte.includes('<div class="rechts">')) { mitte = mitte.replace(/<\/div><\/div>$/, `${hk.knopf}</div></div>`); oben = ""; }
      else if (hk.knopf && b === "loopalarm" && mitte.includes("</h3>")) { mitte = mitte.replace("</h3>", `</h3>${hk.knopf}`); oben = ""; }
      const html = `<style>${CSS}</style><div class="alles">${oben}${oben ? hk.text : ""}${mitte}${oben ? "" : hk.text}</div>`;
      if (html === this._html) return;
      const akt = this.shadowRoot.activeElement, fokus = akt?.id === "neu", la = akt?.dataset?.la, wohin = akt?.dataset?.r;
      this._html = html; this.shadowRoot.innerHTML = html;
      if (la) [...this.shadowRoot.querySelectorAll(`[data-la="${la}"]`)].find((x) => x.dataset.r === wohin)?.focus({ preventScroll: true });
      if (fokus) this.shadowRoot.getElementById("neu")?.focus({ preventScroll: true });
    }
  }
  customElements.define(TAG, Karte);
  (window.customCards ||= []).push({ type: TAG, name: "peBs YourLoops Daten", description: "Aktuelle Werte, heute, Statistik und Technik als Bilder, Balken und Kacheln", preview: false });
})();
