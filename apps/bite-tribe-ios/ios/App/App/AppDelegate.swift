import UIKit
import Capacitor
import FirebaseCore
import FirebaseAppCheck
import FirebaseMessaging

class BiteTribeAppCheckProviderFactory: NSObject, AppCheckProviderFactory {
    func createProvider(with app: FirebaseApp) -> AppCheckProvider? {
        // App Attest has no simulator implementation - AppCheckCore logs
        // "App Attest is not supported" and no token is ever issued. Because
        // App Check is enforced on Authentication, Firestore and Storage, that
        // makes a simulator unable to sign in at all, surfacing as a generic
        // "Something went wrong" rather than anything about attestation.
        //
        // The debug provider emits a token that can be registered in the
        // Firebase console, which is what makes simulator work against the
        // production project possible.
        //
        // This is a compile-time branch, not a runtime flag: an App Store or
        // TestFlight build is always compiled for a device, so the debug
        // provider cannot reach a release binary even by misconfiguration.
        #if targetEnvironment(simulator)
        return AppCheckDebugProvider(app: app)
        #else
        return AppAttestProvider(app: app)
        #endif
    }
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Override point for customization after application launch.
      let providerFactory = BiteTribeAppCheckProviderFactory()
      AppCheck.setAppCheckProviderFactory(providerFactory)
      FirebaseApp.configure()
        return true
    }

  func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    
    Messaging.messaging().apnsToken = deviceToken
    Messaging.messaging().token(completion: { (token, error) in
      if let error = error {
          NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
      } else if let token = token {
          NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: token)
      }
    })
  }

  func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
  }
  
    // Under the UIScene lifecycle (Capacitor 8.5, issue #2438) the window,
    // URL opens and universal links belong to `SceneDelegate`, and iOS no
    // longer calls the AppDelegate's foreground/background methods. Launch
    // and the remote-notification callbacks above stay here.
    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }

}
