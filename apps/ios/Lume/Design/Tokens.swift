import SwiftUI

/// App-facing aliases over the generated `@lume/design-tokens` surface.
/// Values come from packages/design-tokens/dist/ios/LumeTokens.swift — edit tokens there, not here.
public enum LumeTokens {
    public enum Palette {
        public static let bg = LumeColor.light.bg
        public static let bgDark = LumeColor.dark.bg
        public static let surface = LumeColor.light.surface
        public static let surfaceDark = LumeColor.dark.surface
        public static let surfaceAlt = LumeColor.light.surfaceRaised
        public static let surfaceAltDark = LumeColor.dark.surfaceRaised
        public static let text = LumeColor.light.textPrimary
        public static let textDark = LumeColor.dark.textPrimary
        public static let textMuted = LumeColor.light.textSecondary
        public static let textMutedDark = LumeColor.dark.textSecondary
        public static let border = LumeColor.light.border
        public static let borderDark = LumeColor.dark.border
        public static let accent = LumeColor.light.accent
        public static let accentDark = LumeColor.dark.accent
        public static let like = LumeColor.light.danger
        public static let likeDark = LumeColor.dark.danger
    }

    public enum Spacing {
        public static let s2 = LumeSpace.space8
        public static let s3 = LumeSpace.space12
        public static let s4 = LumeSpace.space16
        public static let s5 = LumeSpace.space20
        public static let s6 = LumeSpace.space24
    }

    public enum Radius {
        public static let sm = LumeRadius.radius10
        public static let md = LumeRadius.radius14
        public static let lg = LumeRadius.radius20
    }

    public enum Motion {
        public static let fast = 0.14
        public static let base = 0.2
        public static let slow = 0.42
    }
}
