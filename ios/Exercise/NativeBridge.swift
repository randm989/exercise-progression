import UIKit
import UserNotifications
import WebKit

/// Answers `webkit.messageHandlers.native.postMessage({do: …})` from src/native.js. Everything it does is asked for by
/// the web app; it reads nothing back but whether notifications are allowed, the state of its updates, and what was said
/// while the talk button was held.
final class NativeBridge: NSObject, WKScriptMessageHandlerWithReply {
    private let shell: WebShell.Coordinator
    private let voice = VoiceRecorder()
    init(_ shell: WebShell.Coordinator) { self.shell = shell }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any],
              let action = body["do"] as? String else { return replyHandler(nil, "bad message") }
        switch action {
        case "haptic":
            switch body["kind"] as? String {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "tick": UISelectionFeedbackGenerator().selectionChanged() // one notch of a dial
            default: UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            }
            replyHandler(true, nil)
        case "awake":
            UIApplication.shared.isIdleTimerDisabled = body["on"] as? Bool ?? false
            replyHandler(true, nil)
        case "share":
            replyHandler(share(name: body["name"] as? String, text: body["text"] as? String, from: message.webView), nil)
        case "askToRemind":
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
                DispatchQueue.main.async { replyHandler(granted, nil) }
            }
        case "remind":
            remind(body["items"] as? [[String: Any]] ?? [])
            replyHandler(true, nil)
        case "listen":
            Task { @MainActor in replyHandler(await voice.start(), nil) }
        case "heard":
            replyHandler(voice.finish(), nil)
        case "stopListening":
            voice.stop()
            replyHandler(true, nil)
        case "started": // the page has drawn itself; answers the results this version kept
            shell.pageStarted()
            replyHandler(shell.updates.kept() ?? "", nil)
        case "keep":
            if let text = body["text"] as? String { shell.updates.keep(text) }
            replyHandler(true, nil)
        case "version":
            let updates = shell.updates
            replyHandler(["at": updates.current.at, "commit": updates.current.commit,
                          "ready": updates.hasNext, "canGoBack": updates.canGoBack] as [String: Any], nil)
        case "checkForUpdate":
            Task { @MainActor in replyHandler(await shell.check().rawValue, nil) }
        case "useUpdate":
            replyHandler(true, nil)
            if shell.updates.hasNext { shell.load() }
        case "goBack":
            replyHandler(true, nil)
            shell.updates.goBack()
            shell.load()
        default:
            replyHandler(nil, "unknown action")
        }
    }

    /// Replaces every pending reminder. Times are the phone's local time, so a trip moves them along.
    private func remind(_ items: [[String: Any]]) {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        for item in items.prefix(60) { // iOS keeps 64 at most
            guard let id = item["id"] as? String, let title = item["title"] as? String,
                  let day = (item["day"] as? String)?.split(separator: "-").compactMap({ Int($0) }), day.count == 3,
                  let hour = item["hour"] as? Int else { continue }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = item["body"] as? String ?? ""
            content.sound = .default
            let when = DateComponents(year: day[0], month: day[1], day: day[2], hour: hour)
            center.add(UNNotificationRequest(identifier: id, content: content,
                                             trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
        }
    }

    /// Opens the share sheet on a text file. False when there's nothing to share or nowhere to show it.
    private func share(name: String?, text: String?, from view: UIView?) -> Bool {
        guard let name, let text, let host = view?.window?.rootViewController else { return false }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent)
        guard (try? text.write(to: file, atomically: true, encoding: .utf8)) != nil else { return false }
        host.present(UIActivityViewController(activityItems: [file], applicationActivities: nil), animated: true)
        return true
    }
}
