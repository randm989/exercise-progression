import Foundation

// A pretend phone: a bundle folder, a data folder, and a server that can fail.
let files = FileManager.default
let root = files.temporaryDirectory.appendingPathComponent("web-updates-\(UUID().uuidString)")
defer { try? files.removeItem(at: root) }
var server: [String: Data] = [:], asked: [String] = []
func put(_ text: String, _ path: String, in folder: URL) {
    let url = folder.appendingPathComponent(path)
    try! files.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try! Data(text.utf8).write(to: url)
}
func publish(_ commit: String, _ web: [String: String]) {
    let version = WebVersion(commit: commit, at: "2026-12-29T18:00:00Z", files: web.mapValues { WebVersion.hash(Data($0.utf8)) })
    server["/files.json"] = try! JSONEncoder().encode(version)
    for (path, text) in web { server["/\(commit)/\(path)"] = Data(text.utf8) }
}
@MainActor func phone(_ bundle: URL) -> WebUpdates {
    let base = URL(string: "https://example.test")!
    return WebUpdates(
        source: .init(list: base.appendingPathComponent("files.json"), file: { base.appendingPathComponent($0).appendingPathComponent($1) }),
        bundleRoot: bundle, parts: ["index.html", "src"], folder: root.appendingPathComponent("data"),
        fetch: { url in
            asked.append(url.path)
            guard let data = server[url.path] else { throw URLError(.notConnectedToInternet) }
            return data
        })
}
var failures = 0
func expect(_ ok: Bool, _ what: String) { print(ok ? "ok   \(what)" : "FAIL \(what)"); if !ok { failures += 1 } }
@MainActor func page(_ app: WebUpdates) -> String { app.data(for: "index.html").map { String(decoding: $0, as: UTF8.self) } ?? "nothing" }

let one = root.appendingPathComponent("bundle1"), two = root.appendingPathComponent("bundle2")
put("one", "index.html", in: one); put("same", "src/big.js", in: one); put("stray", "src/.DS_Store", in: one)
put("installed later", "index.html", in: two)

var app = phone(one)
app.start()
expect(page(app) == "one" && app.isProven, "opens the bundled copy")
expect(await app.check() == .failed && page(app) == "one", "no signal: nothing changes")

publish("c0", ["index.html": "one", "src/big.js": "same"])
expect(await app.check() == .current, "a merge that changes no app file is no update")

publish("c2", ["index.html": "two", "src/big.js": "same", "src/new.js": "new"])
let whole = server["/c2/src/new.js"]
server["/c2/src/new.js"] = nil
expect(await app.check() == .failed && !app.hasNext, "a download cut short is not used")
server["/c2/src/new.js"] = Data("wrong".utf8)
expect(await app.check() == .failed && !app.hasNext, "a file that doesn't match the list is not used")
server["/c2/src/new.js"] = whole
expect(await app.check() == .ready && page(app) == "one", "a whole download waits for the next start")
expect(!asked.contains("/c2/src/big.js"), "a file the phone has is not downloaded again")

app.keep("results of one")
server = [:]
app = phone(one); app.start()
expect(page(app) == "two" && !app.isProven, "the next start tries it, with no signal")
app.started()
app.keep("results of two")
app = phone(one); app.start()
expect(page(app) == "two" && app.isProven && app.kept() == "results of two", "it stays after it started")

publish("c3", ["index.html": "broken"])
expect(await app.check() == .ready, "a broken version downloads")
app = phone(one); app.start()
expect(page(app) == "broken", "first try")
app = phone(one); app.start()
expect(page(app) == "broken", "second try")
app.keep("spoiled")
app = phone(one); app.start()
expect(page(app) == "two" && app.isProven && app.kept() == "results of two", "then back to the last good one and its results")
expect(await app.check() == .skipped, "the broken one is not tried again")

publish("c4", ["index.html": "four"])
expect(await app.check() == .ready, "its fix is")
app.start(); app.started()
expect(page(app) == "four", "and it can be used without closing the app")
app.goBack(); app.start()
expect(page(app) == "two", "going back by hand")

publish("c5", ["index.html": "five", "../evil": "x"])
expect(await app.check() == .failed, "a list with a path outside the app is refused")
publish("c6", ["src/a.js": "x"])
expect(await app.check() == .failed, "a list with no page is refused")

publish("c7", ["index.html": "seven"])
expect(await app.check() == .ready, "one more")
app.start()
for name in try! files.contentsOfDirectory(atPath: root.appendingPathComponent("data/files").path) {
    try! files.removeItem(at: root.appendingPathComponent("data/files/\(name)"))
}
app = phone(one); app.start()
expect(page(app) == "one", "files gone from the phone: the bundled copy")

app = phone(two); app.start()
expect(page(app) == "installed later" && !app.canGoBack, "a new install wins over older downloads")
try! Data("junk".utf8).write(to: root.appendingPathComponent("data/state.json"))
app = phone(two); app.start()
expect(page(app) == "installed later", "damaged notes: the bundled copy")
print(failures == 0 ? "All good" : "\(failures) failed")
exit(failures == 0 ? 0 : 1)
