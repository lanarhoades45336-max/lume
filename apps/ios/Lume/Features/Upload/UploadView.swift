import AVFoundation
import CoreMedia
import PhotosUI
import SwiftUI
import UIKit

struct UploadView: View {
    @State private var pickerItem: PhotosPickerItem?
    @State private var payload: Data?
    @State private var kind = "image"
    @State private var caption = ""
    @State private var phase: String?
    @State private var progress = 0.0
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                PhotosPicker(selection: $pickerItem, matching: .any(of: [.images, .videos])) {
                    Label(payload == nil ? "Choose a photo or video" : "Change selection", systemImage: "photo.on.rectangle")
                }
                .onChange(of: pickerItem) { _, item in
                    Task { await load(item) }
                }

                TextField("Caption", text: $caption, axis: .vertical)
                    .lineLimit(3...6)

                Button("Publish") {
                    Task { await publish() }
                }
                .disabled(payload == nil || phase == "Uploading…")

                if let phase {
                    VStack(alignment: .leading, spacing: 6) {
                        ProgressView(value: progress)
                        Text(phase).font(.footnote).foregroundStyle(LumeTheme.textMuted)
                    }
                }
                if let error {
                    Text(error).foregroundStyle(.red).font(.footnote)
                }
            }
            .navigationTitle("Create")
        }
    }

    private func load(_ item: PhotosPickerItem?) async {
        guard let item else { return }
        error = nil
        do {
            payload = try await item.loadTransferable(type: Data.self)
            kind = item.supportedContentTypes.contains { $0.conforms(to: .movie) } ? "video" : "image"
        } catch {
            self.error = "That file could not be read."
        }
    }

    private func publish() async {
        guard let payload else { return }
        error = nil
        progress = 0
        phase = "Preparing…"

        do {
            let mime = kind == "video" ? "video/mp4" : "image/jpeg"
            var width: Int?
            var height: Int?
            var durationMs: Int?

            if kind == "video" {
                let url = FileManager.default.temporaryDirectory.appendingPathComponent("lume-\(UUID().uuidString).mp4")
                try payload.write(to: url)
                let asset = AVURLAsset(url: url)
                let duration = try await asset.load(.duration)
                durationMs = Int(CMTimeGetSeconds(duration) * 1000)
                if let track = try await asset.loadTracks(withMediaType: .video).first {
                    let size = try await track.load(.naturalSize)
                    width = Int(size.width)
                    height = Int(size.height)
                }
            } else if let image = UIImage(data: payload) {
                width = Int(image.size.width)
                height = Int(image.size.height)
            }

            let session = try await APIClient.shared.initUpload(
                UploadInit(kind: kind, mime: mime, bytes: payload.count, durationMs: durationMs, width: width, height: height)
            )

            phase = "Uploading…"
            for part in 1...session.partCount {
                let start = (part - 1) * session.partSize
                let end = min(start + session.partSize, payload.count)
                let chunk = payload.subdata(in: start..<end)
                try await APIClient.shared.uploadPart(uploadId: session.uploadId, part: part, data: chunk)
                progress = Double(part) / Double(session.partCount)
            }

            phase = "Processing…"
            _ = try await APIClient.shared.completeUpload(uploadId: session.uploadId)
            _ = try await APIClient.shared.createPost(caption: caption, mediaIds: [session.mediaId])
            phase = "Published."
            caption = ""
            self.payload = nil
            pickerItem = nil
        } catch {
            phase = nil
            self.error = error.localizedDescription
        }
    }
}
