import SwiftUI

struct FeedView: View {
    @State private var posts: [Post] = []
    @State private var loading = true
    @State private var error: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(spacing: LumeTokens.Spacing.s5) {
                    if loading {
                        ProgressView().padding(.top, 80).tint(LumeTheme.accent)
                    } else if let error {
                        Text(error).foregroundStyle(.red).padding()
                    } else if posts.isEmpty {
                        Text("Nothing here yet.").foregroundStyle(LumeTheme.textMuted).padding(.top, 80)
                    } else {
                        ForEach(posts) { post in
                            NavigationLink(value: post) {
                                PostCardView(post: post)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                .padding(.horizontal, LumeTokens.Spacing.s4)
                .padding(.vertical, LumeTokens.Spacing.s5)
            }
            .background(LumeTheme.bg.ignoresSafeArea())
            .navigationTitle("Lume")
            .navigationDestination(for: Post.self) { post in
                PostDetailView(post: post)
            }
            .refreshable { await load() }
            .task { if posts.isEmpty { await load() } }
        }
    }

    private func load() async {
        do {
            posts = try await APIClient.shared.feed().items
            error = nil
        } catch {
            self.error = error.localizedDescription
        }
        loading = false
    }
}
