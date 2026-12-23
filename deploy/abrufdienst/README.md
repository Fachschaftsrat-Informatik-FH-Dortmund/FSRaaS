# Abrufdienst einrichten und betreiben

Der Abrufdienst holt stündlich Stundenplan und Raumtermine vom Webservice des
Fachbereichs (INT-021) und liefert sie an das Backend. Der Webservice antwortet
nur im Hochschulnetz. Der Dienst öffnet keinen Port und speichert nichts.
Spezifikation: Capability `fetch-service`, Entscheidung: ADR 0022.

## Voraussetzungen

- Ein **eigener Container oder eine eigene VM** im Hochschulnetz, **nicht der
  Virtualisierungs-Host selbst**.
- Linux x64 mit systemd (ab Version 249, etwa Debian 12 oder Ubuntu 22.04).
- Pakete `ca-certificates`, `tzdata` und `libicu` (Debian/Ubuntu: das zur
  Version passende `libicu…`). .NET muss nicht installiert sein.
- Ausgehend HTTPS zur Quelle und zum Backend. Eingehend ist für den Dienst
  nichts freizugeben.

## Bauen

Auf einem Rechner mit dem Repo, Node und dem .NET-9-SDK. Zuerst die
Vertragstypen erzeugen, sie liegen nicht im Repo:

```bash
npm --prefix tools/contract-codegen ci
node tools/contract-codegen/src/generate.mjs
dotnet publish backend/src/Fb4.Abrufdienst -c Release -r linux-x64 \
  --self-contained -p:PublishSingleFile=true -o publish/abrufdienst
```

## Einrichten

Die Dateien `publish/abrufdienst/Fb4.Abrufdienst`, `fb4-abrufdienst.service` und
`abrufdienst.env.example` auf den Server kopieren, dann dort:

```bash
sudo install -D -m 755 Fb4.Abrufdienst /opt/fb4-abrufdienst/Fb4.Abrufdienst
sudo install -D -m 600 abrufdienst.env.example /etc/fb4-abrufdienst/abrufdienst.env
sudo install -m 644 fb4-abrufdienst.service /etc/systemd/system/
sudo systemctl daemon-reload
```

Ein Nutzerkonto ist nicht anzulegen: Die Unit nutzt `DynamicUser`, systemd
erzeugt zur Laufzeit einen unprivilegierten Nutzer.

## Konfiguration

`sudoedit /etc/fb4-abrufdienst/abrufdienst.env`

| Eintrag | Bedeutung |
|---|---|
| `Abruf__Schluessel` | Pflicht. Schlüssel zum Liefern (`deploy/README.md` 2.10) |
| `Abruf__QuelleUrl` | Standard `https://ws.inf.fh-dortmund.de/` |
| `Abruf__BackendUrl` | Standard `https://api.fb4.it/v1/` |
| `Abruf__ZusaetzlicheRaeume__0`, `__1`, … | Liste der Räume, z. B. `EFS42-A.3.03`; der Probelauf gibt sie aus |

## Probelauf

Ruft einmal vollständig ab, überträgt nichts und braucht keinen Schlüssel:

```bash
sudo systemd-run --wait --pipe --collect -p DynamicUser=yes \
  -p EnvironmentFile=/etc/fb4-abrufdienst/abrufdienst.env \
  -E HOME=/tmp -p PrivateTmp=yes \
  /opt/fb4-abrufdienst/Fb4.Abrufdienst --probelauf
```

Vor dem ersten Einsatz prüfen:

- Passen die Zahlen zum Studienangebot, und sind es keine oder nur erklärbare
  unbekannte Räume?
- Fehlen Räume, die nur gebucht werden und im Wochenplan nicht vorkommen? Dann
  als zusätzliche Räume eintragen.
- „Stundenplantermine ohne Raumzuordnung": An einem Beispiel nachsehen, ob der
  Termin beim tatsächlich genutzten Raum erscheint. Sonst gälte ein belegter
  Raum als frei.
