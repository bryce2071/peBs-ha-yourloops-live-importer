/* peBs YourLoops Meldungen – Liste, Auswertung und Diagramme aus yourloops.meldungen
 * type: custom:pebs-yourloops-meldungen-karte
 */
(() => {
  const TAG = "pebs-yourloops-meldungen-karte";
  if (customElements.get(TAG)) return;
  const STD = 3600e3, TAGMS = 24 * STD;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const zahl = (v, n = 0) => (v == null || !isFinite(v) ? "–" : v.toLocaleString("de-DE", { minimumFractionDigits: n, maximumFractionDigits: n }));
  const WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const GRUPPEN = {
    hypo: ["Unterzucker", "mdi:arrow-down-bold-circle-outline"],
    hyper: ["Hoher Zucker", "mdi:arrow-up-bold-circle-outline"],
    geraet: ["Gerät", "mdi:alert-circle-outline"],
    wechsel: ["Wechsel", "mdi:swap-horizontal-circle-outline"],
    kh: ["Notfall-KH", "mdi:candy-outline"],
    modus: ["Modus", "mdi:tune-variant"],
    einstellung: ["Einstellung", "mdi:cog-outline"],
    sonst: ["Sonstiges", "mdi:dots-horizontal-circle-outline"],
  };
  const REIHEN = [["hypo", "Unterzucker", "--s1"], ["hyper", "Hoher Zucker", "--s2"], ["geraet", "Gerät", "--s3"]];
  const MODI = { zen: "Zen-Modus", vertraulich: "Vertraulicher Modus", nacht: "Nachtmodus", energiesparen: "Energiesparmodus", gleich_essen: "Gleich essen" };
  const STUFE = { low: "niedrig", medium: "mittel", high: "hoch" };

  const CSS = `
  :host{display:block;--s1:#257de0;--s2:#f47230;--s3:#00b894;--s0:#8d939b;--rand:var(--divider-color,#ddd);--t2:var(--secondary-text-color,#666);--fl:var(--ha-card-background,var(--card-background-color,#fff));
    color:var(--primary-text-color);-webkit-user-select:text;user-select:text}
  :host([dunkel]){--s1:#338ced;--s2:#e76624;--s3:#00a888}
  *{box-sizing:border-box}
  .alles{padding:12px;display:grid;gap:14px;overflow-anchor:none}
  .kopf{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
  h1{font-size:1.35rem;font-weight:500;margin:0;flex:1 1 220px} h2{font-size:1.05rem;font-weight:500;margin:0 0 8px}
  h3{font-size:.95rem;font-weight:500;margin:0 0 2px} .unter{color:var(--t2);font-size:.8rem;margin:0 0 6px}
  button{font:inherit;color:inherit;cursor:pointer;background:none;border:1px solid var(--rand);border-radius:18px;padding:6px 12px;min-height:36px}
  button[aria-pressed=true]{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
  button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .rund{border-radius:50%;width:40px;height:40px;padding:0;display:grid;place-items:center}
  
  @media (prefers-reduced-motion:reduce){.laedt ha-icon{animation-duration:3s}}
  .karte{background:var(--fl);border:1px solid var(--rand);border-radius:var(--ha-card-border-radius,12px);padding:14px;min-width:0}
  .raster{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}
  .dia{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr))}
  .gruppe{margin-bottom:14px}.gruppe>summary{font-size:1.05rem;font-weight:500;padding:8px 2px;min-height:44px;display:flex;align-items:center;gap:8px;list-style:none}.gruppe>summary::-webkit-details-marker{display:none}
  .k .n{color:var(--t2);font-size:.85rem;display:flex;gap:6px;align-items:center}.k .w{font-size:1.5rem;font-weight:500;line-height:1.3}
  .k .z{font-size:.85rem;color:var(--t2);line-height:1.45}
  ul{margin:0;padding-left:20px;line-height:1.6}
  svg{display:block;width:100%;height:auto;overflow:visible} svg text{fill:var(--t2);font-size:11px;font-family:inherit} svg text.wert{fill:var(--primary-text-color)}
  .gitter{stroke:var(--rand);stroke-width:1}.mittel{stroke:var(--primary-text-color);stroke-width:1.5;stroke-dasharray:5 4}
  .treff{fill:transparent}.treff:hover,.treff.an{fill:var(--primary-text-color);fill-opacity:.07}
  .leg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.8rem;color:var(--t2);margin-bottom:4px}.leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
  .tip{position:fixed;z-index:9;background:var(--fl);border:1px solid var(--rand);border-radius:8px;padding:7px 10px;font-size:.85rem;line-height:1.4;box-shadow:0 3px 12px rgba(0,0,0,.3);pointer-events:none;max-width:260px}
  .such{position:relative;flex:1 1 220px}.such input{width:100%;font:inherit;color:inherit;background:transparent;border:1px solid var(--rand);border-radius:18px;padding:8px 40px 8px 14px;min-height:40px}
  .such button{position:absolute;right:2px;top:2px;border:0;width:36px;height:36px;padding:0;min-height:0}
  .werk{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}
  .liste{min-height:85vh}.ansicht{min-height:85vh;display:grid;gap:14px;align-content:start}[hidden]{display:none!important}.reiter{display:flex;gap:6px}.reiter button{border-radius:10px;min-height:42px;padding:6px 16px}
  table{width:100%;color:inherit;border-collapse:collapse;font-size:.92rem}th{text-align:left;padding:0;border-bottom:1px solid var(--rand)}
  th button{border:0;border-radius:4px;padding:6px 8px;font-weight:500;width:100%;text-align:left}
  td{padding:8px;border-bottom:1px solid var(--rand);vertical-align:top;overflow-wrap:anywhere}td.zt{white-space:nowrap;font-variant-numeric:tabular-nums}
  td .det{color:var(--t2);font-size:.85rem}.art{display:inline-flex;gap:5px;align-items:center;white-space:nowrap}.art ha-icon,.k ha-icon{--mdc-icon-size:18px;color:var(--t2)}
  details summary{cursor:pointer;padding:4px 0}.hin{color:var(--t2);font-size:.88rem}.fehler{border-color:var(--error-color,#c00)}
  h2{display:flex;align-items:center;gap:8px;--mdc-icon-size:22px}h2 ha-icon,.gruppe>summary ha-icon{color:var(--primary-color)}
  .k{--f:var(--primary-color);border-radius:16px}.k .n{gap:10px;color:var(--primary-text-color);font-weight:500}
  .bi{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:color-mix(in srgb,var(--f) 17%,transparent)}.k .bi ha-icon,.art.bunt ha-icon{--mdc-icon-size:22px;color:var(--f)}
  .k .w{font-weight:600;margin-top:6px}.vor{display:inline-block;font-size:.82rem;font-weight:500;padding:2px 9px;border-radius:99px;background:color-mix(in srgb,var(--f) 14%,transparent)}
  .bar{height:9px;border-radius:5px;background:color-mix(in srgb,var(--primary-text-color) 8%,transparent);overflow:hidden;margin:10px 0 4px}.bar i{display:block;height:100%;border-radius:5px;background:var(--f)}
  .bu{display:flex;justify-content:space-between;gap:6px;font-size:.78rem;color:var(--t2)}
  .mc{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.mc span{font-size:.8rem;line-height:1.35;padding:3px 9px;border-radius:99px;background:color-mix(in srgb,var(--f) 13%,transparent)}
  .held{position:relative;overflow:hidden;border-radius:18px;color:#fff;padding:18px;background:linear-gradient(120deg,#1b3d6e,#2b6f9e);margin-bottom:10px}
  .held>.deko{position:absolute;right:-10px;top:-16px;--mdc-icon-size:150px;opacity:.13}.held>div{position:relative}.held>.deko{position:absolute}
  .hz{display:flex;flex-wrap:wrap;align-items:flex-end;gap:4px 18px}.hz b{font-size:2.9rem;line-height:1.05}.hz span{font-size:1rem}.hz em{font-style:normal;font-size:.85rem;padding:4px 11px;border-radius:99px;background:rgba(255,255,255,.18);display:inline-flex;gap:5px;align-items:center;--mdc-icon-size:17px}
  .hs{display:flex;gap:2px;height:16px;border-radius:8px;overflow:hidden;margin:14px 0 7px}.hs i{min-width:3px}.hl{display:flex;flex-wrap:wrap;gap:3px 16px;font-size:.85rem}.hl i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;box-shadow:0 0 0 1px rgba(255,255,255,.5)}
  .zwei{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));margin-bottom:10px}
  .uhr{display:flex;align-items:flex-end;gap:4px;height:76px;margin-top:12px}.uhr div{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;text-align:center;font-size:.74rem;color:var(--t2)}.uhr i{display:block;border-radius:4px 4px 0 0;background:color-mix(in srgb,var(--f) 40%,transparent);min-height:2px}.uhr .m i{background:var(--f)}.uhr .m{color:var(--primary-text-color);font-weight:700}
  .ut{display:flex;gap:4px;font-size:.7rem;color:var(--t2);margin-top:3px}.ut span{flex:1;text-align:center}
  .merk{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))}.merk>div{display:flex;gap:12px;align-items:flex-start;padding:12px;border-radius:14px;background:color-mix(in srgb,var(--f) 9%,var(--fl));line-height:1.45;font-size:.92rem}.merk h3{margin:0}
  .merk .bi{background:var(--f)}.merk .bi ha-icon{color:#fff;--mdc-icon-size:22px}
  .reiter button{display:inline-flex;align-items:center;justify-content:center;gap:7px;--mdc-icon-size:19px}
  @media (max-width:600px){.k .n{font-size:.8rem;gap:7px}.bi{width:32px;height:32px}.reiter button{padding:6px 8px;min-width:0}.alles{padding:8px}.raster{grid-template-columns:repeat(2,minmax(0,1fr))}.k .w{font-size:1.2rem}.karte{padding:10px}
    th,td{padding-left:2px;padding-right:2px}td.zt{width:104px}.reiter button{flex:1 1 0}th.ar,td.ar{display:none}}
  @media (min-width:601px){.nurklein{display:none}}`;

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

  // ------------------------------------------------------------------ Zeile „Zuletzt aktualisiert“ (gleich in allen peBs-Karten)
  // Steht neben jedem Aktualisieren-Knopf: immer mit Datum und Uhrzeit, z. B. „Zuletzt aktualisiert: 27.12.2026, 17:13 Uhr“.
  // zeit: ISO-Text, Millisekunden oder leer (dann „noch nie“). Reiner Text ohne HTML.
  const pebsStand = (zeit) => {
    const d = new Date(typeof zeit === "string" ? zeit.trim().replace(/^(\d{4}-\d{2}-\d{2}) (?=\d)/, "$1T") : zeit || NaN);
    if (Number.isNaN(d.getTime())) return "Zuletzt aktualisiert: noch nie";
    const z = (n) => String(n).padStart(2, "0");
    return `Zuletzt aktualisiert: ${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}, ${z(d.getHours())}:${z(d.getMinutes())} Uhr`;
  };

  class Karte extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._zeitraum = "90"; this._gruppe = "alle"; this._ansicht = "ueber"; this._zu = new Set(); this._suche = ""; this._sort = ["t", -1]; this._anzahl = 50;
    }
    setConfig(c) { this._config = c || {}; if (c?.zeitraum) this._zeitraum = String(c.zeitraum); }
    get _breite() { return Math.max(300, Math.min(460, (this.clientWidth || 460) - 40)); }
    static getStubConfig() { return {}; }
    getCardSize() { return 20; }
    set hass(h) {
      this._hass = h;
      this.toggleAttribute("dunkel", !!h.themes?.darkMode);
      const stand = h.states["sensor.yourloops_letzte_daten"]?.state;
      if (!this._gebaut) { this._bauen(); this._stand = stand; this._laden(); }
      else if (stand !== this._stand && !["unavailable", "unknown", undefined].includes(stand)) { this._stand = stand; this._laden(); }
    }
    $(s) { return this.shadowRoot.querySelector(s); }

    // Erklärungen (ab 3.15.0 hinter dem Fragezeichen über der Karte, Baustein PebsLeiste)
    _hilfeKarte() {
      return `<details class="pebs-hilfe" data-hilfe="zaehlen"><summary>Was zählt hier wie?</summary><ul class="hin">
          <li><b>Bildansicht (neu in 3.4):</b> Unter „Zuletzt gewechselt“ zeigt der Balken, wie weit der übliche Abstand (Schnitt im Zeitraum) schon erreicht ist – orange heißt: länger als sonst. Beim Transmitter läuft er bis zum Ablaufdatum. Die kleinen Säulen bei Unterzucker und hohem Zucker zeigen die Tageszeit, die häufigste ist kräftig. Farben wie in den Diagrammen: Blau = Unterzucker, Orange = hoher Zucker, Grün = Gerät.</li>
          <li><b>Zeitraum:</b> Die Auswahl oben gilt für Zusammenfassung, Diagramme und Liste. „Zuletzt gewechselt“ zeigt immer den neuesten Stand, die Durchschnitte darin gelten für den Zeitraum.</li>
          <li><b>Durchschnitt beim Wechsel:</b> mittlerer Abstand zwischen zwei Wechseln. Mehrere Einträge innerhalb einer Stunde zählen als ein Wechsel, beim Sensor innerhalb von drei Stunden.</li>
          <li><b>Pumpenbatterie:</b> YourLoops meldet nur „Pumpenbatterie leer“, nicht den Wechsel und nicht den Ladestand. Den Wechsel trägst du im Tab „Diabetes-Daten“ unter „Geräte und Profil“ ein, dort steht auch der geschätzte Stand.</li>
          <li><b>Transmitter:</b> YourLoops nennt Kennung und Ablaufdatum. Der erste bekannte Start ist daraus zurückgerechnet, spätere Wechsel werden erkannt.</li>
          <li><b>KH-Empfehlungen:</b> gezählt werden Empfehlungen, die am DBLG1 bestätigt wurden (auch mit geänderter Menge). Ignorierte Empfehlungen überträgt YourLoops nicht.</li>
          <li><b>Meldungen je Sensortag und Reservoir-Alter:</b> geteilt durch die Zeit, die Sensor oder Reservoir so alt waren. So sind auch selten erreichte Tage vergleichbar; unter einem Tag Tragezeit bleibt die Säule leer.</li>
          <li><b>Nach Notfall-KH:</b> gezählt werden Meldungen in den 3 Stunden danach, erneuter Unterzucker erst ab 30 Minuten. Das zeigt eine zeitliche Abfolge, keine Ursache.</li>
          <li><b>Zielbereich nach Wochentag:</b> aus den Tageswerten der Integration, jeder Tag zählt gleich.</li>
          <li><b>Diagramme:</b> Antippen zeigt die genauen Zahlen, die Überschriften klappen Gruppen auf und zu.</li>
          <li><b>Nicht enthalten:</b> reine Hinweise am Gerät wie 20101 „Mahlzeiten-Bolus empfohlen“ oder 10004 „Sensor läuft bald ab“. YourLoops überträgt sie nicht.</li>
          <li>Nur zur Übersicht, keine Grundlage für Therapieentscheidungen.</li></ul><div class="hin">${esc(this._fuss || "")}</div></details>`;
    }
    _hilfeAllgemein() {
      return `<details class="pebs-hilfe" data-hilfe="allgemein"><summary>Wichtig zu wissen</summary><ul class="hin">
          <li><b>Fragezeichen über der Karte (neu in 3.15):</b> Alle Erklärungen stehen hinter dem Fragezeichen rechts über der Karte, grün umrandet; die Kopfzeile oder die Zeile unten schließt sie wieder. Das Zahnrad daneben zeigt die Schalter „Im Menü mitzählen“. Die Versionsnummer steht rechts in der Kopfzeile.</li>
          <li><b>Auf- und Zuklappen (neu in 3.15):</b> Jede aufklappbare Zeile zeigt rechts einen Doppelpfeil und reagiert auf ganzer Breite. Ist sie offen, steht an ihrem Ende die Zeile „Zuklappen“.</li>
          <li><b>Markieren und kopieren:</b> Texte und Zahlen lange antippen (Handy, Tablet) oder mit der Maus ziehen bzw. doppelt klicken – dann wie gewohnt kopieren.</li>
          <li><b>✕ zum Leeren:</b> Steht im Suchfeld der Liste etwas, zeigt es rechts ein ✕ – ein Tipp darauf leert die Suche.</li>
          <li><b>Volle Breite (neu in 3.14):</b> Die Karte nutzt immer die ganze Breite des Fensters – am Handy, am Tablet und am Rechner. Sie ist nicht mehr auf eine feste Breite begrenzt und steht nicht mehr schmal in der Mitte.</li>
          <li><b>Zuletzt aktualisiert (neu in 3.7):</b> Beim ⟳ steht immer mit Datum und Uhrzeit, wann die Daten zuletzt geholt wurden. Drückst du darauf, dreht es sich, bis es fertig ist – danach steht dort die neue Zeit.</li>
</ul></details>`;
    }
    _plZeichnen() { PebsLeiste.zeichnen(this, { hilfe: () => [["Zu dieser Karte", this._hilfeKarte()], ["Allgemein", this._hilfeAllgemein()]], schonen: true }); }
    pebsEinstellungenPlatz() { return PebsLeiste.platz(this); }
    get pebsVersion() { return this._daten?.version || ""; }

    _bauen() {
      this._gebaut = true;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="alles">
        <div class="kopf"><h1>Meldungen und Wechsel</h1><div class="chips" id="zr" role="group" aria-label="Zeitraum"></div>
          <span id="stand" class="hin"></span><button class="rund" id="neu" data-pebs-ak title="Aktualisieren" aria-label="Aktualisieren"><ha-icon icon="mdi:refresh"></ha-icon></button></div>
        <div class="reiter" id="rt" role="group" aria-label="Ansicht"></div>
        <div id="info" class="hin">Daten werden geladen …</div>
        <div class="ansicht" data-a="ueber"><section><h2><ha-icon icon="mdi:swap-horizontal-circle-outline"></ha-icon>Zuletzt gewechselt</h2><div class="raster" id="wechsel"></div></section>
        <section><h2><ha-icon icon="mdi:bell-badge-outline"></ha-icon>Zusammenfassung</h2><div id="held"></div><div class="zwei" id="zwei"></div><div class="raster" id="kenn"></div></section>
        <section><h2><ha-icon icon="mdi:lightbulb-on-outline"></ha-icon>Das fällt auf</h2><div id="text"></div></section></div>
        <section class="ansicht" data-a="dia" hidden><div id="dia"></div></section>
        <section class="karte liste" data-a="liste" hidden><div class="werk"><div class="such"><input id="such" type="text" placeholder="Suchen, z. B. Verschluss oder 51001" aria-label="Meldungen durchsuchen"><button id="weg" hidden aria-label="Suche löschen">✕</button></div></div>
          <div class="chips" id="gr" role="group" aria-label="Art" style="margin-bottom:8px"></div><div class="hin" id="treffer"></div>
          <table><thead><tr><th><button data-s="t"></button></th><th class="ar"><button data-s="g"></button></th><th><button data-s="titel"></button></th></tr></thead><tbody id="zeilen"></tbody></table>
          <div style="text-align:center;padding:12px"><button id="mehr" hidden>Mehr anzeigen</button></div></section>
        </div><div class="tip" hidden></div>`;
      const w = this.shadowRoot;
      PebsKlappen.anbinden(w); this._plZeichnen();
      this._chips("#zr", this._zeitraeume(), () => this._zeitraum, (v) => { this._zeitraum = v; this._anzahl = 50; this._alles(); });
      this._chips("#rt", [["ueber", "Übersicht", "mdi:view-dashboard-outline"], ["dia", "Diagramme", "mdi:chart-bar"], ["liste", "Liste", "mdi:format-list-bulleted"]], () => this._ansicht, (v) => { this._ansicht = v; this._tipWeg(); w.querySelectorAll("[data-a]").forEach((x) => (x.hidden = x.dataset.a !== v)); });
      this._chips("#gr", [["alle", "Alle"], ...Object.entries(GRUPPEN).map(([k, v]) => [k, v[0]])], () => this._gruppe, (v) => { this._gruppe = v; this._anzahl = 50; this._tabelle(); });
      this.$("#neu").onclick = (e) => PebsAktualisieren.anbinden(this.shadowRoot).aktualisieren(e.currentTarget, () => this._laden(true));
      const such = this.$("#such"), weg = this.$("#weg");
      such.oninput = () => { this._suche = such.value.trim().toLowerCase(); weg.hidden = !such.value; this._anzahl = 50; this._tabelle(); };
      weg.onclick = () => { such.value = ""; such.oninput(); such.focus(); };
      this.$("#mehr").onclick = () => { this._anzahl += 100; this._tabelle(); };
      w.querySelectorAll("th button").forEach((b) => (b.onclick = () => {
        const s = b.dataset.s; this._sort = this._sort[0] === s ? [s, -this._sort[1]] : [s, s === "t" ? -1 : 1]; this._tabelle();
      }));
      const zeig = (e) => this._tip(e);
      this.$("#dia").addEventListener("pointermove", zeig); this.$("#dia").addEventListener("pointerdown", zeig);
      this.$("#dia").addEventListener("pointerleave", () => this._tipWeg());
      this.$("#dia").addEventListener("toggle", (e) => { const n = e.target.dataset?.g; if (n) this._zu[e.target.open ? "delete" : "add"](n); }, true);
      window.addEventListener("scroll", () => this._tipWeg(), { passive: true, capture: true });
    }
    _chips(sel, werte, akt, setzen) {
      const el = this.$(sel);
      el.innerHTML = werte.map(([k, n, i]) => `<button data-v="${k}" aria-pressed="${akt() === k}">${i ? `<ha-icon icon="${i}"></ha-icon>` : ""}${esc(n)}</button>`).join("");
      el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; setzen(b.dataset.v); el.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === akt())); };
    }
    _tip(e) {
      const t = e.composedPath()[0], tip = this.$(".tip");
      this.shadowRoot.querySelectorAll(".treff.an").forEach((x) => x.classList.remove("an"));
      if (!t?.dataset?.tip) return this._tipWeg();
      t.classList.add("an"); tip.innerHTML = t.dataset.tip; tip.hidden = false;
      const b = tip.getBoundingClientRect();
      tip.style.left = Math.max(6, Math.min(innerWidth - b.width - 6, e.clientX - b.width / 2)) + "px";
      tip.style.top = Math.max(6, e.clientY - b.height - 16) + "px";
    }
    _tipWeg() { const t = this.$(".tip"); if (t) t.hidden = true; }

    // ---------------------------------------------------------------- Daten
    // Rückgabe für den Knopf: true = aktualisiert, sonst der Grund. Von selbst geladen dreht sich der Knopf ebenso.
    async _laden(vonHand) {
      if (this._laeuft) return this._laeuft;
      this._laeuft = this._holen();
      const knopf = this.$("#neu"); if (!vonHand) knopf.setAttribute("data-pebs-ak", "laeuft");
      try { return await this._laeuft; } finally { this._laeuft = null; knopf.setAttribute("data-pebs-ak", ""); }
    }
    async _holen() {
      try {
        const [r, stat] = await Promise.all([
          this._hass.callWS({ type: "call_service", domain: "yourloops", service: "meldungen", service_data: {}, return_response: true }),
          this._hass.callWS({ type: "recorder/statistics_during_period", start_time: "2020-01-01T00:00:00Z", period: "day", types: ["mean"], statistic_ids: ["yourloops:zeit_im_ziel", "yourloops:zeit_unter_70"] }).catch(() => null),
          new Promise((ok) => setTimeout(ok, 600)),
        ]);
        this._daten = r.response; this._stat = stat; this._aufbereiten(); this.$("#info").classList.remove("karte", "fehler"); this.$("#stand").textContent = pebsStand(Date.now()); this._alles();
        return true;
      } catch (err) {
        const i = this.$("#info"); i.classList.add("karte", "fehler");
        i.textContent = "Die Meldungen konnten nicht geladen werden: " + (err?.message || err) + (this._e ? " – angezeigt wird der letzte Stand." : "");
        return String(err?.message || err);
      }
    }
    _lokal(ms) {
      this._fmt ??= new Intl.DateTimeFormat("en-CA", { timeZone: this._daten.zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      const p = Object.fromEntries(this._fmt.formatToParts(ms).map((x) => [x.type, +x.value]));
      const tag = Math.round(Date.UTC(p.year, p.month - 1, p.day) / TAGMS);
      return { ...p, tag, wt: (tag + 3) % 7 };
    }
    _dat(ms, zeit = true) { const l = this._lokal(ms), z = (n) => String(n).padStart(2, "0"); return `${z(l.day)}.${z(l.month)}.${l.year}` + (zeit ? ` ${z(l.hour)}:${z(l.minute)}` : ""); }
    _tagDat(tag) { const d = new Date(tag * TAGMS); return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.`; }
    _aufbereiten() {
      const codes = this._daten.codes || {};
      this._e = this._daten.eintraege.map((e) => {
        const ms = Date.parse(e.t), x = { ...e, ms, l: this._lokal(ms), g: "sonst", titel: "", det: "" };
        if (e.k === "alarm") {
          const c = codes[e.code];
          x.g = e.typ === "Hypoglycemia" ? "hypo" : e.typ === "Hyperglycemia" ? "hyper" : "geraet";
          x.titel = c?.titel || e.text;
          x.det = [c?.text, `${e.stufe === "alarm" ? "Alarm" : e.stufe === "alert" ? "Warnung" : "Meldung"} ${e.code}`, e.quittiert === "acknowledged" ? "bestätigt" : "nicht bestätigt"].filter(Boolean).join(" · ");
        } else if (e.k === "reservoir") { x.g = "wechsel"; x.titel = "Reservoir gewechselt"; }
        else if (e.k === "prime") { x.g = "wechsel"; x.titel = e.ziel === "cannula" ? "Katheter gewechselt" : "Schlauch befüllt"; x.det = e.vol != null ? `${zahl(e.vol, 1)} IE befüllt` : ""; }
        else if (e.k === "warmup") { x.g = "wechsel"; x.titel = "Sensor gestartet"; x.det = e.modell ? "Dexcom " + e.modell : ""; }
        else if (e.k === "transmitter") { x.g = "wechsel"; x.titel = "Transmitter gewechselt"; x.det = `${e.kennung || ""}${e.geschaetzt ? " · Zeitpunkt geschätzt" : ""}`; }
        else if (e.k === "kh_extra") {
          x.g = "kh"; x.empf = e.art === "auto" || e.art === "hybrid"; x.titel = `${zahl(e.kh)} g Notfall-KH`;
          x.det = e.art === "auto" ? "vom System empfohlen und bestätigt" : e.art === "hybrid" ? `vom System empfohlen${e.empf != null ? `: ${zahl(e.empf)} g` : ""}, Menge geändert` : "selbst eingetragen";
        } else if (e.k === "modus") { x.g = "modus"; x.titel = MODI[e.art] || e.art; const m = e.ende ? Math.round((Date.parse(e.ende) - ms) / 6e4) : null; x.det = m == null ? "" : m < 1 ? "unter 1 Minute" : m < 90 ? `${m} Minuten` : `${zahl(m / 60, 1)} Stunden`; }
        else if (e.k === "einstellung") { x.g = "einstellung"; x.titel = `${e.name}: ${e.alt} → ${e.neu}${e.einheit ? " " + e.einheit : ""}`; }
        else if (e.k === "aktivitaet") { x.titel = "Sport angekündigt"; x.det = [STUFE[e.stufe], e.min ? `${e.min} Minuten` : ""].filter(Boolean).join(" · "); }
        else if (e.k === "bz") { x.titel = `Blutzucker gemessen: ${e.wert} mg/dL`; }
        else if (e.k === "spuelung") { x.titel = "Schlauch gespült"; x.det = e.vol != null ? `${zahl(e.vol, 1)} IE` : ""; }
        x.text = `${this._dat(ms)} ${GRUPPEN[x.g][0]} ${x.titel} ${x.det} ${e.code || ""}`.toLowerCase();
        return x;
      });
      const ab = (f, h) => { const a = []; [...this._e].reverse().filter(f).forEach((e) => { if (!a.length || e.ms - a[a.length - 1].ms > h * STD) a.push(e); }); return a; };
      this._w = {
        reservoir: ab((e) => e.k === "reservoir", 1), katheter: ab((e) => e.k === "prime" && e.ziel === "cannula", 1),
        sensor: ab((e) => e.k === "warmup", 3), transmitter: ab((e) => e.k === "transmitter", 0), batterie: ab((e) => e.code === "51001", 12),
      };
      // Datenbeginn laut YourLoops, aber nicht vor dem ersten echten Eintrag (davor war das System nicht in Betrieb)
      const erster = this._e.filter((e) => e.k !== "einstellung").at(-1)?.ms ?? Date.now();
      this._beginn = Math.max(Date.parse(this._daten.daten_seit || "") || 0, erster);
    }
    _zeitraeume() {
      const d = new Date(), q = Math.floor(d.getMonth() / 3), v = (q + 3) % 4;
      return [["30", "30 Tage"], ["90", "90 Tage"], ["q0", `Q${q + 1} (laufend)`], ["q1", `Q${v + 1}${q ? "" : " " + (d.getFullYear() - 1)} (letztes)`], ["alle", "Alles"]];
    }
    _grenzen() {
      const j = Date.now(), d = new Date(), q = new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
      const z = this._zeitraum;
      let von = 0, bis = j;
      if (z === "q0") von = +q;
      else if (z === "q1") { von = +new Date(q.getFullYear(), q.getMonth() - 3, 1); bis = +q; }
      else if (z !== "alle") von = j - Number(z) * TAGMS;
      const soll = von; von = Math.max(von, this._beginn);
      return { von, bis: Math.max(bis, von), luecke: z !== "alle" && this._beginn - soll > TAGMS };
    }
    _abstaende(liste, z) {
      const a = [];
      for (let i = 1; i < liste.length; i++) if (liste[i].ms >= z.von && liste[i].ms < z.bis) a.push({ e: liste[i], tage: (liste[i].ms - liste[i - 1].ms) / TAGMS });
      return { n: liste.filter((e) => e.ms >= z.von && e.ms < z.bis).length, a, mittel: a.length ? a.reduce((s, x) => s + x.tage, 0) / a.length : null };
    }

    // ---------------------------------------------------------------- Anzeige
    _alles() {
      if (!this._e) return;
      const z = (this._z = this._grenzen()), tage = Math.max((z.bis - z.von) / TAGMS, 1 / 24);
      const im = (this._im = this._e.filter((e) => e.ms >= z.von && e.ms < z.bis));
      const offen = this._daten.tage_offen;
      this.$("#info").innerHTML = z.bis - z.von < STD ? `Für diesen Zeitraum gibt es keine Daten (Einträge gibt es ab ${this._dat(this._beginn, false)}).`
        : `${this._dat(z.von, false)} bis ${this._dat(z.bis - 1, false)}, ${zahl(tage)} Tage.` + (z.luecke ? ` <b>Der Zeitraum ist nicht vollständig</b>, Einträge gibt es erst ab ${this._dat(this._beginn, false)}.` : "") + (offen ? ` Ältere Tage werden noch nachgeladen (${offen} offen).` : "");
      this._fuss = `${this._e.length} Einträge · letzte Daten ${this._daten.letzte_daten ? this._dat(Date.parse(this._daten.letzte_daten)) : "–"}`;
      this._plZeichnen();
      this._wechsel(z); this._kennzahlen(im, z, tage); this._diagramme(im, z, tage); this._tabelle();
    }
    _vor(ms) { const h = (Date.now() - ms) / STD; return h < 1 ? "gerade eben" : h < 48 ? `vor ${Math.round(h)} Std.` : `vor ${Math.floor(h / 24)} Tagen`; }
    _wechsel(z) {
      const k = (icon, name, liste, o = {}) => {
        const l = liste[liste.length - 1], s = this._abstaende(liste, z), einh = o.einh || ["Wechsel", "Wechsel"], her = l ? (Date.now() - l.ms) / TAGMS : 0;
        const voll = o.ende ? (o.ende - l?.ms) / TAGMS : s.mittel, ueber = !o.ende && s.mittel && her > s.mittel * 1.1;
        const bar = l && voll > 0 ? `<div class="bar"><i style="width:${Math.min(100, (her / voll) * 100).toFixed(1)}%"></i></div><div class="bu"><span>${zahl(her, 1)} Tage</span><span>${o.ende ? "bis " + this._dat(o.ende, false) : `Ø alle ${zahl(s.mittel, 1)} Tage`}</span></div>` : "";
        const mc = [`${s.n} ${einh[s.n === 1 ? 0 : 1]} im Zeitraum`, ...(o.chips || [])].map((x) => `<span>${x}</span>`).join("");
        return `<div class="karte k" style="--f:${ueber ? "var(--s2)" : o.farbe || "#1c8f86"}"><div class="n"><span class="bi"><ha-icon icon="${icon}"></ha-icon></span>${name}</div><div class="w">${l ? (l.geschaetzt ? "ca. " : "") + this._dat(l.ms, false) : "–"}</div><div class="z">${l ? `<span class="vor">${this._vor(l.ms)}</span>${l.geschaetzt ? "" : ` ${this._dat(l.ms).slice(11)} Uhr`}` : "noch keine Daten"}</div>${bar}<div class="mc">${mc}</div></div>`;
      };
      const t = this._w.transmitter[this._w.transmitter.length - 1];
      const ende = Date.parse(this._hass.states["sensor.yourloops_transmitter_ende"]?.state || "") || Date.parse(t?.ende || "") || 0;
      this.$("#wechsel").innerHTML = k("mdi:cup-water", "Reservoir", this._w.reservoir) + k("mdi:needle", "Katheter", this._w.katheter) + k("mdi:access-point", "Dexcom-Sensor", this._w.sensor)
        + k("mdi:radio-tower", "Transmitter", this._w.transmitter, { ende, chips: t?.kennung ? [esc(t.kennung)] : [] })
        + k("mdi:battery-alert-variant-outline", "Pumpenbatterie leer gemeldet", this._w.batterie, { farbe: "#8e63c7", einh: ["Meldung", "Meldungen"], chips: ["Wechsel wird nicht gemeldet"] });
    }
    _kennzahlen(im, z, tage) {
      const g = (n) => im.filter((e) => e.g === n), alarme = im.filter((e) => e.k === "alarm"), kh = g("kh"), empf = kh.filter((e) => e.empf);
      const hypo = g("hypo"), hyper = g("hyper"), geraet = g("geraet");
      const code = (c) => alarme.filter((e) => e.code === c).length, sum = (a) => a.reduce((s, e) => s + e.kh, 0);
      const k = (icon, farbe, n, w, chips, mehr = "") => `<div class="karte k" style="--f:${farbe}"><div class="n"><span class="bi"><ha-icon icon="${icon}"></ha-icon></span>${n}</div><div class="w">${w}</div>${mehr}<div class="mc">${chips.filter(Boolean).map((x) => `<span>${x}</span>`).join("")}</div></div>`;
      const mal = (n, t) => (n ? `${n}× ${t}` : "");
      const mitTag = new Set(alarme.map((e) => e.l.tag)), ersterT = this._lokal(z.von).tag, letzterT = this._lokal(z.bis - 1).tag;
      let frei = 0, serie = 0, max = 0; for (let t = ersterT; t <= letzterT; t++) { if (mitTag.has(t)) serie = 0; else { frei++; max = Math.max(max, ++serie); } }
      const nacht = hypo.filter((e) => e.l.hour < 6).length;
      const uhr = (a) => { const c = Array(8).fill(0); a.forEach((e) => c[Math.floor(e.l.hour / 3)]++); const m = Math.max(1, ...c); return `<div class="uhr" role="img" aria-label="Verteilung über den Tag">${c.map((n) => `<div class="${n === m && a.length ? "m" : ""}">${n || ""}<i style="height:${((n / m) * 52).toFixed(0)}px"></i></div>`).join("")}</div><div class="ut">${c.map((_, i) => `<span>${i * 3}–${i * 3 + 3}</span>`).join("")}</div>`; };

      // Vergleich mit dem gleich langen Zeitraum davor
      const lang = z.bis - z.von, vv = z.von - lang; let vergleich = "";
      if (vv >= this._beginn) { const v = this._e.filter((e) => e.k === "alarm" && e.ms >= vv && e.ms < z.von).length, d = alarme.length - v; vergleich = `<em><ha-icon icon="${d > 0 ? "mdi:trending-up" : d < 0 ? "mdi:trending-down" : "mdi:trending-neutral"}"></ha-icon>${d === 0 ? "gleich viele wie" : `${Math.abs(d)} ${d > 0 ? "mehr" : "weniger"} als`} in den ${zahl(tage)} Tagen davor (${v})</em>`; }
      const teile = [["--s1", "Unterzucker", hypo.length], ["--s2", "Hoher Zucker", hyper.length], ["--s3", "Gerät", geraet.length]].filter((t) => t[2]);
      this.$("#held").innerHTML = `<div class="held"><div class="deko"><ha-icon icon="mdi:bell-ring-outline"></ha-icon></div><div class="hz"><div><b>${alarme.length}</b> <span>Alarme und Warnungen</span></div><em><ha-icon icon="mdi:calendar-today"></ha-icon>${zahl(alarme.length / tage, 1)} pro Tag</em>${vergleich}</div>`
        + (teile.length ? `<div class="hs">${teile.map((t) => `<i style="flex:${t[2]} 0 0;background:var(${t[0]})"></i>`).join("")}</div><div class="hl">${teile.map((t) => `<span><i style="background:var(${t[0]})"></i>${t[1]} <b>${t[2]}</b></span>`).join("")}</div>` : "") + "</div>";
      this.$("#zwei").innerHTML = k("mdi:arrow-down-bold", "var(--s1)", "Unterzucker", hypo.length, [mal(code("12000") + code("24000"), "„akut“ oder „lange niedrig“"), mal(nacht, "zwischen 0 und 6 Uhr")], uhr(hypo))
        + k("mdi:arrow-up-bold", "var(--s2)", "Hoher Zucker", hyper.length, [mal(code("20102"), "rascher Anstieg"), mal(code("15000"), "lange sehr hoch")], uhr(hyper));
      this.$("#kenn").innerHTML = k("mdi:cellphone-cog", "var(--s3)", "Gerätemeldungen", geraet.length, [mal(code("51004"), "Verschluss"), mal(code("51002"), "Reservoir leer"), mal(code("51001"), "Batterie leer")])
        + k("mdi:candy-outline", "#d0568f", "KH bei Unterzucker empfohlen", empf.length, [`${zahl(sum(empf))} g bestätigt`, empf.length ? `Ø ${zahl(sum(empf) / empf.length)} g` : "", mal(empf.filter((e) => e.art === "hybrid").length, "Menge geändert")])
        + k("mdi:hand-back-right-outline", "#8e63c7", "KH selbst eingetragen", kh.length - empf.length, [`${zahl(sum(kh) - sum(empf))} g ohne Empfehlung`])
        + k("mdi:star-outline", "#c79200", "Tage ohne Meldung", frei, [`längste Serie: ${max} ${max === 1 ? "Tag" : "Tage"}`]);

      const s = [], meist = (a, f, n) => { const c = Array(n).fill(0); a.forEach((e) => c[f(e)]++); const m = Math.max(...c); return m > 1 ? [c.indexOf(m), m] : null; };
      const m = (icon, farbe, titel, text) => s.push(`<div style="--f:${farbe}"><span class="bi"><ha-icon icon="${icon}"></ha-icon></span><div><h3>${titel}</h3>${text}</div></div>`);
      const r = this._abstaende(this._w.reservoir, z), se = this._abstaende(this._w.sensor, z);
      const hh = meist(hypo, (e) => Math.floor(e.l.hour / 3), 8); if (hh) m("mdi:clock-alert-outline", "var(--s1)", `Unterzucker oft ${hh[0] * 3}–${hh[0] * 3 + 3} Uhr`, `Dort kamen die meisten Meldungen: <b>${hh[1]} von ${hypo.length}</b>.`);
      const yh = meist(hyper, (e) => Math.floor(e.l.hour / 3), 8); if (yh) m("mdi:clock-alert-outline", "var(--s2)", `Hoher Zucker oft ${yh[0] * 3}–${yh[0] * 3 + 3} Uhr`, `Dort kamen die meisten Meldungen: <b>${yh[1]} von ${hyper.length}</b>.`);
      if (empf.length) m("mdi:candy-outline", "#d0568f", `KH-Empfehlung etwa alle ${zahl(tage / empf.length, 1)} Tage`, `Das System hat bei Unterzucker <b>${empf.length}-mal</b> KH empfohlen.`);
      if (r.mittel) m("mdi:cup-water", "#1c8f86", `Reservoir alle ${zahl(r.mittel, 1)} Tage`, `<b>${r.n}-mal</b> gewechselt, kürzester Abstand ${zahl(Math.min(...r.a.map((x) => x.tage)), 1)}, längster ${zahl(Math.max(...r.a.map((x) => x.tage)), 1)} Tage.`);
      if (se.n) { const kurz = se.a.filter((x) => x.tage < 9.5).length; m("mdi:access-point", "#1c8f86", se.mittel ? `Sensor alle ${zahl(se.mittel, 1)} Tage` : "Dexcom-Sensor", `<b>${se.n} ${se.n === 1 ? "Sensor" : "Sensoren"}</b> gestartet${kurz ? `. Bei ${kurz} ${kurz === 1 ? "Wechsel" : "Wechseln"} lief der vorige weniger als 9,5 Tage` : ""}.`); }
      this.$("#text").innerHTML = s.length ? `<div class="merk">${s.join("")}</div>` : `<span class="hin">Für diesen Zeitraum gibt es nichts zusammenzufassen.</span>`;
    }

    // ---------------------------------------------------------------- Diagramme
    _saeulen(gruppen, reihen, o = {}) {
      const B = this._breite, H = 200, L = 30, U = 22, O = 12, bw = (B - L) / gruppen.length, dicke = Math.min(28, Math.max(2, bw - 2));
      const max = Math.max(o.max || (o.min < 1 ? o.min : 1), o.linie || 0, ...gruppen.map((g) => g.w.reduce((a, b) => a + b, 0)));
      const roh = max / 4, p10 = 10 ** Math.floor(Math.log10(roh)), schritt = Math.max(o.min || 1, [1, 2, 5, 10].find((x) => x * p10 >= roh) * p10), top = Math.ceil(max / schritt - 1e-9) * schritt;
      const y = (v) => O + (H - O - U) * (1 - v / top);
      let s = "";
      for (let v = 0; v <= top + 1e-9; v += schritt) s += `<line class="gitter" x1="${L}" x2="${B}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 5}" y="${y(v) + 4}" text-anchor="end">${zahl(v, schritt < 1 ? 1 : 0)}</text>`;
      const jede = Math.ceil(gruppen.length / (o.marken || (B < 420 ? 6 : 8)));
      gruppen.forEach((g, i) => {
        const x = L + i * bw + (bw - dicke) / 2; let u = 0; const oben = g.w.reduce((m, v, j) => (v > 0 ? j : m), -1);
        g.w.forEach((v, j) => {
          if (!v) return;
          const y1 = y(u + v), y0 = y(u) - (u ? 2 : 0), h = Math.max(1, y0 - y1), r = j === oben ? Math.min(4, dicke / 2, h) : 0; u += v;
          s += `<path fill="var(${reihen[j][2]})" d="M${x} ${y1 + h}V${y1 + r}q0 ${-r} ${r} ${-r}H${x + dicke - r}q${r} 0 ${r} ${r}V${y1 + h}z"/>`;
        });
        if (i % jede === 0) s += `<text x="${L + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(g.n)}</text>`;
      });
      if (o.linie) s += `<line class="mittel" x1="${L}" x2="${B}" y1="${y(o.linie)}" y2="${y(o.linie)}"/>`;
      gruppen.forEach((g, i) => { const tip = `<b>${esc(g.lang || g.n)}</b><br>` + (g.tip || reihen.map((r, j) => `${esc(r[1])}: ${zahl(g.w[j])}`).join("<br>")); s += `<rect class="treff" x="${L + i * bw}" y="${O}" width="${bw}" height="${H - O - U}" data-tip="${esc(tip)}"/>`; });
      return `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(o.name || "")}">${s}</svg>`;
    }
    _balken(werte) {
      const Z = 26, B = this._breite, L = 165, max = Math.max(1, ...werte.map((w) => w[1]));
      return `<svg viewBox="0 0 ${B} ${werte.length * Z}" role="img" aria-label="Häufigste Meldungen">` + werte.map(([n, v, tip, farbe], i) => {
        const b = Math.max(4, ((B - L - 34) * v) / max), y = i * Z + 5;
        return `<text x="${L - 8}" y="${y + 12}" text-anchor="end">${esc(n)}</text><path fill="var(${farbe})" d="M${L} ${y}h${b - 4}q4 0 4 4v8q0 4 -4 4h${-(b - 4)}z"/><text class="wert" x="${L + b + 6}" y="${y + 12}">${v}</text><rect class="treff" x="0" y="${i * Z}" width="${B}" height="${Z}" data-tip="${esc(tip)}"/>`;
      }).join("") + "</svg>";
    }
    _raster(liste, farbe, name) {
      const B = this._breite, L = 26, Z = 26, sp = (B - L) / 8, w = WT.map(() => Array(8).fill(0));
      liste.forEach((e) => w[e.l.wt][Math.floor(e.l.hour / 3)]++);
      const max = Math.max(1, ...w.flat());
      let s = "";
      w.forEach((zeile, i) => {
        s += `<text x="0" y="${i * Z + 17}">${WT[i]}</text>`;
        zeile.forEach((v, j) => {
          const x = L + j * sp;
          s += `<rect x="${x + 1}" y="${i * Z + 1}" width="${sp - 2}" height="${Z - 2}" rx="4" fill="var(${farbe})" fill-opacity="${v ? 0.12 + (0.6 * v) / max : 0.04}"/>` + (v ? `<text class="wert" x="${x + sp / 2}" y="${i * Z + 17}" text-anchor="middle">${v}</text>` : "")
            + `<rect class="treff" x="${x}" y="${i * Z}" width="${sp}" height="${Z}" data-tip="${esc(`<b>${WT[i]}, ${j * 3}–${j * 3 + 3} Uhr</b><br>${v} ${v === 1 ? "Meldung" : "Meldungen"}`)}"/>`;
        });
      });
      for (let j = 0; j < 8; j++) s += `<text x="${L + j * sp + sp / 2}" y="${7 * Z + 14}" text-anchor="middle">${j * 3}–${j * 3 + 3}</text>`;
      return `<svg viewBox="0 0 ${B} ${7 * Z + 20}" role="img" aria-label="${esc(name)}">${s}</svg>`;
    }
    /* Meldungen je Tag Tragezeit, aufgeteilt nach dem Alter von Sensor oder Reservoir (Stufen in Tagen) */
    _alter(starts, alarme, z, breite, anzahl, idx, namen) {
      const g = namen.map((n) => ({ ...n, w: [0, 0, 0], zeit: 0, c: [0, 0, 0] })), j = Date.now();
      starts.forEach((s, i) => {
        const ende = starts[i + 1]?.ms ?? j;
        for (let n = 0; n < anzahl; n++) {
          const a = Math.max(s.ms + n * breite * TAGMS, z.von), b = Math.min(s.ms + (n + 1) * breite * TAGMS, ende, z.bis);
          if (b > a) g[n].zeit += (b - a) / TAGMS;
        }
      });
      alarme.forEach((e) => {
        const s = starts.filter((x) => x.ms <= e.ms).at(-1); if (!s) return;
        const n = Math.floor((e.ms - s.ms) / TAGMS / breite); if (n < anzahl) g[n].c[idx(e)]++;
      });
      return g.map((x) => {
        const genug = x.zeit >= 1, w = x.c.map((c) => (genug ? c / x.zeit : 0));
        return { n: x.n, lang: x.lang, w, tip: genug ? REIHEN.map((r, i) => `${r[1]}: ${zahl(w[i], 1)} pro Tag (${x.c[i]}×)`).join("<br>") + `<br>aus ${zahl(x.zeit, 1)} Tagen` : "zu wenig Daten" };
      });
    }
    _diagramme(im, z, tage) {
      const leg = (r) => (r.length < 2 ? "" : `<div class="leg">${r.map((x) => `<span><i style="background:var(${x[2]})"></i>${x[1]}</span>`).join("")}</div>`);
      const karte = (t, u, r, svg, leer) => `<div class="karte"><h3>${t}</h3><p class="unter">${u}</p>${leer ? '<span class="hin">Keine Einträge im Zeitraum.</span>' : leg(r) + svg}</div>`;
      const al = im.filter((e) => e.k === "alarm"), kh = im.filter((e) => e.g === "kh");
      const t0 = this._lokal(z.von).tag, t1 = this._lokal(z.bis - 1).tag, woche = tage > 35, start = woche ? t0 - ((t0 + 3) % 7) : t0, br = woche ? 7 : 1;
      const zeit = (liste, reihen, f) => { const g = []; for (let t = start; t <= t1; t += br) g.push({ n: this._tagDat(t), lang: woche ? `Woche ${this._tagDat(t)}–${this._tagDat(t + 6)}` : this._tagDat(t), w: reihen.map(() => 0) }); liste.forEach((e) => { const i = g[Math.floor((e.l.tag - start) / br)], j = f(e); if (i && j >= 0) i.w[j]++; }); return g; };
      const idx = (e) => REIHEN.findIndex((r) => r[0] === e.g);
      const std = [...Array(24)].map((_, h) => ({ n: String(h), lang: `${h}–${h + 1} Uhr`, w: [0, 0, 0] })); al.forEach((e) => std[e.l.hour].w[idx(e)]++);
      const wt = WT.map((n) => ({ n, w: [0, 0, 0] })); al.forEach((e) => wt[e.l.wt].w[idx(e)]++);
      const arten = {}; al.forEach((e) => { (arten[e.titel] ??= { n: 0, e }).n++; });
      const hf = Object.entries(arten).sort((a, b) => b[1].n - a[1].n).map(([t, a]) => [t, a.n, `<b>${esc(t)}</b> (${esc(a.e.code)})<br>${a.n}×`, REIHEN[idx(a.e)][2]]);
      const KH = [["e", "empfohlen", "--s1"], ["s", "selbst eingetragen", "--s2"]];
      const lauf = (liste, name) => { const s = this._abstaende(liste, z), r = [["t", "Tage", "--s1"]]; return [s, this._saeulen(s.a.map((x) => ({ n: this._tagDat(x.e.l.tag), w: [x.tage], lang: `Wechsel am ${this._dat(x.e.ms)}`, tip: `nach ${zahl(x.tage, 1)} Tagen` })), r, { linie: s.mittel, name })]; };
      const [rs, rsvg] = lauf(this._w.reservoir, "Abstand der Reservoirwechsel"), [ss, ssvg] = lauf(this._w.sensor, "Abstand der Sensorwechsel");
      const je = woche ? "pro Woche" : "pro Tag";

      // Monate: immer alle Daten, als Schnitt pro Tag
      const monate = new Map(), jetzt = Date.now();
      for (let t = this._lokal(this._beginn).tag; t <= this._lokal(jetzt).tag; t++) {
        const d = new Date(t * TAGMS), n = d.getUTCFullYear() * 12 + d.getUTCMonth(); monate.set(n, (monate.get(n) || 0) + 1);
      }
      const MN = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
      const mon = [...monate].map(([n, tg]) => {
        const c = [0, 0, 0]; this._e.forEach((e) => { if (e.k === "alarm" && e.l.year * 12 + e.l.month - 1 === n) c[idx(e)]++; });
        return { n: MN[n % 12], lang: `${MN[n % 12]} ${Math.floor(n / 12)} (${tg} ${tg === 1 ? "Tag" : "Tage"})`, w: c.map((x) => x / tg), tip: REIHEN.map((r, i) => `${r[1]}: ${zahl(c[i] / tg, 1)} pro Tag (${c[i]}×)`).join("<br>") };
      });
      // Alter von Sensor und Reservoir
      const sTage = this._alter(this._w.sensor, al, z, 1, 10, idx, [...Array(10)].map((_, i) => ({ n: String(i + 1), lang: `Sensortag ${i + 1}` })));
      const rAlter = this._alter(this._w.reservoir, al, z, 0.5, 7, idx, [...Array(7)].map((_, i) => ({ n: `${i * 12}–${i * 12 + 12}`, lang: `${i * 12}–${i * 12 + 12} Std. nach dem Wechsel` })));
      const EIN = [["n", "Anzahl", "--s1"]], je24 = (liste, w) => { const g = [...Array(24)].map((_, h) => ({ n: String(h), lang: `${h}–${h + 1} Uhr`, w: [0], tip: "" })); liste.forEach((e) => g[e.l.hour].w[0]++); g.forEach((x) => (x.tip = `${x.w[0]} ${x.w[0] === 1 ? w[0] : w[1]}`)); return g; };
      const inZ = (l) => l.filter((e) => e.ms >= z.von && e.ms < z.bis), empf = kh.filter((e) => e.empf), rw = inZ(this._w.reservoir);
      // Verschluss: Alter des Katheters
      const vs = al.filter((e) => e.code === "51004").reverse().map((e) => ({ e, k: this._w.katheter.filter((x) => x.ms <= e.ms).at(-1) })).filter((x) => x.k)
        .map(({ e, k }) => ({ n: this._tagDat(e.l.tag), w: [(e.ms - k.ms) / TAGMS], lang: `Verschluss am ${this._dat(e.ms)}`, tip: `Katheter war ${zahl((e.ms - k.ms) / STD)} Std. alt` }));
      // KH-Mengen
      const mg = new Map(); empf.forEach((e) => mg.set(e.kh, (mg.get(e.kh) || 0) + 1));
      const mengen = [...mg].sort((a, b) => a[0] - b[0]).map(([g, n]) => ({ n: `${zahl(g)} g`, w: [n], tip: `${n}× ${zahl(g)} g` }));
      // Was kam in den 3 Stunden nach Notfall-KH? (KH innerhalb einer Stunde = ein Ereignis)
      const kpl = []; [...kh].reverse().forEach((e) => { if (e.ms + 3 * STD <= Math.min(z.bis, jetzt) && (!kpl.length || e.ms - kpl.at(-1).ms > STD)) kpl.push(e); });
      const danach = (e, g, ab) => this._e.some((x) => x.k === "alarm" && x.g === g && x.ms > e.ms + ab && x.ms <= e.ms + 3 * STD);
      const nk = kpl.map((e) => [danach(e, "hyper", 0), danach(e, "hypo", STD / 2)]), pz = (n) => `${n} von ${kpl.length} (${zahl((100 * n) / Math.max(1, kpl.length))} %)`;
      const nb = [["Hoher Zucker / Anstieg", nk.filter((x) => x[0]).length, "--s2"], ["Erneut Unterzucker", nk.filter((x) => x[1]).length, "--s1"], ["Keine solche Meldung", nk.filter((x) => !x[0] && !x[1]).length, "--s0"]].map(([n, v, c]) => [n, v, `<b>${n}</b><br>${pz(v)}`, c]);
      // Zielbereich je Wochentag aus den Tageswerten
      const ZB = [["u", "unter 70", "--s1"], ["z", "70–180", "--s0"], ["h", "über 180", "--s2"]], zt = WT.map(() => [0, 0, 0]);
      const tief = new Map((this._stat?.["yourloops:zeit_unter_70"] || []).map((x) => [+new Date(x.start), x.mean]));
      (this._stat?.["yourloops:zeit_im_ziel"] || []).forEach((x) => { const ms = +new Date(x.start), u = tief.get(ms); if (ms < z.von - TAGMS || ms >= z.bis || u == null || x.mean == null) return; const t = zt[this._lokal(ms + 12 * STD).wt]; t[0] += u; t[1] += x.mean; t[2]++; });
      const zb = zt.map((t, i) => { const u = t[0] / (t[2] || 1), m = t[1] / (t[2] || 1), h = t[2] ? Math.max(0, 100 - u - m) : 0; return { n: WT[i], w: [u, m, h], tip: t[2] ? `unter 70: ${zahl(u, 1)} %<br>70–180: ${zahl(m, 1)} %<br>über 180: ${zahl(h, 1)} %<br>aus ${t[2]} Tagen` : "keine Tageswerte" }; });

      const hypo = al.filter((e) => e.g === "hypo"), hyper = al.filter((e) => e.g === "hyper"), S = (g, reihen, o) => this._saeulen(g, reihen, o);
      const gruppen = [
        ["verlauf", "Verlauf", karte("Alarme und Warnungen", je, REIHEN, S(zeit(al, REIHEN, idx), REIHEN, { name: "Alarme " + je }), !al.length)
          + karte("Monate im Vergleich", "Meldungen pro Tag, immer alle Daten", REIHEN, S(mon, REIHEN, { min: 0.5, name: "Alarme pro Tag je Monat", marken: 12 }), !mon.length)
          + karte("Häufigste Meldungen", "Anzahl im Zeitraum", REIHEN, this._balken(hf), !al.length)],
        ["zeit", "Tageszeit und Wochentag", karte("Nach Uhrzeit", "Anzahl je Stunde des Tages", REIHEN, S(std, REIHEN, { name: "Alarme nach Uhrzeit" }), !al.length)
          + karte("Nach Wochentag", "Anzahl im Zeitraum", REIHEN, S(wt, REIHEN, { name: "Alarme nach Wochentag", marken: 7 }), !al.length)
          + karte("Unterzucker: Wochentag und Uhrzeit", "je kräftiger, desto mehr Meldungen", [], this._raster(hypo, "--s1", "Unterzucker nach Wochentag und Uhrzeit"), !hypo.length)
          + karte("Hoher Zucker: Wochentag und Uhrzeit", "je kräftiger, desto mehr Meldungen", [], this._raster(hyper, "--s2", "Hoher Zucker nach Wochentag und Uhrzeit"), !hyper.length)
          + karte("Zielbereich nach Wochentag", "Schnitt der Tageswerte in Prozent", ZB, S(zb, ZB, { max: 100, name: "Zielbereich nach Wochentag", marken: 7 }), !zt.some((t) => t[2]))],
        ["kh", "Notfall-KH", karte("Notfall-KH bei Unterzucker", `Einträge ${je}`, KH, S(zeit(kh, KH, (e) => (e.empf ? 0 : 1)), KH, { name: "Notfall-KH " + je }), !kh.length)
          + karte("KH-Empfehlungen nach Uhrzeit", "Anzahl je Stunde des Tages", [], S(je24(empf, ["Empfehlung", "Empfehlungen"]), EIN, { name: "KH-Empfehlungen nach Uhrzeit" }), !empf.length)
          + karte("Bestätigte Menge", "wie oft welche Menge nach einer Empfehlung", [], S(mengen, EIN, { name: "KH-Mengen", marken: 12 }), !empf.length)
          + karte("In den 3 Stunden nach Notfall-KH", `${kpl.length} Ereignisse, beides zusammen ist möglich`, [], this._balken(nb), !kpl.length)],
        ["technik", "Sensor, Reservoir und Katheter", karte("Meldungen je Sensortag", "pro Tag, nach Alter des Dexcom-Sensors", REIHEN, S(sTage, REIHEN, { min: 0.5, name: "Meldungen je Sensortag", marken: 10 }), !al.length)
          + karte("Meldungen nach Alter des Reservoirs", "pro Tag, Stunden seit dem Wechsel", REIHEN, S(rAlter, REIHEN, { min: 0.5, name: "Meldungen nach Reservoir-Alter", marken: 7 }), !al.length)
          + karte("Verschluss: Alter des Katheters", "Tage seit dem letzten Katheterwechsel", [], S(vs, EIN, { min: 0.5, name: "Katheteralter bei Verschluss" }), !vs.length)
          + karte("Reservoir: Tage bis zum Wechsel", `gestrichelt: Schnitt ${zahl(rs.mittel, 1)} Tage`, [], rsvg, !rs.a.length)
          + karte("Reservoirwechsel nach Uhrzeit", "Anzahl je Stunde des Tages", [], S(je24(rw, ["Wechsel", "Wechsel"]), EIN, { name: "Reservoirwechsel nach Uhrzeit" }), !rw.length)
          + karte("Dexcom-Sensor: Tage bis zum Wechsel", `gestrichelt: Schnitt ${zahl(ss.mittel, 1)} Tage`, [], ssvg, !ss.a.length)],
      ];
      this.$("#dia").innerHTML = gruppen.map(([k, n, h]) => `<details class="gruppe" data-g="${k}" ${this._zu.has(k) ? "" : "open"}><summary><ha-icon icon="${{ verlauf: "mdi:chart-line", zeit: "mdi:clock-outline", kh: "mdi:candy-outline", technik: "mdi:cellphone-cog" }[k]}"></ha-icon>${n}</summary><div class="dia">${h}</div></details>`).join("");
    }

    // ---------------------------------------------------------------- Liste
    _tabelle() {
      if (!this._im) return;
      const [s, r] = this._sort, worte = this._suche.split(/\s+/).filter(Boolean);
      const l = this._im.filter((e) => (this._gruppe === "alle" || e.g === this._gruppe) && worte.every((w) => e.text.includes(w)));
      const w = (e) => (s === "g" ? GRUPPEN[e.g][0] : e.titel);
      l.sort((a, b) => (s === "t" ? r * (a.ms - b.ms) : r * w(a).localeCompare(w(b), "de") || b.ms - a.ms));
      const namen = { t: "Zeit", g: "Art", titel: "Meldung" };
      this.shadowRoot.querySelectorAll("th button").forEach((b) => { const an = b.dataset.s === s; b.textContent = namen[b.dataset.s] + (an ? (r > 0 ? " ▲" : " ▼") : ""); b.parentElement.setAttribute("aria-sort", an ? (r > 0 ? "ascending" : "descending") : "none"); });
      this.$("#treffer").textContent = l.length ? `${l.length} ${l.length === 1 ? "Eintrag" : "Einträge"}` : "Nichts gefunden. Anderen Begriff, eine andere Art oder einen längeren Zeitraum wählen.";
      this.$("#zeilen").innerHTML = l.slice(0, this._anzahl).map((e) => {
        const f = { hypo: "--s1", hyper: "--s2", geraet: "--s3" }[e.g] || "--t2", a = `<span class="art bunt" style="--f:var(${f})"><ha-icon icon="${GRUPPEN[e.g][1]}"></ha-icon>${GRUPPEN[e.g][0]}</span>`, d = this._dat(e.ms);
        return `<tr><td class="zt">${WT[e.l.wt]} ${d.slice(0, 10)}<br>${d.slice(11)}</td><td class="ar">${a}</td><td>${esc(e.titel)}<div class="det"><span class="nurklein">${GRUPPEN[e.g][0]}${e.det ? " · " : ""}</span>${esc(e.det)}</div></td></tr>`;
      }).join("");
      this.$("#mehr").hidden = l.length <= this._anzahl;
    }
  }
  customElements.define(TAG, Karte);
  (window.customCards ||= []).push({ type: TAG, name: "peBs YourLoops Meldungen", description: "Alle DBLG1-Meldungen mit Suche, Wechseln, Statistik und Diagrammen", preview: false });
})();
