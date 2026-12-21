import SwiftUI

struct RootView: View {
    @EnvironmentObject private var auth: AuthStore

    var body: some View {
        Group {
            if !auth.ready {
                ProgressView().tint(LumeTheme.accent)
            } else if let profile = auth.profile {
                TabView {
                    FeedView()
                        .tabItem { Label("Feed", systemImage: "house") }
                    UploadView()
                        .tabItem { Label("Create", systemImage: "plus.circle") }
                    ProfileView(handle: profile.handle, isMe: true)
                        .tabItem { Label("Profile", systemImage: "person") }
                }
            } else {
                LoginView()
            }
        }
        .background(LumeTheme.bg.ignoresSafeArea())
    }
}
