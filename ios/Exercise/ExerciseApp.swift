import SwiftUI
import WebKit

@main
struct ExerciseApp: App {
    var body: some Scene {
        WindowGroup { WebShell().ignoresSafeArea().background(Color(red: 0x15 / 255, green: 0x14 / 255, blue: 0x12 / 255)) }
    }
}

/// The web app, full screen: the bundled copy or a newer one that arrived over the network (WebUpdates). Its data
/// (localStorage) lives in this app's own persistent web data store, and belongs to exercise://app whichever copy runs.
struct WebShell: UIViewRepresentable {
    static let repo = "https://raw.githubusercontent.com/randm989/exercise-progression"

    /// The Mac's event store, from the untracked local/events-url.txt bundled at build time; https only.
    static let syncURL: String? = {
        guard let file = Bundle.main.url(forResource: "events-url", withExtension: "txt", subdirectory: "local"),
              let text = try? String(contentsOf: file, encoding: .utf8) else { return nil }
        let url = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return url.hasPrefix("https://") ? url : nil
    }()

    func makeCoordinator() -> Coordinator {
        Coordinator(WebUpdates(
            source: .init(list: URL(string: "\(Self.repo)/phone/files.json")!,
                          file: { commit, path in URL(string: Self.repo)!.appendingPathComponent(commit).appendingPathComponent(path) }),
            bundleRoot: Bundle.main.bundleURL, parts: ["index.html", "styles.css", "src", "icons"],
            folder: URL.applicationSupportDirectory.appendingPathComponent("web-updates"), fetch: download))
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(WebSchemeHandler(context.coordinator.updates), forURLScheme: "exercise")
        config.userContentController.addScriptMessageHandler(NativeBridge(context.coordinator), contentWorld: .page, name: "native")
        if let url = Self.syncURL, let json = try? JSONEncoder().encode(url),
           let js = String(data: json, encoding: .utf8) {
            config.userContentController.addUserScript(WKUserScript(
                source: "window.EP_SYNC_URL = \(js);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        view.isOpaque = false
        view.backgroundColor = .clear
        #if DEBUG
        view.isInspectable = true
        #endif
        context.coordinator.run(view)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    /// Loads the page, moves it to newer versions, and takes it back when one doesn't start.
    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate {
        private static let startLimit: Duration = .seconds(20)
        private static let awayLimit: TimeInterval = 10 * 60 // gone this long, nothing on screen is mid-use
        // A simulator build shows the code it was built from, unless asked: -updates YES.
        #if targetEnvironment(simulator)
        private let checks = UserDefaults.standard.bool(forKey: "updates")
        #else
        private let checks = true
        #endif

        let updates: WebUpdates
        private weak var view: WKWebView?
        private var watch: Task<Void, Never>?
        private var leftAt: Date?

        init(_ updates: WebUpdates) {
            self.updates = updates
            super.init()
            let center = NotificationCenter.default
            center.addObserver(self, selector: #selector(left), name: UIApplication.didEnterBackgroundNotification, object: nil)
            center.addObserver(self, selector: #selector(cameBack), name: UIApplication.willEnterForegroundNotification, object: nil)
        }

        func run(_ view: WKWebView) {
            self.view = view
            load()
            look()
        }

        /// The version is in the address, so no file of another version can come from the web view's cache.
        func load() {
            updates.start()
            view?.load(URLRequest(url: URL(string: "exercise://app/\(updates.current.id)/index.html")!))
            watchStart()
        }

        func pageStarted() {
            watch?.cancel()
            updates.started()
        }

        func check() async -> WebUpdates.Outcome {
            let outcome = await updates.check()
            if outcome == .ready { _ = try? await view?.evaluateJavaScript("window.dispatchEvent(new Event('app-update')); 0") }
            return outcome
        }

        private func look() { if checks { Task { _ = await check() } } }

        private func watchStart() {
            watch?.cancel()
            guard !updates.isProven else { return }
            watch = Task { [weak self] in
                try? await Task.sleep(for: Self.startLimit)
                guard !Task.isCancelled, let self, !self.updates.isProven else { return }
                self.updates.goBack()
                self.load()
            }
        }

        @objc private func left() {
            leftAt = Date()
            watch?.cancel() // time in the background is not the page's fault
        }

        @objc private func cameBack() {
            let away = leftAt.map { Date().timeIntervalSince($0) } ?? 0
            leftAt = nil
            if updates.hasNext, away > Self.awayLimit { load() } else { watchStart() }
            look()
        }

        // iOS can kill the web process under memory pressure, which leaves a blank screen.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

        // Web links open in Safari; following them here would replace the app.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard action.navigationType == .linkActivated, let url = action.request.url,
                  url.scheme == "https" else { return decisionHandler(.allow) }
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        }
    }
}

/// A file from the network, or an error for anything but a 200.
private func download(_ url: URL) async throws -> Data {
    let request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
    let (data, response) = try await URLSession.shared.data(for: request)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    return data
}

/// Serves exercise://app/<version>/<path>; ES modules don't load reliably from file://.
final class WebSchemeHandler: NSObject, WKURLSchemeHandler {
    private let updates: WebUpdates
    init(_ updates: WebUpdates) { self.updates = updates }

    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "json": "application/json; charset=utf-8", "png": "image/png",
        "glb": "model/gltf-binary", "woff2": "font/woff2",
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let version = updates.current.id, path = url.path.dropFirst().split(separator: "/", maxSplits: 1).map(String.init)
        guard path.count == 2, path[0] == version, let body = updates.data(for: path[1]) else {
            return respond(task, url, 404, "text/plain", Data())
        }
        respond(task, url, 200, Self.types[url.pathExtension] ?? "application/octet-stream", body)
    }

    // Responses are sent synchronously in start, so there is nothing to cancel.
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private func respond(_ task: WKURLSchemeTask, _ url: URL, _ status: Int, _ type: String, _ body: Data) {
        let headers = ["Content-Type": type, "Content-Length": String(body.count)]
        task.didReceive(HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(body)
        task.didFinish()
    }
}
