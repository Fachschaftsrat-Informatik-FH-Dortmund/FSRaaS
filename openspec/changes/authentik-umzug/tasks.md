## 1. Einrichtung

- [x] 1.1 Blueprints für Anwendung, Gruppen und Anmeldung über die Hochschule
- [x] 1.2 Anmeldung über die Hochschule: Konto angelegt, Gruppe zugewiesen
- [x] 1.3 Dienstkonto mit Rechten nur für die Verwaltungsgruppen, Rechte geprüft

## 2. Umstellung

- [x] 2.1 `authIssuer`, Vorlage der Umgebungsdatei, Runbook
- [x] 2.2 Backend auf `auth.fsrfb4.de` umstellen, Dienstkonto eintragen
- [x] 2.3 Discovery-Adresse und Rücksprung der Verwaltungsoberfläche berichtigen
- [x] 2.4 Erlaubte Anmeldearten der Anwendung `fb4-app` in Authentik setzen
- [x] 2.5 Token-Endpunkt mit abschließendem Schrägstrich aufrufen
- [ ] 2.6 Abmeldung: Sitzung bei Authentik beenden, Rücksprung zur App
- [x] 2.7 Verwaltung: „Anmelden“ schließt ein noch offenes Abmeldefenster

## 3. Prüfungen

- [x] 3.1 `spec-check`, `openspec validate`, Jest, `tsc`, ESLint
- [ ] 3.2 Durchgängige Prüfung in App und Verwaltung (401, 403, 200) mit Prüfprotokoll
