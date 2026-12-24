## MODIFIED Requirements

### Requirement: INT-012 — Authentik (Identitätsanbieter)

**Status: in Betrieb, Federation zur FH eingerichtet.** Das System muss Authentik als einzigen Identitätsanbieter für App, Admin-Oberfläche und Backend verwenden. Herkunft: NEU. Entschieden 2026-08-25, siehe `specs/decisions/0010-authentik-als-identitaetsanbieter.md`.

**Zweck**
Trägt das Konto, das für das Verfassen von Mensa-Bewertungen (RATE), die E-Key-Verwaltung (EKEY) und den Zugang zur Verwaltung (ADMIN) benötigt wird, und liefert zugleich die Rollenzugehörigkeit (FSR-Redaktion, Moderation) als Claim.

**Aufruf**
OpenID Connect, Authorization-Code-Fluss mit PKCE, Redirect über den Systembrowser. Die Instanz läuft eigenbetrieben auf demselben Hetzner-VPS wie INT-008; Issuer ist `https://auth.fsrfb4.de/application/o/fb4-app/`, Client-Kennung `fb4-app` (öffentlicher Client), Scopes `openid profile email offline_access`. Die Anbindung an die Hochschule erfolgt **nicht** aus der App, sondern als Upstream-Federation innerhalb von Authentik gegen den Microsoft-Mandanten der FH Dortmund. Für App und Backend ist dieser Upstream unsichtbar. Ausdrücklich ausgeschlossen bleibt jede Nachbildung eines Formular-Logins gegen ein Hochschulsystem, wie sie beide Alt-Apps praktizieren (INT-006, INT-017) — siehe Capability `security-and-privacy`.

**Adressen der Anmeldung**
Die Discovery liegt unter `https://auth.fsrfb4.de/application/o/fb4-app/.well-known/openid-configuration`; einen doppelten Schrägstrich vor `.well-known` beantwortet Authentik mit 404, ebenso den Token-Endpunkt `https://auth.fsrfb4.de/application/o/token/` ohne den abschließenden Schrägstrich. Rücksprung der nativen App ist `fb4://auth`, Rücksprung der Verwaltungsoberfläche im Browser `https://api.fb4.it/admin/` mit abschließendem Schrägstrich. Beide sind in Authentik als exakte Redirect-Adressen hinterlegt. Beim Abmelden muss auch die Sitzung bei Authentik enden, danach leitet Authentik zurück; dafür sind `fb4://auth` und `https://api.fb4.it/admin/` zusätzlich als Rücksprung nach der Abmeldung hinterlegt.

**Anmeldung über die Hochschule**
Die Quelle trägt in Authentik den Slug `microsoft`; daraus folgt die bei der Hochschule hinterlegte Redirect-Adresse `https://auth.fsrfb4.de/source/oauth/callback/microsoft/`. Die App-Registrierung ist auf Studierende des FB4 beschränkt. Bei der ersten Anmeldung muss Authentik ein eigenes Konto anlegen und ihm die Gruppe `FB4-Studierende` zuweisen. Ein bestehendes Konto darf es dabei nicht allein wegen gleicher E-Mail-Adresse oder gleichen Benutzernamens verknüpfen. Vom Hochschulkonto kommen Kennung, Name und E-Mail-Adresse; Gruppen der Hochschule werden nicht abgefragt.

**Antwortstruktur**
Standardkonform: ID-Token und Access-Token als JWT, Nutzerangaben über den Userinfo-Endpunkt. Rollen als Gruppen-Claim.

**Authentifizierung:** Gegenüber Authentik: das gewählte Anmeldeverfahren der Instanz. Für Studierende des FB4 ist das die Weiterleitung an den FH-Mandanten; eigene Authentik-Konten legt der FSR im Einzelfall an. Gegenüber der Hochschule weist sich Authentik mit einem Client Secret aus, das 12 Monate gilt und nur in Authentik hinterlegt ist.

**Eigentümer/Betreiber:** FSR FB4 selbst (Authentik-Instanz). Der Upstream-Mandant liegt bei der FH Dortmund.

**Verfügbarkeit:** Eigener Verantwortungsbereich, wie INT-008. Ein Ausfall betrifft alle kontogebundenen Funktionen gleichzeitig, auch neue Abrufe von Stundenplan- und Raumdaten (ADR 0022); kontofreie Lesefunktionen bleiben unberührt.

**Risiko:** Gering bis mittel. Verbleibendes Risiko ist der Eigenbetrieb einer weiteren sicherheitskritischen Komponente (Aktualisierung, Sicherung, Verfügbarkeit).

**Ersatzoption:** Nicht zutreffend — Authentik ist selbst die Ersatzoption für den zuvor angenommenen, ungeklärten Hochschul-SSO-Weg.

**Verwaltungs-API (Gruppen und Mitgliedschaft).** Für die Rollenzuweisung schreibt das Backend die Gruppenmitgliedschaft in Authentik über dessen REST-Verwaltungs-API unter `https://<instanz>/api/v3/`. Rollen sind Authentik-Gruppen; das Backend hält keine eigene Rollentabelle.

