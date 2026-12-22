## MODIFIED Requirements

### Requirement: Kurzlebige Zugriffstoken mit Refresh-Erneuerung

Das System muss kurzlebige Zugriffstoken mit Refresh-Token-Erneuerung verwenden, statt ein Zugriffstoken unverändert bis zu seinem Ablauf vorzuhalten. Die Sitzung endet nur, wenn der Identitätsanbieter das Refresh-Token endgültig ablehnt (OAuth-Fehler `invalid_grant`) oder keines vorliegt. Scheitert die Erneuerung aus einem anderen Grund, muss das System die Sitzung behalten und den Fehler als wiederholbar anzeigen. Jeder Aufruf nach einer Erneuerung verwendet die erneuerte Sitzung. Herkunft: NEU (vormals IDENT-N-030). Ergänzt das Requirement „Serverseitige Abmeldung beim Identitätsanbieter“: Ohne serverseitige Invalidierung bliebe ein entwendetes Token nach „Abmelden“ sonst clientseitig weiter gültig. Umgang mit gescheiterter Erneuerung ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Zugriffstoken läuft ab
- **WHEN** ein kurzlebiges Zugriffstoken abläuft, während die Sitzung fortbesteht
- **THEN** erneuert das System es über das Refresh-Token, ohne dass sich die Nutzerin erneut anmelden muss

#### Scenario: Erneuerung scheitert vorübergehend
- **WHEN** die Erneuerung an fehlender Verbindung, Zeitüberschreitung oder einem Fehler des Anbieters scheitert
- **THEN** bleibt die Nutzerin angemeldet, ihre Eingaben bleiben erhalten und das System zeigt den Fehler an

#### Scenario: Refresh-Token abgelehnt
- **WHEN** der Identitätsanbieter das Refresh-Token mit `invalid_grant` ablehnt
- **THEN** meldet das System die Nutzerin ab

#### Scenario: Aufeinanderfolgende Anfragen
- **WHEN** nach einer Erneuerung eine weitere Anfrage gestellt wird
- **THEN** verwendet das System die erneuerten Token und nicht das verbrauchte Refresh-Token

### Requirement: Serverseitige Abmeldung beim Identitätsanbieter

Wenn sich eine Nutzerin abmeldet, muss das System zusätzlich zum lokalen Entfernen der Zugangsdaten eine serverseitige Abmeldung (RP-Initiated Logout) beim Identitätsanbieter auslösen, die die Sitzung dort invalidiert. Eine zu diesem Zeitpunkt laufende Token-Erneuerung darf die Sitzung nicht wiederherstellen. Herkunft: NEU (vormals IDENT-F-140). Ohne serverseitige Invalidierung bliebe ein entwendetes Token nach „Abmelden“ clientseitig weiter gültig. Ergänzt Capability `data-and-storage`, Requirement „Entfernen des Sitzungsmerkmals bei Abmeldung“, das für sich allein nicht ausreicht. Verhalten bei laufender Erneuerung ergänzt mit dem Change `fehler-anmeldung-verwaltung-mensa`, 2026-12-22.

#### Scenario: Abmeldung auslösen
- **WHEN** eine Nutzerin sich abmeldet
- **THEN** löst das System zusätzlich zum lokalen Entfernen eine serverseitige Abmeldung beim Identitätsanbieter aus

#### Scenario: Abmelden während einer Erneuerung
- **WHEN** die Nutzerin sich abmeldet, während eine Token-Erneuerung läuft, und diese danach gelingt
- **THEN** bleibt die Nutzerin abgemeldet und es wird kein Sitzungsmerkmal gespeichert
