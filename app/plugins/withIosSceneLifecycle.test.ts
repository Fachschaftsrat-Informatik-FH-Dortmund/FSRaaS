const plugin = require('./withIosSceneLifecycle');

const STOCK_APP_DELEGATE = `internal import Expo
import React
import ReactAppDependencyProvider

@main
class AppDelegate: ExpoAppDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ExpoReactNativeFactoryDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  // Linking API
  public override func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any] = [:]
  ) -> Bool {
    return super.application(app, open: url, options: options) || RCTLinkingManager.application(app, open: url, options: options)
  }
}

class ReactNativeDelegate: ExpoReactNativeFactoryDelegate {
}
`;

describe('iOS-Mindestversion / UIScene-Lifecycle-Config-Plugin', () => {
  it('ergänzt UIApplicationSceneManifest in Info.plist idempotent', () => {
    const first = plugin.patchInfoPlist({ CFBundleDisplayName: 'FSR Informatik' });
    expect(first.UIApplicationSceneManifest).toEqual({
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    });
    const second = plugin.patchInfoPlist(first);
    expect(second).toBe(first);
  });

  it('stellt AppDelegate.swift idempotent auf SceneDelegate ohne @objc-Attribut um', () => {
    const first = plugin.patchAppDelegate(STOCK_APP_DELEGATE);
    expect(first).toContain('import UIKit');
    expect(first).toContain('var savedLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?');
    expect(first).toContain('savedLaunchOptions = launchOptions');
    expect(first).not.toContain('UIWindow(frame: UIScreen.main.bounds)');
    expect(first).toContain('configurationForConnecting connectingSceneSession: UISceneSession');
    expect(first).toContain('class SceneDelegate: UIResponder, UIWindowSceneDelegate');
    expect(first).not.toContain('@objc(SceneDelegate)');

    const second = plugin.patchAppDelegate(first);
    expect(second).toBe(first);
  });
});
