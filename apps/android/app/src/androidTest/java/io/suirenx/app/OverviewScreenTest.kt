package io.suirenx.app

import io.suirenx.core.ui.localization.AppTool
import io.suirenx.core.ui.localization.ToolMode
import io.suirenx.core.ui.localization.ToolDisplayPreferences
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import io.suirenx.core.ui.R as CopyR
import io.suirenx.core.ui.theme.SuirenXTheme
import io.suirenx.feature.assets.AssetsUiState
import io.suirenx.feature.expiry.ExpiryUiState
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class OverviewScreenTest {
    @get:Rule val rule = createComposeRule()

    @Test fun retryRemainsAvailableOnlyWhenDataCannotLoad() {
        val resources = InstrumentationRegistry.getInstrumentation().targetContext.resources
        val state = mutableStateOf(AssetsUiState(isLoading = false))
        var retries = 0
        rule.setContent {
            SuirenXTheme {
                OverviewScreen(state.value, ExpiryUiState(loading = false),
                    onAssets = {}, onSupplies = {}, onSync = {}, onRefresh = { retries++ })
            }
        }
        rule.onNodeWithContentDescription(resources.getString(CopyR.string.copy_refresh_overview)).assertDoesNotExist()
        rule.onNodeWithText(resources.getString(CopyR.string.copy_retry_loading)).assertDoesNotExist()
        rule.runOnIdle { state.value = state.value.copy(errorMessage = "error_local_read_failed") }
        rule.onNodeWithText(resources.getString(CopyR.string.copy_retry_loading)).performScrollTo().performClick()
        assertEquals(1, retries)
    }
    @Test fun homeCardVisibilityIsIndependentFromToolAvailability() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val preferences = mutableStateOf(io.suirenx.core.ui.localization.ToolDisplayPreferences())
        rule.setContent {
            SuirenXTheme {
                OverviewScreen(AssetsUiState(isLoading = false), ExpiryUiState(loading = false), {}, {}, {}, {},
                    preferences = preferences.value)
            }
        }
        val cardTitle = context.getString(CopyR.string.copy_expiry_items)
        rule.onNodeWithText(cardTitle).assertExists()
        rule.onNodeWithText(context.getString(CopyR.string.home_cards)).assertDoesNotExist()
        rule.onNodeWithText(context.getString(CopyR.string.show_expiry_card)).assertDoesNotExist()
        rule.runOnIdle { preferences.value = ToolDisplayPreferences(mapOf(AppTool.Expiry to ToolMode.ToolsOnly)) }
        rule.onNodeWithText(cardTitle).assertDoesNotExist()
        rule.onNodeWithText(context.getString(CopyR.string.home_cards)).assertDoesNotExist()
        rule.runOnIdle { preferences.value = ToolDisplayPreferences(mapOf(AppTool.Expiry to ToolMode.Disabled)) }
        rule.onNodeWithText(cardTitle).assertDoesNotExist()
        rule.runOnIdle { preferences.value = ToolDisplayPreferences(mapOf(AppTool.Expiry to ToolMode.Home)) }
        rule.onNodeWithText(cardTitle).assertExists()
    }

    @Test fun toolModeSurvivesReload() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val prefs = io.suirenx.core.ui.localization.ToolPreferences
        prefs.load(context)
        val original = prefs.state.value.mode(AppTool.Expiry)
        try {
            for (mode in ToolMode.entries) {
                prefs.select(context, AppTool.Expiry, mode)
                prefs.load(context)
                assertEquals(mode, prefs.state.value.mode(AppTool.Expiry))
            }
        } finally { prefs.select(context, AppTool.Expiry, original) }
    }

    @Test fun previousBooleanChoicesRemainCompatible() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val saved = context.getSharedPreferences("tools", android.content.Context.MODE_PRIVATE)
        val oldMode = saved.getString("expiry.mode", null)
        val oldEnabled = if (saved.contains("expiry_enabled")) saved.getBoolean("expiry_enabled", true) else null
        val oldCard = if (saved.contains("expiry_card")) saved.getBoolean("expiry_card", true) else null
        val prefs = io.suirenx.core.ui.localization.ToolPreferences
        try {
            saved.edit().remove("expiry.mode").putBoolean("expiry_enabled", true).putBoolean("expiry_card", false).commit()
            prefs.load(context)
            assertEquals(ToolMode.ToolsOnly, prefs.state.value.mode(AppTool.Expiry))
            saved.edit().putBoolean("expiry_enabled", false).commit()
            prefs.load(context)
            assertEquals(ToolMode.Disabled, prefs.state.value.mode(AppTool.Expiry))
        } finally {
            val editor = saved.edit()
            if (oldMode == null) editor.remove("expiry.mode") else editor.putString("expiry.mode", oldMode)
            if (oldEnabled == null) editor.remove("expiry_enabled") else editor.putBoolean("expiry_enabled", oldEnabled)
            if (oldCard == null) editor.remove("expiry_card") else editor.putBoolean("expiry_card", oldCard)
            editor.commit(); prefs.load(context)
        }
    }

}

@RunWith(AndroidJUnit4::class)
class ToolPreferencesNavigationTest {
    @get:Rule val rule = androidx.compose.ui.test.junit4.createAndroidComposeRule<MainActivity>()

    @Test fun toolOptionsControlEntriesAndSurviveRecreation() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val prefs = io.suirenx.core.ui.localization.ToolPreferences
        prefs.load(context)
        val original = prefs.state.value.mode(AppTool.Expiry)
        fun text(id: Int) = context.getString(id)
        fun tab(id: Int) { rule.onAllNodesWithText(text(id), useUnmergedTree = true).onLast().performClick() }
        fun choose(id: Int) { rule.onNodeWithText(text(id)).performScrollTo().performClick() }
        fun openOptions() {
            tab(CopyR.string.copy_settings)
            rule.onNodeWithText(text(CopyR.string.tool_settings)).performScrollTo().performClick()
        }
        try {
            rule.runOnIdle { prefs.select(context, AppTool.Expiry, ToolMode.Home) }
            tab(CopyR.string.copy_overview)
            rule.onNodeWithText(text(CopyR.string.home_cards)).assertDoesNotExist()
            openOptions()
            choose(CopyR.string.tool_mode_tools_only)
            tab(CopyR.string.copy_tools)
            rule.onNodeWithText(text(CopyR.string.copy_expiry_items)).assertExists()
            tab(CopyR.string.copy_overview)
            rule.onNodeWithText(text(CopyR.string.copy_expiry_items)).assertDoesNotExist()
            openOptions()
            choose(CopyR.string.tool_mode_disabled)
            rule.activityRule.scenario.recreate()
            rule.waitForIdle()
            assertEquals(ToolMode.Disabled, prefs.state.value.mode(AppTool.Expiry))
            tab(CopyR.string.copy_tools)
            rule.onNodeWithText(text(CopyR.string.copy_expiry_items)).assertDoesNotExist()
            openOptions()
            choose(CopyR.string.tool_mode_home)
            tab(CopyR.string.copy_overview)
            rule.onNodeWithText(text(CopyR.string.copy_expiry_items)).assertExists()
            rule.onNodeWithText(text(CopyR.string.home_cards)).assertDoesNotExist()
        } finally { rule.runOnIdle { prefs.select(context, AppTool.Expiry, original) } }
    }
}
