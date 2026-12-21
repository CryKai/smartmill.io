# SmartMill.io

Klickbarer Prototyp eines Kundenportals für Fräsmaschinen im Abo (Equipment-as-a-Service).
Projekt im Modul Informationsmanagement, Hochschule Osnabrück, WS 2026/27 (Kai Bünker, Edon Elshani).
Alle Daten sind fiktiv.

## Starten

Variante 1, mit Node.js (keine Installation von Paketen nötig):

    npm start

Variante 2, mit Python:

    python3 -m http.server 3000 --directory public

Danach im Browser http://localhost:3000 öffnen. Anderen Port wählen: `PORT=8080 npm start`.

## Aufbau

- `public/index.html`: Grundgerüst der Seite
- `public/style.css`: Aussehen (Farben, Layout, Hell- und Dunkelmodus)
- `public/app.js`: Daten, Berechnungen und alle Tabs (ohne externe Abhängigkeiten)
- `server.js`: kleiner statischer Webserver

## Funktionen

- Übersicht: Maschinenpark mit Status, Filter und Rechenweg je Maschine
- Wartung: KI-Warnungen mit Grund, Priorität, Termin und Kosten; Termine annehmen oder ablehnen
- Termine: gebuchte Wartungen, Kosten der Wartung gegen Kosten eines Ausfalls
- Wirtschaftlichkeit: Kauf gegen Abo mit Reglern, Break-even und 5-Jahres-Verlauf
- Abrechnung: Rechnung nach Betriebsstunden, Add-on-Store
- Kunden: Sicht des Anbieters, Wechsel zwischen Kundenportalen
- Schalter „Erklärungen“ oben rechts blendet Hilfetexte ein und aus

## Annahmen

Preise, Ausfallzeiten, Bauteilkosten und Restwert sind Beispielannahmen (siehe Regler im Tab Wirtschaftlichkeit
und Tab Erklärung). Die Maschinendaten entstehen per Zufallsgenerator mit festem Startwert und sind daher bei jedem Start gleich.
