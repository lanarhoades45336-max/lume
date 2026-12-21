package app.lume.android.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.lume.design.LumeTokens

@Composable
fun LumeTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val scheme = if (dark) {
        darkColorScheme(
            primary = LumeTokens.Palette.accentDark,
            onPrimary = LumeTokens.Palette.textInverseDark,
            background = LumeTokens.Palette.bgDark,
            onBackground = LumeTokens.Palette.textDark,
            surface = LumeTokens.Palette.surfaceDark,
            onSurface = LumeTokens.Palette.textDark,
            surfaceVariant = LumeTokens.Palette.surfaceAltDark,
            outline = LumeTokens.Palette.borderDark,
        )
    } else {
        lightColorScheme(
            primary = LumeTokens.Palette.accent,
            onPrimary = Color.White,
            background = LumeTokens.Palette.bg,
            onBackground = LumeTokens.Palette.text,
            surface = LumeTokens.Palette.surface,
            onSurface = LumeTokens.Palette.text,
            surfaceVariant = LumeTokens.Palette.surfaceAlt,
            outline = LumeTokens.Palette.border,
        )
    }
    MaterialTheme(colorScheme = scheme, content = content)
}
