## ADDED Requirements

### Requirement: Plattformübliche iOS-Oberfläche mit Liquid Glass

Auf iOS-Geräten mit Systemunterstützung für Liquid Glass (ab iOS 26) muss das System Navigationsleisten (Tab-Leiste, Stack-Kopfzeilen, modale Blätter inklusive des Stundenplan-Verwaltungsblatts) sowie schwebende Bedien- und Hinweiskomponenten (Rückfrage-Pop-ups, Segmentauswahl, Datums- und Wochen-Blätterleisten, Wochentagsleiste, Planungs-Werkzeugzeile sowie Einführungs-, Alters-, Warteschlangen- und Semesterwechsel-Hinweise) mit nativem Liquid Glass darstellen, die Akzentfarbe `#FF6600` für aktive Navigationselemente beibehalten und dem wirksamen hellen oder dunklen Erscheinungsbild folgen. Bei aktivierter Systemeinstellung „Transparenz reduzieren", auf älteren iOS-Ständen sowie auf Android und im Web-Export muss das System stattdessen opake Flächen des Farbsystems verwenden. Kontrastkritische Inhaltsflächen — insbesondere Stundenplan-Kacheln und der weiße Untergrund des Semestertickets — müssen plattformübergreifend opak bleiben. Herkunft: NEU.

#### Scenario: iOS mit aktivem Liquid Glass
- **WHEN** die App auf iOS mit verfügbarer Liquid-Glass-Schnittstelle und deaktivierter Option „Transparenz reduzieren" läuft
- **THEN** nutzt das System natives Liquid Glass für Navigationselemente und schwebende Bedienelemente und passt deren Erscheinungsbild an die wirksame Hell-/Dunkel-Darstellung an

#### Scenario: Rückfall bei reduzierter Transparenz oder auf Android/Web
- **WHEN** die Systemeinstellung „Transparenz reduzieren" aktiv ist oder die App auf Android, im Web oder auf älterem iOS läuft
- **THEN** stellt das System Bedienelemente mit opaken Flächen des Farbsystems dar

#### Scenario: Kontrastkritische Inhaltsflächen bleiben opak
- **WHEN** Stundenplan-Kacheln oder das Semesterticket auf iOS dargestellt werden
- **THEN** bleiben deren Flächen opak, sodass Mindestkontrast und Lesbarkeit durch Kontrollgeräte gewahrt sind
