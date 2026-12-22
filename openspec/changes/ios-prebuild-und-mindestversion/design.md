## Context

`app/android/` liegt nach ADR 0009 bereits eingecheckt im Repository und nutzt Expo-Config-Plugins (`withNotifeeMaven.js`, `withAndroidReleaseSigning.js`), damit ein erneuter `expo prebuild`-Lauf Anpassungen nicht überschreibt. Für iOS galt bislang der Platzhalter `app/ios/` entsteht erst beim ersten iOS-Prebuild (`CLAUDE.md`).

## Goals / Non-Goals

**Goals:**
- Reproduzierbares `npx expo prebuild --clean --platform ios` ohne manuelle Nacharbeit in `app/ios/`.
- Startfähiger iOS-Build unter Xcode 27.2 / iOS 27.2 Simulator (`UIScene`-Lifecycle).
- Einchecken des sauberen `app/ios/`-Grundbestands (ohne `Pods/`, `build/`, `.xcode.env.local`, `xcuserdata`).

**Non-Goals:**
- Noch kein Apple-Store-Signing, Fastlane/TestFlight-Workflow oder CI-macOS-Runner (folgt in Roadmap-Schritt 10).
- Keine Änderung an iOS-Berechtigungen oder Push-Infrastruktur.

## Decisions

**1. iOS-Mindestversion auf `16.4` anheben.**
`Expo.podspec` in Expo SDK 57 verlangt `:ios => '16.4'`. Eine Beibehaltung von iOS 15 ist mit Expo SDK 57 / React Native 0.86 nicht baubar. Die Plattform-Mindestversion in `non-functional` wird daher per Spec-Delta auf `16.4` nachgeführt und einheitlich in `app.json`, `expo-build-properties` und `TicketPdf.podspec` gesetzt.

**2. `UIScene`-Lifecycle als Config-Plugin `withIosSceneLifecycle.js`.**
Wie die bestehenden Android-Plugins wird der `UIScene`-Lifecycle idempotent über `withInfoPlist` und `withAppDelegate` angewandt:
- `Info.plist`: `UIApplicationSceneManifest` mit `$(PRODUCT_MODULE_NAME).SceneDelegate` (ohne `@objc(SceneDelegate)` auf der Swift-Klasse, damit der Modul-qualifizierte Name stimmt).
- `AppDelegate.swift`: `savedLaunchOptions` in `didFinishLaunchingWithOptions`, `configurationForConnecting` sowie `SceneDelegate` mit Weiterleitung von URL-Kontexten, Universal Links und Lifecycle-Events an `ExpoAppDelegate` / `ExpoReactNativeFactory`.

## Risks / Trade-offs

- [Ältere Geräte mit iOS 15.x entfallen] → Unvermeidbar durch Expo SDK 57 (`Expo.podspec` `:ios => '16.4'`); in `non-functional` ausdrücklich ausgewiesen.
- [Künftiger Expo-SDK-Wechsel liefert `UIScene` selbst im Template] → Das Plugin prüft `class SceneDelegate:` idempotent und legt die Konfiguration nur an, wenn sie noch fehlt.
