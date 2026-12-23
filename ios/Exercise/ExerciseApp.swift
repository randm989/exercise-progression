import SwiftUI
import WebKit

@main
struct ExerciseApp: App {
    var body: some Scene {
        WindowGroup { WebShell().ignoresSafeArea().background(Color(red: 0x15 / 255, green: 0x14 / 255, blue: 0x12 / 255)) }
    }
}

/// The bundled web app, full screen. Its data (localStorage) lives in this app's own persistent web data store.
struct WebShell: UIViewRepresentable {
    static let start = URL(string: "exercise://app/index.html")!

    /// The Mac's event store, from the untracked local/events-url.txt bundled at build time; https only.
    static let syncURL: String? = {
        guard let file = Bundle.main.url(forResource: "events-url", withExtension: "txt", subdirectory: "local"),
              let text = try? String(contentsOf: file, encoding: .utf8) else { return nil }
        let url = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return url.hasPrefix("https://") ? url : nil
    }()

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "exercise")
        config.userContentController.addScriptMessageHandler(NativeBridge(), contentWorld: .page, name: "native")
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
        view.load(URLRequest(url: Self.start))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        // iOS can kill the web process under memory pressure, which leaves a blank screen.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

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

/// Serves exercise://app/<path> from the app bundle; ES modules don't load reliably from file://.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "json": "application/json; charset=utf-8", "png": "image/png",
        "glb": "model/gltf-binary", "woff2": "font/woff2",
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let root = Bundle.main.bundleURL.standardizedFileURL
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let body = try? Data(contentsOf: file) else {
            return respond(task, url, 404, "text/plain", Data())
        }
        respond(task, url, 200, Self.types[file.pathExtension] ?? "application/octet-stream", body)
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
