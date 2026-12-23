## MODIFIED Requirements

### Requirement: Einstiegspunkt zur Kontolöschung

Das System muss in der App auf iOS und Android angemeldeten Personen einen Einstiegspunkt zur Löschung des eigenen Kontos und aller serverseitig gespeicherten personenbezogenen Daten bereitstellen, mit vorheriger Rückfrage. Herkunft: NEU (vormals SET-F-090). Der Ablauf selbst ist Sache von Capability `identity-and-moderation` (Requirement „Kontolöschung beim Identitätsanbieter"). Geändert 2026-12-23, Change `kontoloeschung`: Das Konto löscht die Person beim Identitätsanbieter, nicht das Backend.

#### Scenario: Kontolöschung anstoßen
- **WHEN** die Nutzerin den Einstiegspunkt zur Kontolöschung auslöst und bestätigt
- **THEN** stößt das System den Ablauf der Kontolöschung an

#### Scenario: Rückfrage nennt die Folgen
- **WHEN** die Nutzerin den Einstiegspunkt auslöst
- **THEN** nennt die Rückfrage, dass Bewertungen anonym bestehen bleiben, das Hochschulkonto unberührt bleibt, Daten auf dem Gerät erhalten bleiben und eine neue Anmeldung folgt

#### Scenario: Rückfrage abgebrochen
- **WHEN** die Nutzerin die Rückfrage abbricht
- **THEN** bleibt alles unverändert

#### Scenario: Nicht angemeldet
- **WHEN** niemand angemeldet ist
- **THEN** erscheint der Einstiegspunkt nicht

#### Scenario: Ohne Verbindung
- **WHEN** die Nutzerin die Kontolöschung ohne Verbindung bestätigt
- **THEN** lehnt das System sie ab, statt sie einzureihen
