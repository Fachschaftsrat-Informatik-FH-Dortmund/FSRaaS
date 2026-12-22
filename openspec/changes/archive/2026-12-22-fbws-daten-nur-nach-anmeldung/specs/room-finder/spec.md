## ADDED Requirements

### Requirement: Raumsuche nur nach Anmeldung

Das System muss alle Sichten der Raumsuche nur berechtigten Personen zeigen. Ohne Anmeldung muss es den Grund nennen und die Anmeldung unmittelbar anbieten; ist das angemeldete Konto nicht berechtigt, muss es das sagen, statt erneut zur Anmeldung aufzufordern. Herkunft: NEU, Change `fbws-daten-nur-nach-anmeldung`, 2026-12-22 (ADR 0022).

#### Scenario: Nicht angemeldet
- **WHEN** eine Person ohne Anmeldung die Raumsuche öffnet
- **THEN** nennt das System den Grund und bietet die Anmeldung an, ohne Raumdaten abzurufen

#### Scenario: Nach der Anmeldung
- **WHEN** sich eine berechtigte Person aus der gesperrten Ansicht heraus anmeldet
- **THEN** zeigt das System dieselbe Ansicht mit Inhalt

#### Scenario: Konto ohne Berechtigung
- **WHEN** das angemeldete Konto die Berechtigung nicht trägt
- **THEN** erklärt das System, dass die Raumsuche FB4-Angehörigen vorbehalten ist

#### Scenario: Abmelden
- **WHEN** sich eine Person abmeldet
- **THEN** verwirft das System die auf dem Gerät zwischengespeicherten Raumdaten

## MODIFIED Requirements

### Requirement: Raum als besetzt melden

Das System muss der Nutzerin das Melden eines Raums als „besetzt" ermöglichen, unabhängig von dessen offiziellem Belegungsstatus. Herkunft: NEU (vormals RAUM-F-070). Setzt wie die gesamte Raumsuche die Anmeldung voraus (ADR 0022); gespeichert wird nicht, wer gemeldet hat. Missbrauchsschutz erfolgt analog Capability `identity-and-moderation` (IDENT-F-060) über Muster-/Häufigkeitserkennung.

#### Scenario: Besetzt-Meldung offline
- **WHEN** die Nutzerin einen Raum ohne Netzverbindung als besetzt meldet
- **THEN** reiht das System die Meldung in die lokale Offline-Warteschlange ein, statt sie zu verwerfen

### Requirement: Laufwege über das eigene Backend beziehen

Wenn ein Referenzraum angegeben ist, muss das System die Laufwege über das eigene Backend (INT-008) beziehen. Ein vorgehaltener Stand gilt wie bei den ferngepflegten Stammdaten höchstens einen Tag als aktuell und wird danach erneut abgerufen; scheitert dieser Abruf, darf das System den vorgehaltenen Stand weiter verwenden. Herkunft: NEU, Change `naechster-freier-raum`, 2026-12-03.

#### Scenario: Laufwege nicht abrufbar
- **WHEN** der Abruf der Laufwege scheitert und kein vorgehaltener Stand vorliegt
- **THEN** zeigt das System eine Fehlermeldung mit Wiederholen-Möglichkeit, und der Weg zur allgemeinen Suche bleibt erreichbar
