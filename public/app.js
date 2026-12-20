/*
 * SmartMill.io – Kundenportal (Prototyp für das Modul Informationsmanagement)
 * Alle Daten sind fiktiv. Jeder Tab ist eine Funktion, die HTML als Text zurückgibt;
 * draw() baut nach jeder Änderung die ganze Seite neu auf.
 */

// ---------- Hilfsfunktionen: Element suchen, Zahlen, Euro und Datum deutsch formatieren ----------
const $ = (s) => document.querySelector(s),
  Z = (n) => (+n).toLocaleString("de-DE"),
  N = (n) => Math.round(n).toLocaleString("de-DE"),
  f = (n) => N(n) + " €",
  D = (d) => new Date(2026, 11, 21 + d).toLocaleDateString("de-DE");
// ---------- Annahmen (Regler im Tab Wirtschaftlichkeit) ----------
// n Maschinen, h Ø Stunden, price Kaufpreis, rate €/h, st Staffelgrenze, rate2 €/h darüber,
// out Ausfallstunden/Jahr, red % verhinderte Ausfälle, db Deckungsbeitrag €/h, zins %, wart % Wartung/Jahr
const P0 = {
    n: 45,
    h: 150,
    price: 250000,
    rate: 20,
    st: 150,
    rate2: 10,
    out: 80,
    red: 60,
    db: 150,
    zins: 5,
    wart: 3.5,
  },
  P = { ...P0 };
// Staffelpreis: bis P.st Stunden je Maschine P.rate, darüber P.rate2
const fee = (h) => Math.min(h, P.st) * P.rate + Math.max(0, h - P.st) * P.rate2,
  feeInv = (y) => (y <= P.st * P.rate ? y / P.rate : P.st + (y - P.st * P.rate) / P.rate2),
  feeTx = (h) =>
    h <= P.st ? `${N(h)} h × ${P.rate} €` : `${P.st} h × ${P.rate} € + ${N(h - P.st)} h × ${P.rate2} €`;
