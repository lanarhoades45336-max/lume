import SwiftUI

enum LumeTheme {
    static let bg = dynamic(light: LumeTokens.Palette.bg, dark: LumeTokens.Palette.bgDark)
    static let surface = dynamic(light: LumeTokens.Palette.surface, dark: LumeTokens.Palette.surfaceDark)
    static let surfaceAlt = dynamic(light: LumeTokens.Palette.surfaceAlt, dark: LumeTokens.Palette.surfaceAltDark)
    static let text = dynamic(light: LumeTokens.Palette.text, dark: LumeTokens.Palette.textDark)
    static let textMuted = dynamic(light: LumeTokens.Palette.textMuted, dark: LumeTokens.Palette.textMutedDark)
    static let border = dynamic(light: LumeTokens.Palette.border, dark: LumeTokens.Palette.borderDark)
    static let accent = dynamic(light: LumeTokens.Palette.accent, dark: LumeTokens.Palette.accentDark)
    static let like = dynamic(light: LumeTokens.Palette.like, dark: LumeTokens.Palette.likeDark)

    static let corner = RoundedRectangle(cornerRadius: LumeTokens.Radius.lg, style: .continuous)

    private static func dynamic(light: Color, dark: Color) -> Color {
        Color(UIColor { traits in
            traits.userInterfaceStyle == .dark ? UIColor(dark) : UIColor(light)
        })
    }
}

struct LumeCard<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        content
            .background(LumeTheme.surface)
            .clipShape(LumeTheme.corner)
            .overlay(LumeTheme.corner.stroke(LumeTheme.border, lineWidth: 1))
    }
}

struct AvatarView: View {
    let user: UserSummary
    var size: CGFloat = 36

    var body: some View {
        Group {
            if let avatar = user.avatarUrl, let url = URL(string: avatar) {
                AsyncImage(url: url) { image in
                    image.resizable().scaledToFill()
                } placeholder: {
                    initials
                }
            } else {
                initials
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
    }

    private var initials: some View {
        ZStack {
            LumeTheme.accent.opacity(0.18)
            Text(String(user.displayName.prefix(2)).uppercased())
                .font(.system(size: size * 0.36, weight: .semibold, design: .serif))
                .foregroundStyle(LumeTheme.accent)
        }
    }
}

extension String {
    var relativeTime: String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        guard let date = formatter.date(from: self) ?? ISO8601DateFormatter().date(from: self) else { return "" }
        let seconds = max(1, Date().timeIntervalSince(date))
        if seconds < 60 { return "\(Int(seconds))s" }
        if seconds < 3600 { return "\(Int(seconds / 60))m" }
        if seconds < 86_400 { return "\(Int(seconds / 3600))h" }
        return "\(Int(seconds / 86_400))d"
    }
}
