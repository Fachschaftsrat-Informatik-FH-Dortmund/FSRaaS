## ADDED Requirements

### Requirement: INT-012 — Löschseite für das eigene Konto

Das System muss für die Kontolöschung die Löschseite der Authentik-Instanz im Systembrowser öffnen. Herkunft: NEU, Change `kontoloeschung`, 2026-12-23.

**Aufruf:** `GET https://<instanz>/if/flow/fb4-konto-loeschen/`, Instanz wie der konfigurierte Issuer. Der Ablauf verlangt eine bestehende Anmeldung im selben Browser, zeigt den Benutzernamen, fragt nach und löscht dann das angemeldete Konto. Administratorkonten von Authentik weist er ab.

**Neue Anmeldung davor:** Autorisierungsanfrage wie bei der Anmeldung, zusätzlich `prompt=login`.

**Rückleitung nach der Löschung:** `fb4://auth?konto=geloescht`.

**Einrichtung:** Blueprint `deploy/authentik/blueprints/fsr-kontoloeschung.yaml`.

**Status:** Verhalten am Quellcode von Authentik geprüft (Recherche: github.com/goauthentik/authentik, 2026-12-23): Mit dem Konto entfallen dessen Refresh-Token. Ein Durchlauf gegen die eigene Instanz steht aus.

#### Scenario: Löschseite öffnen
- **WHEN** die App die Löschseite öffnet
- **THEN** ruft sie sie auf derselben Instanz auf, gegen die sie anmeldet
