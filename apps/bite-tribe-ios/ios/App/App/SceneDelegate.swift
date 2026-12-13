import Capacitor
import UIKit

/// Owns the app's window under the UIScene lifecycle, which Capacitor 8.5
/// adopted because Xcode 27 requires it (issue #2438).
///
/// The window and its root `BridgeViewController` are created here in code;
/// `Main.storyboard` no longer provides them. URL opens and universal links
/// arrive here instead of in `AppDelegate`, and are forwarded to Capacitor so
/// the App plugin's `appUrlOpen` and `getLaunchUrl()` keep working.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = BridgeViewController()
        window.makeKeyAndVisible()
        self.window = window

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