// Annahmen für die Sicht von SmartMill als Anbieter
const PV = { rab: 15, nd: 12, wred: 30, plat: 120 };
// Add-ons im Store (p = Preis je Maschine und Monat, on = aktiv)
const A = [
  {
    n: "KI-Qualitätskontrolle per Kamera",
    p: 199,
    on: 0,
    t: "Kamera erkennt Kratzer und Maßabweichungen am Werkstück.",
  },
  { n: "Energie-Monitoring", p: 49, on: 0, t: "Verbrauch je Maschine und Auftrag, Lastspitzen im Blick." },
  {
    n: "Digitaler Zwilling für Linienplanung",
    p: 149,
    on: 0,
    t: "Umbauten erst virtuell testen, dann real umsetzen.",
  },
];
// Bauteile: [Name, Symptom, Teilekosten €, Stillstandsstunden bei Ausfall]
const C = [
  ["Spindellager", "Vibration 34 % über Normalwert", 18000, 48],
  ["Kühlmittelpumpe", "Temperatur steigt seit 9 Tagen", 3500, 16],
  ["Werkzeugwechsler", "Wechselzeit 18 % über Basiswert", 9000, 30],
  ["Linearführung", "Positionsabweichung über 8 µm", 12000, 40],
  ["Absaugfilter", "Druckverlust durch Frässtaub", 1800, 8],
  ["Kugelgewindetrieb", "Spiel nimmt zu, Rattermarken", 14000, 36],
];
// Zufallsgenerator mit festem Startwert: liefert bei jedem Laden dieselben Daten
function mk(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// ---------- Maschinenpark: 60 Maschinen, angezeigt werden die ersten P.n ----------
const R = mk(42),
  T = ["3-Achs-Fräse", "5-Achs-Fräse", "Dreh-Fräs-Zentrum"],
  H = ["Halle A", "Halle B", "Halle C"];
const M = Array.from({ length: 60 }, (_, i) => ({
  id: "F-" + String(i + 1).padStart(2, "0"),
  t: T[Math.floor(R() * 3)],
  w: H[i % 3],
  f: 0.55 + R() * 0.9,
  o: R(),
  d: Math.round(3 + R() * 37),
  oee: Math.round(89 + R() * 10),
  c: Math.floor(R() * 6),
  dec: 0,
}));
// Wartungsregeln: Warnung, Wartungskosten, Reparatur bei Ausfall, Stillstandskosten, Priorität
const isW = (m) => m.o < 0.33,
  wk = (m) => C[m.c][2] + 380,
  rp = (m) => Math.round(C[m.c][2] * 1.5) + 2500,
  sj = (m) => C[m.c][3] * P.db,
  fc = (m) => rp(m) + sj(m),
  pr = (m) => (m.d <= 7 ? "hoch" : m.d <= 21 ? "mittel" : "niedrig");
// Status einer Maschine: gebucht, KI-Warnung, Stillstand oder läuft
const st = (m) => (m.dec == 1 ? "bk" : isW(m) ? "warn" : m.o > 0.965 ? "stop" : "run"),
  SN = { run: "läuft", warn: "KI-Warnung", bk: "Wartung gebucht", stop: "Stillstand" };
// Zustand der Oberfläche: Tab, gewählte Maschine, Filter, Erklärungen an/aus, aktueller Kunde
let tab = "Übersicht",
  sel = null,
  flt = "alle",
  ex = false,
  cur = 0;
// Kunden (Sicht von SmartMill im Tab Kunden)
const K = [
  {
    name: "Westfalen Präzisionsteile GmbH",
    ort: "Münster",
    n: 45,
    h: 150,
    s: "Aktiv",
    v: "seit 03/2026",
    b: "Automobilzulieferer",
  },
  {
    name: "Schneider Frästechnik e. K.",
    ort: "Meppen",
    n: 15,
    h: 100,
    s: "Aktiv",
    v: "seit 06/2026",
    b: "Lohnfertiger",
  },
  {
    name: "Nordstahl Serienfertigung AG",
    ort: "Bremen",
    n: 48,
    h: 230,
    s: "Aktiv",
    v: "seit 01/2026",
    b: "Serienfertigung",
  },
  {
    name: "Hellmann Werkzeugbau GmbH",
    ort: "Osnabrück",
    n: 22,
    h: 120,
    s: "Pilotprojekt",
    v: "seit 10/2026",
    b: "Werkzeug- und Formenbau",
  },
  {
    name: "Emsland Maschinenbau KG",
    ort: "Lingen",
    n: 30,
    h: 170,
    s: "Aktiv",
    v: "seit 09/2026",
    b: "Maschinenbau",
  },
  {
    name: "Küstenmetall GmbH",
    ort: "Emden",
    n: 12,
    h: 85,
    s: "Angebot",
    v: "Angebot offen",
    b: "Schiffbau-Zulieferer",
  },
];
// Szenario laden: Kunde und Entscheidungen bleiben, nur die Annahmen ändern sich
function sc(o) {
  Object.assign(P, P0, { n: K[cur].n, h: K[cur].h }, o || {});
  sel = null;
  draw();
}
// Kunden wechseln: Annahmen und Entscheidungen zurücksetzen
function sw(i) {
  cur = i;
  Object.assign(P, P0, { n: K[i].n, h: K[i].h });
  M.forEach((m) => (m.dec = 0));
  sel = null;
  draw();
}
// ---------- Kernrechnung: Kauf gegen SmartMill je Maschine und für die ganze Flotte ----------
function calc() {
  const ms = M.slice(0, P.n),
    cap0 = P.price / 120,
    zi = (P.price * 0.5 * P.zins) / 1200,
    wa = (P.price * P.wart) / 1200,
    cap = cap0 + zi + wa,
    db = (P.out * P.db) / 12;
  let buy = 0,
    abo = 0,
    use = 0,
    u = 0;
  for (const m of ms) {
    m.h = Math.round(P.h * m.f);
    m.cb = cap + db;
    m.ca = fee(m.h) + db * (1 - P.red / 100);
    buy += m.cb;
    abo += m.ca;
    use += fee(m.h);
    if (m.ca < m.cb) u++;
  }
  const ad = A.reduce((s, a) => s + a.on * a.p, 0) * P.n,
    hAvg = ms.reduce((s, m) => s + m.h, 0) / ms.length;
  return {
    ms,
    buy,
    abo,
    use,
    ad,
    u,
    hAvg,
    cap,
    cap0,
    zi,
    wa,
    db,
    sav: buy - abo,
    be: feeInv(cap),
    be2: feeInv(cap + (db * P.red) / 100),
  };
}
// ---------- Bausteine für die Tabs ----------
const act = (l) =>
  `<div class="ac"><b>Das kannst du hier tun</b><ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul></div>`;
const hd = (t, s) => `<h1>${t}</h1><p>${s}</p>`;
const kp = (c, full) => {
  const hs = c.ms.reduce((s, m) => s + m.h, 0),
    oee = c.ms.reduce((s, m) => s + m.oee, 0) / c.ms.length;
  return `<div class="kp"><div class="k"><span>Maschinen aktiv</span><b>${c.ms.filter((m) => st(m) != "stop").length} / ${P.n}</b><em>Stillstand: ${c.ms.filter((m) => st(m) == "stop").length}</em></div><div class="k h"><span>OEE (Gesamtanlageneffektivität)</span><b>${oee.toFixed(1).replace(".", ",")} %</b><em>Anteil der Zeit, in der gute Teile entstehen</em></div><div class="k"><span>Betriebsstunden im Monat</span><b>${N(hs)} h</b><em>Spindel unter Last, wird abgerechnet</em></div><div class="k"><span>Rechnung im Monat</span><b>${f(c.use + c.ad)}</b><em>${N(hs)} h, ${P.rate} €/h (ab ${P.st} h: ${P.rate2} €)${c.ad ? " + Add-ons" : ""}</em></div><div class="k h"><span>${c.sav < 0 ? "Mehrkosten gegenüber Kauf" : "Ersparnis gegenüber Kauf"}</span><b class="${c.sav < 0 ? "er" : ""}">${f(Math.abs(c.sav))}</b><em>pro Monat, inkl. weniger Stillstand</em></div></div>`;
};
// ---------- Tab Übersicht ----------
function ov(c) {
  const L = c.ms.filter((m) => flt == "alle" || st(m) == flt),
    m = M.find((x) => x.id == sel);
  const fb = [
    ["alle", "Alle"],
    ["warn", "KI-Warnung"],
    ["stop", "Stillstand"],
    ["bk", "Gebucht"],
  ];
  let d = "Tippe eine Maschine an, um Stunden, OEE und den Rechenweg zu sehen.";
  if (m && M.indexOf(m) < P.n)
    d =
      `<b>${m.id}</b> · ${m.t} · ${m.w} · Status: <b>${SN[st(m)]}</b> · OEE ${m.oee} %<br><b>SmartMill:</b> ${feeTx(m.h)} = ${f(fee(m.h))} + Stillstandsrisiko ${f(c.db * (1 - P.red / 100))} = <b>${f(m.ca)}</b> pro Monat<br><b>Kauf:</b> Abschreibung ${f(c.cap0)} + Zins ${f(c.zi)} + Wartung ${f(c.wa)} + Stillstand ${f(c.db)} = <b>${f(m.cb)}</b> pro Monat<br>Differenz: <span class="${m.cb >= m.ca ? "ok" : "er"}">${f(m.cb - m.ca)} ${m.cb >= m.ca ? "günstiger mit SmartMill" : "günstiger beim Kauf"}</span>` +
      (isW(m)
        ? `<br><span class="er">KI-Warnung:</span> ${C[m.c][0]}, ${C[m.c][1]} (Details im Tab Wartung)${trend(m)}`
        : "");
  return (
    hd("Übersicht · Dezember 2026", K[cur].name + " (fiktiv) · " + P.n + " Maschinen in 3 Hallen") +
    act([
      "Maschinen filtern (Alle, KI-Warnung, Stillstand, Gebucht)",
      "Eine Maschine antippen: Status und Rechenweg erscheinen darunter",
      "Im Menü zu Wartung, Wirtschaftlichkeit, Abrechnung oder Erklärung wechseln",
    ]) +
    kp(c) +
    `<div class="pn"><h2>Maschinenpark</h2><div class="fl"><span>Filter:</span>${fb.map((x) => `<button class="b o s ${flt == x[0] ? "on" : ""}" onclick="flt='${x[0]}';draw()">${x[1]}</button>`).join("")}</div><div class="hl">${H.map(
      (h) =>
        `<div><h3 style="margin-top:0">${h}</h3><div class="g">${L.filter((m) => m.w == h)
          .map(
            (m) =>
              `<button class="t ${st(m)} ${sel == m.id ? "sel" : ""}" onclick="sel='${m.id}';draw()">${m.id}<i>${m.h} h</i></button>`,
          )
          .join("")}</div></div>`,
    ).join(
      "",
    )}</div><p style="font-size:12px;color:var(--mu);margin:10px 0 0">Farbe links: grün läuft · gelb KI-Warnung · blau Wartung gebucht · rot Stillstand. Zahl: Betriebsstunden im Monat.</p><div class="dt">${d}</div></div>` +
    `<details open><summary>So entsteht die Ersparnis der gesamten Flotte</summary><p>Kauf (alle ${P.n} Maschinen): <b>${f(c.buy)}</b> pro Monat · SmartMill: <b>${f(c.abo)}</b> pro Monat (Nutzung ${f(c.use)} + Restrisiko Stillstand ${f(c.abo - c.use)})</p><p>Ersparnis = ${f(c.buy)} − ${f(c.abo)} = <b class="${c.sav < 0 ? "er" : "ok"}">${f(c.sav)}</b> pro Monat, also ${f(c.sav * 12)} pro Jahr. Anfangsinvestition: <b>0 €</b> statt ${f(P.n * P.price)}. Bei ${c.u} von ${P.n} Maschinen ist SmartMill günstiger.</p></details>`
  );
}
// Verlauf des Messwerts der letzten 30 Tage und Prognose bis zum Grenzwert (fiktiv, je Maschine fest)
function trend(m) {
  const g = mk(m.id.charCodeAt(2) * 97 + m.id.charCodeAt(3)),
    cur = 100 - Math.min(48, m.d * 1.25),
    sl = (100 - cur) / m.d,
    X = (t) => 40 + ((t + 30) / (30 + m.d)) * 470,
    Y = (v) => 150 - ((v - 40) / 65) * 130;
  const v0 = cur - Math.min(cur - 46, 30 * sl * 0.9);
  let pts = [];
  for (let t = -30; t <= 0; t++) {
    const q = (t + 30) / 30;
    pts.push([t, t == 0 ? cur : Math.min(cur, v0 + (cur - v0) * Math.pow(q, 1.6) + (g() - 0.5) * 2.4)]);
  }
  const hist = pts.map((p) => X(p[0]) + "," + Y(p[1])).join(" ");
  return `<div class="tr"><svg viewBox="0 0 540 178" role="img" aria-label="Messwert der letzten 30 Tage und Prognose bis zum Grenzwert"><line x1="40" x2="510" y1="${Y(100)}" y2="${Y(100)}" stroke="var(--ed)" stroke-dasharray="5 4"/><text x="44" y="${Y(100) - 6}" font-size="11" fill="var(--er)">Grenzwert (100 %)</text><line x1="${X(0)}" x2="${X(0)}" y1="20" y2="150" stroke="var(--bd)"/><text x="${X(0)}" y="168" text-anchor="middle" font-size="11" fill="var(--mu)">heute</text><text x="${X(-30)}" y="168" text-anchor="start" font-size="11" fill="var(--mu)">vor 30 Tagen</text><text x="${X(m.d)}" y="168" text-anchor="end" font-size="11" fill="var(--er)">in ${m.d} Tagen</text><polyline fill="none" stroke="var(--ac)" stroke-width="2.5" stroke-linejoin="round" points="${hist}"/><line x1="${X(0)}" y1="${Y(cur)}" x2="${X(m.d)}" y2="${Y(100)}" stroke="var(--ac)" stroke-width="2.5" stroke-dasharray="3 5"/><circle cx="${X(m.d)}" cy="${Y(100)}" r="4" fill="var(--ed)"/></svg><small>${C[m.c][0]}: Messwert in % des Grenzwerts. Durchgezogen gemessen, gestrichelt die Prognose der KI. Daraus entsteht die Warnung „Ausfall in ca. ${m.d} Tagen“.</small></div>`;
}
// ---------- Tab Wartung: Termine annehmen oder ablehnen ----------
let openT = new Set();
function dc(id, v) {
  const m = M.find((x) => x.id == id);
  m.dec = m.dec == v ? 0 : v;
  draw();
}
function allAcc() {
  M.slice(0, P.n)
    .filter(isW)
    .forEach((m) => (m.dec = 1));
  draw();
}
function wt(c) {
  const W = c.ms.filter(isW).sort((a, b) => a.d - b.d),
    a = W.filter((m) => m.dec == 1),
    r = W.filter((m) => m.dec == -1),
    o = W.filter((m) => !m.dec),
    sm = (l) => l.reduce((s, m) => s + fc(m), 0),
    sv = (l) => l.reduce((s, m) => s + fc(m) - wk(m), 0);
  return (
    hd(
      "KI-Wartung",
      "Die KI wertet Vibration, Temperatur und Zykluszeiten aus und meldet Verschleiß, bevor die Maschine ausfällt",
    ) +
    act([
      '<b style="display:inline">Termin annehmen:</b> Techniker und Ersatzteil werden gebucht, der Ausfall wird verhindert',
      '<b style="display:inline">Termin ablehnen:</b> Die Maschine läuft weiter, das Ausfallrisiko bleibt offen und wird rot ausgewiesen',
      "Eine Entscheidung lässt sich per Klick auf den aktiven Button zurücknehmen",
      "Alle Termine auf einmal annehmen oder die Demo zurücksetzen",
    ]) +
    `<div class="kp"><div class="k"><span>Warnungen</span><b>${W.length}</b><em>von ${P.n} Maschinen</em></div><div class="k h"><span>Angenommen</span><b>${a.length}</b><em>Vermiedene Kosten: ${f(sv(a))}</em></div><div class="k"><span>Abgelehnt</span><b>${r.length}</b><em>Risiko offen: ${f(sm(r))}</em></div><div class="k"><span>Noch offen</span><b>${o.length}</b><em>Risiko bis Entscheidung: ${f(sm(o))}</em></div></div>
<div class="fl"><button class="b s" onclick="allAcc()">Alle Termine annehmen</button><button class="b o s" onclick="M.forEach(m=>m.dec=0);draw()">Entscheidungen zurücksetzen</button></div>` +
    W.map((m) => {
      const k = C[m.c],
        p = pr(m),
        s =
          m.dec == 1
            ? `<span class="ok">Angenommen:</span> Termin ${D(m.d - 2)} in der Nachtschicht, Techniker und ${k[0]} bestellt. Vermiedene Kosten: ${f(fc(m) - wk(m))}.`
            : m.dec == -1
              ? `<span class="er">Abgelehnt:</span> Ausfall wird für ${D(m.d)} erwartet. Dann entstehen bis zu ${f(fc(m))} Kosten.`
              : `Noch keine Entscheidung. Erwarteter Ausfall: ${D(m.d)}.`;
      return `<div class="wc ${m.dec == 1 ? "dn" : p == "hoch" ? "hoch" : ""}"><div><b>${m.id}</b> · ${m.t} · ${m.w} <span class="tg ${p}">Priorität ${p}</span><br><b>Grund:</b> ${k[0]}, ${k[1]}.<br><b>Wann:</b> Ausfall in ca. ${m.d} Tagen (${D(m.d)}), Wartung empfohlen bis ${D(Math.max(1, m.d - 2))}.<small>Geplante Wartung: <b>${f(wk(m))}</b> (Teil ${f(k[2])} + 4 h Techniker, im Abo enthalten). Bei Ausfall: Reparatur ${f(rp(m))} + Stillstand ${k[3]} h × ${P.db} € = ${f(sj(m))}, zusammen <b>${f(fc(m))}</b>. Vermeidbar: <b>${f(fc(m) - wk(m))}</b>.</small><div style="margin-top:4px">${s}</div>${openT.has(m.id) ? trend(m) : ""}</div><div style="display:flex;gap:6px;align-items:start;flex-wrap:wrap"><button class="b s o" onclick="openT.has('${m.id}')?openT.delete('${m.id}'):openT.add('${m.id}');draw()">${openT.has(m.id) ? "Verlauf ausblenden" : "Verlauf"}</button><button class="b s ${m.dec == 1 ? "" : "o"}" onclick="dc('${m.id}',1)">Annehmen</button><button class="b s ${m.dec == -1 ? "r" : "o"}" onclick="dc('${m.id}',-1)">Ablehnen</button></div></div>`;
    }).join("") +
    `<details><summary>So wird gerechnet</summary><p>Kosten bei Ausfall = Reparatur (Teil × 1,5 für Folgeschäden + 2.500 € Eilservice) + Stillstandsstunden × Deckungsbeitrag (Regler im Tab Wirtschaftlichkeit). Geplante Wartung = Teil + 4 Technikerstunden à 95 €. Priorität: hoch bei höchstens 7 Tagen, mittel bis 21 Tage, sonst niedrig. Die Werte je Bauteil sind Beispielannahmen.</p></details>`
  );
}
// ---------- Tab Wirtschaftlichkeit ----------
// Regler: [Schlüssel, Name, Einheit, min, max, Schritt, Kurztext, Erklärung]
const SL = [
  [
    "n",
    "Maschinen",
    "",
    10,
    60,
    1,
    "Größe des Betriebs.",
    "Alles skaliert mit: doppelt so viele Maschinen bedeuten doppelte Ersparnis und doppelte eingesparte Investition.",
  ],
  [
    "h",
    "Ø Betriebsstunden pro Maschine und Monat",
    "h",
    60,
    250,
    5,
    "Wie viele Stunden jede Maschine tatsächlich fräst.",
    "Nach rechts: SmartMill wird teurer (Abrechnung nach Nutzung), die Kaufkosten bleiben gleich. Über dem Break-even lohnt der Kauf eher.",
  ],
  [
    "price",
    "Kaufpreis je Maschine",
    "€",
    120000,
    400000,
    10000,
    "Anschaffungspreis der Fräse.",
    "Nach rechts: Abschreibung, Zins und Wartung beim Kauf steigen, der Break-even wandert nach oben.",
  ],
  [
    "rate",
    "SmartMill-Preis pro Betriebsstunde",
    "€",
    10,
    40,
    1,
    "Unser Stundensatz inkl. Wartung, gilt bis zur Staffelgrenze.",
    "Nach rechts: Abo wird teurer, der Break-even sinkt, der Kauf lohnt früher.",
  ],
  [
    "st",
    "Staffelgrenze: günstigerer Preis ab",
    "h",
    100,
    250,
    10,
    "Ab dieser Stundenzahl je Maschine und Monat gilt der zweite Preis.",
    "Nach links: Viel-Nutzer profitieren früher, das Abo bleibt auch bei hoher Auslastung attraktiv.",
  ],
  [
    "rate2",
    "Preis pro Stunde über der Staffelgrenze",
    "€",
    5,
    40,
    1,
    "Stundensatz für jede Stunde über der Staffelgrenze.",
    "Nach links: Das Abo lohnt sich auch für sehr stark ausgelastete Betriebe.",
  ],
  [
    "out",
    "Ungeplante Ausfallstunden je Maschine und Jahr (Kauf)",
    "h",
    20,
    200,
    5,
    "Stillstand ohne Vorhersage.",
    "Nach rechts: Kauf wird teurer, der Vorteil der KI-Vorhersage wächst.",
  ],
  [
    "red",
    "Ausfälle, die Predictive Maintenance verhindert",
    "%",
    0,
    90,
    5,
    "Wirkung der KI-Wartung.",
    "Nach rechts: weniger Stillstand beim Abo, die Ersparnis steigt. Bei 0 % gibt es keinen Vorteil durch die KI.",
  ],
  [
    "db",
    "Gewinnverlust je Stillstandsstunde (Deckungsbeitrag)",
    "€",
    50,
    400,
    10,
    "Was eine Stunde ohne Produktion kostet.",
    "Nach rechts: jeder Ausfall wird teurer, Vermeidung zahlt sich stärker aus.",
  ],
  [
    "zins",
    "Kalkulationszins",
    "%",
    0,
    12,
    0.5,
    "Kosten des gebundenen Kapitals.",
    "Nach rechts: Kapitalkosten beim Kauf steigen, das Abo gewinnt.",
  ],
  [
    "wart",
    "Wartung beim Kauf, % vom Preis pro Jahr",
    "%",
    1,
    8,
    0.5,
    "Service- und Reparaturkosten beim Eigenbesitz.",
    "Nach rechts: Kauf wird teurer. Beim Abo ist die Wartung schon im Stundenpreis enthalten.",
  ],
];
function wi() {
  const pre = [
    ["Kleiner Betrieb", "{n:15,h:100}"],
    ["Mittelstand", "{n:45,h:150}"],
    ["Sehr hohe Auslastung", "{n:48,h:230}"],
  ];
  return (
    hd(
      "Wirtschaftlichkeit",
      "Kauf gegen SmartMill-Abo: stelle die Annahmen ein und sieh sofort, was sich ändert",
    ) +
    act([
      "Ein Szenario laden (Kleiner Betrieb, Mittelstand, Sehr hohe Auslastung): ändert nur die Annahmen, der Kunde bleibt gleich",
      "Regler verschieben: unter jedem Regler steht, was er bewirkt",
      "Ergebnisse unten ändern sich sofort: Kennzahlen, Rechenweg, Break-even und 5-Jahres-Verlauf",
    ]) +
    `<div class="fl"><span>Szenarien:</span>${pre.map((x) => `<button class="b o s" onclick="sc(${x[1]})">${x[0]}</button>`).join("")}<button class="b o s" onclick="sc()">Standardwerte</button></div><div class="pn"><h2>Regler</h2><div class="sl">${SL.map((s) => `<div><label>${s[1]}<b id="o${s[0]}">${P[s[0]].toLocaleString("de-DE")} ${s[2]}</b></label><input type="range" min="${s[3]}" max="${s[4]}" step="${s[5]}" value="${P[s[0]]}" oninput="P.${s[0]}=+this.value;up()"><small>${s[6]}</small><small class="w">${s[7]}</small></div>`).join("")}</div></div><div id="rs"></div>`
  );
}
// Diagramm: Kosten je Maschine und Monat über die Betriebsstunden (Break-even)
function chB(c) {
  const k = c.cap + c.db,
    ab = (h) => fee(h) + c.db * (1 - P.red / 100),
    mx = Math.max(300, Math.ceil((c.be2 * 1.3) / 50) * 50),
    X = (h) => 50 + (h / mx) * 460,
    ym = Math.max(k, ab(mx)),
    Y = (v) => 190 - (v / ym) * 165;
  let t = "";
  for (let h = 0; h <= mx; h += 50)
    t += `<text x="${X(h)}" y="212" text-anchor="middle" font-size="11" fill="var(--mu)">${h}</text>`;
  return `<svg viewBox="0 0 540 262" role="img" aria-label="Kosten je Maschine und Monat über Betriebsstunden"><line x1="50" x2="510" y1="190" y2="190" stroke="var(--bd)"/>${t}<text x="280" y="228" text-anchor="middle" font-size="11" fill="var(--mu)">Betriebsstunden pro Monat</text><line x1="${X(0)}" x2="${X(mx)}" y1="${Y(k)}" y2="${Y(k)}" stroke="var(--ed)" stroke-width="3"/><polyline fill="none" stroke="var(--ac)" stroke-width="3" points="${[0, Math.min(P.st, mx), mx].map((h) => X(h) + "," + Y(ab(h))).join(" ")}"/><line x1="${X(c.be2)}" x2="${X(c.be2)}" y1="15" y2="190" stroke="var(--tx)" stroke-dasharray="4"/><line x1="${X(c.hAvg)}" x2="${X(c.hAvg)}" y1="15" y2="190" stroke="var(--ok)" stroke-dasharray="2"/><text x="${X(c.be2) + 4}" y="24" font-size="12" fill="var(--tx)">Break-even ${Math.round(c.be2)} h</text><text x="${X(c.hAvg) - 4}" y="40" text-anchor="end" font-size="12" fill="var(--ok)">Ø ${Math.round(c.hAvg)} h</text><line x1="56" x2="76" y1="248" y2="248" stroke="var(--ed)" stroke-width="3"/><text x="82" y="252" font-size="12" fill="var(--er)">Kauf: ${f(k)} fix, egal wie viel gefräst wird</text><line x1="330" x2="350" y1="248" y2="248" stroke="var(--ac)" stroke-width="3"/><text x="356" y="252" font-size="12" fill="var(--ac)">SmartMill: Kosten nach Nutzung</text></svg>`;
}
// Diagramm: kumulierte Kosten über fünf Jahre
function chY(c) {
  const n = P.n,
    y = [0, 1, 2, 3, 4, 5],
    k = y.map((i) => n * P.price + i * 12 * n * (c.zi + c.wa + c.db)),
    rw = n * P.price * 0.5,
    k5 = k[5] - rw,
    a = y.map((i) => i * 12 * c.abo),
    mx = Math.max(...k, ...a),
    X = (i) => 50 + i * 80,
    Y = (v) => 190 - (v / mx) * 165,
    L = (d, col) =>
      `<polyline fill="none" stroke="${col}" stroke-width="3" points="${d.map((v, i) => X(i) + "," + Y(v)).join(" ")}"/>`,
    m = (v) => (v / 1e6).toFixed(1).replace(".", ",") + " Mio. €";
  const lk = Y(k[5]),
    la = Y(a[5]),
    lr = Y(k5),
    gap = (p, q) => Math.abs(p - q) < 16,
    yr = gap(lr, la) ? (lr < la ? la - 16 : la + 16) : lr;
  return `<svg viewBox="0 0 620 225" role="img" aria-label="Kumulierte Kosten über fünf Jahre">${y.map((i) => `<text x="${X(i)}" y="212" text-anchor="middle" font-size="11" fill="var(--mu)">Jahr ${i}</text>`).join("")}<line x1="50" x2="450" y1="190" y2="190" stroke="var(--bd)"/>${L(k, "var(--ed)")}${L(a, "var(--ac)")}<line x1="${X(5)}" x2="${X(5)}" y1="${lk}" y2="${lr}" stroke="var(--ed)" stroke-width="2" stroke-dasharray="4"/><circle cx="${X(5)}" cy="${lr}" r="4" fill="var(--ed)"/><text x="${X(5) + 8}" y="${lk + 4}" font-size="12" fill="var(--er)">Kauf ${m(k[5])}</text><text x="${X(5) + 8}" y="${yr + 4}" font-size="11" fill="var(--er)">nach Restwert ${m(k5)}</text><text x="${X(5) + 8}" y="${(gap(la, lk) ? lk + 18 : la) + 4}" font-size="12" fill="var(--ac)">SmartMill ${m(a[5])}</text></svg>`;
}
// Ergebnis unter den Reglern neu zeichnen (ohne die Regler selbst neu aufzubauen)
function rs() {
  const c = calc(),
    tr = (a, b, v, s) => `<tr class="${s ? "s" : ""}"><td>${a}</td><td>${b}</td><td class="n">${v}</td></tr>`;
  $("#rs").innerHTML =
    kp(c) +
    `<div class="pn w"><h2>Rechenweg pro Maschine und Monat (Durchschnitt)</h2><div class="sc"><table><tr><th>Posten</th><th>Berechnung</th><th class="n">Betrag</th></tr><tr><th colspan="3">Eigenkauf: Fixkosten, egal ob die Maschine läuft</th></tr>${tr("Abschreibung", f(P.price) + " ÷ 120 Monate (10 Jahre)", f(c.cap0))}${tr("Zinsen", f(P.price) + " × 50 % Ø gebundenes Kapital × " + Z(P.zins) + " % ÷ 12", f(c.zi))}${tr("Wartung", Z(P.wart) + " % von " + f(P.price) + " ÷ 12", f(c.wa))}${tr("Stillstand", P.out + " h × " + P.db + " € ÷ 12", f(c.db))}${tr("Summe Kauf", "", f(c.buy / P.n), 1)}<tr><th colspan="3">SmartMill: Kosten folgen der Nutzung</th></tr>${tr("Nutzung", "Ø " + c.hAvg.toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " h; je Maschine bis " + P.st + " h × " + P.rate + " €, darüber × " + P.rate2 + " € (Wartung inklusive)", f(c.use / P.n))}${tr("Restrisiko Stillstand", f(c.db) + " × (100 % − " + Z(P.red) + " %)", f(c.db * (1 - P.red / 100)))}${tr("Summe SmartMill", "", f(c.abo / P.n), 1)}${tr("Ersparnis pro Maschine", "Kauf − SmartMill", f((c.buy - c.abo) / P.n), 1)}</table></div></div>
<div class="pn w"><h2>Break-even: ab wann lohnt der Kauf?</h2>${chB(c)}<p class="xp">Der Eigenkauf kostet <b>${f(c.buy / P.n)}</b> pro Monat, auch wenn die Maschine steht. SmartMill kostet nur, was genutzt wird. Beide Kurven treffen sich bei <b>${Math.round(c.be2)} h</b> pro Monat. Ohne den Stillstandseffekt liegt der Punkt bei ${Math.round(c.be)} h (Kapitalkosten ${f(c.cap)} gedeckt durch den Staffelpreis). Liegt die Auslastung links davon, spart der Kunde. ${c.hAvg < c.be2 ? `Mit Ø ${Math.round(c.hAvg)} h liegt der Betrieb links: SmartMill gewinnt.` : `Mit Ø ${Math.round(c.hAvg)} h liegt der Betrieb rechts: Hier wäre der Kauf günstiger.`}</p></div>
<div class="pn w"><h2>Kosten über 5 Jahre (inkl. Stillstand)</h2>${chY(c)}<p style="font-size:12px;color:var(--mu)">Kauf: Investition zu Beginn plus laufend Zins, Wartung und Stillstand (wie im Monatsvergleich); gestrichelt: nach Abzug von 50 % Restwert am Ende von Jahr 5. SmartMill: monatliche Gebühr inkl. Restrisiko Stillstand.</p></div>
<details open><summary>Warum der Eigenkauf so teuer ist</summary><ul><li>Hohe Anfangsinvestition: ${f(P.n * P.price)} Kapital gebunden.</li><li>Fixkosten laufen weiter: Abschreibung, Zins und Wartung fallen auch bei Leerlauf an.</li><li>Ausfallrisiko trägt allein der Betrieb: ungeplanter Stillstand kostet ${P.db} € pro Stunde.</li></ul></details><details open><summary>Warum Kunden SmartMill wählen</summary><ul><li>Kein Kapital gebunden: 0 € statt ${f(P.n * P.price)} am Anfang.</li><li>Kosten folgen der Auslastung: in schwachen Monaten zahlt der Kunde weniger.</li><li>Wartung inklusive und vorausschauend: weniger Ausfälle (hier ${P.red} % weniger).</li><li>Volle Transparenz: Dashboard, Rechnung und Wartung in einem Portal.</li></ul></details><details><summary>Grenzen des Modells</summary><p>Preis, Ausfallwerte und Restwert sind Annahmen. Bei sehr hoher Dauerauslastung kann der Kauf günstiger sein (Szenario testen). Die Kosten und Marge von SmartMill als Anbieter sind hier nicht abgebildet.</p></details>`;
}
// Wird beim Verschieben eines Reglers aufgerufen
function up() {
  const u = Object.fromEntries(SL.map((s) => [s[0], s[2]]));
  for (const k in P) {
    const e = $("#o" + k);
    if (e) e.textContent = P[k].toLocaleString("de-DE") + " " + u[k];
  }
  rs();
}
// ---------- Tab Abrechnung ----------
function ab(c) {
  const ns = c.use + c.ad,
    mw = ns * 0.19;
  return (
    hd(
      "Abrechnung · Dezember 2026 (Vorschau)",
      "Bezahlt wird nur die Nutzung: Betriebsstunden mal Stundensatz, Wartung inklusive",
    ) +
    act([
      "Zusatzmodule im Add-on-Store aktivieren oder deaktivieren: die Rechnung ändert sich sofort",
      "Die Rechnung von oben nach unten lesen: Nutzung, Add-ons, Summe",
      "In der Tabelle unten steht der Betrag je Maschine",
    ]) +
    `<div class="pn w"><h2>Rechnung</h2><table>${(() => {
      const hA = c.ms.reduce((s, m) => s + Math.min(m.h, P.st), 0),
        hB = c.ms.reduce((s, m) => s + Math.max(0, m.h - P.st), 0);
      return `<tr><td>Nutzung bis ${P.st} h je Maschine: ${N(hA)} Betriebsstunden × ${P.rate} €</td><td class="n">${f(hA * P.rate)}</td></tr><tr><td>Nutzung über ${P.st} h je Maschine (Staffelpreis): ${N(hB)} Betriebsstunden × ${P.rate2} €</td><td class="n">${f(hB * P.rate2)}</td></tr>`;
    })()}<tr><td>Add-ons: ${
      A.filter((a) => a.on)
        .map((a) => a.n)
        .join(", ") || "keine"
    }</td><td class="n">${f(c.ad)}</td></tr><tr><td>Netto</td><td class="n">${f(ns)}</td></tr><tr><td>Umsatzsteuer 19 %</td><td class="n">${f(mw)}</td></tr><tr class="s"><td>Rechnungsbetrag</td><td class="n">${f(ns + mw)}</td></tr></table><p style="margin:8px 0 0;color:var(--mu)">Zum Vergleich: Der Eigenkauf kostet dieselben Maschinen ${f(c.buy)} netto pro Monat (inkl. Stillstand, ohne Add-ons).</p></div>
<div class="pn"><h2>Add-on-Store</h2><div class="ad">${A.map((a, i) => `<div><b>${a.n}</b><br>${a.t}<br><b>+${a.p} € pro Maschine und Monat</b> (alle ${P.n}: ${f(a.p * P.n)})<br><button class="b s ${a.on ? "r" : ""}" style="margin-top:6px" onclick="A[${i}].on=${a.on ? 0 : 1};draw()">${a.on ? "Deaktivieren" : "Freischalten"}</button></div>`).join("")}</div><p class="ok" style="margin:10px 0 0">Zusatzumsatz für SmartMill: ${f(c.ad)} pro Monat, ohne eine einzige neue Maschine.</p></div>
<details open><summary>So werden Betriebsstunden verrechnet</summary><ul><li>Gezählt wird die Zeit, in der die Spindel unter Last arbeitet (Sensor an der Maschine).</li><li>Nicht gezählt werden Stillstand, Rüsten und Wartung.</li><li>Betrag je Maschine = Stunden bis ${P.st} h × ${P.rate} € plus jede weitere Stunde × ${P.rate2} € (Staffelpreis). Die Summe aller Maschinen ergibt die Nutzung.</li><li>Dies ist das Konzept für die Demo, Details wären im Vertrag zu regeln.</li></ul></details>
<div class="pn w"><h2>Betrag je Maschine</h2><div class="sc"><table><tr><th>Maschine</th><th>Typ</th><th class="n">Stunden</th><th class="n">Betrag</th></tr>${c.ms.map((m) => `<tr><td>${m.id}</td><td>${m.t}</td><td class="n">${m.h} h</td><td class="n">${f(fee(m.h))}</td></tr>`).join("")}</table></div></div>`
  );
}
// ---------- Tab Erklärung ----------
function stairs() {
  const st = [
    ["Zeichen", "Rohsignal: 0101 …"],
    ["Daten", "Vibration 4,6 mm/s an der Spindel"],
    ["Information", "34 % über dem Normalwert von F-22"],
    ["Wissen", "Spindellager fällt in ca. 18 Tagen aus"],
    ["Handeln", "Wartung in der Nachtschicht gebucht"],
  ];
  return `<svg viewBox="0 0 640 230" role="img" aria-label="Wissenstreppe: Zeichen, Daten, Information, Wissen, Handeln">${st
    .map((x, i) => {
      const w = 124,
        x0 = 8 + i * 126,
        y0 = 170 - i * 34;
      return `<rect x="${x0}" y="${y0}" width="${w}" height="${230 - y0 - 8}" rx="6" fill="${i == 4 ? "var(--ac)" : "var(--ab)"}"/><text x="${x0 + 10}" y="${y0 + 20}" font-size="13" font-weight="700" fill="${i == 4 ? "#fff" : "var(--tx)"}">${i + 1} ${x[0]}</text><foreignObject x="${x0 + 8}" y="${y0 + 26}" width="${w - 14}" height="56"><div xmlns="http://www.w3.org/1999/xhtml" style="font:11px/1.3 Arial,sans-serif;color:${i == 4 ? "#fff" : "var(--mu)"}">${x[1]}</div></foreignObject>`;
    })
    .join("")}</svg>`;
}
function er() {
  return (
    hd("Erklärung", "Wie das Portal funktioniert und was die Begriffe bedeuten") +
    `<div class="always"><div class="pn w"><h2>Die Bereiche</h2><ul><li><b>Übersicht:</b> Zustand aller Maschinen, Kennzahlen und der Rechenweg der Ersparnis.</li><li><b>Wartung:</b> KI-Warnungen mit Grund, Termin, Priorität und Ausfallkosten. Termine annehmen oder ablehnen.</li><li><b>Termine:</b> alle gebuchten Wartungen, Kosten der Wartung gegen Kosten eines Ausfalls.</li><li><b>Wirtschaftlichkeit:</b> Kauf gegen Abo mit Reglern, Break-even und 5-Jahres-Verlauf.</li><li><b>Abrechnung:</b> Rechnung nach Betriebsstunden und Add-on-Store.</li><li><b>Kunden:</b> Sicht von SmartMill auf alle Kunden, mit Ergebnis für SmartMill als Anbieter; dort lässt sich das Portal eines anderen Kunden öffnen.</li></ul></div>
