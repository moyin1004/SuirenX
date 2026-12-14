package io.suirenx.feature.assets

import io.suirenx.core.domain.AssetRepository
import io.suirenx.core.domain.BackendRepository
import io.suirenx.core.domain.GetAssetsUseCase
import io.suirenx.core.domain.GetAssetUseCase
import io.suirenx.core.domain.UpdateAssetArchiveUseCase
import io.suirenx.core.domain.UpdateAssetStatusUseCase
import io.suirenx.core.model.Asset
import io.suirenx.core.model.AssetStatus
import io.suirenx.core.model.BackendSettings
import io.suirenx.core.model.NewAsset
import java.time.LocalDate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AssetsViewModelTest {
    private val dispatcher = StandardTestDispatcher()

    @Before fun setUp() = Dispatchers.setMain(dispatcher)
    @After fun tearDown() = Dispatchers.resetMain()

    @Test fun localReadFailureRemainsVisibleWithConflictAndRetryDoesNotUpload() = runTest(dispatcher) {
        val asset = Asset("a1", "One", 100, LocalDate.now(), AssetStatus.Active, "", 1, 100)
        val repo = FakeRepository().apply { seed(asset); failList = true }
        var uploads = 0
        val sync = object : io.suirenx.core.domain.RemoteSyncRepository {
            override val status = MutableStateFlow(io.suirenx.core.domain.RemoteSyncStatus(
                conflicts = listOf(io.suirenx.core.domain.AssetSyncConflict("a1", asset, asset, 1, 2)),
            ))
            override suspend fun refreshStatus() = Result.success(Unit)
            override suspend fun retry(): Result<Unit> { uploads++; return Result.success(Unit) }
            override suspend fun resolveConflict(assetId: String, resolution: io.suirenx.core.domain.SyncConflictResolution) = Result.success(Unit)
            override suspend fun resolveExpiryConflict(expiryId: String, resolution: io.suirenx.core.domain.SyncConflictResolution) = Result.success(Unit)
        }
        val vm = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), AssetChangeNotifier(), remoteSync = sync)
        advanceUntilIdle()
        assertEquals("error_local_read_failed", vm.uiState.value.errorMessage)
        assertFalse(vm.uiState.value.isLoading)
        assertEquals(1, vm.uiState.value.syncStatus.conflicts.size)

        repo.failList = false
        vm.refresh()
        advanceUntilIdle()
        assertEquals(null, vm.uiState.value.errorMessage)
        assertEquals(listOf(asset), vm.uiState.value.assets)
        assertEquals(1, vm.uiState.value.syncStatus.conflicts.size)
        assertEquals(0, uploads)
    }

    @Test fun filteredOverviewFollowsStatusAndTagsWhileHomeOnlyIncludesActive() {
        val active = Asset("active", "Desk", 10_000, LocalDate.now(), AssetStatus.Active, "", 10, 1_000, tags = listOf("工作"))
        val personal = active.copy(id = "personal", name = "Camera", priceCents = 20_000, dailyCostCents = 2_000, tags = listOf("旅行"))
        val retired = active.copy(id = "retired", status = AssetStatus.Retired, priceCents = 3_000)
        val archived = active.copy(id = "archived", priceCents = 4_000, archivedAt = java.time.Instant.now())
        val initial = AssetsUiState(assets = listOf(active, personal, retired, archived))

        assertEquals(AssetFilter.Active, initial.selectedFilter)
        assertEquals(listOf("active", "personal"), initial.visibleAssets.map { it.id })
        assertEquals(30_000L, initial.filteredOverview.totalPriceCents)
        assertEquals(3_000L, initial.filteredOverview.totalDailyCostCents)
        val tagged = initial.copy(selectedTags = setOf("工作"))
        assertEquals(10_000L, tagged.filteredOverview.totalPriceCents)
        assertEquals(1, tagged.filteredOverview.totalCount)
        val retiredState = tagged.copy(selectedFilter = AssetFilter.Retired)
        assertEquals(3_000L, retiredState.filteredOverview.totalPriceCents)
        assertEquals(1_000L, retiredState.filteredOverview.totalDailyCostCents)
        assertEquals(1, retiredState.filteredOverview.retiredCount)
        val archiveState = tagged.copy(selectedFilter = AssetFilter.Archived)
        assertEquals(4_000L, archiveState.filteredOverview.totalPriceCents)
        assertEquals(1_000L, archiveState.filteredOverview.totalDailyCostCents)
        assertEquals(0, archiveState.filteredOverview.activeCount)
        assertEquals(1, archiveState.filteredOverview.totalCount)
        val all = initial.copy(selectedFilter = AssetFilter.All)
        assertEquals(setOf("active", "personal", "retired", "archived"), all.visibleAssets.map { it.id }.toSet())
        assertEquals(37_000L, all.filteredOverview.totalPriceCents)
        assertEquals(5_000L, all.filteredOverview.totalDailyCostCents)
        assertEquals(4, all.filteredOverview.totalCount)
        assertEquals(2, all.filteredOverview.activeCount)
        assertEquals(1, all.filteredOverview.retiredCount)
        assertEquals(1, all.filteredOverview.archivedCount)
        val allTagged = all.copy(selectedTags = setOf("工作"))
        assertEquals(setOf("active", "retired", "archived"), allTagged.visibleAssets.map { it.id }.toSet())
        assertEquals(17_000L, allTagged.filteredOverview.totalPriceCents)
        val empty = tagged.copy(selectedTags = setOf("不存在"))
        assertEquals(0L, empty.filteredOverview.totalPriceCents)
        assertEquals(0, empty.filteredOverview.totalCount)
        for (state in listOf(initial, tagged, retiredState, archiveState, all, allTagged, empty)) {
            assertEquals(30_000L, state.overview.totalPriceCents)
            assertEquals(3_000L, state.overview.totalDailyCostCents)
            assertEquals(2, state.overview.totalCount)
        }
    }

    @Test fun homeOverviewOnlyIncludesUnarchivedActiveAssets() = runTest(dispatcher) {
        val repo = FakeRepository().apply {
            seed(Asset("a1", "MacBook", 1_000_000, LocalDate.now(), AssetStatus.Active, "", 10, 5_000))
            seed(Asset("a2", "Kindle", 300_000, LocalDate.now(), AssetStatus.Retired, "", 300, 1_000))
        }
        val vm = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), AssetChangeNotifier())
        advanceUntilIdle()

        val overview = vm.uiState.value.overview
        assertEquals(1_000_000L, overview.totalPriceCents)
        assertEquals(5_000L, overview.totalDailyCostCents)
        assertEquals(1, overview.activeCount)
        assertEquals(0, overview.retiredCount)
        assertEquals(1, overview.totalCount)
    }

    @Test fun filterChipsApplyLocallyWithoutRefetch() = runTest(dispatcher) {
        val repo = FakeRepository().apply {
            seed(Asset("a1", "One", 100, LocalDate.now(), AssetStatus.Active, "", 1, 100))
            seed(Asset("a2", "Two", 200, LocalDate.now(), AssetStatus.Active, "", 1, 200))
            seed(Asset("a3", "Three", 300, LocalDate.now(), AssetStatus.Retired, "", 1, 300))
        }
        val vm = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), AssetChangeNotifier())
        advanceUntilIdle()
        val callsAfterLoad = repo.listCalls

        vm.onFilterSelected(AssetFilter.Retired)
        advanceUntilIdle()
        assertEquals(listOf("Three"), vm.uiState.value.visibleAssets.map { it.name })
        assertEquals(callsAfterLoad, repo.listCalls)

        vm.onFilterSelected(AssetFilter.Active)
        advanceUntilIdle()
        assertEquals(listOf("One", "Two"), vm.uiState.value.visibleAssets.map { it.name })
        // The overview stays global regardless of the selected chip.
        assertEquals(2, vm.uiState.value.overview.totalCount)
        assertEquals(callsAfterLoad, repo.listCalls)
    }

    @Test fun changeNotifierTriggersRefresh() = runTest(dispatcher) {
        val repo = FakeRepository().apply {
            seed(Asset("a1", "One", 100, LocalDate.now(), AssetStatus.Active, "", 1, 100))
        }
        val notifier = AssetChangeNotifier()
        val vm = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), notifier)
        advanceUntilIdle()
        assertEquals(1, vm.uiState.value.assets.size)

        repo.seed(Asset("a2", "Two", 200, LocalDate.now(), AssetStatus.Active, "", 1, 200))
        notifier.notifyAssetChanged()
        advanceUntilIdle()
        assertEquals(2, vm.uiState.value.assets.size)
    }

    @Test fun sortingAndTagFiltersStayLocalAndCanBeCombined() = runTest(dispatcher) {
        val repo = FakeRepository().apply {
            seed(Asset("a1", "Desk", 300, LocalDate.of(2026, 1, 1), AssetStatus.Active, "", 10, 30, tags = listOf("工作", "桌面")))
            seed(Asset("a2", "Camera", 900, LocalDate.of(2026, 2, 1), AssetStatus.Active, "", 20, 45, tags = listOf("旅行")))
            seed(Asset("a3", "Keyboard", 100, LocalDate.of(2026, 3, 1), AssetStatus.Active, "", 30, 4, tags = listOf("工作", "桌面")))
        }
        val vm = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), AssetChangeNotifier())
        advanceUntilIdle()
        val callsAfterLoad = repo.listCalls

        vm.onSortSelected(AssetSort.Price)
        vm.toggleTag("工作")
        vm.toggleTag("桌面")

        assertEquals(listOf("Desk", "Keyboard"), vm.uiState.value.visibleAssets.map { it.name })
        assertEquals(callsAfterLoad, repo.listCalls)
        vm.toggleSortDirection()
        assertEquals(listOf("Keyboard", "Desk"), vm.uiState.value.visibleAssets.map { it.name })
    }

    @Test fun refreshKeepsExistingAssetsVisibleUntilNewReadCompletes() = runTest(dispatcher) {
        val asset = Asset("a1", "One", 100, LocalDate.now(), AssetStatus.Active, "", 1, 100)
        val repo = FakeRepository().apply { seed(asset) }
        val vm = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), AssetChangeNotifier())
        advanceUntilIdle()

        repo.listPending = CompletableDeferred()
        vm.refresh()
        runCurrent()

        assertEquals(listOf(asset), vm.uiState.value.assets)
        assertFalse(vm.uiState.value.isLoading)
        assertTrue(vm.uiState.value.isRefreshing)

        repo.listPending?.complete(Unit)
        advanceUntilIdle()
        assertFalse(vm.uiState.value.isRefreshing)
        assertTrue(vm.uiState.value.hasLoaded)
    }

    @Test fun switchingSyncServerPreservesLocalListAndFilter() = runTest(dispatcher) {
        val repo = FakeRepository()
        val backends = FakeBackends()
        val vm = AssetsViewModel(GetAssetsUseCase(repo), backends, AssetChangeNotifier())
        advanceUntilIdle()
        val callsAfterFirstLoad = repo.listCalls
        vm.onFilterSelected(AssetFilter.Retired)
        advanceUntilIdle()

        backends.settings.value = BackendSettings(activeUrl = "https://second.example/")
        advanceUntilIdle()

        // A sync endpoint is not the UI data source.
        assertEquals(callsAfterFirstLoad, repo.listCalls)
        assertEquals(AssetFilter.Retired, vm.uiState.value.selectedFilter)
        assertFalse(vm.uiState.value.isLoading)
    }

    @Test fun retiringFromDetailRefreshesActiveFilterAndOverview() = runTest(dispatcher) {
        val asset = Asset("a1", "Keyboard", 10000, LocalDate.of(2020, 1, 1), AssetStatus.Active, "", 5, 2000)
        val repo = FakeRepository().apply { seed(asset) }
        val notifier = AssetChangeNotifier()
        val list = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), notifier)
        val detail = AssetDetailViewModel(GetAssetUseCase(repo), notifier, UpdateAssetStatusUseCase(repo), UpdateAssetArchiveUseCase(repo))
        detail.load(asset.id)
        advanceUntilIdle()
        list.onFilterSelected(AssetFilter.Active)
        assertEquals(1, list.uiState.value.visibleAssets.size)
        detail.openStatusDialog()
        detail.changeRetiredDate("2020-01-03")
        detail.saveStatus()
        advanceUntilIdle()
        assertEquals(AssetFilter.Active, list.uiState.value.selectedFilter)
        assertTrue(list.uiState.value.visibleAssets.isEmpty())
        assertEquals(0, list.uiState.value.overview.activeCount)
        assertEquals(0, list.uiState.value.overview.retiredCount)
        assertEquals(0L, list.uiState.value.overview.totalPriceCents)
        assertEquals(0L, list.uiState.value.overview.totalDailyCostCents)
        detail.openStatusDialog()
        detail.saveStatus()
        advanceUntilIdle()
        assertEquals(1, list.uiState.value.visibleAssets.size)
        assertEquals(1, list.uiState.value.overview.activeCount)
        assertEquals(2000L, list.uiState.value.overview.totalDailyCostCents)
    }

    @Test fun archiveFilterAndOverviewRefreshAfterArchiveAndRestore() = runTest(dispatcher) {
        val asset = Asset("a1", "Keyboard", 10000, LocalDate.of(2020, 1, 1), AssetStatus.Active, "", 5, 2000)
        val repo = FakeRepository().apply { seed(asset) }
        val notifier = AssetChangeNotifier()
        val list = AssetsViewModel(GetAssetsUseCase(repo), FakeBackends(), notifier)
        val detail = AssetDetailViewModel(GetAssetUseCase(repo), notifier, UpdateAssetStatusUseCase(repo), UpdateAssetArchiveUseCase(repo))
        detail.load(asset.id)
        advanceUntilIdle()
        detail.openArchiveDialog()
        detail.saveArchive()
        advanceUntilIdle()
        assertTrue(list.uiState.value.visibleAssets.isEmpty())
        assertEquals(0L, list.uiState.value.overview.totalPriceCents)
        assertEquals(0L, list.uiState.value.overview.totalDailyCostCents)
        assertEquals(0, list.uiState.value.overview.totalCount)
        list.onFilterSelected(AssetFilter.Archived)
        assertEquals(1, list.uiState.value.visibleAssets.size)
        assertEquals(0L, list.uiState.value.overview.totalPriceCents)
        detail.openArchiveDialog()
        detail.saveArchive()
        advanceUntilIdle()
        assertEquals(AssetFilter.Archived, list.uiState.value.selectedFilter)
        assertTrue(list.uiState.value.visibleAssets.isEmpty())
        assertEquals(10000L, list.uiState.value.overview.totalPriceCents)
        assertEquals(2000L, list.uiState.value.overview.totalDailyCostCents)
        list.onFilterSelected(AssetFilter.All)
        assertEquals(listOf(asset), list.uiState.value.visibleAssets)
    }

    private class FakeBackends : BackendRepository {
        override val settings = MutableStateFlow<BackendSettings?>(BackendSettings(activeUrl = "https://first.example/"))
        override suspend fun initialize() = Result.success(Unit)
        override suspend fun saveAndSelect(address: String, name: String) = Result.success(Unit)
        override suspend fun remove(url: String) = Result.success(Unit)
        override suspend fun select(url: String) = Result.success(Unit)
    }

    internal class FakeRepository : AssetRepository {
    override suspend fun deleteAsset(id: String): Result<Unit> = Result.success(Unit)
        var createCalls = 0
        var updateCalls = 0
        var statusCalls = 0
        var archiveCalls = 0
        var listCalls = 0
        var failList = false
        var fail = false
        var pending: CompletableDeferred<Unit>? = null
        var listPending: CompletableDeferred<Unit>? = null
        private val assets = mutableListOf<Asset>()

        fun seed(asset: Asset) { assets += asset }

        fun replace(asset: Asset) {
            assets.removeAll { it.id == asset.id }
            assets += asset
        }

        override suspend fun getAssets(status: AssetStatus?, includeArchived: Boolean): Result<List<Asset>> {
            listCalls++
            listPending?.await()
            if (failList) return Result.failure(IllegalStateException("read failed"))
            return Result.success(assets.filter { (status == null || it.status == status) && (includeArchived || !it.isArchived) })
        }

        override suspend fun getAsset(id: String): Result<Asset> {
            if (fail) return Result.failure(IllegalStateException("offline"))
            return assets.firstOrNull { it.id == id }
                ?.let { Result.success(it) }
                ?: Result.failure(NoSuchElementException("asset $id not found"))
        }

        override suspend fun createAsset(asset: NewAsset): Result<Asset> {
            createCalls++
            pending?.await()
            if (fail) return Result.failure(IllegalStateException("offline"))
            val saved = Asset(
                id = "created", name = asset.name, priceCents = asset.priceCents,
                purchaseDate = asset.purchaseDate, status = AssetStatus.Active,
                imageUrl = "", heldDays = 1, dailyCostCents = asset.priceCents, iconKey = asset.iconKey,
            )
            assets += saved
            return Result.success(saved)
        }

        override suspend fun updateAssetSalePrice(id: String, salePriceCents: Long?): Result<Asset> {
            pending?.await()
            if (fail) return Result.failure(IllegalStateException("offline"))
            val updated = assets.first { it.id == id }.copy(salePriceCents = salePriceCents)
            replace(updated)
            return Result.success(updated)
        }

        override suspend fun updateAssetArchive(id: String, archive: Boolean): Result<Asset> {
            archiveCalls++
            pending?.await()
            if (fail) return Result.failure(IllegalStateException("offline"))
            val index = assets.indexOfFirst { it.id == id }
            if (index < 0) return Result.failure(NoSuchElementException("missing"))
            val updated = assets[index].copy(archivedAt = if (archive) java.time.Instant.now() else null)
            assets[index] = updated
            return Result.success(updated)
        }

        override suspend fun updateAssetStatus(id: String, status: AssetStatus, retiredDate: LocalDate?): Result<Asset> {
            statusCalls++
            pending?.await()
            if (fail) return Result.failure(IllegalStateException("offline"))
            val index = assets.indexOfFirst { it.id == id }
            if (index < 0) return Result.failure(NoSuchElementException("asset $id not found"))
            val updated = assets[index].copy(status = status, retiredDate = retiredDate)
            assets[index] = updated
            return Result.success(updated)
        }

        override suspend fun updateAsset(id: String, asset: NewAsset): Result<Asset> {
            updateCalls++
            if (fail) return Result.failure(IllegalStateException("offline"))
            val index = assets.indexOfFirst { it.id == id }
            if (index < 0) return Result.failure(NoSuchElementException("asset $id not found"))
            val updated = assets[index].copy(
                name = asset.name.trim(),
                priceCents = asset.priceCents,
                purchaseDate = asset.purchaseDate,
                iconKey = asset.iconKey,
                dailyCostCents = asset.priceCents,
            )
            assets[index] = updated
            return Result.success(updated)
        }
    }
}
