## MODIFIED Requirements

### Requirement: Löschung personenbezogener Daten auf Antrag

Wenn eine Nutzerin oder ein Nutzer die Löschung des eigenen Kontos beantragt, muss das System alle personenbezogenen Daten dieser Person löschen, mit Ausnahme bereits entkoppelter Bewertungsinhalte und des Verwaltungsprotokolls bis zum Ende seiner Aufbewahrungsfrist. Herkunft: NEU (vormals IDENT-F-130). Geändert 2026-12-23, Change `kontoloeschung`: Das Verwaltungsprotokoll ist ausgenommen, weil Capability `admin` zwölf Monate Aufbewahrung verlangt und sich eine Handlung sonst durch Löschen des Kontos verdecken ließe.

#### Scenario: Kontolöschung beantragt
- **WHEN** eine Person die Löschung ihres Kontos beantragt
- **THEN** löscht das System alle ihre personenbezogenen Daten außer bereits entkoppelten Bewertungsinhalten

#### Scenario: Konto mit Verwaltungsrolle
- **WHEN** eine Person mit Verwaltungsrolle ihr Konto löscht
- **THEN** bleiben ihre Einträge im Verwaltungsprotokoll bis zum Ende der Aufbewahrungsfrist bestehen, und die Rückfrage vor der Löschung nennt das

## ADDED Requirements

### Requirement: Kontolöschung beim Identitätsanbieter

Das System muss das Konto auf einer Seite des Identitätsanbieters durch die Person selbst löschen lassen. Das Backend darf kein Recht zum Löschen von Konten besitzen. Vor der Löschseite muss die App eine neue Anmeldung verlangen und dann das Backend die Bewertungen vom Konto trennen lassen, in dieser Reihenfolge. Herkunft: NEU, Change `kontoloeschung`, 2026-12-23.

#### Scenario: Löschung bestätigt
- **WHEN** die Person auf der Löschseite bestätigt und die Seite in die App zurückleitet
- **THEN** beendet die App die Sitzung auf dem Gerät und meldet die Löschung, der Stundenplan bleibt auf dem Gerät

#### Scenario: Anmeldung mit einem anderen Konto
- **WHEN** die neue Anmeldung ein anderes Konto ergibt als das in der App angemeldete
- **THEN** bricht die App ab, ohne Daten zu verändern oder die Löschseite zu öffnen

#### Scenario: Anmeldung abgebrochen
- **WHEN** die Person die neue Anmeldung abbricht
- **THEN** bleibt alles unverändert

#### Scenario: Trennen der Bewertungen gescheitert
- **WHEN** das Backend die Bewertungen nicht trennen kann
- **THEN** öffnet die App die Löschseite nicht und meldet den Fehler mit der Möglichkeit zur Wiederholung

#### Scenario: Löschseite ohne Bestätigung geschlossen
- **WHEN** die Person die Löschseite schließt und die Sitzung weiter gilt
- **THEN** meldet die App, dass das Konto noch besteht und die Bewertungen bereits anonym sind, und bietet den Ablauf erneut an

#### Scenario: Ergebnis nicht feststellbar
- **WHEN** die Löschseite nicht zurückleitet und sich die Sitzung nicht erneuern lässt
- **THEN** meldet die App das Ergebnis als unklar, statt eine Löschung zu behaupten