<div class="pn w"><h2>Wissenstreppe nach North am Beispiel einer Fräse</h2>${stairs()}<p style="margin:8px 0 0">Das Portal führt Schritt für Schritt von Messwerten zur Entscheidung. Ganz oben in der Treppe stehen nach North noch Kompetenz und Wettbewerbsfähigkeit.</p></div>
<details open><summary>OEE (Gesamtanlageneffektivität)</summary><p>OEE = Verfügbarkeit × Leistung × Qualität. Beispiel: 98 % × 97 % × 99 % ≈ 94 %. Sie zeigt, wie viel der geplanten Zeit wirklich gute Teile entstehen. 100 % wäre perfekt: keine Stillstände, volle Geschwindigkeit, kein Ausschuss.</p></details>
<details open><summary>Break-even-Punkt</summary><p>Die Stundenzahl pro Monat, bei der Kauf und Abo gleich viel kosten. Darunter ist das Abo günstiger, weil beim Kauf die Fixkosten immer anfallen. Darüber lohnt sich der Kauf rechnerisch.</p></details>
<details open><summary>Staffelpreis</summary><p>Bis ${P.st} Betriebsstunden je Maschine und Monat kostet jede Stunde ${P.rate} €, jede weitere ${P.rate2} €. So bleibt das Abo auch für sehr stark ausgelastete Betriebe günstiger als der Kauf.</p></details>
<details open><summary>Mindestabnahme</summary><p>Damit sich SmartMill als Anbieter trägt, braucht jede Maschine eine Mindestauslastung (Rechnung im Tab Kunden). Wird sie unterschritten, zahlt der Kunde trotzdem diese Stunden.</p></details>
<details open><summary>Predictive Maintenance</summary><p>Sensoren messen laufend, eine KI erkennt Muster vor einem Ausfall. Gewartet wird, wenn es nötig ist, nicht zu spät (reaktiv) und nicht zu früh (festes Intervall).</p></details>
<details open><summary>Weitere Begriffe</summary><ul><li><b>Betriebsstunde:</b> Spindel unter Last, Grundlage der Rechnung.</li><li><b>Deckungsbeitrag:</b> Gewinn, der pro Maschinenstunde verloren geht, wenn sie steht.</li><li><b>Abschreibung und Zins:</b> Kosten des gebundenen Kapitals beim Kauf.</li><li><b>Equipment-as-a-Service:</b> Nutzung statt Kauf, Pay-per-Use.</li></ul></details>
<details><summary>Hinweis zu den Daten</summary><p>Alle Daten sind fiktiv und per Zufallsgenerator mit festem Startwert erzeugt. Preise, Ausfallwerte und Bauteilkosten sind Annahmen und lassen sich im Tab Wirtschaftlichkeit anpassen.</p></details></div>`
  );
}
// ---------- Tab Termine ----------
function tm(c) {
  const a = c.ms.filter((m) => m.dec == 1).sort((x, y) => x.d - y.d),
    o = c.ms.filter((m) => isW(m) && m.dec != 1),
    S = (l, g) => l.reduce((t, m) => t + g(m), 0),
    w = S(a, wk),
    F = S(a, fc);
  return (
    hd("Gebuchte Termine", "Alle bestätigten Wartungen: Kosten der Wartung gegen Kosten eines Ausfalls") +
    act([
      "Termine nach Datum prüfen und Kosten vergleichen",
      "Einen Termin absagen: er geht zurück in den Tab Wartung",
      "Neue Termine entstehen im Tab Wartung durch Annehmen",
    ]) +
    `<div class="kp"><div class="k h"><span>Gebuchte Termine</span><b>${a.length}</b><em>${o.length} Warnungen ohne Termin</em></div><div class="k"><span>Geplante Wartung</span><b>${f(w)}</b><em>im Abo enthalten</em></div><div class="k"><span>Kosten bei Ausfall</span><b>${f(F)}</b><em>Reparatur ${f(S(a, rp))} + Stillstand ${f(S(a, sj))}</em></div><div class="k h"><span>Vermiedene Kosten</span><b>${f(F - w)}</b><em>Ausfall minus Wartung</em></div></div>` +
    (a.length
      ? `<div class="pn w"><div class="sc"><table><tr><th>Termin</th><th>Maschine</th><th>Bauteil</th><th>Priorität</th><th class="n">Wartung</th><th class="n">Reparatur bei Ausfall</th><th class="n">Stillstand</th><th class="n">Vermieden</th><th></th></tr>${a.map((m) => `<tr><td>${D(m.d - 2)}</td><td>${m.id}</td><td>${C[m.c][0]}</td><td><span class="tg ${pr(m)}">${pr(m)}</span></td><td class="n">${f(wk(m))}</td><td class="n">${f(rp(m))}</td><td class="n">${f(sj(m))}</td><td class="n ok">${f(fc(m) - wk(m))}</td><td><button class="b o s" onclick="dc('${m.id}',1)">Absagen</button></td></tr>`).join("")}<tr class="s"><td colspan="4">Summe</td><td class="n">${f(w)}</td><td class="n">${f(S(a, rp))}</td><td class="n">${f(S(a, sj))}</td><td class="n">${f(F - w)}</td><td></td></tr></table></div></div><p>Die geplante Wartung kostet nur <b>${Math.round((w / F) * 100)} %</b> dessen, was die Ausfälle kosten würden.</p>`
      : `<div class="pn">Noch keine Termine gebucht. Im Tab Wartung Termine annehmen.</div>`) +
    (o.length
      ? `<div class="pn"><b>Ohne Termin:</b> ${o.length} Warnungen mit einem Ausfallrisiko von ${f(S(o, fc))}, geplante Wartung wäre ${f(S(o, wk))}.</div>`
      : "")
  );
}
// ---------- Tab Kunden: lohnt sich das Geschäft für SmartMill? ----------
function ku() {
  const cap = P.price / 120 + (P.price * 0.5 * P.zins) / 1200 + (P.price * P.wart) / 1200,
    db = (P.out * P.db) / 12,
    pp = P.price * (1 - PV.rab / 100),
    pc =
      pp / (PV.nd * 12) +
      (pp * 0.5 * P.zins) / 1200 +
      ((P.price * P.wart) / 1200) * (1 - PV.wred / 100) +
      PV.plat,
    r = K.map((k, i) => ({
      ...k,
      i,
      u: k.n * fee(k.h),
      sv: k.n * (cap + db - (fee(k.h) + db * (1 - P.red / 100))),
      gw: k.n * (fee(k.h) - pc),
    })),
    v = r.filter((x) => x.s != "Angebot"),
    g = (l, x) => l.reduce((t, y) => t + y[x], 0),
    gs = g(v, "gw"),
    us = g(v, "u"),
    bh = feeInv(pc),
    cl = (x) => (x < 0 ? "er" : "ok");
  return (
    hd("Kunden", "Sicht von SmartMill: alle Aufträge und ob sich das Geschäft für beide Seiten lohnt") +
    act([
      "Einen Kunden mit Portal öffnen wählen: Name, Maschinenzahl und Auslastung des Portals wechseln",
      "Kundenersparnis und Ergebnis für SmartMill vergleichen: Ein Auftrag soll sich für beide lohnen",
      "Danach im Tab Wirtschaftlichkeit die Regler selbst bewegen",
    ]) +
    `<div class="kp"><div class="k h"><span>Kunden mit Auftrag</span><b>${v.length}</b><em>${r.length - v.length} Angebot offen</em></div><div class="k"><span>Maschinen unter Vertrag</span><b>${g(v, "n")}</b><em>ohne eigene Anschaffung beim Kunden</em></div><div class="k h"><span>Umsatz pro Monat</span><b>${f(us)}</b><em>Staffelpreis, ohne Add-ons (ca.)</em></div><div class="k"><span>Ersparnis der Kunden</span><b class="${g(v, "sv") < 0 ? "er" : ""}">${f(g(v, "sv"))}</b><em>pro Monat gegenüber Kauf (ca.)</em></div><div class="k h"><span>Ergebnis SmartMill</span><b class="${gs < 0 ? "er" : ""}">${f(gs)}</b><em>pro Monat, Marge ${us ? Math.round((gs / us) * 100) : 0} %</em></div></div><div class="pn w"><div class="sc"><table><tr><th>Kunde</th><th>Branche</th><th>Auftrag</th><th class="n">Maschinen</th><th class="n">Ø Std</th><th class="n">Umsatz/Monat</th><th class="n">Kundenersparnis</th><th class="n">Ergebnis SmartMill</th><th></th></tr>${r.map((x) => `<tr class="${x.i == cur ? "cu" : ""}"><td><b>${x.name}</b><br>${x.ort}</td><td>${x.b}</td><td>${x.s}<br>${x.v}</td><td class="n">${x.n}</td><td class="n">${x.h} h</td><td class="n">${x.s == "Angebot" ? "–" : f(x.u)}</td><td class="n ${cl(x.sv)}">${f(x.sv)}</td><td class="n ${cl(x.gw)}">${x.s == "Angebot" ? "(" + f(x.gw) + ")" : f(x.gw)}</td><td><button class="b s ${x.i == cur ? "" : "o"}" onclick="sw(${x.i});tab='Übersicht';draw()">${x.i == cur ? "Geöffnet" : "Portal öffnen"}</button></td></tr>`).join("")}</table></div></div>