| Zweck | Aufruf (Authentik `api/v3`) | Ausgewertete Felder |
|---|---|---|
| Konto-ID zu einem Benutzernamen ermitteln | `GET core/users/?username={Benutzername}` | `results[].pk` (Ganzzahl), `results[].username` |
| Gruppen-ID zu einem Namen ermitteln | `GET core/groups/?name={Gruppenname}` | `results[].pk` (UUID), `results[].name` |
| Mitglieder einer Gruppe lesen | `GET core/groups/{pk}/` | `pk`, `name`, `users_obj[].pk` (Ganzzahl), `users_obj[].username`, `users_obj[].name` |
| Konto einer Gruppe hinzufügen | `POST core/groups/{pk}/add_user/` mit `{ "pk": "{kontoId}" }` | HTTP-Status |
| Konto aus einer Gruppe entfernen | `POST core/groups/{pk}/remove_user/` mit `{ "pk": "{kontoId}" }` | HTTP-Status |

Die Verwaltungsoberfläche listet Konten mit bestehender Rolle über den Gruppen-Lesepfad. Ein Konto **ohne** bisherige Rolle benennt die bedienende Person über den Benutzernamen; das Backend löst ihn über `core/users/?username=` zur `pk` auf, bevor Aussperrprüfung und Protokolleintrag darauf arbeiten. Eine bereits numerische Kennung wird ohne Auflösung übernommen.

**Authentifizierung (Verwaltungs-API):** Bearer-Token eines Authentik-Dienstkontos (Intent *API*), das Konten lesen und die Mitgliedschaft allein in `FSR-Redaktion` und `Moderation` ändern darf. Es darf kein Mitglied von `authentik Admins` sein, damit ein abhandengekommenes Token nicht die ganze Instanz öffnet. Token und Basis-URL kommen ausschließlich aus der Backend-Konfiguration bzw. einem Secret-Mechanismus, nie aus dem Quellcode oder einer Feature-Capability.

**Status dieser Teil-Schnittstelle:** Lesepfad **live verifiziert am 2026-09-03** gegen die damalige eigenbetriebene Instanz: `GET core/groups/?name=…` liefert je Gruppe `pk`/`name`, `GET core/groups/{pk}/` liefert `users_obj` mit genau den Feldern `pk`/`username`/`name`. Die Gruppen `FSR-Redaktion` und `Moderation` existieren. Der Schreibpfad (`add_user`/`remove_user`) und die Benutzernamen-Auflösung sind strukturell aus derselben API bekannt, ein Round-Trip gegen die Instanz steht noch aus. Vertragstest gegen diese Struktur: `AuthentikDirectoryContractTests`. Ohne konfigurierte API meldet das Backend die Rollenverwaltung als „nicht verfügbar" (503), statt still zu scheitern.

**Status:** in Betrieb unter `auth.fsrfb4.de` seit 2026-12-22, OIDC-Discovery und Anmeldung über die Hochschule dort verifiziert (2026-12-22). Offen: der Schreib-Round-Trip der Verwaltungs-API.

#### Scenario: Rollenverwaltung ohne konfigurierte API
- **WHEN** die Authentik-Verwaltungs-API nicht konfiguriert ist
- **THEN** meldet das Backend die Rollenverwaltung als nicht verfügbar (503), statt still zu scheitern

#### Scenario: Anmeldung in der Verwaltungsoberfläche
- **WHEN** sich eine Person im Browser an der Verwaltungsoberfläche anmeldet
- **THEN** führt der Rücksprung auf die ausgelieferte Oberfläche unter `/admin/`, und die Anmeldung wird dort abgeschlossen

#### Scenario: Abmeldung in der Verwaltungsoberfläche
- **WHEN** sich eine Person in der Verwaltungsoberfläche abmeldet und danach erneut anmeldet
- **THEN** führt Authentik nach der Abmeldung zur Oberfläche zurück, und die neue Anmeldung fragt wieder nach dem Konto

#### Scenario: Anmelden bei noch offenem Abmeldefenster
- **WHEN** eine Person in der Verwaltungsoberfläche auf „Anmelden“ klickt, während das Fenster der Abmeldung noch offen ist
- **THEN** schließt die Oberfläche dieses Fenster und öffnet die Anmeldung

#### Scenario: Erste Anmeldung über die Hochschule
- **WHEN** sich eine Person erstmals über die Hochschule anmeldet
- **THEN** legt Authentik ein Konto an, das der Gruppe `FB4-Studierende` angehört

#### Scenario: Gleiche E-Mail-Adresse wie ein bestehendes Konto
- **WHEN** die E-Mail-Adresse des Hochschulkontos bereits zu einem eigenen Authentik-Konto gehört
- **THEN** übernimmt die Anmeldung über die Hochschule dieses Konto nicht
