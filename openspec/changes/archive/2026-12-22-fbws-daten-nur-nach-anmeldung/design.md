## Context

ADR 0022 legt fest, wer die Daten sehen darf. Anmeldung und Gruppen-Claim gibt
es bereits für die Verwaltung.

## Decisions

1. **Gruppe statt Anmeldung allein.** Eine Authentik-Gruppe (Vorgabe
   `FB4-Studierende`, konfigurierbar) wird zur Rolle `fb4-angehoerige`. Die
   Rollen FSR-Redaktion und Moderation schließen sie ein. Ein bloß angemeldetes
   Konto erhält 403 mit `nicht_berechtigt`, ein fehlendes Token 401.
2. **Ein Schutz an einer Stelle.** Eine Erweiterungsmethode für geschützte
   Leseendpunkte setzt Berechtigung, Ratenbegrenzung und ETag. Die Antwort trägt
   `Cache-Control: private, no-cache`, damit kein gemeinsamer Zwischenspeicher
   sie weitergibt. Die Ratenbegrenzung zählt weiter je Netzadresse; ein Zähler je
   Konto hielte fest, wer abruft.
3. **Eigener App-Client für geschützte Daten.** Nur er sendet das Token. Ohne
   Sitzung schlägt er fehl, ohne eine Anfrage zu senden.
4. **Sperransicht um den Inhalt.** Sie unterscheidet: nicht angemeldet, nicht
   berechtigt, Anmeldung nicht eingerichtet. Die Rolle aus dem Token steuert nur
   die Anzeige, maßgeblich bleibt das Backend.
5. **Bestand auf dem Gerät.** Beim Abmelden bleibt der persönliche Plan. Der
   Zwischenspeicher der Raumdaten wird verworfen, er gehört nicht zum Plan.

## Risks

- Ohne eingerichtete Gruppe in Authentik sieht niemand außer den
  Verwaltungsrollen die Daten. `deploy/` beschreibt die Einrichtung.
- Eine offline eingereihte Besetzt-Meldung kann nach dem Abmelden nicht mehr
  übertragen werden und erscheint als fehlgeschlagener Eintrag, den die Person
  verwirft oder nach erneuter Anmeldung wiederholt. Nach 90 Minuten zählt sie nicht mehr.
