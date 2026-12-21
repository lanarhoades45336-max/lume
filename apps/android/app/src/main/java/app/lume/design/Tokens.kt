package app.lume.design

import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import run.lume.design.LumeRadius
import run.lume.design.LumeColor
import run.lume.design.LumeSpace

/** App-facing aliases over the generated `@lume/design-tokens` surface. */
object LumeTokens {
    object Palette {
        val bg = LumeColor.light.bg
        val bgDark = LumeColor.dark.bg
        val surface = LumeColor.light.surface
        val surfaceDark = LumeColor.dark.surface
        val surfaceAlt = LumeColor.light.surfaceRaised
        val surfaceAltDark = LumeColor.dark.surfaceRaised
        val surfaceSunken = LumeColor.light.surfaceOverlay
        val text = LumeColor.light.textPrimary
        val textDark = LumeColor.dark.textPrimary
        val textInverseDark = LumeColor.dark.textInverse
        val border = LumeColor.light.border
        val borderDark = LumeColor.dark.border
        val accent = LumeColor.light.accent
        val accentDark = LumeColor.dark.accent
        val accentSoft = LumeColor.light.accentSoft
        val like = LumeColor.light.danger
    }

    object Spacing {
        val s2 = LumeSpace.space8
        val s3 = LumeSpace.space12
        val s4 = LumeSpace.space16
        val s5 = LumeSpace.space20
        val s6 = LumeSpace.space24
    }

    object Radius {
        val sm = LumeRadius.radius10
        val lg = LumeRadius.radius20
    }

    object TypeScale {
        val body = 16.sp
        val label = 12.sp
    }
}