<div class="pn w"><h2>Rechnung für SmartMill pro Maschine und Monat</h2><table><tr><td>Maschine im Einkauf (${PV.rab} % Mengenrabatt), ${PV.nd} Jahre im Einsatz bei mehreren Kunden</td><td class="n">${f(pp / (PV.nd * 12))}</td></tr><tr><td>Zinsen auf das gebundene Kapital (${Z(P.zins)} %)</td><td class="n">${f((pp * 0.5 * P.zins) / 1200)}</td></tr><tr><td>Wartung, durch Predictive Maintenance ${PV.wred} % günstiger als beim Kunden</td><td class="n">${f(((P.price * P.wart) / 1200) * (1 - PV.wred / 100))}</td></tr><tr><td>Sensorik, Cloud und Portal</td><td class="n">${f(PV.plat)}</td></tr><tr class="s"><td>Kosten SmartMill</td><td class="n">${f(pc)}</td></tr></table><p style="margin:8px 0 0">SmartMill verdient an einer Maschine ab ca. <b>${Math.round(bh)} Betriebsstunden</b> im Monat. Darunter zahlt SmartMill drauf. Verträge brauchen deshalb eine <b>Mindestabnahme von ${Math.ceil(bh / 10) * 10} h</b> je Maschine und Monat.</p><p style="margin:6px 0 0;font-size:12px;color:var(--mu)">Annahmen: Mengenrabatt ${PV.rab} %, Nutzungsdauer ${PV.nd} Jahre, Wartung −${PV.wred} %, Plattform ${PV.plat} € je Maschine. Kaufpreis, Zins und Wartungssatz wie im Tab Wirtschaftlichkeit.</p></div>`
  );
}
// Alles auf Anfang
function rst() {
  cur = 0;
  Object.assign(P, P0);
  A.forEach((a) => (a.on = 0));
  M.forEach((m) => (m.dec = 0));
  sel = null;
  flt = "alle";
  draw();
}
// ---------- Seite zeichnen ----------
function draw() {
  const c = calc();
  document.body.classList.toggle("ex", ex);
  $("#tb").innerHTML =
    `<div class="tb"><div><b>${K[cur].name}</b><small>${K[cur].ort} · ${K[cur].b} · ${P.n} Maschinen</small></div><label class="sw"><input type="checkbox" ${ex ? "checked" : ""} onchange="ex=this.checked;document.body.classList.toggle('ex',ex)">Erklärungen</label></div>`;
  $("#nv").innerHTML =
    `<div class="lg">SmartMill<span>.io</span></div>` +
    ["Übersicht", "Wartung", "Termine", "Wirtschaftlichkeit", "Abrechnung", "Kunden", "Erklärung"]
      .map(
        (t) =>
          `<button class="${t == tab ? "on" : ""}" onclick="tab='${t}';draw();scrollTo(0,0)">${t}</button>`,
      )
      .join("") +
    `<button class="rs" onclick="rst()">Demo zurücksetzen</button><small>Beispieldaten, fiktives Unternehmen</small>`;
  $("#v").innerHTML =
    { Übersicht: ov, Wartung: wt, Termine: tm, Wirtschaftlichkeit: wi, Abrechnung: ab, Kunden: ku }[tab]?.(
      c,
    ) ?? er();
  if (tab == "Wirtschaftlichkeit") rs();
}
draw();
