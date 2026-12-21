import SwiftUI

struct PostDetailView: View {
    let post: Post
    @State private var comments: [Comment] = []
    @State private var draft = ""
    @State private var sending = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: LumeTokens.Spacing.s5) {
                PostCardView(post: post)

                VStack(alignment: .leading, spacing: LumeTokens.Spacing.s3) {
                    Text("Comments").font(.headline)
                    ForEach(comments) { comment in
                        HStack(alignment: .top, spacing: LumeTokens.Spacing.s3) {
                            AvatarView(user: comment.author, size: 30)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(comment.author.displayName).font(.subheadline.weight(.semibold))
                                Text(comment.body).font(.subheadline)
                            }
                            Spacer()
                        }
                    }
                    if comments.isEmpty {
                        Text("No comments yet.").font(.subheadline).foregroundStyle(LumeTheme.textMuted)
                    }

                    HStack(spacing: LumeTokens.Spacing.s3) {
                        TextField("Add a comment", text: $draft, axis: .vertical)
                            .textFieldStyle(.roundedBorder)
                        Button(sending ? "…" : "Post") {
                            Task { await send() }
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(sending || draft.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                .padding(LumeTokens.Spacing.s4)
                .background(LumeTheme.surface)
                .clipShape(LumeTheme.corner)
            }
            .padding(LumeTokens.Spacing.s4)
        }
        .background(LumeTheme.bg.ignoresSafeArea())
        .navigationTitle("Post")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            comments = (try? await APIClient.shared.comments(postId: post.id))?.items ?? []
        }
    }

    private func send() async {
        let body = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        sending = true
        defer { sending = false }
        if let comment = try? await APIClient.shared.addComment(postId: post.id, body: body) {
            comments.insert(comment, at: 0)
            draft = ""
        }
    }
}
