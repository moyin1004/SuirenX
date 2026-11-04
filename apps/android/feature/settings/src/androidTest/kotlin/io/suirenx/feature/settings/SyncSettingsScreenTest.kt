package io.suirenx.feature.settings

import android.graphics.Bitmap
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import io.suirenx.core.domain.AuthState
import io.suirenx.core.domain.RemoteSyncStatus
import io.suirenx.core.model.BackendServer
import io.suirenx.core.model.BackendSettings
import io.suirenx.core.model.StorageMode
import io.suirenx.core.ui.theme.SuirenXTheme
import io.suirenx.core.ui.R as CopyR
import java.time.Instant
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SyncSettingsScreenTest {
    @get:Rule val rule = createComposeRule()

    @Test fun statisticsStayEqualWhenTimestampWrapsAndFontGrows() {
        val scale = mutableStateOf(1f)
        rule.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density, scale.value)) {
                SuirenXTheme {
                    Box(Modifier.width(320.dp)) {
                        SyncStatistics(RemoteSyncStatus(lastSyncedAt = Instant.parse("2026-10-23T01:42:00Z")))
                    }
                }
            }
        }
        for (fontScale in listOf(1f, 1.3f, 2f)) {
            rule.runOnIdle { scale.value = fontScale }
            val bounds = (0..2).map { rule.onNodeWithTag("sync.stat.$it").fetchSemanticsNode().boundsInRoot }
            bounds.forEach {
                assertEquals(bounds[0].top, it.top, 0.5f)
                assertEquals(bounds[0].height, it.height, 0.5f)
            }
        }
    }

    @Test fun serverIsReadOnlyAndSyncActionsStayInsideStatusCard() {
        val resources = InstrumentationRegistry.getInstrumentation().targetContext.resources
        val syncLabel = resources.getString(CopyR.string.copy_sync_now)
        val stopLabel = resources.getString(CopyR.string.copy_stop_this_request)
        val retryLabel = resources.getString(CopyR.string.copy_retry_sync)
        val url = "https://sync.example.test/"
        val state = mutableStateOf(BackendUiState(
            mode = StorageMode.Remote,
            settings = BackendSettings(listOf(BackendServer(url, "家庭服务器")), url),
            auth = AuthState("demo", true),
        ))
        var syncs = 0
        var stops = 0
        var serverOpens = 0
        rule.setContent {
            SuirenXTheme {
                BackendSettingsScreen(state.value, onAddressChanged = {}, onNameChanged = {},
                    onSave = {}, onSelect = {}, onRetry = {}, onUseLocal = {}, onUseRemote = {},
                    entry = SettingsEntry.Sync, onSyncNow = { syncs++ }, onCancelSync = { stops++ },
                    onOpenServer = { serverOpens++ })
            }
        }
        rule.onNodeWithTag("sync.server").assertHasNoClickAction()
        rule.onNodeWithText(url).assertHasNoClickAction()
        rule.onNodeWithText("家庭服务器").assertHasNoClickAction()
        rule.onRoot().captureToImage().asAndroidBitmap().let { bitmap ->
            val context = InstrumentationRegistry.getInstrumentation().targetContext
            File(context.cacheDir, "sync-settings-light.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
        rule.onNodeWithText(syncLabel).assert(hasAnyAncestor(hasTestTag("sync.status"))).performScrollTo().performClick()
        assertEquals(1, syncs)
        assertEquals(0, serverOpens)
        rule.runOnIdle { state.value = state.value.copy(syncStatus = RemoteSyncStatus(syncing = true)) }
        rule.onNodeWithText(syncLabel).assertDoesNotExist()
        rule.onNodeWithText(stopLabel).assert(hasAnyAncestor(hasTestTag("sync.status"))).performScrollTo().performClick()
        assertEquals(1, stops)
        rule.runOnIdle { state.value = state.value.copy(syncStatus = RemoteSyncStatus(error = "error.network")) }
        rule.onNodeWithText(retryLabel).assert(hasAnyAncestor(hasTestTag("sync.status"))).performScrollTo().performClick()
        assertEquals(2, syncs)
    }
}
