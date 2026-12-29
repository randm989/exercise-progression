import CryptoKit
import Foundation

/// One published copy of the web app: its commit, and the SHA-256 of every file it needs.
struct WebVersion: Codable, Equatable {
    var commit: String
    var at: String
    var files: [String: String]

    /// Depends only on the files, so a merge that changes none of them is no update.
    var id: String {
        let lines = files.sorted { $0.key < $1.key }.map { "\($0.key) \($0.value)" }.joined(separator: "\n")
        return String(Self.hash(Data(lines.utf8)).prefix(16))
    }

    /// What came over the network names files to serve, so it is checked before use.
    var isSound: Bool {
        files["index.html"] != nil && files.allSatisfy { path, hash in
            !path.hasPrefix("/") && !path.split(separator: "/", omittingEmptySubsequences: false).contains { $0 == ".." || $0.isEmpty }
                && hash.count == 64 && hash.allSatisfy(\.isHexDigit)
        }
    }

    static func hash(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }
}

/// Keeps a web app inside an app up to date without a reinstall (docs/updates.md). The copy in the app bundle always works;
/// newer ones are downloaded whole, checked, then tried, and one that doesn't start is dropped for the last that did.
/// Knows nothing about exercise, so another app can hold one for each web app it carries.
@MainActor
final class WebUpdates {
    struct Source {
        var list: URL                     // files.json, written once the tests have passed
        var file: (String, String) -> URL // commit, path
    }
    enum Outcome: String { case current, ready, skipped, failed }

    private struct State: Codable {
        var bundle: String
        var current: WebVersion?  // nil: the copy in the bundle
        var previous: WebVersion? // the last one that started before it; nil: the bundle's
        var next: WebVersion?     // downloaded, used from the next start
        var proven = true         // current has started
        var tries = 0
        var bad: [String] = []
    }

    private static let maxTries = 2
    private let source: Source, bundleRoot: URL, folder: URL
    private let fetch: (URL) async throws -> Data
    private let bundled: WebVersion
    private let bundledPaths: [String: String] // hash -> path in the bundle
    private var state: State
    private var checking: Task<Outcome, Never>?

    /// parts: the files and folders of bundleRoot that make up the web app.
    init(source: Source, bundleRoot: URL, parts: [String], folder: URL, fetch: @escaping (URL) async throws -> Data) {
        (self.source, self.bundleRoot, self.folder, self.fetch) = (source, bundleRoot, folder, fetch)
        var files: [String: String] = [:]
        for part in parts {
            for path in Self.paths(under: part, in: bundleRoot) {
                if let data = try? Data(contentsOf: bundleRoot.appendingPathComponent(path)) { files[path] = WebVersion.hash(data) }
            }
        }
        let bundled = WebVersion(commit: "", at: "", files: files)
        self.bundled = bundled
        bundledPaths = Dictionary(files.map { ($0.value, $0.key) }, uniquingKeysWith: { a, _ in a })
        let saved = (try? Data(contentsOf: folder.appendingPathComponent("state.json")))
            .flatMap { try? JSONDecoder().decode(State.self, from: $0) }
        // A new install from the Mac wins over anything downloaded before it.
        state = saved.flatMap { $0.bundle == bundled.id ? $0 : nil } ?? State(bundle: bundled.id)
        try? FileManager.default.createDirectory(at: blobs, withIntermediateDirectories: true)
        save()
        prune()
    }

    var current: WebVersion { state.current ?? bundled }
    var isProven: Bool { state.proven }
    var hasNext: Bool { state.next != nil }
    var canGoBack: Bool { state.current != nil }

    /// Settles which version to show. Call before every load of the page.
    func start() {
        if let next = state.next {
            if state.proven { state.previous = state.current }
            (state.current, state.next, state.proven, state.tries) = (next, nil, false, 0)
        }
        if state.current != nil {
            if !current.files.values.allSatisfy(has) { drop(markBad: false) }
            else if !state.proven {
                if state.tries >= Self.maxTries { drop(markBad: true) } else { state.tries += 1 }
            }
        }
        save()
    }

