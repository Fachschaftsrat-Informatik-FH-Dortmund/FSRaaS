## Why

Seit den Mensa-Bewertungen hält das Backend Daten mit Kontobezug. Wer die App nutzt,
muss sein Konto deshalb löschen können (Art. 17 DSGVO); Apple und Google verlangen
das zudem aus der App heraus. Der Einstiegspunkt (vormals SET-F-090) und die
Löschung selbst (vormals IDENT-F-130) sind spezifiziert, aber nicht umgesetzt.

## What Changes

- Die Einstellungen bieten Angemeldeten „Konto löschen" mit Rückfrage an.
- Die App verlangt vorher eine neue Anmeldung und vergleicht das Konto.
- Das Backend trennt alle Bewertungen vom Konto (`DELETE /konto/daten`). Sie zählen
  anonym weiter.
- Das Konto selbst löscht die Person auf einer Seite des Identitätsanbieters. Unser
  Backend erhält dafür kein Recht.
- Das Verwaltungsprotokoll bleibt bis zum Ende seiner Frist von zwölf Monaten
  bestehen; die Rückfrage weist Konten mit Verwaltungsrolle darauf hin.

## Capabilities

### New Capabilities

keine

### Modified Capabilities

- `identity-and-moderation`: Ablauf der Kontolöschung, Ausnahme für das Verwaltungsprotokoll
- `settings`: Einstiegspunkt zur Kontolöschung
- `backend-and-api`: Trennen der Bewertungen vom Konto
- `integrations`: Löschseite des Identitätsanbieters

## Impact

Vertrag 0.17.0, ein Endpunkt ohne Migration, Anmeldung und Einstellungen in der App,
ein Blueprint für Authentik. Nicht enthalten: Fotos, Helfer-Anmeldungen und E-Key; ihre
Daten gibt es noch nicht. Wer sie einführt, erweitert den Endpunkt.
