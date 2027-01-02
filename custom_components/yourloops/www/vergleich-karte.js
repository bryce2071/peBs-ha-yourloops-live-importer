/* peBs YourLoops Vergleich – zwei Zeiträume gegenüberstellen (Dienst yourloops.vergleich)
 * type: custom:pebs-yourloops-vergleich-karte      vorher_name: Name für die Zeit vor dem DBLG1 (Standard „Vorher“)
 */
(() => {
  const TAG = "pebs-yourloops-vergleich-karte";
  if (customElements.get(TAG)) return;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const zahl = (v, n = 0) => (v == null || !isFinite(v) ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n }));
  const icon = (i) => `<ha-icon icon="${i}"></ha-icon>`;
  const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
  const UHR = [["Nacht 0–6", 0], ["Vormittag 6–12", 6], ["Nachmittag 12–18", 12], ["Abend 18–24", 18]];
  const BER = [["unter 54", "#a51d2d"], ["54–69", "#e5484d"], ["70–180", "#2e9d5b"], ["181–250", "#f0a020"], ["über 250", "#d9660b"]];
  // Kalendertage als UTC rechnen, dann gibt es keine Sprünge bei der Zeitumstellung
  const d = (t) => new Date(t + "T00:00:00Z"), iso = (x) => x.toISOString().slice(0, 10);
  const plus = (t, n) => { const x = d(t); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
  const jahr = (t, n) => { const x = d(t), m = x.getUTCMonth(); x.setUTCFullYear(x.getUTCFullYear() + n); if (x.getUTCMonth() !== m) x.setUTCDate(0); return iso(x); };
  const tage = (a, b) => Math.round((d(b) - d(a)) / 864e5) + 1;
  const dat = (t) => (t ? `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}` : "–");
  const punkte = (n) => { const h = (Math.abs(n) * 24) / 100; return h < 1 ? `${Math.round(h * 60)} min` : `${zahl(h, 1)} Std.`; };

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
  // ------------------------------------------------------------------ Ende „Auf- und Zuklappen“

  // ------------------------------------------------------------------ Fragezeichen und Zahnrad (gleich in allen peBs-Karten)
  // Über der Karte steht rechts außen eine schmale Zeile mit zwei Zeichen: Fragezeichen = Erklärungen (grün umrandet),
  // Zahnrad = Einstellungen (blau umrandet). Nur die Zeichen öffnen (nicht die Zeile, kein Pfeil nach unten); der Bereich
  // geht direkt darunter auf und schiebt die Karte nach unten. Oben und unten hat er je eine Zeile in der Rahmenfarbe mit
  // Pfeil nach oben, die auf ganzer Breite schließt. Die Erklärungen sind nach Abschnitten gegliedert (Balken über die
  // ganze Breite): „Zu den Einstellungen“ (nur solange sie offen sind), „Zum Reiter …“ (nur der gerade offene), „Allgemein“.
  // Muster: peBs FRITZ!Box-Infos 1.14.0 (Wünsche des Nutzers vom 30.12.2026); Stand des Bausteins: 30.12.2026.
  //
  // Einbinden (Karten, die alles neu zeichnen – shadowRoot.innerHTML = …):
  //   direkt nach dem Zeichnen, vor dem Anbinden der Klicks:
  //     PebsLeiste.zeichnen(this, { hilfe: () => [[titel, html], …], einst: () => html, geaendert: bool, neu: () => this._render() });
  //   hilfe  – Abschnitte der Erklärungen; leere fallen weg. Fehlt hilfe, gibt es kein Fragezeichen.
  //   einst  – eigene Einstellungen der Karte als HTML (wird in den blauen Bereich gesetzt). Fehlt einst, zeigt die Karte
  //            das Zahnrad nur, wenn „peBs Menü-Zahlen“ Schalter für sie hat (es fragt dann pebsEinstellungenPlatz() ab).
  //   einstHilfe – Erklärung zu den Einstellungen (HTML), steht bei offenen Einstellungen als erster Abschnitt.
  //   geaendert – oranger Punkt am Zahnrad (nicht gespeicherte Änderungen).
  //   schonen – true: Erklärungen und Einstellungen nur bei Änderung neu setzen, die Einstellungen nie, während darin
  //            getippt wird (für Karten, die nur Teile neu zeichnen und ihre Klicks an der Wurzel abfangen).
  //   neu    – zeichnet die Karte neu, wenn ein Bereich auf- oder zugeht. Fehlt neu (Karten, die ihr Gerüst nur einmal bauen),
  //            zeichnet nur der Baustein seine Zeile und Bereiche neu.
  //   In der Karte außerdem: pebsEinstellungenPlatz() { return PebsLeiste.platz(this); }
  // Der Baustein hält seine Zeile und die beiden Bereiche in einem eigenen Knoten und setzt ihn nach jedem Zeichnen wieder
  // an den Anfang – so überleben die Schalter von „peBs Menü-Zahlen“ das Neuzeichnen. Offen/zu merkt er sich selbst:
  // PebsLeiste.offen(karte, "einst" | "hilfe") und PebsLeiste.oeffnen(karte, name, auf = true, zeichnen = true).
  class PebsLeiste {
    static stand(karte) {
      return (karte._pl ||= { hilfe: false, einst: false, mz: 0, knoten: null, opt: {}, gebunden: false });
    }

    static offen(karte, name) { return !!PebsLeiste.stand(karte)[name === "hilfe" ? "hilfe" : "einst"]; }

    static oeffnen(karte, name, auf = true, zeichnen = true) {
      const p = PebsLeiste.stand(karte), n = name === "hilfe" ? "hilfe" : "einst";
      if (p[n] === !!auf) return;
      p[n] = !!auf;
      if (!zeichnen) return;
      if (typeof p.opt.neu === "function") p.opt.neu(); else PebsLeiste.zeichnen(karte, p.opt); // ohne „neu“ zeichnet nur der Baustein neu
    }

    // Für „peBs Menü-Zahlen“ (ab 2.14.0): Platz für seine Schalter, solange die Einstellungen offen sind
    static platz(karte) {
      const p = PebsLeiste.stand(karte), neu = !PebsLeiste.mzDa(p);
      p.mz = Date.now();
      if (neu && p.knoten) PebsLeiste.leiste(karte); // jetzt ist bekannt, dass es Schalter gibt: Zahnrad zeigen
      return p.einst && p.knoten ? p.knoten.querySelector("#pl-mz") : null;
    }

    static mzDa(p) { return Date.now() - p.mz < 20000; }

    static esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

    static bauen(karte) {
      const p = PebsLeiste.stand(karte);
      if (p.knoten) return p.knoten;
      const k = p.knoten = document.createElement("div");
      k.id = "pl";
      const zu = (name, icon, text) => `<div id="pl-${name}" class="pl pl-${name}" hidden><button type="button" class="pl-zu" data-pl="${name}-zu" title="${text} schließen"><ha-icon icon="${icon}"></ha-icon><span>${text}</span><i class="pl-version"></i><b>▴</b></button><div id="pl-${name}-inhalt" class="pl-inhalt"></div>${name === "einst" ? `<div id="pl-mz" class="pl-inhalt pl-mz"></div>` : ""}<button type="button" class="pl-zu unten" data-pl="${name}-zu" data-unten="1" title="${text} schließen"><b>▴</b>${text} schließen</button></div>`;
      k.innerHTML = `<style>${PebsLeiste.stil()}</style><div id="pl-leiste"></div>${zu("hilfe", "mdi:help-circle-outline", "Erklärungen")}${zu("einst", "mdi:cog-outline", "Einstellungen")}`;
      return k;
    }

    static binden(karte) {
      const p = PebsLeiste.stand(karte), w = karte.shadowRoot;
      if (p.gebunden || !w || typeof w.addEventListener !== "function") return;
      p.gebunden = true;
      w.addEventListener("click", (ev) => {
        const el = (ev.composedPath?.() || []).find((x) => x?.dataset?.pl);
        if (!el || !p.knoten?.contains(el)) return;
        ev.stopPropagation();
        const a = el.dataset.pl;
        if (a === "hilfe") PebsLeiste.oeffnen(karte, "hilfe", !p.hilfe);
        else if (a === "einst") PebsLeiste.oeffnen(karte, "einst", !p.einst);
        else if (a === "hilfe-zu" || a === "einst-zu") {
          PebsLeiste.oeffnen(karte, a.startsWith("hilfe") ? "hilfe" : "einst", false);
          // unten geschlossen: die Zeile mit den Zeichen wieder ins Bild holen (nur so weit wie nötig)
          if (el.dataset.unten) {
            const z = p.knoten.querySelector("#pl-leiste");
            if (typeof PebsPosition !== "undefined" && PebsPosition.zeigen) PebsPosition.zeigen(z);
          }
        }
      }, true);
    }

    static leiste(karte) {
      const p = PebsLeiste.stand(karte), o = p.opt, ziel = p.knoten.querySelector("#pl-leiste");
      const mitHilfe = typeof o.hilfe === "function", mitEinst = typeof o.einst === "function" || PebsLeiste.mzDa(p);
      if (!mitEinst && p.einst) p.einst = false;
      const html = !mitHilfe && !mitEinst ? "" : `<div class="pl-leiste">${mitHilfe ? `<button type="button" class="pl-knopf pl-k-hilfe${p.hilfe ? " an" : ""}" data-pl="hilfe" aria-expanded="${p.hilfe}" aria-label="Erklärungen" title="Erklärungen zu dem, was gerade offen ist"><ha-icon icon="mdi:help-circle-outline"></ha-icon></button>` : ""}${mitEinst ? `<button type="button" class="pl-knopf pl-k-einst${p.einst ? " an" : ""}" data-pl="einst" aria-expanded="${p.einst}" aria-label="Einstellungen" title="Einstellungen${o.geaendert ? " – nicht gespeicherte Änderungen" : ""}"><ha-icon icon="mdi:cog-outline"></ha-icon>${o.geaendert ? `<span class="pl-punkt">•</span>` : ""}</button>` : ""}</div>`;
      if (p.leisteHtml !== html) { ziel.innerHTML = html; p.leisteHtml = html; }
    }

    static zeichnen(karte, opt = {}) {
      const w = karte.shadowRoot;
      if (!w || typeof document === "undefined" || typeof w.insertBefore !== "function") return; // Tests ohne echtes DOM: ohne Zeile
      const p = PebsLeiste.stand(karte);
      p.opt = opt;
      const k = PebsLeiste.bauen(karte);
      PebsLeiste.binden(karte);
      if (w.firstChild !== k) w.insertBefore(k, w.firstChild);
      // Versionsnummer der Karte rechts in der Kopfzeile beider Bereiche (opt.version), statt unten in den Erklärungen
      k.querySelectorAll(".pl-version").forEach((v) => { const nr = opt.version || karte.pebsVersion; const s = nr ? `Version ${nr}` : ""; if (v.textContent !== s) v.textContent = s; });
      PebsLeiste.leiste(karte);
      const teil = (titel, html) => (html ? `<div class="pl-teil"><div class="pl-titel">${titel}</div>${html}</div>` : "");
      const hilfe = k.querySelector("#pl-hilfe"), einst = k.querySelector("#pl-einst");
      // zuerst die Einstellungen: Ihre Erklärung („Zu den Einstellungen“) kann dabei erst entstehen
      einst.hidden = !p.einst;
      const eigen = p.einst && typeof opt.einst === "function" ? opt.einst() || "" : "";
      const ziel = k.querySelector("#pl-einst-inhalt");
      // schonen: Bereich nur bei Änderung neu setzen und nie, während darin getippt wird (Karten, die nur Teile neu zeichnen)
      const aktiv = w.activeElement, tippt = opt.schonen && aktiv && ziel.contains(aktiv) && /^(INPUT|TEXTAREA|SELECT)$/.test(aktiv.tagName);
      if (!(opt.schonen && (tippt || p.einstHtml === eigen))) { ziel.innerHTML = eigen; p.einstHtml = eigen; }
      ziel.hidden = !eigen;
      const hilfeAuf = p.hilfe && typeof opt.hilfe === "function";
      hilfe.hidden = !hilfeAuf;
      const hilfeHtml = hilfeAuf
        ? (p.einst && opt.einstHilfe ? teil("Zu den Einstellungen", typeof opt.einstHilfe === "function" ? opt.einstHilfe() : opt.einstHilfe) : "")
          + (opt.hilfe() || []).filter(Boolean).map(([t, h]) => teil(t, h)).join("")
        : "";
      // schonen: Aufgeklapptes bleibt offen, solange sich der Text nicht ändert
      if (!(opt.schonen && p.hilfeHtml === hilfeHtml)) { k.querySelector("#pl-hilfe-inhalt").innerHTML = hilfeHtml; p.hilfeHtml = hilfeHtml; }
    }

    static stil() {
      const grund = "var(--card-background-color, var(--ha-card-background, #fff))";
      return `
        #pl { display: block; color: var(--primary-text-color); font-size: 14px; }
        .pl-leiste { display: flex; justify-content: flex-end; align-items: center; gap: 2px; min-height: 32px; padding: 0 8px; }
        .pl-knopf { position: relative; flex: none; display: flex; align-items: center; justify-content: center; width: 40px; height: 32px; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--secondary-text-color); cursor: pointer; --mdc-icon-size: 20px; }
        .pl-knopf:hover, .pl-knopf:focus-visible { color: var(--primary-color); background: color-mix(in srgb, var(--primary-color) 10%, transparent); outline: none; }
        .pl-knopf.pl-k-einst.an { color: #1976d2; } .pl-knopf.pl-k-hilfe.an { color: var(--success-color, #43a047); }
        .pl-punkt { position: absolute; top: -2px; right: 4px; font-size: 20px; line-height: 1; color: var(--accent-color, #ff9800); }
        .pl { --pl-farbe: #1976d2; --pl-grund: color-mix(in srgb, var(--primary-text-color) 7%, ${grund}); --pl-kopf: color-mix(in srgb, var(--primary-text-color) 28%, ${grund});
          margin: 0 8px 8px; border: 2px solid var(--pl-farbe); border-radius: 12px; overflow: hidden; background: var(--pl-grund); color: var(--primary-text-color); }
        .pl[hidden], .pl-inhalt[hidden] { display: none; }
        .pl-hilfe { --pl-farbe: var(--success-color, #43a047); --pl-grund: color-mix(in srgb, var(--success-color, #43a047) 9%, ${grund}); --pl-kopf: color-mix(in srgb, var(--success-color, #43a047) 46%, ${grund}); }
        .pl-zu { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 26px; margin: 0; padding: 2px 12px; border: 0; border-radius: 0; background: var(--pl-farbe); font: inherit; font-size: 13px; font-weight: 600; color: #fff; cursor: pointer; text-align: left; --mdc-icon-size: 16px; }
        .pl-zu span { flex: 1; min-width: 0; } .pl-zu .pl-version { flex: none; font-style: normal; font-weight: 400; font-size: 12px; opacity: .9; } .pl-zu b { flex: none; font-size: 13px; padding: 0 6px; }
        .pl-zu.unten { justify-content: center; font-weight: 500; } .pl-zu.unten b { padding: 0 6px 0 0; }
        .pl-inhalt { padding: 6px 12px 8px; } .pl-mz:empty { display: none; } .pl-inhalt:not([hidden]) + .pl-mz { border-top: 1px solid var(--divider-color); }
        .pl-titel { margin: 10px -12px 4px; padding: 6px 12px; background: var(--pl-kopf); font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--primary-text-color); }
        .pl-hilfe .pl-inhalt { padding-top: 0; } .pl-hilfe .pl-teil:first-child > .pl-titel { margin-top: 0; }
        .pl-einst #pl-einst-inhalt h3, .pl-einst #pl-einst-inhalt h4 { margin: 14px -12px 8px; padding: 6px 12px; background: var(--pl-kopf); font-size: 13.5px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
        .pl-einst #pl-einst-inhalt > :first-child > h4:first-child, .pl-einst #pl-einst-inhalt > h4:first-child { margin-top: -6px; }
        /* Einstellungen, die die Karte bisher als eigenen Kasten (.einst) in sich zeigte: ohne dessen Rahmen */
        #pl .pl-einst .einst { border: 0; border-radius: 0; padding: 0; margin: 0; background: none; }
        /* Einstellungen, die die Karte bisher als Fenster (.dialog) zeigte: hier ohne Kasten, Schatten und feste Breite */
        #pl .pl-einst .dialog { position: static; width: auto; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: none; overflow: visible; transform: none; animation: none; }
        /* … oder als Kasten in der Kopfzeile (.panel.settings mit eigener Überschrift .p-title) */
        #pl .pl-einst .panel { max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: none; }
        #pl .pl-einst .panel > .p-title:first-child { display: none; }
        /* Erklärungen als Zeilen – gleich, wie die Karte ihre zugeklappten Erklärungen baut (details.pebs-hilfe, .hilfe, .erkl …) */
        #pl .pl-hilfe details { margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
        #pl .pl-hilfe details + details { border-top: 1px solid color-mix(in srgb, var(--pl-farbe) 18%, transparent); }
        #pl .pl-hilfe details > summary { display: flex; align-items: center; gap: 6px; margin: 0; padding: 8px 0; font-size: 14px; font-weight: 400; color: var(--primary-text-color); cursor: pointer; list-style: none; }
        #pl .pl-hilfe details > summary::-webkit-details-marker { display: none; }
        #pl .pl-hilfe details > summary ha-icon { --mdc-icon-size: 18px; flex: none; color: var(--secondary-text-color); transform: none; }
        #pl .pl-hilfe details > summary .pebs-hilfe-pfeil, #pl .pl-hilfe details > summary .pfeil, #pl .pl-hilfe details > summary ha-icon[icon^="mdi:chevron"] { display: none; }
        #pl .pl-hilfe details > :not(summary) { font-size: 13.5px; line-height: 1.45; color: var(--primary-text-color); }
        #pl .pl-hilfe details ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; }
        #pl .pl-hilfe details p { margin: 6px 0 0; }
        /* Aufklappbare Zeilen hinterlegt: zugeklappt grau, aufgeklappt oben und unten in der Farbe des Bereichs (hellgrün bzw. hellblau) */
        .pl { --pl-zeile: color-mix(in srgb, var(--primary-text-color) 9%, var(--pl-grund)); --pl-zeile-offen: color-mix(in srgb, var(--pl-farbe) 26%, var(--pl-grund)); }
        #pl .pl details > summary { background-color: var(--pl-zeile); }
        #pl .pl details[open] > summary, #pl .pl details[open]::after { background-color: var(--pl-zeile-offen); }
        #pl .pl details[open]::after { border-top: 0; color: var(--primary-text-color); }
        #pl .pl-hilfe details > summary { margin: 0 -12px; padding: 4px 42px 4px 12px; min-height: 0; }
        #pl .pl-hilfe details > summary::after { right: 12px; }
        #pl .pl-hilfe details[open]::after { margin: 10px -12px 0; padding: 2px 42px 2px 12px; background-position: right 12px center; }
        #pl .pl-einst details[open]::after { padding-top: 2px; padding-bottom: 2px; }
        /* Keine feinen Trennlinien zwischen den Abschnitten der Einstellungen: Die Überschriften-Balken trennen schon */
        #pl .pl-einst #pl-einst-inhalt section { border-top: 0; border-bottom: 0; margin: 0; padding: 0; }
        /* Kein Leerraum vor den Überschriften-Balken: oben direkt unter der Kopfzeile, dazwischen nur 6 px Luft zum Inhalt davor */
        #pl .pl-einst .pl-inhalt { padding-top: 0; }
        #pl .pl-einst #pl-einst-inhalt h3, #pl .pl-einst #pl-einst-inhalt h4 { margin-top: 6px; }
        #pl .pl-einst #pl-einst-inhalt > :first-child > h3:first-child, #pl .pl-einst #pl-einst-inhalt > :first-child > h4:first-child, #pl .pl-einst #pl-einst-inhalt > h3:first-child, #pl .pl-einst #pl-einst-inhalt > h4:first-child { margin-top: 0; }
        #pl .pl-einst #pl-einst-inhalt section > :last-child { margin-bottom: 0; }
        #pl .pl-einst #pl-einst-inhalt hr { display: none; }
        #pl .pl-hilfe details > :not(summary) { margin-top: 8px; }
        @media print { #pl { display: none; } }
      `;
    }
  }
  // ------------------------------------------------------------------ Ende „Fragezeichen und Zahnrad“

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

  const CSS = `
  :host{display:block;--a:#7a6bd0;--b:#1c8f86;--rand:var(--divider-color,#ddd);--t2:var(--secondary-text-color,#666);--fl:var(--ha-card-background,var(--card-background-color,#fff));color:var(--primary-text-color);-webkit-user-select:text;user-select:text}
  :host([dunkel]){--a:#a597f0;--b:#3fbcb1}
  *{box-sizing:border-box}[hidden]{display:none!important}
  .alles{padding:12px;display:grid;gap:14px;overflow-anchor:none}
  h1{font-size:1.35rem;font-weight:500;margin:0;display:flex;gap:10px;align-items:center}h1 ha-icon{color:var(--primary-color)}
  h2{font-size:1.05rem;font-weight:500;margin:16px 0 8px;display:flex;gap:8px;align-items:center;--mdc-icon-size:21px}h2 ha-icon{color:var(--primary-color)}
  .hin{color:var(--t2);font-size:.88rem;line-height:1.5}ul.hin{margin:0;padding-left:20px}
  button{font:inherit;color:inherit;cursor:pointer;background:none;border:1px solid var(--rand);border-radius:18px;padding:6px 13px;min-height:38px;display:inline-flex;gap:7px;align-items:center;justify-content:center;--mdc-icon-size:19px}
  button[aria-pressed=true]{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
  button.haupt{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff);min-height:46px;font-weight:500;padding:8px 20px}
  button:disabled{opacity:.5;cursor:default}
  button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
  .chips{display:flex;flex-wrap:wrap;gap:7px}
  .karte{background:var(--fl);border:1px solid var(--rand);border-radius:var(--ha-card-border-radius,14px);min-width:0;overflow:hidden}
  .karte>summary{list-style:none;cursor:pointer;padding:14px;display:flex;gap:11px;align-items:center;min-height:54px}.karte>summary::-webkit-details-marker{display:none}
  .karte>summary .t{flex:1;min-width:0}.karte>summary b{font-weight:500;overflow-wrap:anywhere}.karte>summary .pf{transition:transform .15s;color:var(--t2)}.karte[open]>summary .pf{transform:rotate(180deg)}
  .karte[open]>summary{border-bottom:1px solid var(--rand)}.neu>summary{background:color-mix(in srgb,var(--primary-color) 11%,transparent)}.neu>summary>ha-icon:first-child{color:var(--primary-color)}
  .in{padding:14px}.zu{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid var(--rand)}
  .zwei{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
  .zr{border-radius:14px;padding:12px;border-left:5px solid var(--f);background:color-mix(in srgb,var(--f) 10%,transparent)}.zr.a,.pa{--f:var(--a)}.zr.b,.pb{--f:var(--b)}
  .zr h3{margin:0 0 8px;font-size:1rem;font-weight:500;display:flex;justify-content:space-between;gap:8px}.zr h3 span{color:var(--t2);font-size:.85rem;font-weight:400}
  .fe{display:grid;gap:8px;grid-template-columns:1fr 1fr}.fe label.g{grid-column:1/-1}label{font-size:.8rem;color:var(--t2);display:block;min-width:0}
  .ei{position:relative;display:block;margin-top:3px}.ei input{width:100%;min-width:0;font:inherit;font-size:1rem;color:var(--primary-text-color);background:var(--fl);border:1px solid var(--rand);border-radius:10px;padding:9px 34px 9px 10px;min-height:42px;color-scheme:light}:host([dunkel]) .ei input{color-scheme:dark}
  .ei button{position:absolute;right:1px;top:1px;border:0;width:34px;height:40px;min-height:0;padding:0}
  .eng{margin-top:14px;border:1px solid var(--rand);border-radius:14px;padding:0 12px}.eng>summary{cursor:pointer;padding:12px 0;min-height:44px}.eng h4{margin:10px 0 7px;font-size:.92rem;font-weight:500}.eng>div{padding-bottom:12px}
  .weg{display:grid;gap:8px;grid-template-columns:1fr 1fr;align-items:end}@media(min-width:760px){.weg{grid-template-columns:1fr 1fr 1.4fr auto}}
  .start{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:16px}.start .hin{flex:1 1 200px}
  .schlecht{color:var(--error-color,#c00)}
  .bal{height:8px;border-radius:5px;background:color-mix(in srgb,var(--primary-text-color) 9%,transparent);overflow:hidden;margin-top:12px}.bal i{display:block;height:100%;background:var(--primary-color);transition:width .3s}
  .held{position:relative;overflow:hidden;border-radius:16px;color:#fff;padding:18px;background:linear-gradient(120deg,#17603a,#2a8f62)}.held.gleich{background:linear-gradient(120deg,#1b3d6e,#2b6f9e)}.held.schlechter{background:linear-gradient(120deg,#7d3b0c,#b5641b)}
  .held .deko{position:absolute;right:-8px;top:-14px;--mdc-icon-size:140px;opacity:.14}.held .g{font-size:1.4rem;font-weight:600;line-height:1.25;position:relative}.held p{margin:8px 0 0;line-height:1.5;position:relative}
  .leg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.8rem;color:var(--t2);margin:8px 0 0}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
  .rei{display:grid;grid-template-columns:minmax(70px,auto) 1fr;gap:4px 10px;align-items:center;margin-top:8px}.rei .n{font-size:.88rem;font-weight:500;overflow-wrap:anywhere;color:var(--f);max-width:130px}
  .bb{display:flex;gap:2px;height:30px;border-radius:8px;overflow:hidden}.bb i{display:grid;place-items:center;font-style:normal;font-size:.78rem;font-weight:600;color:#fff;min-width:2px}
  .raster{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(100%,165px),1fr))}@media(max-width:600px){.raster{grid-template-columns:1fr 1fr}.alles{padding:8px}.in{padding:11px}}
  .k{border-radius:14px;padding:12px;background:color-mix(in srgb,var(--primary-text-color) 4%,transparent);min-width:0}.k .n{font-size:.85rem;color:var(--t2)}.k .w{font-size:1.02rem;margin:5px 0 7px;color:var(--t2)}.k .w b{font-size:1.4rem;font-weight:600;color:var(--primary-text-color)}
  .ur{display:inline-flex;gap:4px;align-items:center;font-size:.8rem;padding:3px 9px;border-radius:99px;--mdc-icon-size:16px;background:color-mix(in srgb,var(--u) 17%,transparent)}.ur ha-icon{color:var(--u)}.gut{--u:#2e9d5b}.nix{--u:#7d8590}.arg{--u:#e0701a}
  svg{display:block;width:100%;height:auto;overflow:visible}svg text{fill:var(--t2);font-size:11px;font-family:inherit}svg text.w{fill:var(--primary-text-color);font-size:10.5px}.git{stroke:var(--rand);stroke-width:1}
  .ach{display:flex;gap:10px;padding:11px 12px;border-radius:12px;background:color-mix(in srgb,#f0a020 14%,transparent);margin-top:8px;font-size:.92rem;line-height:1.45}.ach ha-icon{color:#d07c00;flex:none}
  .leer{text-align:center;padding:26px 14px}.gel{padding:12px 14px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
  @media(prefers-reduced-motion:reduce){.bal i,.pf{transition:none}}`;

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
        F.text("vorher_name", "Name für die Zeit vor dem DBLG1", "Leer = „Vorher“."),
      ]);
    }

    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._offen = new Set(); this._weg = new Map(); this._ohne = []; this._stunden = new Set(); this._tage = new Set(); this._vorlage = "";
    }
    setConfig(c) { this._c = c || {}; }
    static getStubConfig() { return {}; }
    getCardSize() { return 20; }
    set hass(h) {
      this._h = h; this.toggleAttribute("dunkel", !!h.themes?.darkMode);
      if (!this._da) { this._bauen(); this._holen(); }
    }
    connectedCallback() { if (this._da) this._holen(); }
    disconnectedCallback() { clearTimeout(this._uhr); }
    $(s) { return this.shadowRoot.querySelector(s); }
    async _dienst(daten) {
      const r = (await this._h.callWS({ type: "call_service", domain: "yourloops", service: "vergleich", service_data: daten, return_response: true })).response;
      if (r?.ergebnis !== "ok") throw new Error(r?.text || "Keine Antwort von der Integration.");
      return r;
    }

    // ---------------------------------------------------------------- Gerüst und Formular (wird nur einmal gebaut)
    // Erklärungen (ab 3.15.0 hinter dem Fragezeichen über der Karte, Baustein PebsLeiste)
    _hilfeKarte() {
      return `<details class="pebs-hilfe" data-hilfe="vergleich"><summary>So funktioniert der Vergleich</summary><ul class="hin">
          <li><b>Starten (neu in 3.6):</b> „Neue Auswertung“ aufklappen, Vorlage antippen oder Tage selbst wählen, dann „Auswertung starten“. Du kannst die Seite verlassen, die Rechnung läuft weiter.</li>
          <li><b>Vorlagen:</b> Sie füllen nur die Felder aus. Danach lässt sich alles noch ändern. „Seit DBLG1“ beginnt am ersten vollen Tag mit DBLG1-Zuckerwerten und endet gestern.</li>
          <li><b>Eingrenzen:</b> Uhrzeit und Wochentage gelten für beide Zeiträume. Nichts angetippt heißt: alles zählt. Ausgelassene Tage zählen gar nicht mit.</li>
          <li><b>Gespeichert:</b> Jede Auswertung bleibt, bis du sie löschst, und ändert sich nicht von selbst. Dieselben Zeiträume mit derselben Eingrenzung noch einmal gestartet: Die vorhandene wird aufgefrischt, es entsteht keine doppelte.</li>
          <li><b>„Einstellungen übernehmen“</b> füllt das Formular mit den Werten einer alten Auswertung, zum Beispiel um nur das Enddatum zu ändern.</li>
          <li><b>Quelle:</b> die Zuckerwerte aus Nightscout, für beide Zeiträume gleich gerechnet. Es wird nur gelesen. Alte Tage werden in Home Assistant zwischengespeichert, deshalb geht es beim zweiten Mal schneller.</li>
          <li><b>Welche Tage zählen:</b> nur Tage mit mindestens 200 von 288 Werten, bei gewählter Uhrzeit anteilig. „96 von 106 Tagen“ heißt: Für zehn Tage fehlen Werte.</li>
          <li><b>„Klarer Unterschied“:</b> Der Unterschied ist größer als das übliche Auf und Ab von Woche zu Woche (95-%-Spanne). „Kein klarer Unterschied“ kann auch heißen, dass es zu wenige Tage sind. Woran ein Unterschied liegt, sagt die Rechnung nicht.</li>
          <li><b>Üblicher Zielwert:</b> über 70 % im Ziel, unter 4 % unter 70, höchstens 36 % Schwankung (internationaler Konsens für die meisten Erwachsenen). Deine Ziele legt dein Diabetesteam fest.</li>
          <li><b>GMI:</b> aus dem Durchschnitt geschätzter HbA1c, kein Laborwert.</li>
          <li>Nur zur Übersicht, keine Grundlage für Therapieentscheidungen.</li></ul></details>`;
    }
    _hilfeAllgemein() {
      return `<details class="pebs-hilfe" data-hilfe="allgemein"><summary>Wichtig zu wissen</summary><ul class="hin"><li><b>Einstellungen in Feldern (neu in 3.16):</b> So änderst du, was die Karte zeigt: Dashboard bearbeiten (Stift oben rechts), dann bei der Karte „Bearbeiten“. Alles steht dort in Feldern, ohne Code.</li>
          <li><b>Fragezeichen über der Karte (neu in 3.15):</b> Alle Erklärungen stehen hinter dem Fragezeichen rechts über der Karte, grün umrandet; die Kopfzeile oder die Zeile unten schließt sie wieder. Das Zahnrad daneben zeigt die Schalter „Im Menü mitzählen“. Die Versionsnummer steht rechts in der Kopfzeile.</li>
          <li><b>Auf- und Zuklappen (neu in 3.15):</b> Jede aufklappbare Zeile zeigt rechts einen Doppelpfeil und reagiert auf ganzer Breite. Ist sie offen, steht an ihrem Ende die Zeile „Zuklappen“.</li>
          <li><b>Markieren und kopieren:</b> Texte und Zahlen lange antippen (Handy, Tablet) oder mit der Maus ziehen bzw. doppelt klicken – dann wie gewohnt kopieren.</li>
          <li><b>✕ zum Leeren:</b> Das ✕ in den Textfeldern von „Neue Auswertung“ leert das Feld.</li>
          <li><b>Volle Breite (neu in 3.14):</b> Die Karte nutzt immer die ganze Breite des Fensters – am Handy, am Tablet und am Rechner. Sie ist nicht mehr auf eine feste Breite begrenzt und steht nicht mehr schmal in der Mitte.</li>
</ul></details>`;
    }
    _plZeichnen() { PebsLeiste.zeichnen(this, { hilfe: () => [["Zu dieser Karte", this._hilfeKarte()], ["Allgemein", this._hilfeAllgemein()]], schonen: true }); }
    pebsEinstellungenPlatz() { return PebsLeiste.platz(this); }
    get pebsVersion() { return this._st?.version || ""; }

    _bauen() {
      this._da = true;
      const feld = (id, typ, name, mehr = "") => `<label class="${typ === "text" ? "g" : ""}">${name}<span class="ei"><input id="${id}" type="${typ}" ${mehr}><button type="button" data-leer="${id}" aria-label="${name} löschen">✕</button></span></label>`;
      const zr = (k, titel) => `<div class="zr ${k}"><h3>${titel}<span id="${k}_n"></span></h3><div class="fe">${feld(k + "_von", "date", "von")}${feld(k + "_bis", "date", "bis")}${feld(k + "_name", "text", "Name", 'maxlength="40" autocomplete="off"')}</div></div>`;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="alles">
        <h1>${icon("mdi:scale-balance")}Vergleich</h1>
        <details class="karte neu" id="form"><summary>${icon("mdi:play-circle-outline")}<span class="t"><b>Neue Auswertung</b><div class="hin">Zeiträume wählen und starten</div></span></summary><div class="in">
          <h2 style="margin-top:0">${icon("mdi:lightning-bolt-outline")}Vorlage antippen</h2><div class="chips" id="vor"></div>
          <h2>${icon("mdi:calendar-range")}Oder Tage selbst wählen</h2><div class="zwei">${zr("a", "A · vorher")}${zr("b", "B · nachher")}</div>
          <details class="eng"><summary>Eingrenzen: <span id="engt"></span></summary><div>
            <h4>Uhrzeit</h4><div class="chips" id="uhr">${UHR.map(([n, h]) => `<button type="button" data-u="${h}" aria-pressed="false">${n}</button>`).join("")}</div>
            <h4>Wochentage</h4><div class="chips" id="wt">${WT.map((n, i) => `<button type="button" data-t="${i}" aria-pressed="false">${n}</button>`).join("")}</div>
            <h4>Tage auslassen, z. B. Krankheit oder Urlaub</h4><div class="weg">${feld("o_von", "date", "von")}${feld("o_bis", "date", "bis")}${feld("o_grund", "text", "Grund (freiwillig)", 'maxlength="60" autocomplete="off"')}<button type="button" id="o_dazu">${icon("mdi:plus")}Auslassen</button></div>
            <div class="chips" id="ohne" style="margin-top:9px"></div>
            <h4>Daten</h4><div class="chips"><button type="button" id="frisch" aria-pressed="false">Alle Tage frisch aus Nightscout laden</button></div>
          </div></details>
          <div class="fe" style="margin-top:14px">${feld("name", "text", "Titel (freiwillig)", 'maxlength="80" autocomplete="off"')}</div>
          <div class="start"><button type="button" class="haupt" id="los" data-pebs-ak data-pebs-ak-text="Wird ausgewertet …|Fertig und gespeichert|Nicht ausgewertet">${icon("mdi:play")}<span>Auswertung starten</span></button><span class="hin" id="pruef" role="status"></span></div>
          <div class="bal" id="bal" hidden><i style="width:0"></i></div>
        </div></details>
        <div id="fehl" class="karte in schlecht" hidden></div><div id="liste" style="display:grid;gap:14px"><div class="karte leer hin">Wird geladen …</div></div></div>`;
      const w = this.shadowRoot;
      this._ak = PebsAktualisieren.anbinden(w);
      PebsKlappen.anbinden(w); this._plZeichnen();
      w.addEventListener("click", (e) => this._klick(e));
      w.addEventListener("input", (e) => { if (e.target.id?.match(/^[ab]_/)) this._vorlage = ""; this._pruefen(); });
      w.addEventListener("toggle", (e) => {
        const id = e.target.dataset?.id; if (!id) return;
        this._offen[e.target.open ? "add" : "delete"](id);
        if (e.target.open) this._fuellen(e.target);
      }, true);
      new ResizeObserver(() => { const b = this.clientWidth; if (Math.abs(b - (this._breit || 0)) < 40) return; this._breit = b; w.querySelectorAll("details[data-id][open]").forEach((x) => this._fuellen(x, true)); }).observe(this);
    }
    _wert(id) { return this.$("#" + id).value.trim(); }
    _setzen(werte) { for (const [k, v] of Object.entries(werte)) { const f = this.$("#" + k); if (f) f.value = v ?? ""; } }
    _vorlagen() {
      const h = this._st.heute, g = plus(h, -1), e = this._st.erster_tag, ab = e ? plus(e, 1) : null, vor = this._c.vorher_name || "Vorher", v = [];
      if (ab && ab <= g) {
        v.push(["jahr", "Seit DBLG1 gegen Vorjahr", { a_von: jahr(ab, -1), a_bis: jahr(g, -1), a_name: vor, b_von: ab, b_bis: g, b_name: "DBLG1" }]);
        v.push(["davor", "Seit DBLG1 gegen gleich lange davor", { a_von: plus(e, -tage(ab, g)), a_bis: plus(e, -1), a_name: vor, b_von: ab, b_bis: g, b_name: "DBLG1" }]);
      }
      for (const n of [14, 30, 90]) v.push(["t" + n, `Letzte ${n} Tage gegen ${n} davor`, { a_von: plus(h, -2 * n), a_bis: plus(h, -n - 1), a_name: `${n} Tage davor`, b_von: plus(h, -n), b_bis: g, b_name: `Letzte ${n} Tage` }]);
      const m1 = h.slice(0, 8) + "01", lm = plus(m1, -1), l1 = lm.slice(0, 8) + "01", vm = plus(l1, -1), v1 = vm.slice(0, 8) + "01", mn = (t) => `${MON[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;
      v.push(["monat", `${mn(l1)} gegen ${mn(v1)}`, { a_von: v1, a_bis: vm, a_name: mn(v1), b_von: l1, b_bis: lm, b_name: mn(l1) }]);
      return v;
    }
    _vorlagenZeigen() { this.$("#vor").innerHTML = this._vorlagen().map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${k === this._vorlage}">${esc(n)}</button>`).join(""); }
    _auftrag() {
      const x = { aktion: "starten", warten: false };
      for (const k of ["a_von", "a_bis", "a_name", "b_von", "b_bis", "b_name", "name"]) x[k] = this._wert(k);
      x.stunden = [...this._stunden].flatMap((h) => [0, 1, 2, 3, 4, 5].map((i) => h + i)).sort((p, q) => p - q);
      x.wochentage = [...this._tage].sort(); x.ohne = this._ohne; x.neu_laden = this.$("#frisch").getAttribute("aria-pressed") === "true";
      return x;
    }
    _pruefen() {
      const x = this._auftrag(), gut = {}; let text = "";
      for (const k of ["a", "b"]) {
        const v = x[k + "_von"], b = x[k + "_bis"]; gut[k] = v && b && v <= b;
        this.$(`#${k}_n`).textContent = gut[k] ? `${zahl(tage(v, b))} ${tage(v, b) === 1 ? "Tag" : "Tage"}` : "";
        if (v && b && v > b) text = `Zeitraum ${k.toUpperCase()}: Das Ende liegt vor dem Anfang.`;
      }
      if (!text && gut.a && gut.b && x.a_von <= x.b_bis && x.b_von <= x.a_bis) text = "Die beiden Zeiträume überschneiden sich.";
      if (this._st && !this._st.nightscout) text = "In der Integration ist keine Nightscout-Adresse eingetragen.";
      const p = this.$("#pruef"), ok = gut.a && gut.b && !text;
      p.classList.toggle("schlecht", !!text);
      p.textContent = text || (ok ? "Nur Lesen aus Nightscout, das Ergebnis wird gespeichert." : "Bitte beide Zeiträume wählen.");
      this.$("#los").disabled = !ok && !this._laeuft;
      const e = [];
      if (this._stunden.size) e.push(UHR.filter((u) => this._stunden.has(u[1])).map((u) => u[0]).join(", "));
      if (this._tage.size) e.push(WT.filter((_, i) => this._tage.has(i)).join(", "));
      if (this._ohne.length) e.push(`${this._ohne.reduce((s, o) => s + tage(o.von, o.bis), 0)} Tage ausgelassen`);
      this.$("#engt").textContent = e.join(" · ") || "ganzer Tag, alle Wochentage";
      this.shadowRoot.querySelectorAll("#uhr button").forEach((b) => b.setAttribute("aria-pressed", this._stunden.has(+b.dataset.u)));
      this.shadowRoot.querySelectorAll("#wt button").forEach((b) => b.setAttribute("aria-pressed", this._tage.has(+b.dataset.t)));
      this.shadowRoot.querySelectorAll("#vor button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === this._vorlage));
      this.shadowRoot.querySelectorAll("[data-leer]").forEach((b) => (b.hidden = !this._wert(b.dataset.leer)));
      this.$("#o_dazu").disabled = !this._wert("o_von") || (this._wert("o_bis") && this._wert("o_bis") < this._wert("o_von"));
      this.$("#ohne").innerHTML = this._ohne.map((o, i) => `<button type="button" data-o="${i}" title="Wieder mitzählen">${dat(o.von)}${o.bis !== o.von ? " bis " + dat(o.bis) : ""}${o.grund ? " · " + esc(o.grund) : ""} ✕</button>`).join("");
    }
    async _klick(e) {
      const b = e.target.closest?.("button"); if (!b || b.disabled) return;
      const x = b.dataset;
      if (x.leer) { const f = this.$("#" + x.leer); f.value = ""; if (/^[ab]_/.test(x.leer)) this._vorlage = ""; f.focus(); return this._pruefen(); }
      if (x.v) { this._vorlage = x.v; this._setzen(this._vorlagen().find((v) => v[0] === x.v)[2]); return this._pruefen(); }
      const um = (s, w) => { s[s.has(w) ? "delete" : "add"](w); this._pruefen(); };
      if (x.u) return um(this._stunden, +x.u);
      if (x.t) return um(this._tage, +x.t);
      if (x.o) { this._ohne = this._ohne.filter((_, i) => i !== +x.o); return this._pruefen(); }
      if (b.id === "frisch") return b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true");
      if (b.id === "o_dazu") { this._ohne = [...this._ohne, { von: this._wert("o_von"), bis: this._wert("o_bis") || this._wert("o_von"), grund: this._wert("o_grund") }]; this._setzen({ o_von: "", o_bis: "", o_grund: "" }); return this._pruefen(); }
      if (b.id === "los") return this._ak.aktualisieren(b, () => this._starten());
      if (x.zu !== undefined) { const k = b.closest("details.karte"); k.open = false; return k.scrollIntoView({ block: "nearest" }); }
      if (x.nimm) return this._uebernehmen(x.nimm);
      if (x.loesch || x.hol) {
        const id = x.loesch || x.hol; b.disabled = true;
        try {
          if (x.loesch) this._weg.set(id, this._st.auswertungen.find((a) => a.id === id)); else { this._weg.delete(id); this._offen.add(id); }
          this._zeigen(await this._dienst({ aktion: x.loesch ? "loeschen" : "zurueckholen", id }));
        } catch (err) { if (x.loesch) this._weg.delete(id); this._fehler(err); b.disabled = false; }
      }
    }
    _uebernehmen(id) {
      const a = this._st.auswertungen.find((y) => y.id === id)?.auftrag; if (!a) return;
      this._vorlage = "";
      this._setzen({ a_von: a.a.von, a_bis: a.a.bis, a_name: a.a.name, b_von: a.b.von, b_bis: a.b.bis, b_name: a.b.name, name: a.name === `${a.a.name} und ${a.b.name}` ? "" : a.name });
      this._stunden = new Set(UHR.map((u) => u[1]).filter((h) => a.stunden.includes(h))); this._tage = new Set(a.wochentage); this._ohne = a.ohne.map((o) => ({ ...o }));
      const f = this.$("#form"); f.open = true; this._pruefen(); f.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    // ---------------------------------------------------------------- Laden und starten
    _fehler(err) { const f = this.$("#fehl"); f.hidden = !err; f.textContent = err ? "Das hat nicht geklappt: " + (err.message || err) : ""; }
    async _holen() {
      try {
        const st = await this._dienst({ aktion: "stand" }), erst = !this._st;
        this._fehler(null); this._zeigen(st);
        if (erst) { this._vorlagenZeigen(); const v = this._vorlagen()[0]; this._vorlage = v[0]; this._setzen(v[2]); if (!st.auswertungen.length) this.$("#form").open = true; this._pruefen(); }
        if (st.lauf?.phase === "laeuft" && !this._laeuft) this._ak.aktualisieren(this.$("#los"), () => this._warten());
      } catch (err) { this._fehler(err); if (!this._st) this.$("#liste").innerHTML = ""; }
    }
    async _starten() { this._fehler(null); this._zeigen(await this._dienst(this._auftrag())); return this._warten(); }
    async _warten() {
      this._laeuft = true; const bal = this.$("#bal"), text = this.$("#pruef"); bal.hidden = false; text.classList.remove("schlecht");
      try {
        for (let fehl = 0; ;) {
          let st = null;
          try { st = await this._dienst({ aktion: "stand" }); fehl = 0; } catch (err) { if (++fehl > 5) throw err; }
          const l = st?.lauf;
          if (l?.phase === "laeuft") {
            const p = l.gesamt ? (l.fertig / l.gesamt) * 100 : 0; bal.firstChild.style.width = Math.max(4, p) + "%";
            text.textContent = l.gesamt > l.fertig ? `Zuckerwerte werden geladen: ${l.fertig} von ${l.gesamt} Wochen` : "Wird gerechnet …";
          } else if (st) {
            if (!l) return "Home Assistant wurde neu gestartet, bitte noch einmal starten.";
            if (l.phase === "fehler") return l.text;
            this._offen.clear(); this._offen.add(l.id); this._zeigen(st);
            this._fertig = l.ersetzt ? "Diese Auswertung gab es schon, sie ist jetzt aufgefrischt und steht darunter." : "Gespeichert, das Ergebnis steht darunter.";
            return true;
          }
          await new Promise((ok) => (this._uhr = setTimeout(ok, 700)));
          if (!this.isConnected) return null;
        }
      } finally { this._laeuft = false; bal.hidden = true; this._pruefen(); if (this._fertig) { text.textContent = this._fertig; this._fertig = null; } }
    }

    // ---------------------------------------------------------------- Gespeicherte Auswertungen
    _zeigen(st) {
      const erst = !this._st; this._st = st; this._plZeichnen();
      if (erst && st.auswertungen[0]) this._offen.add(st.auswertungen[0].id);
      const da = new Set(st.auswertungen.map((a) => a.id));
      const alle = [...st.auswertungen, ...[...this._weg.values()].filter((a) => !da.has(a.id)).map((a) => ({ ...a, weg: true }))].sort((p, q) => (p.erstellt < q.erstellt ? 1 : -1));
      const s = JSON.stringify(alle.map((a) => [a.id, a.erstellt, a.weg])); if (s === this._letzte) return; this._letzte = s;
      this.$("#liste").innerHTML = alle.map((a) => (a.weg
        ? `<div class="karte gel"><span>„${esc(a.auftrag.name)}“ gelöscht</span><button type="button" data-hol="${a.id}">${icon("mdi:undo")}Rückgängig</button></div>`
        : `<details class="karte" data-id="${a.id}" ${this._offen.has(a.id) ? "open" : ""}><summary>${icon("mdi:chart-box-outline")}<span class="t"><b>${esc(a.auftrag.name)}</b><div class="hin">ausgewertet ${this._zeit(a.erstellt)} · im Ziel ${zahl(a.ergebnis.a.ziel, 1)} → ${zahl(a.ergebnis.b.ziel, 1)} %${this._eng(a.auftrag).map((x) => " · " + x).join("")}</div></span></summary><div class="in"></div></details>`)).join("")
        || `<div class="karte leer hin">Noch keine Auswertung gespeichert. Oben eine Vorlage antippen und starten.</div>`;
      this.shadowRoot.querySelectorAll("details[data-id][open]").forEach((x) => this._fuellen(x));
    }
    _zeit(t) { return new Date(t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " Uhr"; }
    _fuellen(el, neu) {
      const ziel = el.querySelector(".in"), a = this._st.auswertungen.find((x) => x.id === el.dataset.id);
      if (a && (neu || !ziel.firstChild)) ziel.innerHTML = this._ergebnis(a);
    }
    _eng(q) {
      return [q.stunden.length ? UHR.filter((y) => q.stunden.includes(y[1])).map((y) => y[0]).join(", ") || "gewählte Stunden" : "", q.wochentage.length ? "nur " + WT.filter((_, i) => q.wochentage.includes(i)).join(", ") : "",
        ...q.ohne.map((o) => `ohne ${dat(o.von)}${o.bis !== o.von ? " bis " + dat(o.bis) : ""}${o.grund ? ` (${esc(o.grund)})` : ""}`)].filter(Boolean);
    }
    _ergebnis({ id, auftrag: q, ergebnis: r }) {
      const { a, b, unterschied: u } = r, A = esc(q.a.name), B = esc(q.b.name), z = u.ziel, lage = !z.sicher ? "gleich" : z.diff > 0 ? "besser" : "schlechter";
      const mehrHypo = u.unter70.sicher && u.unter70.diff > 0, wenigerHypo = u.unter70.sicher && u.unter70.diff < 0;
      const kopf = lage === "gleich" ? "Kein klarer Unterschied bei der Zeit im Ziel" : lage === "besser" ? `${B}: mehr Zeit im Ziel` : `${B}: weniger Zeit im Ziel`;
      const satz = `${B} lag ${zahl(b.ziel, 1)} % im Ziel (70–180), ${A} ${zahl(a.ziel, 1)} %. ${Math.abs(z.diff) >= 0.1 ? `Das sind rund <b>${punkte(z.diff)} pro ${q.stunden.length ? "24 Stunden" : "Tag"} ${z.diff > 0 ? "mehr" : "weniger"}</b>.` : ""}`;
      const hypo = mehrHypo ? `Aber: ${B} lag etwas häufiger unter 70 (${zahl(a.unter70, 1)} → ${zahl(b.unter70, 1)} %).` : wenigerHypo ? `Auch gut: ${B} lag seltener unter 70 (${zahl(a.unter70, 1)} → ${zahl(b.unter70, 1)} %).` : "";
      const k = (name, f, n, einh, besser, sig) => {
        const diff = b[f] - a[f], null_ = Math.abs(diff) < (n ? 0.05 : 0.5), art = null_ || (sig && !sig.sicher) ? "nix" : (diff > 0) === (besser > 0) ? "gut" : "arg";
        const wort = null_ ? "gleich" : `${diff > 0 ? "+" : "−"}${zahl(Math.abs(diff), n)}${einh === "%" ? " Punkte" : " " + einh}`;
        return `<div class="k"><div class="n">${name}</div><div class="w">${zahl(a[f], n)} → <b>${zahl(b[f], n)}</b> ${einh}</div><span class="ur ${art}">${icon(null_ ? "mdi:equal" : diff > 0 ? "mdi:arrow-up" : "mdi:arrow-down")}${wort}${sig && !null_ ? (sig.sicher ? " · klar" : " · nicht klar") : ""}</span></div>`;
      };
      const balken = (x, n, p) => `<div class="n ${p}">${n}</div><div class="bb" role="img" aria-label="${n}: ${BER.map((y, i) => `${y[0]} ${zahl(x.bereiche[i], 1)} %`).join(", ")}">${x.bereiche.map((w, i) => (w > 0 ? `<i style="width:${w}%;background:${BER[i][1]}" title="${BER[i][0]}: ${zahl(w, 1)} %">${w >= 9 ? zahl(w) + " %" : ""}</i>` : "")).join("")}</div>`;
      const warn = [];
      if (r.wenig) warn.push("Mindestens ein Zeitraum hat weniger als 14 Tage mit Werten. Das Ergebnis ist nur ein erster Eindruck.");
      const verschieden = a.quellen.join() !== b.quellen.join();
      if (verschieden) warn.push(`Die Werte kommen aus verschiedenen Quellen (${A}: ${esc(a.quellen.join(", "))}, ${B}: ${esc(b.quellen.join(", "))}). Ein Teil des Unterschieds kann am Sensor oder an der App liegen.`);
      for (const [x, n] of [[a, A], [b, B]]) if (x.tage < x.tage_gewaehlt * 0.8) warn.push(`${n}: nur ${x.tage} von ${x.tage_gewaehlt} Tagen haben genug Werte.`);
      const eng = this._eng(q);
      return `<div class="held ${lage}"><div class="deko">${icon(lage === "gleich" ? "mdi:scale-balance" : lage === "besser" ? "mdi:trending-up" : "mdi:trending-down")}</div><div class="g">${kopf}</div><p>${satz}</p>${hypo ? `<p>${hypo}</p>` : ""}</div>
        ${warn.map((t) => `<div class="ach">${icon("mdi:alert-outline")}<span>${t}</span></div>`).join("")}
        <h2>${icon("mdi:chart-timeline")}Verteilung</h2><div class="rei">${balken(a, A, "pa")}${balken(b, B, "pb")}</div><div class="leg">${BER.map((x) => `<span><i style="background:${x[1]}"></i>${x[0]}</span>`).join("")}</div>
        <h2>${icon("mdi:format-list-numbered")}Zahlen: ${A} → ${B}</h2><div class="raster">${k("Im Ziel (70–180)", "ziel", 1, "%", 1, u.ziel)}${k("Über 180", "ueber180", 1, "%", -1, u.ueber180)}${k("Über 250", "ueber250", 1, "%", -1)}${k("Unter 70", "unter70", 1, "%", -1, u.unter70)}${k("Unter 54", "unter54", 1, "%", -1)}${k("Durchschnitt", "mittel", 0, "mg/dl", -1)}${k("GMI (geschätzter HbA1c)", "gmi", 1, "%", -1)}${k("Schwankung (CV)", "cv", 1, "%", -1)}</div>
        <h2>${icon("mdi:clock-outline")}Durchschnitt über den Tag</h2>${this._profil(a, b)}<div class="leg"><span><i style="background:var(--a)"></i>${A}</span><span><i style="background:var(--b)"></i>${B}</span><span><i style="background:#2e9d5b;opacity:.35"></i>Zielbereich</span></div>
        ${r.monate.length > 1 ? `<h2>${icon("mdi:calendar-month-outline")}Zeit im Ziel je Monat (%)</h2>${this._monate(r.monate)}<div class="leg"><span><i style="background:var(--a)"></i>${A}</span><span><i style="background:var(--b)"></i>${B}</span><span><i style="background:#9aa0a8"></i>nicht im Vergleich</span><span>- - üblicher Zielwert 70 %</span></div>` : ""}
        <h2>${icon("mdi:information-outline")}Grundlage</h2><div class="hin"><b>${A}:</b> ${dat(q.a.von)} bis ${dat(q.a.bis)}, ${a.tage} von ${a.tage_gewaehlt} Tagen mit genug Werten<br><b>${B}:</b> ${dat(q.b.von)} bis ${dat(q.b.bis)}, ${b.tage} von ${b.tage_gewaehlt} Tagen mit genug Werten${eng.length ? `<br><b>Eingegrenzt:</b> ${eng.join(" · ")}` : ""}<br>Quelle: Nightscout</div>
        <div class="zu"><button type="button" data-nimm="${id}">${icon("mdi:content-copy")}Einstellungen übernehmen</button><button type="button" data-loesch="${id}">${icon("mdi:delete-outline")}Löschen</button></div>`;
    }
    get _w() { return Math.max(290, Math.min(1000, (this.clientWidth || 400) - 50)); }
    _profil(a, b) {
      const W = this._w, H = 190, L = 32, U = 22, alle = [...a.profil, ...b.profil].filter((v) => v != null), max = Math.max(200, ...alle) + 10, min = Math.min(65, ...alle) - 5;
      const x = (i) => L + (i * (W - L - 8)) / 23, y = (v) => 8 + ((max - v) * (H - U - 8)) / (max - min);
      const linie = (p, f) => { let s = "", an = false; p.forEach((v, i) => { if (v == null) { an = false; return; } s += `${an ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; an = true; }); return `<path d="${s}" fill="none" stroke="${f}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` + p.map((v, i) => (v == null ? "" : `<circle cx="${x(i)}" cy="${y(v)}" r="7" fill="transparent"><title>${i}–${i + 1} Uhr: ${v} mg/dl</title></circle>`)).join(""); };
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Durchschnittlicher Zucker je Stunde"><rect x="${L}" y="${y(180)}" width="${W - L - 8}" height="${y(70) - y(180)}" fill="#2e9d5b" opacity=".13"/>${[70, 120, 180].map((v) => `<line class="git" x1="${L}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}${[0, 6, 12, 18, 23].map((h) => `<text x="${x(h)}" y="${H - 5}" text-anchor="middle">${h}</text>`).join("")}${linie(a.profil, "var(--a)")}${linie(b.profil, "var(--b)")}</svg>`;
    }
    _monate(m) {
      const W = this._w, H = 170, br = W / m.length, top = Math.max(80, ...m.map((e) => e.ziel)) + 4, y = (v) => 14 + ((top - v) * (H - 50)) / top, jeder = Math.ceil(30 / br), zahlen = br >= 20;
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Zeit im Ziel je Monat"><line x1="0" x2="${W}" y1="${y(70)}" y2="${y(70)}" stroke="#2e9d5b" stroke-dasharray="4 4"/>${m.map((e, i) => { const mo = +e.monat.slice(5, 7) - 1; return `<g><title>${MON[mo]} ${e.monat.slice(0, 4)}: ${zahl(e.ziel, 1)} % im Ziel, ${zahl(e.unter70, 1)} % unter 70, Ø ${e.mittel} mg/dl (${e.tage} Tage)</title><rect x="${i * br + br * 0.14}" width="${br * 0.72}" y="${y(e.ziel)}" height="${H - 36 - y(e.ziel)}" rx="3" fill="${e.gruppe ? `var(--${e.gruppe})` : "#9aa0a8"}"/>${zahlen ? `<text class="w" x="${(i + 0.5) * br}" y="${y(e.ziel) - 4}" text-anchor="middle">${zahl(e.ziel)}</text>` : ""}${i % jeder ? "" : `<text x="${(i + 0.5) * br}" y="${H - 20}" text-anchor="middle">${MON[mo]}</text>`}${i === 0 || mo === 0 ? `<text x="${(i + 0.5) * br}" y="${H - 5}" text-anchor="middle">${e.monat.slice(0, 4)}</text>` : ""}</g>`; }).join("")}</svg>`;
    }
  }
  customElements.define(TAG, Karte);
  (window.customCards ||= []).push({ type: TAG, name: "peBs YourLoops Vergleich", description: "Zwei Zeiträume vergleichen (Zuckerwerte aus Nightscout), Ergebnisse bleiben gespeichert", preview: false });
})();
