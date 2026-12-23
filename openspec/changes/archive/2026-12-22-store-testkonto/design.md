# Design

**Vor der Autorisierung statt in den Endpunkten.** Das Testkonto erhält die Berechtigung „FB4-Angehörige" nicht. Eine Middleware beantwortet die ihr bekannten Endpunkte mit Beispieldaten; alles andere läuft in die gewöhnliche Autorisierung und endet dort mit 403. Ein später hinzugefügter Endpunkt gibt dem Testkonto damit schlimmstenfalls nichts, nie echte Daten. Verworfen: eine Verzweigung je Endpunkt, weil eine vergessene Stelle dort echte Daten auslieferte.

**Die Gruppe schlägt alle anderen.** Trägt ein Konto versehentlich zusätzlich die Studierenden- oder eine Verwaltungsgruppe, gilt allein das Testkonto.

**Daten aus einer Wochenvorlage.** Raumübersicht, Tagesbelegung, Raumplan-Termine und Stundenplan entstehen aus derselben Vorlage und passen deshalb zusammen. Module, Lehrende und Räume sind erfunden, die Bezeichnungen tragen „Beispiel" bzw. das nicht vorhandene Gebäude Z. Die Prüfungstermine hängen am Kalendermonat, damit sie zwischen zwei Abrufen nicht wandern und keine falschen Änderungsmeldungen auslösen.

**Keine Ratenbegrenzung und kein ETag** für diese Antworten: Sie entstehen ohne Datenbankzugriff und nur für ein einzelnes, vom FSR vergebenes Konto.

**Mensa-Bewertungen** gibt das Testkonto wie jedes Konto ab; sie betreffen keine geschützten Daten.
