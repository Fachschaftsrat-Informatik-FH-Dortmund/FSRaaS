## Context

Vertrag und Backend stehen. Die App hält die Auswahl ausschließlich lokal
(Requirement „Verzicht auf serverseitige Speicherung persönlicher
Stundenpläne").

## Goals / Non-Goals

Siehe `proposal.md`.

## Decisions

1. **Eigener Eintragstyp `pruefung`** mit `bezeichnung`, `modulnummer`,
   `raeume`, `beginn`, `ende`. Wochentag, Minuten und Gültigkeitszeitraum
   (Beginn = Ende = Kalendertag) folgen aus `beginn`/`ende`, wie bei
   einmaligen eigenen Terminen. Umgerechnet wird über die Ortszeit des Geräts,
   wie in der Raumsuche.
2. **Eine Prüfung gehört keinem Modul an** (keine modulweite Farbe, kein
   Planungsstand, keine Alternativen, kein eigener Modulname). In der
   Wochenansicht und im Termindetail zählt sie als belegte Zeit an ihrem
   Datum. Das Termindetail vergleicht dafür den Gültigkeitszeitraum, sobald
   eine Prüfung beteiligt ist; ein Wochentagsvergleich allein meldete einen
   Konflikt in jeder Woche.
3. **Planungsvorschlag ohne Prüfungen.** Er plant ein Wochenraster; eine
   einmalige Prüfung würde darin jede Woche blockieren.
4. **Zuordnung über die Modulnummer**: `modulnummer` der Prüfung gegen
   `courseId` der offiziellen Planeinträge. INT-002 führt `courseId` als
   Modulnummer des Fachbereichs, identisch mit INT-009 (Capability
   `integrations`). Ein Eintrag ohne Modulnummer ist nur über die Suche
   erreichbar.
5. **Abgleich lokal.** Die Wochenansicht fragt den Änderungszeitpunkt nur ab,
   wenn eine künftige Prüfung im Plan steht. Weicht er vom gerätelokal
   gespeicherten Stand ab, wird der Bestand unter einem eigenen
   Abfrageschlüssel frisch geladen. Gleiche Prüfung heißt gleiche
   Modulnummer und normalisierte Bezeichnung. Ein Kandidat, den ein anderer
   Planeintrag genau belegt, zählt nicht.
6. **Stand bei jedem Übernehmen zurücksetzen.** Statt den aktuellen
   Änderungszeitpunkt zu übernehmen, wird der gespeicherte Stand geleert. Der
   nächste Abgleich vergleicht Inhalte: ohne Änderung entsteht kein Hinweis,
   und eine Übernahme aus einem älteren Zwischenspeicher fällt trotzdem auf.
   Ein mit „Verstanden" erledigter Hinweis zu einer anderen Prüfung erscheint
   dadurch noch einmal; das wiegt weniger als eine unbemerkt falsche Zeit.
7. **Gültigkeitsdauer**: Prüfungsbestand 1 Stunde, Änderungszeitpunkt
   15 Minuten; veraltet ist ein Bestand, der beim Abruf älter als der
   6-Stunden-Takt des Backends war.
8. **Deaktivieren nur dauerhaft.** „Nur dieses Vorkommen" rechnet ab dem
   laufenden Wochentag und träfe bei einer Prüfung das falsche Datum.

## Risks / Trade-offs

- Ein Gerät außerhalb der Zeitzone Europe/Berlin zeigt Prüfungen in seiner
  Ortszeit, offizielle Vorlesungstermine dagegen in der Ortszeit der
  Hochschule.
- Eine umbenannte Prüfung erscheint als entfallen.
