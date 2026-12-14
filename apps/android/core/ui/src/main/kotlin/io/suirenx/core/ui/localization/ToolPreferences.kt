package io.suirenx.core.ui.localization

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.suirenx.core.ui.R
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Stable tool identities used by native UI preferences. */
enum class AppTool(val key: String, val title: Int) {
    Expiry("expiry", R.string.copy_expiry_items),
}

enum class ToolMode(val key: String, val title: Int, val description: Int) {
    Home("home", R.string.tool_mode_home, R.string.tool_mode_home_description),
    ToolsOnly("tools_only", R.string.tool_mode_tools_only, R.string.tool_mode_tools_only_description),
    Disabled("disabled", R.string.tool_mode_disabled, R.string.tool_mode_disabled_description),
}

data class ToolDisplayPreferences(val modes: Map<AppTool, ToolMode> = emptyMap()) {
    fun mode(tool: AppTool): ToolMode = modes[tool] ?: ToolMode.Home
    val expiryEnabled: Boolean get() = mode(AppTool.Expiry) != ToolMode.Disabled
    val expiryCard: Boolean get() = mode(AppTool.Expiry) == ToolMode.Home
}

/** Device display preferences; never part of business backups or synchronization. */
object ToolPreferences {
    private val mutable = MutableStateFlow(ToolDisplayPreferences())
    val state = mutable.asStateFlow()
    fun load(context: Context) {
        val prefs = context.getSharedPreferences("tools", Context.MODE_PRIVATE)
        mutable.value = ToolDisplayPreferences(AppTool.entries.associateWith { tool ->
            val fallback = when (tool) { AppTool.Expiry -> when {
                !prefs.getBoolean("expiry_enabled", true) -> ToolMode.Disabled
                !prefs.getBoolean("expiry_card", true) -> ToolMode.ToolsOnly
                else -> ToolMode.Home
            } }
            ToolMode.entries.firstOrNull { it.key == prefs.getString("${tool.key}.mode", null) } ?: fallback
        })
    }
    fun select(context: Context, tool: AppTool, mode: ToolMode) {
        context.getSharedPreferences("tools", Context.MODE_PRIVATE).edit().putString("${tool.key}.mode", mode.key).apply()
        mutable.value = ToolDisplayPreferences(mutable.value.modes + (tool to mode))
    }
}

@Composable
fun rememberToolPreferences(): State<ToolDisplayPreferences> {
    val context = LocalContext.current.applicationContext
    remember(context) { ToolPreferences.load(context); true }
    return ToolPreferences.state.collectAsStateWithLifecycle()
}
