## Context

Der Dienst läuft unbeaufsichtigt auf einem Server im Hochschulnetz, gepflegt von
jährlich wechselnden Personen. Eine Liste aller Räume bietet die Quelle nicht.

## Decisions

1. **Eigenes Projekt in der Backend-Lösung (.NET Worker).** Es übernimmt die aus dem
   Vertrag erzeugten Typen als verlinkte Datei. Das Backend selbst referenziert es
   nicht, sonst zöge der Dienst dessen Abhängigkeiten mit.
2. **Jede Lieferung vollständig, kein Zwischenspeicher.** Etwa 30 Studiengänge mit je
   bis zu sechs Fachsemestern und 35 Räume mal sechs Zeitabschnitte ergeben rund 300
   Aufrufe je Stunde. Ein Teilabruf nach Änderungsstand sparte wenig und könnte
   veraltete Teile weiterreichen.
3. **Räume aus dem Stundenplan plus gepflegte Liste.** Räume, die im Wochenplan nicht
   vorkommen, trägt man in der Konfiguration nach. Weil der Dienst nichts speichert,
   gehört dort die ganze Liste hinein; der Probelauf gibt sie dafür aus.
4. **Fachsemester einzeln.** Ob ein Sammelabruf über alle Fachsemester vollständig ist,
   ist nicht belegt.
5. **Zeitraum 186 Tage (sechs Abschnitte zu 31).** Das Backend verlangt 183; drei Tage
   Reserve decken einen Lauf über Mitternacht ab.
6. **Auslieferung von Hand** als eigenständiges Linux-Programm mit systemd-Unit.

## Risks

- Termine ohne Raumzuordnung führte die alte Schnittstelle unter einem Pseudoraum. Ob
  die neue sie den Räumen zuordnet, ist nicht belegt. Folge wäre ein belegter Raum, der
  als frei erscheint. Vor dem ersten Einsatz mit dem Probelauf prüfen.
- Wie Prüfungen gekennzeichnet sind, zeigt sich erst im Prüfungszeitraum. Das Backend
  erkennt sie weiterhin am Namensmuster.
