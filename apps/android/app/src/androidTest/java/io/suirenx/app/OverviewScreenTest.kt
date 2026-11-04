package io.suirenx.app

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
}
