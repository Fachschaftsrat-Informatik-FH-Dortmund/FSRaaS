## Why

Laut `CLAUDE.md` und ADR 0009 entsteht `app/ios/` mit dem ersten iOS-Prebuild und liegt danach wie `app/android/` im Repository. Beim ersten lokalen iOS-Prebuild und Start auf Xcode 27.2 / iOS 27.2 traten zwei Hürden auf:
1. Expo SDK 57 (`Expo.podspec`) und React Native 0.86 setzen mindestens **iOS 16.4** voraus; mit dem bisherigen `deploymentTarget` `15.1` aus `app.json` bricht `pod install` ab.
2. Das Standard-`AppDelegate`-Template von Expo SDK 57 erzeugt noch keinen `UIScene`-Lifecycle; Apps gegen iOS 27 SDK stürzen deshalb beim Start sofort mit `SIGTRAP` (`UIScene life cycle is required for apps built with this SDK`) ab.

## What Changes

- **iOS-Mindestversion von 15 auf 16.4 angehoben** (`openspec/specs/non-functional/spec.md`, `app/app.json`, `app/modules/ticket-pdf/ios/TicketPdf.podspec`).
- **Idempotentes Expo-Config-Plugin `app/plugins/withIosSceneLifecycle.js`:** ergänzt bei jedem `expo prebuild` automatisch `UIApplicationSceneManifest` in `Info.plist` sowie `SceneDelegate` (`UIWindowSceneDelegate`) in `AppDelegate.swift`.
- **Erster sauberer iOS-Prebuild (`app/ios/`):** per `npx expo prebuild --clean --platform ios` erzeugt und ohne `Pods/`/`build/`/`xcuserdata` ins Repository aufgenommen.

## Capabilities

### New Capabilities

Keine.

### Modified Capabilities

- `non-functional`: Requirement „iOS-Mindestversion" wird von Version 15 auf Version 16.4 angepasst.

## Impact

**Roadmap:** Querschnitt / Vorbereitung von Schritt 10 (Auslieferung) und iOS-Entwicklung auf macOS / Xcode 27+.

**Betroffener Code:**
- `app/app.json` (`ios.deploymentTarget`, `expo-build-properties`, `./plugins/withIosSceneLifecycle`)
- `app/modules/ticket-pdf/ios/TicketPdf.podspec` (`:ios => '16.4'`)
- `app/plugins/withIosSceneLifecycle.js` & `app/plugins/withIosSceneLifecycle.test.js`
- `app/ios/` (reproduzierbarer nativer iOS-Prebuild)
