import SwiftUI

struct ProfileView: View {
    let handle: String
    var isMe = false

    @EnvironmentObject private var auth: AuthStore
    @State private var profile: Profile?
    @State private var posts: [Post] = []
    @State private var error: String?

    private let columns = [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: LumeTokens.Spacing.s5) {
                    if let profile {
                        HStack(spacing: LumeTokens.Spacing.s4) {
                            AvatarView(user: UserSummary(id: profile.id, handle: profile.handle, displayName: profile.displayName, avatarUrl: profile.avatarUrl), size: 72)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(profile.displayName).font(.title3.weight(.semibold))
                                Text("@\(profile.handle)").foregroundStyle(LumeTheme.textMuted)
                                HStack(spacing: LumeTokens.Spacing.s4) {
                                    Text("\(profile.postCount) posts")
                                    Text("\(profile.followerCount) followers")
                                }
                                .font(.caption)
                                .foregroundStyle(LumeTheme.textMuted)
                            }
                            Spacer()
                        }
                        if !profile.bio.isEmpty {
                            Text(profile.bio).foregroundStyle(LumeTheme.textMuted)
                        }
                        if !isMe {
                            Button(profile.followedByMe ? "Following" : "Follow") {
                                Task { await toggleFollow(profile) }
                            }
                            .buttonStyle(.borderedProminent)
                        }
                    } else if let error {
                        Text(error).foregroundStyle(.red)
                    } else {
                        ProgressView().tint(LumeTheme.accent)
                    }

                    LazyVGrid(columns: columns, spacing: 8) {
                        ForEach(posts) { post in
                            NavigationLink(value: post) {
                                AsyncImage(url: post.media.first?.posterUrl.flatMap(URL.init(string:))) { image in
                                    image.resizable().scaledToFill()
                                } placeholder: {
                                    Rectangle().fill(LumeTheme.surfaceAlt)
                                }
                                .aspectRatio(1, contentMode: .fill)
                                .clipped()
                            }
                        }
                    }
                    .navigationDestination(for: Post.self) { PostDetailView(post: $0) }
                }
                .padding(LumeTokens.Spacing.s4)
            }
            .background(LumeTheme.bg.ignoresSafeArea())
            .navigationTitle("@\(handle)")
            .task { await load() }
            .refreshable { await load() }
        }
    }

    private func load() async {
        do {
            profile = try await APIClient.shared.profile(handle: handle)
            posts = try await APIClient.shared.posts(handle: handle).items
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func toggleFollow(_ profile: Profile) async {
        if let updated = try? await APIClient.shared.follow(handle: profile.handle, following: !profile.followedByMe) {
            self.profile = updated
        }
    }
}
