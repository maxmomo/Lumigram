import Capacitor
import GameKit
import UIKit

/// Game Center for Lumigram (leaderboard + achievements), exposed to the web layer as "GameServices".
/// Same JS API as the Android plugin (Google Play Games); see src/services/game-services.ts.
///
/// The web layer passes short keys ("stars", "tutorial"); the Game Center ids are built here with the
/// prefixes below and must match App Store Connect (store/game-services.md lists them).
@objc(GameServicesPlugin)
public class GameServicesPlugin: CAPPlugin, CAPBridgedPlugin, GKGameCenterControllerDelegate {
    public let identifier = "GameServicesPlugin"
    public let jsName = "GameServices"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "submitScore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlockAchievement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showLeaderboard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showAchievements", returnType: CAPPluginReturnPromise),
    ]

    static let leaderboardPrefix = "lumigram.leaderboard."
    static let achievementPrefix = "lumigram.achievement."

    /// Achievements Game Center already holds as completed, loaded once per sign-in: reporting them again
    /// would show the completion banner again.
    private var completed: Set<String>?
    /// GameKit calls the authenticate handler once per launch (then on sign-in changes): a second sign-in
    /// request would wait forever, so it answers with the current state instead.
    private var handlerInstalled = false

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": true, "signedIn": GKLocalPlayer.local.isAuthenticated])
    }

    /// Apple asks games to authenticate at launch. The handler is kept: GameKit calls it again when the
    /// player signs in or out later (Settings), and may hand over its own sign-in screen to present.
    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let player = GKLocalPlayer.local
            if player.isAuthenticated || self.handlerInstalled {
                call.resolve(["signedIn": player.isAuthenticated])
                return
            }
            self.handlerInstalled = true
            var pending: CAPPluginCall? = call
            player.authenticateHandler = { [weak self] viewController, error in
                if let viewController = viewController {
                    self?.bridge?.viewController?.present(viewController, animated: true)
                    return
                }
                if let error = error { CAPLog.print("[GameServices] sign-in:", error.localizedDescription) }
                self?.completed = nil
                pending?.resolve(["signedIn": player.isAuthenticated])
                pending = nil
            }
        }
    }

    @objc func submitScore(_ call: CAPPluginCall) {
        guard let key = call.getString("leaderboard"), let score = call.getInt("score") else {
            call.reject("leaderboard and score are required")
            return
        }
        guard GKLocalPlayer.local.isAuthenticated else {
            call.reject("Not signed in to Game Center", "NOT_SIGNED_IN")
            return
        }
        GKLeaderboard.submitScore(
            score, context: 0, player: GKLocalPlayer.local,
            leaderboardIDs: [Self.leaderboardPrefix + key]
        ) { error in
            if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
        }
    }

    @objc func unlockAchievement(_ call: CAPPluginCall) {
        guard let key = call.getString("achievement") else {
            call.reject("achievement is required")
            return
        }
        guard GKLocalPlayer.local.isAuthenticated else {
            call.reject("Not signed in to Game Center", "NOT_SIGNED_IN")
            return
        }
        let id = Self.achievementPrefix + key
        loadCompleted { [weak self] done in
            if done.contains(id) {
                call.resolve(["alreadyUnlocked": true])
                return
            }
            let achievement = GKAchievement(identifier: id)
            achievement.percentComplete = 100
            achievement.showsCompletionBanner = true
            GKAchievement.report([achievement]) { error in
                if let error = error {
                    call.reject(error.localizedDescription)
                } else {
                    DispatchQueue.main.async { self?.completed?.insert(id) }
                    call.resolve(["alreadyUnlocked": false])
                }
            }
        }
    }

    /// Calls back on the main queue with the ids of the completed achievements (empty if they cannot be read:
    /// reporting again is harmless, only the banner would repeat).
    private func loadCompleted(_ done: @escaping (Set<String>) -> Void) {
        DispatchQueue.main.async {
            if let completed = self.completed {
                done(completed)
                return
            }
            GKAchievement.loadAchievements { achievements, error in
                DispatchQueue.main.async {
                    let ids = Set((achievements ?? []).filter { $0.isCompleted }.map { $0.identifier })
                    if error == nil { self.completed = ids }
                    done(ids)
                }
            }
        }
    }

    @objc func showLeaderboard(_ call: CAPPluginCall) {
        guard let key = call.getString("leaderboard") else {
            call.reject("leaderboard is required")
            return
        }
        present(call) {
            GKGameCenterViewController(
                leaderboardID: Self.leaderboardPrefix + key, playerScope: .global, timeScope: .allTime)
        }
    }

    @objc func showAchievements(_ call: CAPPluginCall) {
        present(call) { GKGameCenterViewController(state: .achievements) }
    }

    private func present(_ call: CAPPluginCall, _ make: @escaping () -> GKGameCenterViewController) {
        DispatchQueue.main.async {
            guard GKLocalPlayer.local.isAuthenticated else {
                call.reject("Not signed in to Game Center", "NOT_SIGNED_IN")
                return
            }
            guard let host = self.bridge?.viewController else {
                call.reject("No view controller")
                return
            }
            let controller = make()
            controller.gameCenterDelegate = self
            host.present(controller, animated: true)
            call.resolve()
        }
    }

    public func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
        gameCenterViewController.dismiss(animated: true)
    }
}
