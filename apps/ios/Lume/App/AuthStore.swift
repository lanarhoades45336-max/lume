import Foundation

@MainActor
final class AuthStore: ObservableObject {
    @Published var profile: Profile?
    @Published var ready = false
    @Published var error: String?

    func bootstrap() async {
        profile = await APIClient.shared.currentProfile()
        ready = true
    }

    func login(email: String, password: String) async {
        error = nil
        do {
            _ = try await APIClient.shared.login(email: email, password: password)
            profile = await APIClient.shared.currentProfile()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func register(email: String, password: String, handle: String, displayName: String) async {
        error = nil
        do {
            _ = try await APIClient.shared.register(email: email, password: password, handle: handle, displayName: displayName)
            profile = await APIClient.shared.currentProfile()
        } catch {
            self.error = error.localizedDescription
        }
    }

    func logout() async {
        await APIClient.shared.logout()
        profile = nil
    }
}
