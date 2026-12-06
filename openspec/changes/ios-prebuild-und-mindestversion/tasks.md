## 1. Spec & Konfiguration

- [x] 1.1 `openspec/changes/ios-prebuild-und-mindestversion/specs/non-functional/spec.md`: `iOS-Mindestversion` auf `16.4` anheben.
- [x] 1.2 `app/app.json` und `app/modules/ticket-pdf/ios/TicketPdf.podspec`: `deploymentTarget` auf `16.4` setzen und `./plugins/withIosSceneLifecycle` eintragen.

## 2. Config-Plugin & Tests

- [x] 2.1 `app/plugins/withIosSceneLifecycle.js` anlegen (`withInfoPlist` + `withAppDelegate` idempotent für `UIApplicationSceneManifest` und `SceneDelegate`).
- [x] 2.2 `app/plugins/withIosSceneLifecycle.test.js` (`.ts`) anlegen und Idempotenz sowie Swift-/Plist-Transformation prüfen.

## 3. Reproduzierbarer Prebuild & Build

- [x] 3.1 `npx expo prebuild --clean --platform ios` läuft ohne Fehler durch; `Info.plist`, `AppDelegate.swift`, `Podfile.properties.json` und `project.pbxproj` enthalten die erwarteten Werte (`16.4`, `UIApplicationSceneManifest`, `SceneDelegate`).
- [x] 3.2 `npx expo run:ios --no-bundler` baut mit 0 Fehlern und startet die App im iOS-Simulator ohne Absturz.
- [x] 3.3 Gesamtprüfung: `node tools/spec-check/src/cli.js`, `openspec validate ios-prebuild-und-mindestversion`, `npm run lint`, `npm run typecheck` und `npm test -- --ci` laufen grün; sauberes `app/ios/` ohne `Pods/`/`build/`/`.xcode.env.local` committen.
- [ ] 3.4 Change archivieren (`openspec archive ios-prebuild-und-mindestversion`) bzw. Prüfprotokoll ergänzen.
