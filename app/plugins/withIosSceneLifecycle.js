const { withAppDelegate, withInfoPlist } = require('@expo/config-plugins');

// iOS 27 SDK (Xcode 27.2+) beendet Apps ohne UIScene-Lifecycle beim Start mit
// SIGTRAP (`_UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`).
// Da `expo prebuild` `ios/` aus dem SDK-Template erzeugt (in Expo SDK 57 noch
// mit direktem UIWindow in AppDelegate), ergaenzt dieses Config-Plugin bei
// jedem Prebuild idempotent `UIApplicationSceneManifest` in Info.plist und
// `SceneDelegate` in AppDelegate.swift.

const SCENE_MANIFEST = {
  UIApplicationSupportsMultipleScenes: false,
  UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [
      {
        UISceneConfigurationName: 'Default Configuration',
        UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
      },
    ],
  },
};

const CONFIG_FOR_CONNECTING = [
  '  public func application(',
  '    _ application: UIApplication,',
  '    configurationForConnecting connectingSceneSession: UISceneSession,',
  '    options: UIScene.ConnectionOptions',
  '  ) -> UISceneConfiguration {',
  '    return UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)',
  '  }',
  '',
].join('\n');

// Kein `@objc(SceneDelegate)`: `Info.plist` nutzt `$(PRODUCT_MODULE_NAME).SceneDelegate`,
// was den Swift-modulqualifizierten Klassennamen erwartet.
const SCENE_DELEGATE_CLASS = [
  'class SceneDelegate: UIResponder, UIWindowSceneDelegate {',
  '  var window: UIWindow?',
  '',
  '  func scene(',
  '    _ scene: UIScene,',
  '    willConnectTo session: UISceneSession,',
  '    options connectionOptions: UIScene.ConnectionOptions',
  '  ) {',
  '    guard let windowScene = scene as? UIWindowScene,',
  '          let appDelegate = UIApplication.shared.delegate as? AppDelegate else {',
  '      return',
  '    }',
  '',
  '    let window = UIWindow(windowScene: windowScene)',
  '    self.window = window',
  '    appDelegate.window = window',
  '',
  '    var launchOptions = appDelegate.savedLaunchOptions ?? [:]',
  '    if let url = connectionOptions.urlContexts.first?.url {',
  '      launchOptions[.url] = url',
  '    }',
  '',
  '    appDelegate.reactNativeFactory?.startReactNative(',
  '      withModuleName: "main",',
  '      in: window,',
  '      launchOptions: launchOptions',
  '    )',
  '',
  '    for context in connectionOptions.urlContexts {',
  '      _ = appDelegate.application(UIApplication.shared, open: context.url, options: [:])',
  '    }',
  '    for userActivity in connectionOptions.userActivities {',
  '      _ = appDelegate.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })',
  '    }',
  '  }',
  '',
  '  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {',
  '    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }',
  '    for context in URLContexts {',
  '      _ = appDelegate.application(UIApplication.shared, open: context.url, options: [:])',
  '    }',
  '  }',
  '',
  '  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {',
  '    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }',
  '    _ = appDelegate.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })',
  '  }',
  '',
  '  func sceneDidBecomeActive(_ scene: UIScene) {',
  '    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }',
  '    appDelegate.applicationDidBecomeActive(UIApplication.shared)',
  '  }',
  '',
  '  func sceneWillResignActive(_ scene: UIScene) {',
  '    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }',
  '    appDelegate.applicationWillResignActive(UIApplication.shared)',
  '  }',
  '',
  '  func sceneDidEnterBackground(_ scene: UIScene) {',
  '    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }',
  '    appDelegate.applicationDidEnterBackground(UIApplication.shared)',
  '  }',
  '',
  '  func sceneWillEnterForeground(_ scene: UIScene) {',
  '    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }',
  '    appDelegate.applicationWillEnterForeground(UIApplication.shared)',
  '  }',
  '}',
  '',
].join('\n');

function patchInfoPlist(infoPlist) {
  if (infoPlist.UIApplicationSceneManifest) {
    return infoPlist;
  }
  return {
    ...infoPlist,
    UIApplicationSceneManifest: SCENE_MANIFEST,
  };
}

function patchAppDelegate(contents) {
  if (contents.includes('class SceneDelegate:')) {
    return contents;
  }

  let next = contents;

  if (!next.includes('import UIKit')) {
    const withUiKit = next.replace(
      /(import ReactAppDependencyProvider\n)/,
      '$1import UIKit\n',
    );
    if (withUiKit === next) {
      throw new Error('withIosSceneLifecycle: import ReactAppDependencyProvider nicht gefunden');
    }
    next = withUiKit;
  }

  const withSavedLaunch = next.replace(
    /(var reactNativeFactory: RCTReactNativeFactory\?\n)/,
    '$1  var savedLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?\n',
  );
  if (withSavedLaunch === next) {
    throw new Error('withIosSceneLifecycle: reactNativeFactory-Feld nicht gefunden');
  }
  next = withSavedLaunch;

  const startBlockPattern =
    /#if os\(iOS\) \|\| os\(tvOS\)\s+window = UIWindow\(frame: UIScreen\.main\.bounds\)\s+factory\.startReactNative\([\s\S]*?launchOptions: launchOptions\)\s+#endif/;
  if (!startBlockPattern.test(next)) {
    throw new Error('withIosSceneLifecycle: UIWindow/startReactNative-Block nicht gefunden');
  }
  next = next.replace(startBlockPattern, '    savedLaunchOptions = launchOptions');

  const withConnecting = next.replace(
    /(  \/\/ Linking API\n)/,
    `${CONFIG_FOR_CONNECTING}\n$1`,
  );
  if (withConnecting === next) {
    throw new Error('withIosSceneLifecycle: "// Linking API"-Markierung nicht gefunden');
  }
  next = withConnecting;

  const withSceneDelegate = next.replace(
    /(class ReactNativeDelegate:)/,
    `${SCENE_DELEGATE_CLASS}\n$1`,
  );
  if (withSceneDelegate === next) {
    throw new Error('withIosSceneLifecycle: class ReactNativeDelegate nicht gefunden');
  }

  return withSceneDelegate;
}

function withIosSceneLifecycle(config) {
  let next = withInfoPlist(config, (cfg) => {
    cfg.modResults = patchInfoPlist(cfg.modResults);
    return cfg;
  });

  next = withAppDelegate(next, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      throw new Error('withIosSceneLifecycle: AppDelegate ist nicht in Swift');
    }
    cfg.modResults.contents = patchAppDelegate(cfg.modResults.contents);
    return cfg;
  });

  return next;
}

withIosSceneLifecycle.patchInfoPlist = patchInfoPlist;
withIosSceneLifecycle.patchAppDelegate = patchAppDelegate;

module.exports = withIosSceneLifecycle;
