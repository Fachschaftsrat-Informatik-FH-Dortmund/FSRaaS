## Context

Jede Zusammenführung geht sofort in den Betrieb. Bereits verteilte App-Stände
senden weder `X-Client-Version` noch selbst gesetzte `If-None-Match`-Köpfe.

## Goals / Non-Goals

**Goals:** Keine Änderung am Verhalten bestehender App-Stände; eine Stelle je
Querschnittsaufgabe statt Code je Endpunkt.

**Non-Goals:** siehe `proposal.md`.

## Decisions

### D1 — Ein Kennzeichen am Endpunkt

`KontofreiLesen()` setzt Kontofreiheit, Ratenbegrenzung und das Kennzeichen für
die ETag-Behandlung gemeinsam. Ein Test zählt alle kontofreien GET unter `/v1`
auf.

### D2 — Obergrenze 3000 Anfragen je 60 s

Das ganze Hochschulnetz kann eine Adresse teilen. Der Wert ist ein Arbeitswert
und steht unter `Ratenbegrenzung:KontofreiLesen`. Der Zähler ist von dem der
Schreibpfade getrennt.

### D3 — `no-cache` statt `max-age`

Die frühere Fassung verlangte eine Gültigkeitsdauer nach den Regeln des
App-Zwischenspeichers. Mit `max-age` beantwortete der HTTP-Cache des Geräts auch
das Ziehen zum Aktualisieren aus dem eigenen Bestand. `no-cache` erzwingt die
Rückfrage beim Backend; gespart wird die Nutzlast.

### D4 — Anfragezeitpunkt zählt nicht zum ETag

Mensa-Speiseplan, Öffnungsangaben und Meldungen führen als
`standAlter.abgerufenAm` den Zeitpunkt der Anfrage. Ein ETag über diese Bytes
wäre bei jedem Aufruf neu. Für genau diese drei Endpunkte bleibt die Angabe beim
Hash außer Betracht, der ETag ist schwach. Die App wertet sie dort nicht aus.
Bei Raumplan und Prüfungsbestand ist sie der Zeitpunkt des Quellabrufs,
entscheidet über den Hinweis auf einen veralteten Stand und gehört zum ETag.

### D5 — Protokoll nur unter `/v1`

Methode, Routenmuster, Status, Client-Version. Der Kopf ist fremde Eingabe: Nur
das erwartete Format bis 40 Zeichen wird übernommen.

### D6 — Kopf nur am Client des eigenen Backends

`fetchWithTimeout` bedient auch Fremddienste; den Kopf setzt deshalb
`backendClient()`.

### D7 — Vermerk beim ersten Einwilligungsdialog

Der Dialog erscheint nur, solange keine Entscheidung gespeichert ist, also beim
allerersten Start und nach „Alle lokalen Daten löschen". Er vermerkt den offenen
Hinweis, bevor er die Entscheidung speichert. Bestehende Installationen haben
ihre Entscheidung schon und sehen nichts. Die Weboberfläche hat keine
Vorgänger-App und zeigt den Hinweis nicht.

## Risks / Trade-offs

- Nach einer `304` trägt die gespeicherte Antwort der drei Endpunkte aus D4 den
  älteren `abgerufenAm`.
