## Context

Die App ruft INT-001 und INT-002 direkt ab. Die Endpunktliste ist zugleich Voraussetzung jedes Terminabrufs: Ohne sie ist die Menge der abzurufenden Endpunkte leer, und eine leere Abfragemenge gilt als „vollständig geladen". Daraus entstehen die falschen Leerzustände in Modulauswahl, Planungsmodus, Gruppenkennung und Einblendung.

## Decisions

1. **Eine reine Zustandsableitung statt Logik je Bildschirm** (`areas/schedule/quellenZustand.ts`): eine Funktion für die Endpunktliste (Primärquelle, Rückfallliste), eine für den Auswahlbestand (Endpunktliste plus Termine). Beide liefern die Form, die `AsyncStates` erwartet. Alternative: Bedingungen in jedem Bildschirm — dort ist die Lücke gerade entstanden.
2. **Eine leere Rückfallliste zählt wie keine.** Sie sagt nichts über das Lehrangebot, nur über das Backend. Eine leere Antwort der Primärquelle selbst bleibt dagegen ein Leerzustand.
3. **Fehler der Primärquelle werden als „nicht erreichbar", wiederholbar, dargestellt.** Der Dienst antwortet derzeit mit 404 und 401; der Client stuft beide als nicht wiederholbar ein, womit `AsyncStates` keine Wiederholen-Aktion zeigte. Die Einstufung im Client bleibt, damit nicht automatisch nachgefasst wird; umgesetzt wird nur die Darstellung. Offline und Zeitüberschreitung behalten ihre eigene Meldung. Gemeldet wird der Fehler der Primärquelle, nicht der der Rückfallliste.
4. **Altershinweis auch im Leerzustand** (`AsyncStates`): gilt damit für alle Ansichten, ohne die Raumsuche anzufassen.

## Risks / Trade-offs

- Ein dauerhafter Ausfall lässt „Wiederholen" wirkungslos erscheinen → die Meldung nennt den Dienst der Hochschule als Ursache.
- Liefert die Rückfallliste Einträge, denen gewählte Endpunkte fehlen, bleibt die Modulauswahl leer → bestehendes Verhalten, in Produktion ist die Liste leer.

## Nicht betroffen

`useTermine` und `useWahlpflichtTermine` haben keinen Bildschirm, der sie verwendet; dort besteht keine Lücke. Die Raumsuche liest nur das Backend, das bei Ausfall der Quelle den letzten Stand behält und ohne Stand 503 meldet.
