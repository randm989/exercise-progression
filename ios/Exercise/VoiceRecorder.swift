import AVFoundation
import UIKit

/// Records what Josh says while he holds the talk button, and hands it to the page as one small sound file. It doesn't
/// send anything: the page decides where it goes, and keeps it when there's no signal. Music keeps playing meanwhile.
@MainActor
final class VoiceRecorder {
    private static let longest: TimeInterval = 60
    private let file = FileManager.default.temporaryDirectory.appendingPathComponent("said.m4a")
    private var recorder: AVAudioRecorder?

    /// "on" once it records, "denied" when iOS doesn't allow the microphone, or "failed". The first time, iOS asks, and
    /// his finger will have left the button by the time this answers: the page then stops it.
    func start() async -> String {
        stop()
        guard await AVAudioApplication.requestRecordPermission() else { return "denied" }
        let session = AVAudioSession.sharedInstance()
        do {
            // Bluetooth stays on its music setting, so headphones don't drop to phone-call sound. The phone's own microphone listens.
            try session.setCategory(.playAndRecord, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothA2DP])
            try session.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try session.setActive(true)
            let recorder = try AVAudioRecorder(url: file, settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 16_000, AVNumberOfChannelsKey: 1,
                AVEncoderBitRateKey: 32_000,
            ])
            guard recorder.record(forDuration: Self.longest) else { stop(); return "failed" }
            self.recorder = recorder
            return "on"
        } catch {
            stop()
            return "failed"
        }
    }

    /// Ends the recording and answers { type, seconds, audio (base64) }, or nil when nothing was recorded.
    func finish() -> [String: Any]? {
        guard let recorder else { return nil }
        let seconds = recorder.isRecording ? recorder.currentTime : Self.longest
        recorder.stop()
        let sound = try? Data(contentsOf: file)
        stop()
        guard let sound, !sound.isEmpty else { return nil }
        return ["type": "audio/mp4", "seconds": seconds, "audio": sound.base64EncodedString()]
    }

    /// Drops whatever was recorded and gives the sound back to other apps.
    func stop() {
        recorder?.stop()
        recorder = nil
        try? FileManager.default.removeItem(at: file)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