    /// The page says it has drawn itself.
    func started() {
        guard !state.proven else { return }
        (state.proven, state.tries) = (true, 0)
        save()
    }

    /// Back to the version before this one, which isn't offered again. Its successor will be.
    func goBack() {
        guard state.current != nil else { return }
        drop(markBad: true)
        save()
    }

    func data(for path: String) -> Data? {
        guard let hash = current.files[path] else { return nil }
        if let own = bundledPaths[hash] { return try? Data(contentsOf: bundleRoot.appendingPathComponent(own)) }
        return try? Data(contentsOf: blobs.appendingPathComponent(hash))
    }

    /// Looks for a newer version and downloads it whole. What a dropped connection cut short goes on next time.
    func check() async -> Outcome {
        if let checking { return await checking.value }
        let task = Task { await self.look() }
        checking = task
        defer { checking = nil }
        return await task.value
    }

    private func look() async -> Outcome {
        guard let data = try? await fetch(source.list), let found = try? JSONDecoder().decode(WebVersion.self, from: data),
              found.isSound else { return .failed }
        if found.id == current.id { state.next = nil; save(); return .current }
        if state.bad.contains(found.id) { return .skipped }
        for (path, hash) in found.files where !has(hash) {
            guard let body = try? await fetch(source.file(found.commit, path)), WebVersion.hash(body) == hash,
                  (try? body.write(to: blobs.appendingPathComponent(hash), options: .atomic)) != nil else { return .failed }
        }
        // The page may have been switched while this was downloading.
        if found.id == current.id { return .current }
        if state.bad.contains(found.id) { return .skipped }
        state.next = found
        save()
        return .ready
    }

    // MARK: The results, kept once per version

    /// Each version writes only its own copy, so a bad one can't spoil what the version before it kept.
    func keep(_ text: String) { try? Data(text.utf8).write(to: kept(current.id), options: .atomic) }
    func kept() -> String? { try? String(contentsOf: kept(current.id), encoding: .utf8) }

    // MARK: Files

    private var blobs: URL { folder.appendingPathComponent("files") }
    private func kept(_ id: String) -> URL { folder.appendingPathComponent("results-\(id).json") }
    private func has(_ hash: String) -> Bool {
        bundledPaths[hash] != nil || FileManager.default.fileExists(atPath: blobs.appendingPathComponent(hash).path)
    }

    private func drop(markBad: Bool) {
        if markBad { state.bad = (state.bad + [current.id]).suffix(20) }
        (state.current, state.previous, state.next, state.proven, state.tries) = (state.previous, nil, nil, true, 0)
        if state.current != nil, !current.files.values.allSatisfy(has) { state.current = nil }
    }

    private func save() {
        try? JSONEncoder().encode(state).write(to: folder.appendingPathComponent("state.json"), options: .atomic)
    }

    /// Only at launch: later, a download could be under way.
    private func prune() {
        let versions = [bundled, state.current, state.previous, state.next].compactMap { $0 }
        let hashes = Set(versions.flatMap { $0.files.values })
        let results = Set(versions.map { kept($0.id).lastPathComponent })
        let files = FileManager.default
        for name in (try? files.contentsOfDirectory(atPath: blobs.path)) ?? [] where !hashes.contains(name) {
            try? files.removeItem(at: blobs.appendingPathComponent(name))
        }
        for name in (try? files.contentsOfDirectory(atPath: folder.path)) ?? [] where name.hasPrefix("results-") && !results.contains(name) {
            try? files.removeItem(at: folder.appendingPathComponent(name))
        }
    }

    private static func paths(under part: String, in root: URL) -> [String] {
        let url = root.appendingPathComponent(part)
        var isFolder: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isFolder) else { return [] }
        if !isFolder.boolValue { return [part] }
        let inside = (try? FileManager.default.subpathsOfDirectory(atPath: url.path)) ?? []
        return inside.filter { !($0 as NSString).lastPathComponent.hasPrefix(".") }.map { "\(part)/\($0)" }.filter {
            FileManager.default.fileExists(atPath: root.appendingPathComponent($0).path, isDirectory: &isFolder) && !isFolder.boolValue
        }
    }
}
