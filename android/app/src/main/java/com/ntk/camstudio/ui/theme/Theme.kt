package com.ntk.camstudio.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

// Studio Noir (Default Dark) — matches Web CSS tokens 1:1
val StudioNoirCanvas = Color(0xFF0B0C10)
val StudioNoirElevated = Color(0xFF1C1F28)
val StudioNoirWell = Color(0xFF111318)
val StudioNoirIndigo = Color(0xFF6366F1)
val StudioNoirCrimson = Color(0xFFFF3B30)
val StudioNoirEmerald = Color(0xFF10B981)
val StudioNoirAmber = Color(0xFFF59E0B)
val StudioNoirText = Color(0xFFF4F4F6)
val StudioNoirMuted = Color(0xFF8E95A5)

// Daylight Atelier (Light) — matches Web CSS tokens 1:1
val DaylightCanvas = Color(0xFFF5F4F0)
val DaylightElevated = Color(0xFFFFFFFF)
val DaylightWell = Color(0xFFEAE8E1)
val DaylightIndigo = Color(0xFF4F46E5)
val DaylightCrimson = Color(0xFFE11D48)
val DaylightEmerald = Color(0xFF059669)
val DaylightAmber = Color(0xFFD97706)
val DaylightText = Color(0xFF111318)
val DaylightMuted = Color(0xFF5A6170)

private val StudioNoirScheme = darkColorScheme(
    primary = StudioNoirIndigo,
    onPrimary = Color.White,
    secondary = StudioNoirEmerald,
    tertiary = StudioNoirAmber,
    error = StudioNoirCrimson,
    background = StudioNoirCanvas,
    onBackground = StudioNoirText,
    surface = StudioNoirElevated,
    onSurface = StudioNoirText,
    surfaceVariant = StudioNoirWell,
    onSurfaceVariant = StudioNoirMuted
)

private val DaylightAtelierScheme = lightColorScheme(
    primary = DaylightIndigo,
    onPrimary = Color.White,
    secondary = DaylightEmerald,
    tertiary = DaylightAmber,
    error = DaylightCrimson,
    background = DaylightCanvas,
    onBackground = DaylightText,
    surface = DaylightElevated,
    onSurface = DaylightText,
    surfaceVariant = DaylightWell,
    onSurfaceVariant = DaylightMuted
)

val StudioTypography = Typography(
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 16.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 13.sp
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp
    )
)

@Composable
fun NtkStudioTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) StudioNoirScheme else DaylightAtelierScheme,
        typography = StudioTypography,
        content = content
    )
}