- Im Prüfungszeitraum: Ist die Zahl der Prüfungen größer als null?

Die ausgegebenen Zeilen `Abruf__ZusaetzlicheRaeume__…` in die Konfiguration
übernehmen und fehlende Räume ergänzen. Sonst kennt der Dienst nach einem Neustart
nur die Räume des aktuellen Wochenplans; in der vorlesungsfreien Zeit können das zu
wenige sein, und die übrigen fehlen dann in der Raumsuche.

## Aktivieren

```bash
sudo systemctl enable --now fb4-abrufdienst
systemctl status fb4-abrufdienst
```

Der erste Durchlauf beginnt sofort und dauert einige Minuten. Danach läuft er
stündlich, nach einem Fehler nach zehn Minuten erneut.

## Protokoll ansehen

```bash
journalctl -u fb4-abrufdienst -n 100          # zuletzt
journalctl -u fb4-abrufdienst -f              # mitlesen
journalctl -u fb4-abrufdienst -p warning      # nur Warnungen und Fehler
```

Ein gelungener Durchlauf schreibt „Stundenplan geliefert" und „Raumplan
geliefert" mit den Anzahlen.

## Aktualisieren

Neu bauen (siehe oben), die Datei auf den Server kopieren, dann:

```bash
sudo install -m 755 Fb4.Abrufdienst /opt/fb4-abrufdienst/Fb4.Abrufdienst
sudo systemctl restart fb4-abrufdienst
```

Es gibt keine automatische Auslieferung: Der Server ist von außen nicht
erreichbar. Nach Änderungen an den Annahme-Schnittstellen im Vertrag muss der
Dienst neu gebaut werden.

## Schlüsselwechsel

Ablauf in `deploy/README.md` Abschnitt 2.10. Hier nur `Abruf__Schluessel`
ersetzen und `sudo systemctl restart fb4-abrufdienst`.

## Überwachung

Der Workflow `.github/workflows/annahme-ueberwachung.yml` fragt alle sechs
Stunden den Health-Check ab und legt bei ausbleibenden Lieferungen ein Issue an.
GitHub schaltet zeitgesteuerte Workflows in öffentlichen Repos nach 60 Tagen
ohne Aktivität ab (mit Hinweis per E-Mail); dann unter *Actions* wieder
einschalten.

## Fehlerbilder

| Meldung oder Beobachtung | Ursache und Abhilfe |
|---|---|
| `Konfiguration unbrauchbar: …` | Der genannte Eintrag fehlt oder ist keine https-Adresse |
| `Backend: … antwortet mit 401 (code schluessel_ungueltig)` | Schlüssel und Hash passen nicht zusammen (`deploy/README.md` 2.10) |
| `Backend: … antwortet mit 413` | `client_max_body_size` in nginx fehlt, oder die Lieferung ist über 10 MB |
| `Backend: … antwortet mit 422 (code lieferung_unplausibel)` | Der Grund steht dahinter. Bei „in der Zukunft" die Uhr des Servers prüfen |
| `Quelle: fbws/timetable liefert keine Sitzung` oder `nicht erreichbar` | Netzzugang prüfen: Antwortet die Quelle von diesem Server aus? |
| `Quelle: … antwortet mit 3xx` | Adresse hat sich geändert oder ein Anmeldeportal liegt davor |
| `Quelle: …: Feld … fehlt` oder `hat den falschen Typ` | Die Schnittstelle hat sich geändert; INT-021 und den Dienst anpassen |
| `Die Quelle kennt den Raum … nicht` | Schreibweise prüfen oder den Eintrag aus den zusätzlichen Räumen nehmen |
| Start scheitert mit `Couldn't find a valid ICU package` | Paket `libicu…` installieren |
| Start scheitert mit `status=226/NAMESPACE` | Der Container erlaubt die Abschottung nicht; Verschachtelung (Nesting) für ihn erlauben oder eine VM nehmen |
