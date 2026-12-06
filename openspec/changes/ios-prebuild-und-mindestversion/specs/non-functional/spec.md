## MODIFIED Requirements

### Requirement: iOS-Mindestversion

Die Mindestversion für iOS muss 16.4 betragen. Herkunft: NEU (vormals NFR-N-010), angehoben von 15 auf 16.4 am 2026-12-06 wegen Expo SDK 57 / React Native 0.86 (`Expo.podspec` verlangt mindestens iOS 16.4).

#### Scenario: Gerät unterhalb der Mindestversion
- **WHEN** ein Gerät mit iOS unter Version 16.4 die App installieren oder starten will
- **THEN** unterstützt das System dieses Gerät nicht
