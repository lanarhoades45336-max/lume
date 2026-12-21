import SwiftUI

@main
struct LumeApp: App {
    @StateObject private var auth = AuthStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(auth)
                .task { await auth.bootstrap() }
                .tint(LumeTheme.accent)
                .preferredColorScheme(nil)
        }
    }
}
