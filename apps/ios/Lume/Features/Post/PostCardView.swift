import AVKit
import SwiftUI

struct PostCardView: View {
    let post: Post
    @State private var liked: Bool
    @State private var likeCount: Int

    init(post: Post) {
        self.post = post
        _liked = State(initialValue: post.likedByMe)
        _likeCount = State(initialValue: post.likeCount)
    }

    var body: some View {
        LumeCard {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: LumeTokens.Spacing.s3) {
                    AvatarView(user: post.author)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(post.author.displayName).font(.subheadline.weight(.semibold))
                        Text("@\(post.author.handle) · \(post.createdAt.relativeTime)")
                            .font(.caption).foregroundStyle(LumeTheme.textMuted)
                    }
                    Spacer()
                }
                .padding(LumeTokens.Spacing.s4)

                media

                HStack(spacing: LumeTokens.Spacing.s5) {
                    Button {
                        Task { await toggleLike() }
                    } label: {
                        Label("\(likeCount)", systemImage: liked ? "heart.fill" : "heart")
                            .foregroundStyle(liked ? LumeTheme.like : LumeTheme.textMuted)
                    }
                    Label("\(post.commentCount)", systemImage: "bubble.right")
                        .foregroundStyle(LumeTheme.textMuted)
                    Spacer()
                }
                .font(.subheadline)
                .padding(.horizontal, LumeTokens.Spacing.s4)
                .padding(.top, LumeTokens.Spacing.s3)

                Text(post.caption)
                    .font(.body)
                    .foregroundStyle(LumeTheme.text)
                    .padding(LumeTokens.Spacing.s4)
            }
        }
        .foregroundStyle(LumeTheme.text)
    }

    @ViewBuilder
    private var media: some View {
        if let asset = post.media.first {
            if asset.kind == "video", let hls = asset.hlsUrl, let url = URL(string: hls) {
                VideoPlayer(player: AVPlayer(url: url))
                    .aspectRatio(4 / 5, contentMode: .fit)
                    .background(.black)
            } else if let poster = asset.posterUrl, let url = URL(string: poster) {
                AsyncImage(url: url) { image in
                    image.resizable().scaledToFill()
                } placeholder: {
                    Rectangle().fill(LumeTheme.surfaceAlt)
                }
                .aspectRatio(4 / 5, contentMode: .fill)
                .clipped()
            }
        }
    }

    private func toggleLike() async {
        let next = !liked
        liked = next
        likeCount += next ? 1 : -1
        do {
            let result = try await APIClient.shared.setLike(postId: post.id, liked: next)
            liked = result.liked
            likeCount = result.likeCount
        } catch {
            liked = !next
            likeCount += next ? -1 : 1
        }
    }
}
