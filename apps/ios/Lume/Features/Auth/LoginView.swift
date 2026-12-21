import SwiftUI
import UIKit

struct LoginView: View {
    @EnvironmentObject private var auth: AuthStore
    @State private var registering = false
    @State private var email = ""
    @State private var password = ""
    @State private var handle = ""
    @State private var displayName = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: LumeTokens.Spacing.s5) {
                VStack(alignment: .leading, spacing: LumeTokens.Spacing.s2) {
                    Text("Lume").font(.system(size: 44, weight: .semibold, design: .serif))
                    Text(registering ? "Make a place for your work." : "Light, kept.")
                        .foregroundStyle(LumeTheme.textMuted)
                }

                if registering {
                    field("Display name", text: $displayName)
                    field("Handle", text: $handle, autocapitalization: .never)
                }
                field("Email", text: $email, keyboard: .emailAddress)
                SecureField("Password", text: $password)
                    .textFieldStyle(.roundedBorder)

                if let error = auth.error {
                    Text(error).foregroundStyle(.red).font(.footnote)
                }

                Button {
                    Task {
                        busy = true
                        defer { busy = false }
                        if registering {
                            await auth.register(email: email, password: password, handle: handle, displayName: displayName)
                        } else {
                            await auth.login(email: email, password: password)
                        }
                    }
                } label: {
                    Text(busy ? "One moment…" : registering ? "Create account" : "Sign in")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .disabled(busy)

                Button(registering ? "I already have an account" : "Create an account") {
                    registering.toggle()
                }
                .font(.footnote)

                Text("Demo: ada@lume.app / lume2026light")
                    .font(.caption)
                    .foregroundStyle(LumeTheme.textMuted)
            }
            .padding(LumeTokens.Spacing.s6)
        }
        .background(LumeTheme.bg.ignoresSafeArea())
    }

    private func field(
        _ title: String,
        text: Binding<String>,
        keyboard: UIKeyboardType = .default,
        autocapitalization: TextInputAutocapitalization = .words
    ) -> some View {
        TextField(title, text: text)
            .textInputAutocapitalization(autocapitalization)
            .keyboardType(keyboard)
            .textFieldStyle(.roundedBorder)
    }
}
