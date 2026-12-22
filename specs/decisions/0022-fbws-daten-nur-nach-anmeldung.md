---
nummer: 0022
titel: Stundenplan- und Raumdaten nur nach Anmeldung, Bezug über einen Abrufdienst in der FH
status: angenommen
datum: 2026-12-22
betrifft:
  - 0004-identitaet-und-anmeldung.md
  - 0010-authentik-als-identitaetsanbieter.md
  - 0016-api-versionierung-und-deprecation.md
  - ../../openspec/specs/backend-and-api/spec.md
  - ../../openspec/specs/identity-and-moderation/spec.md
  - ../../openspec/specs/integrations/spec.md
  - ../../openspec/specs/room-finder/spec.md
  - ../../openspec/specs/schedule/spec.md
  - ../../openspec/specs/security-and-privacy/spec.md
---

# ADR 0022: Stundenplan- und Raumdaten nur nach Anmeldung, Bezug über einen Abrufdienst in der FH

## Kontext

Der Stundenplan-Webservice des Fachbereichs (FBWS) ist seit November 2026 nicht mehr öffentlich abrufbar. Der Fachbereich hat am 2026-12-22 mitgeteilt, dass Stundenplan- und Raumdaten aus Sicherheitsgründen nicht mehr weltweit offen einsehbar sein sollen, sondern nur mit Berechtigung.

Der bisherige Aufbau verträgt sich damit nicht: Die App ruft Stundenplandaten unmittelbar beim FBWS ab, und das eigene Backend liefert Raumbelegung, Prüfungstermine und Raumliste ohne Anmeldung aus. Selbst mit wiederhergestelltem Zugang würde das Backend die Daten erneut öffentlich machen. ADR 0004 und ADR 0010 sahen ein Konto nur für Schreibvorgänge und die Verwaltung vor.

## Entscheidung

1. **Nur für Berechtigte.** Das Backend liefert Stundenplan, Raumbelegung, Prüfungstermine, die gepflegte Raumliste (Größe, E-Key, Schließzeit) und die Laufwege nur an angemeldete Personen mit der Berechtigung „FB4-Angehörige" aus. Mensa, News, Links, Semestertermine und Semesterticket bleiben ohne Konto nutzbar.
2. **Berechtigung aus Authentik.** Die Berechtigung ist eine Authentik-Gruppe. Wer sich über die Hochschulanmeldung anmeldet, erhält sie dort automatisch; deren App-Registrierung ist auf Studierende des FB4 beschränkt. Eigene Authentik-Konten erhalten sie nur durch Zuweisung im Einzelfall. Die Verwaltungsrollen schließen sie ein.
3. **Kein Bezug zur Person.** Das Backend prüft die Berechtigung, hält aber nicht fest, wer welche Daten abruft. Auch Besetzt-Meldungen setzen die Anmeldung voraus und werden weiterhin ohne Konto gespeichert.
4. **Auf dem Gerät bleibt der Plan.** Ein geladener Stundenplan bleibt nach dem Abmelden erhalten und exportierbar; nur neue Abrufe brauchen die Anmeldung.
5. **Abrufdienst in der Hochschule.** Ein eigener kleiner Dienst auf einem Server im Hochschulnetz ruft den FBWS ab und überträgt den Bestand ausschließlich ausgehend über HTTPS an das Backend. Es entsteht keine Verbindung vom Backend ins Hochschulnetz. Die App spricht den FBWS nicht mehr selbst an.
6. **Prüfung durch die App Stores.** Für sie gibt es ein Testkonto, das ausschließlich erfundene Beispieldaten sieht.

## Alternativen mit Konsequenzen

| Option | Aufwand | Nutzen | Nachteile |
|---|---|---|---|
| **Anmeldung im Backend, Abrufdienst in der Hochschule (gewählt)** | hoch | erfüllt die Vorgabe des Fachbereichs; keine Verbindung von außen ins Hochschulnetz; Daten bleiben bei Ausfall des Dienstes als letzter Stand verfügbar | Stundenplan und Raumsuche brauchen ein Konto und hängen damit an Authentik; ein weiterer Dienst zu betreiben |
| Daten weiterhin ohne Anmeldung ausliefern | gering | keine Hürde für Studierende | widerspricht der Vorgabe des Fachbereichs |
| Tunnel oder VPN zwischen Backend und Hochschulnetz | gering | kein eigener Dienst | ein kompromittiertes Backend hätte einen Weg ins Hochschulnetz |
| Jedes Gerät ruft den FBWS selbst ab | mittel | keine Zwischenspeicherung außerhalb der Hochschule | außerhalb des Hochschulnetzes nur mit gesonderter Anmeldung am Fachbereich; nicht für diesen Zweck vorgesehen |
| Stundenplan und Raumsuche streichen | gering | keine Abstimmung nötig | die beiden meistgenutzten Bereiche der Alt-Apps entfielen |

## Konsequenzen

- ADR 0010 stellte fest, ein Ausfall von Authentik lasse Lesefunktionen unberührt. Das gilt für die genannten Daten nicht mehr: Neue Abrufe scheitern dann, der Bestand auf dem Gerät bleibt nutzbar.
- Eigene Authentik-Konten mit E-Mail-Bestätigung (Übergangslösung aus ADR 0010) reichen für diese Daten nicht aus.
- Die Ermittlung der Gruppenkennung über die Matrikelnummer (INT-019) entfällt: Sie setzte den unmittelbaren Zugriff der App auf den FBWS voraus, und über das Backend müssten Matrikelnummern laufen. Die Gruppe wird von Hand eingegeben.
- Studierende anderer Fachbereiche und Lehrende haben keinen Zugriff, solange die App-Registrierung auf Studierende des FB4 beschränkt ist.
- Das Feld `raeume` entfällt aus der öffentlichen Antwort von `/stammdaten`, und die betroffenen Endpunkte verlangen ein Zugriffstoken. Beides bricht die Schnittstelle im Sinne von ADR 0016. Eine neue Hauptversion entsteht trotzdem nicht: Die alte weiterzubetreiben, hielte genau den offenen Zugang aufrecht, der geschlossen werden soll, und die App ist noch in keinem Store veröffentlicht.
- Die Raumliste steht als Erstbefüllung im öffentlichen Quellcode und seiner Historie. Der Zugriffsschutz des Backends ändert daran nichts.

## Offene Punkte

- Kennzeichnung von Prüfungen in der neuen Raum-Schnittstelle.
