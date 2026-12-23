## Context

Bisher holte das Backend den Raumplan mit zwei Jobs, die App den Stundenplan selbst.
Beides antwortet seit November 2026 nicht mehr.

## Decisions

1. **Der Abrufdienst liefert unser Format, nicht das der Hochschule.** Ändert sich die
   Quelle, ändert sich nur er. Das Backend prüft trotzdem jede Lieferung.
2. **Immer der volle Bestand.** Teillieferungen bräuchten eine Zusammenführung und
   ließen Lücken unbemerkt. Raumplan und Prüfungen entstehen aus einer Lieferung und
   werden in einer Transaktion ersetzt.
3. **Eigener Schlüssel statt Dienstkonto in Authentik.** Er kann nur liefern. Der Server
   hält den SHA-256-Hash (`Annahme:SchluesselSha256`); für einen zufälligen Schlüssel
   mit 256 Bit genügt das ohne Salz und Streckung.
4. **Termine je Studiengang als ein Datensatz.** Das Backend filtert nicht nach Gruppe
   oder Fachsemester. Es braucht dafür keine Tabelle je Termin.
5. **Erreichbarkeit aus dem Alter.** Der Abrufdienst liefert stündlich; nach drei
   ausgebliebenen Lieferungen gilt die Quelle als nicht erreichbar.
6. **App: alte Zwischenspeicher bleiben lesbar.** Schlüssel und Form der gespeicherten
   Termine ändern sich nicht, damit ein geladener Plan die Umstellung übersteht.

## Risks

- Ob die neue Raum-Schnittstelle Termine enthält, die nur im Namen einen Raum nennen,
  ist offen. Fehlen sie, meldet die Raumsuche zu viele Räume als frei.
- Ob Prüfungen weiter am Namen erkennbar sind, ist im Prüfungszeitraum zu prüfen.
