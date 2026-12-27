/* Client half: the Config sync row page in Plugins. */
window.__ModuleLoader__.load({
  id: '@suirenx/dsh-config-sync',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useState } = React
    const h = React.createElement
    const NS = 'config-sync'
    const CONFIG_NS = 'config-sync'
    const PANEL_ID = 'config-sync'

    const zh = {
      summary: '配置同步',
      title: '同步服务器',
      serverUrl: '服务器地址',
      serverUrlHint: '例如 https://sync.example.com，必须包含 http:// 或 https://',
      space: '空间',
      spaceHint: '例如 dsh/desktop、opencode/global；留空使用 dsh/<profile>',
      schedule: '定时同步',
      scheduleHint: '按间隔自动推送（本地覆盖远程）。默认关闭。',
      scheduleOff: '关闭',
      scheduleMinute: '每分钟',
      scheduleHour: '每小时',
      scheduleDay: '每天',
      pullNow: '立即拉取',
      pushNow: '立即推送',
      syncing: '同步中…',
      syncDone: '同步完成',
      syncUploaded: '上传文件',
      syncWrote: '本地写入',
      syncDeleted: '本地删除',
      syncNoChanges: '无需改动',
      syncConflict: '远程在同步期间发生变化，未能完成写入，请重试。',
      syncSecrets: '发现疑似明文密钥，已拒绝上传。',
      notPairedError: '这台机器还没有配对。',
      allowSecrets: '允许上传检测到的明文密钥',
      allowSecretsHint: '默认关闭。关闭时会拒绝上传疑似明文密钥；打开后会把它们写入服务器，请确认服务器可信。',
      syncKeys: '同步 API 密钥（端到端加密）',
      syncKeysHint: '默认关闭。开启并设置同步口令后，拉取和推送会同时同步 DSH 凭据库里的 API 密钥引用和 api-key 记录；OAuth 授权与设备会话永不同步。密钥在本机用同步口令加密，服务器只保存密文。',
      keysTitle: 'API 密钥同步',
      keysHint: '同步口令至少 12 个字符，只用于在本机派生加密密钥；口令不会上传，也不会写入配置。首次使用请设置口令，另一台机器输入同一口令。',
      keysPassphrase: '同步口令',
      keysPassphraseKeep: '同步口令（留空保持不变）',
      keysPassphraseConfirm: '再次输入同步口令',
      keysPassphraseMismatch: '两次输入的同步口令不一致。',
      keysPassphraseUnlockedHint: '本机已解锁。留空保持不变；输入口令并保存可校验或替换本机解锁材料。',
      keysUnlock: '解锁本机密钥同步',
      keysUnlocking: '解锁中…',
      keysUnlocked: '已解锁',
      keysLocked: '未解锁',
      keysStateFailed: '无法读取密钥同步状态，请重试。',
      keysNotConfigured: '未设置同步口令，同步时会跳过密钥同步。',
      keysMismatch: '本机保存的解锁材料与服务器上的密钥密文不匹配（例如两台机器都先生成过解锁材料，或同步口令已变更）。请输入当前同步口令并保存；口令正确时会按服务器参数重新派生并替换本机材料。',
      keysRemoteUnavailable: '暂时无法读取服务器上的密钥状态；本地状态不受影响。',
      keysSkipped: '密钥同步已跳过（未配置同步口令）',
      keysLocal: '本机',
      keysRemote: '服务器',
      keysPush: '上传并合并密钥',
      keysPull: '拉取密钥',
      keysForget: '忘记本机解锁材料',
      keysForgotten: '已忘记本机解锁材料；本机和服务器上的密钥未删除。',
      keysForgetConfirm: '仅忘记这台机器保存的解锁材料；不会删除本机或服务器上的密钥。下次需要重新输入同步口令。',
      keysDone: '密钥同步完成',
      keysChanged: '写入本机',
      keysTotal: '合计',
      keysConflict: '本机和服务器都修改了部分密钥，尚未写入。请选择以本机或服务器为准后重试。',
      keysConflictMore: '另有未列出：',
      keysUseLocal: '以本机为准',
      keysUseRemote: '以服务器为准',
      keysWrongPassphrase: '同步口令不正确，无法解密服务器上的密钥。',
      keysWeakPassphrase: '同步口令至少需要 12 个字符。',
      keysLockedError: '密钥同步已锁定，请先输入同步口令解锁。',
      keysDisabledError: '密钥同步未开启，请先勾选并保存。',
      keysNoRemote: '尚无密钥',
      keysRemotePresent: '已有密文',
      keysUnsupported: '密钥同步仅支持 DSH 适配器。',
      forceUpload: '仍要上传',
      forceUploadHint: '本次上传会把检测到的明文密钥发送到服务器。',
      save: '保存',
      saving: '保存中…',
      saved: '已保存，设置立即生效',
      unavailable: '当前组合没有提供可编辑的配置。',
      readOnly: '此配置由更高优先级的层覆盖，无法在这里保存。',
      stateLoading: '正在读取状态…',
      configured: '服务器已配置',
      notConfigured: '先保存服务器地址和空间',
      paired: '已配对',
      notPaired: '尚未配对',
      device: '设备',
      pairTitle: '配对这台机器',
      pairHint: '在网页管理页的空间详情中生成一次性配对码，然后粘贴到这里。',
      pairCode: '配对码',
      pair: '配对',
      pairing: '配对中…',
      pairedNow: '配对成功',
      logout: '退出配对',
      logoutDone: '已退出配对',
      codeExpired: '配对码已过期或已使用，请重新生成。',
      rateLimited: '尝试过多，请稍后再试。',
      wrongSpace: '这个配对码属于另一个空间。',
      notConfiguredError: '还没有配置服务器地址。',
      failed: '操作失败，请重试。',
      configuredState: '配置已生效',
      saveFailed: '保存失败，配置未改变。',
      panelLabel: '配置同步',
      panelHint: '同步服务器、配对，以及本机与远端的差别。',
      diffTitle: '本地与远程',
      diffHint: '文件和插件清单：推送用本地覆盖远程，拉取用远程覆盖本地。',
      diffSame: '本地与远程一致。',
      diffFailed: '无法读取本地与远程的差别，请重试。',
      diffFiles: '文件差别',
      diffPlugins: '插件清单差别',
      diffLocal: '本地',
      diffRemote: '远程',
      diffFileChanged: '内容不同',
      diffOnlyLocal: '仅本地',
      diffOnlyRemote: '仅远程',
      diffDeletedRemote: '远程已删除',
      diffDeletedLocal: '本地已删除',
      stateEnabled: '启用',
      stateDisabled: '停用',
      stateUnset: '未声明',
      diffMore: '另有未列出：',
      pluginsTitle: '插件清单',
      pluginsHint: 'plugins.json 随配置同步。推送会按本机插件状态写入清单并覆盖远程；拉取会用远程清单覆盖本地并自动应用。',
      pluginsNoManifest: '还没有 plugins.json。把它放进 profile 根目录并同步后，这里会列出本机缺少的插件。',
      pluginsAllPresent: '清单状态已满足。',
      pluginsMissing: '本机缺少插件',
      pluginsInstallDisabled: '安装后保持停用',
      pluginsInstall: '安装缺失插件',
      pluginsInstalling: '安装中…',
      pluginsConfirm: '将在这台机器上应用以下插件变更（会执行包的安装脚本）：',
      pluginsInstalled: '安装完成',
      pluginsFailed: '有插件安装失败',
      pluginsRestart: '需要重启 DSH 才能生效。',
      pluginsBuildBlocked: '包管理器要求批准这些构建脚本：',
      pluginsApproveBuilds: '允许并重试',
      pluginsDrift: '版本与本机声明不同：',
      pluginsInstallerUnavailable: '当前组合没有提供插件管理能力，无法安装。',
      pluginsIncompatible: '版本不兼容，已被兼容性门禁拒绝',
      pluginsIncompatibleShort: '不兼容',
      pluginsCurrent: '当前',
      pluginsIncompatibleHint: '升级插件或 DSH 后重试；确需运行，可在插件页显式授权版本豁免（有崩溃/数据风险）。',
      pluginsNothing: '没有需要安装、升级或启用/停用的插件。',
      pluginsUpgradable: '可升级到清单版本',
      pluginsUpgradeHint: '只升不降；兼容性由安装器检查。',
      pluginsEnable: '将启用',
      pluginsDisable: '将停用',
      pluginsSelectionHint: '启用/停用会写回 profile 的 package.json。',
      pluginsApply: '安装 / 升级 / 应用选择',
      pluginsManifestInvalid: 'plugins.json 无效：',
      pluginsLocalLinks: 'plugins.json 包含本机 link 依赖，不能同步：',
      pluginsLocalLinkRule: 'link: 依赖只属于本机，保留在 profile 的 package.json，不写入也不同步 plugins.json。',
      syncLocalLink: 'plugins.json 包含 link: 依赖，已拒绝同步。请从清单中移除这些条目。',
      retry: '重试',
    }
    const en = {
      summary: 'Config sync',
      title: 'Sync server',
      serverUrl: 'Server URL',
      serverUrlHint: 'For example https://sync.example.com; include http:// or https://',
      space: 'Space',
      spaceHint: 'For example dsh/desktop or opencode/global; empty uses dsh/<profile>',
      schedule: 'Scheduled sync',
      scheduleHint: 'Run push on this interval (local overwrites remote). Off by default.',
      scheduleOff: 'Off',
      scheduleMinute: 'Every minute',
      scheduleHour: 'Every hour',
      scheduleDay: 'Every day',
      pullNow: 'Pull now',
      pushNow: 'Push now',
      syncing: 'Syncing…',
      syncDone: 'Sync complete',
      syncUploaded: 'uploaded',
      syncWrote: 'written',
      syncDeleted: 'deleted',
      syncNoChanges: 'no changes',
      syncConflict: 'The server changed while syncing, so nothing was written; try again.',
      syncSecrets: 'A possible plaintext secret was found; upload refused.',
      notPairedError: 'This machine is not paired yet.',
      allowSecrets: 'Allow detected plaintext secrets',
      allowSecretsHint: 'Off by default. When off, pushing files with suspected plaintext secrets is refused; when on, those values are uploaded to your server, so only use it with a server you trust.',
      syncKeys: 'Sync API keys (end-to-end encrypted)',
      syncKeysHint: 'Off by default. When enabled with a sync passphrase configured, pull and push also sync DSH credential refs and api-key records; OAuth grants and device sessions are never transferred. Keys are encrypted on this machine with the sync passphrase; the server stores only ciphertext.',
      keysTitle: 'API key sync',
      keysHint: 'The passphrase needs at least 12 characters and is used only to derive an encryption key on this machine. It is never uploaded or written to configuration. Set it on the first machine and enter the same passphrase on another machine.',
      keysPassphrase: 'Sync passphrase',
      keysPassphraseKeep: 'Sync passphrase (leave empty to keep)',
      keysPassphraseConfirm: 'Confirm sync passphrase',
      keysPassphraseMismatch: 'The two passphrases do not match.',
      keysPassphraseUnlockedHint: 'Unlocked on this machine. Leave empty to keep it, or enter the passphrase and save to verify or replace the local unlock material.',
      keysUnlock: 'Unlock key sync on this machine',
      keysUnlocking: 'Unlocking…',
      keysUnlocked: 'Unlocked',
      keysLocked: 'Locked',
      keysStateFailed: 'Could not read API-key sync state; try again.',
      keysNotConfigured: 'No sync passphrase is configured, so sync will skip API keys.',
      keysMismatch: 'The local unlock material does not match the server key bundle (for example both machines created material before any bundle existed, or the sync passphrase changed). Enter the current sync passphrase and save; when it is correct the key is re-derived from the server parameters and replaces the local material.',
      keysRemoteUnavailable: 'Could not read the server key state right now; local state is unaffected.',
      keysSkipped: 'API-key sync skipped (no sync passphrase)',
      keysLocal: 'Local',
      keysRemote: 'Server',
      keysPush: 'Upload and merge keys',
      keysPull: 'Pull keys',
      keysForget: 'Forget local unlock material',
      keysForgotten: 'Local unlock material forgotten; keys on this machine and the server were not deleted.',
      keysForgetConfirm: 'Forget only the unlock material stored on this machine. Keys on this machine and the server stay untouched; you will need to enter the sync passphrase again.',
      keysDone: 'Key sync complete',
      keysChanged: 'written locally',
      keysTotal: 'total',
      keysConflict: 'Both this machine and the server changed some keys, so nothing was written. Choose local or server to resolve the conflict.',
      keysConflictMore: 'Also not listed:',
      keysUseLocal: 'Use local',
      keysUseRemote: 'Use server',
      keysWrongPassphrase: 'The sync passphrase is incorrect and cannot decrypt the server key bundle.',
      keysWeakPassphrase: 'The sync passphrase must contain at least 12 characters.',
      keysLockedError: 'Key sync is locked on this machine. Enter the sync passphrase to unlock it first.',
      keysDisabledError: 'API-key sync is disabled. Enable it and save first.',
      keysNoRemote: 'no keys yet',
      keysRemotePresent: 'ciphertext present',
      keysUnsupported: 'API-key sync is available for the DSH adapter only.',
      forceUpload: 'Upload anyway',
      forceUploadHint: 'This upload will send the detected plaintext secrets to the server.',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved; the change takes effect immediately',
      unavailable: 'This composition does not expose editable configuration.',
      readOnly: 'This configuration is overridden by a higher-priority layer and cannot be saved here.',
      stateLoading: 'Reading state…',
      configured: 'Server configured',
      notConfigured: 'Save a server URL and space first',
      paired: 'Paired',
      notPaired: 'Not paired',
      device: 'Device',
      pairTitle: 'Pair this machine',
      pairHint: 'Generate a one-time pairing code in the space detail on the Web console, then paste it here.',
      pairCode: 'Pairing code',
      pair: 'Pair',
      pairing: 'Pairing…',
      pairedNow: 'Paired',
      logout: 'Unpair',
      logoutDone: 'Unpaired',
      codeExpired: 'The pairing code expired or was already used; generate a new one.',
      rateLimited: 'Too many attempts; wait and try again.',
      wrongSpace: 'That pairing code belongs to another space.',
      notConfiguredError: 'No server URL is configured yet.',
      failed: 'The operation failed; try again.',
      configuredState: 'Configuration active',
      saveFailed: 'Save failed; the configuration did not change.',
      panelLabel: 'Config sync',
      panelHint: 'Sync server, pairing and the difference between local and remote.',
      diffTitle: 'Local and remote',
      diffHint: 'Files and plugin manifest: push overwrites remote with local; pull overwrites local with remote.',
      diffSame: 'Local and remote are in sync.',
      diffFailed: 'Could not read the difference between local and remote; try again.',
      diffFiles: 'File differences',
      diffPlugins: 'Plugin manifest differences',
      diffLocal: 'Local',
      diffRemote: 'Remote',
      diffFileChanged: 'Different content',
      diffOnlyLocal: 'Local only',
      diffOnlyRemote: 'Remote only',
      diffDeletedRemote: 'Deleted remotely',
      diffDeletedLocal: 'Deleted locally',
      stateEnabled: 'enabled',
      stateDisabled: 'disabled',
      stateUnset: 'not declared',
      diffMore: 'Also not listed: ',
      pluginsTitle: 'Plugin manifest',
      pluginsHint: 'plugins.json travels with the synced settings. Push writes this machine\'s plugin state to the manifest and overwrites remote; pull overwrites the local manifest with the remote one and applies it.',
      pluginsNoManifest: 'No plugins.json yet. Add it to the profile root and sync it, then this panel lists what this machine is missing.',
      pluginsAllPresent: 'The manifest state is satisfied.',
      pluginsMissing: 'Missing on this machine',
      pluginsInstallDisabled: 'Installed disabled',
      pluginsInstall: 'Install missing plugins',
      pluginsInstalling: 'Installing…',
      pluginsConfirm: 'These plugin changes will be applied on this machine (package install scripts may run):',
      pluginsInstalled: 'Install finished',
      pluginsFailed: 'Some plugins failed to install',
      pluginsRestart: 'Restart DSH to apply the change.',
      pluginsBuildBlocked: 'The package manager needs approval for these build scripts:',
      pluginsApproveBuilds: 'Allow and retry',
      pluginsDrift: 'Declared version differs from this machine:',
      pluginsInstallerUnavailable: 'This composition does not expose plugin management, so nothing can be installed.',
      pluginsIncompatible: 'Incompatible with the running DSH; rejected by the compatibility gate',
      pluginsIncompatibleShort: 'incompatible',
      pluginsCurrent: 'running',
      pluginsIncompatibleHint: 'Update the plugin or DSH and retry; running it anyway needs an explicit version exemption (crash and data-loss risk).',
      pluginsNothing: 'No install, upgrade or selection change to apply.',
      pluginsUpgradable: 'Upgradable to the manifest version',
      pluginsUpgradeHint: 'Upgrades only, never downgrades; the installer checks compatibility.',
      pluginsEnable: 'Will enable',
      pluginsDisable: 'Will disable',
      pluginsSelectionHint: 'Enabling or disabling writes the profile package.json selection.',
      pluginsApply: 'Install / upgrade / apply selection',
      pluginsManifestInvalid: 'plugins.json is invalid: ',
      pluginsLocalLinks: 'plugins.json has machine-local link specs and cannot sync them:',
      pluginsLocalLinkRule: 'link: dependencies stay local to this profile\'s package.json and are never written to or synced through plugins.json.',
      syncLocalLink: 'plugins.json contains machine-local link specs, so the sync was refused. Remove those entries from the manifest.',
      retry: 'Retry',
    }

    async function api(path, options = {}) {
      const response = await fetch(path, {
        ...options,
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json', ...(options.headers ?? {}) },
      })
      let data = {}
      try { data = await response.json() } catch { /* non-JSON failure */ }
      if (!response.ok) {
        const error = new Error(data.error ?? 'request failed')
        error.code = data.code ?? ''
        error.details = data.details ?? {}
        throw error
      }
      return data
    }

    const styles = {
      root: { display: 'grid', gap: '14px', maxWidth: '620px' },
      section: { display: 'grid', gap: '8px' },
      label: { color: 'var(--dsw-alias-label-primary)', fontSize: '12px', fontWeight: 600 },
      hint: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11px', lineHeight: 1.5, margin: 0 },
      input: {
        width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: '8px',
        border: '1px solid var(--dsw-alias-border-l2)', background: 'var(--dsw-alias-bg-layer-1)',
        color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: '12px',
      },
      row: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' },
      button: {
        padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-layer-1)', color: 'var(--dsw-alias-label-primary)',
        font: 'inherit', fontSize: '12px', cursor: 'pointer',
      },
      primary: {
        padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--dsw-alias-button-primary-fill)',
        background: 'var(--dsw-alias-button-primary-fill)', color: 'var(--dsw-alias-label-primary-foreground)',
        font: 'inherit', fontSize: '12px', cursor: 'pointer',
      },
      muted: { color: 'var(--dsw-alias-label-secondary)', fontSize: '11px' },
      list: { margin: 0, paddingLeft: '18px', color: 'var(--dsw-alias-label-secondary)', fontSize: '11px', lineHeight: 1.6 },
      ok: { color: 'var(--dsw-alias-state-success-primary)', fontSize: '12px' },
      bad: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '12px' },
      panel: {
        display: 'grid', gap: '8px', padding: '12px', borderRadius: '10px',
        border: '1px solid var(--dsw-alias-border-l1)', background: 'var(--dsw-alias-bg-layer-2)',
      },
    }

    function ConfigSyncSettings(props) {
      const { t, form, view } = props
      const [snapshot, setSnapshot] = useState(() => form?.getSnapshot())
      const value = snapshot?.value ?? {}
      const [serverUrl, setServerUrl] = useState(String(value.serverUrl ?? ''))
      const [space, setSpace] = useState(String(value.space ?? ''))
      const [schedule, setSchedule] = useState(String(value.schedule ?? 'off'))
      const [allowSecrets, setAllowSecrets] = useState(value.allowSecrets === true)
      const [syncKeys, setSyncKeys] = useState(value.syncKeys === true)
      const [secretConsent, setSecretConsent] = useState(false)
      const [code, setCode] = useState('')
      const [busy, setBusy] = useState(false)
      const [pairing, setPairing] = useState(null)
      const [keyState, setKeyState] = useState(null)
      const [keyLoading, setKeyLoading] = useState(false)
      const [keyStateFailed, setKeyStateFailed] = useState(false)
      const [keyPassphrase, setKeyPassphrase] = useState('')
      const [keyPassphraseConfirm, setKeyPassphraseConfirm] = useState('')
      const [keyBusy, setKeyBusy] = useState(false)
      const [keyNote, setKeyNote] = useState('')
      const [keyFailure, setKeyFailure] = useState('')
      const [keyConflict, setKeyConflict] = useState(null)
      const [message, setMessage] = useState('')
      const [failure, setFailure] = useState('')
      const [diff, setDiff] = useState(null)
      const [diffLoading, setDiffLoading] = useState(false)
      const [diffFailure, setDiffFailure] = useState('')
      const [pluginNote, setPluginNote] = useState('')
      const [pluginFailure, setPluginFailure] = useState('')
      const [installReport, setInstallReport] = useState(null)
      const [pendingBuilds, setPendingBuilds] = useState([])
      const [lastDirection, setLastDirection] = useState('push')

      useEffect(() => {
        if (!form) return undefined
        const sync = () => setSnapshot(form.getSnapshot())
        sync()
        return form.subscribe(sync)
      }, [form])

      useEffect(() => {
        setServerUrl(String(value.serverUrl ?? ''))
        setSpace(String(value.space ?? ''))
        setSchedule(String(value.schedule ?? 'off'))
        setAllowSecrets(value.allowSecrets === true)
        setSyncKeys(value.syncKeys === true)
      }, [value.serverUrl, value.space, value.schedule, value.allowSecrets, value.syncKeys])

      const loadPairing = useCallback(async () => {
        try {
          setPairing(await api('/plugins/config-sync/state'))
        } catch (error) {
          setFailure(error.code === 'unauthorized' ? t('failed') : t('failed'))
        }
      }, [t])

      useEffect(() => {
        if (view === 'page') void loadPairing()
      }, [view, loadPairing])

      const loadKeyState = useCallback(async () => {
        setKeyLoading(true)
        setKeyStateFailed(false)
        try {
          setKeyState(await api('/plugins/config-sync/keys/state'))
        } catch {
          setKeyState(null)
          setKeyStateFailed(true)
        } finally {
          setKeyLoading(false)
        }
      }, [])

      useEffect(() => {
        if (view === 'page' && syncKeys) void loadKeyState()
      }, [view, syncKeys, loadKeyState])

      const loadDiff = useCallback(async () => {
        setDiffLoading(true)
        setDiffFailure('')
        try {
          setDiff(await api('/plugins/config-sync/diff'))
        } catch {
          setDiff(null)
          setDiffFailure('failed')
        } finally {
          setDiffLoading(false)
        }
      }, [])

      useEffect(() => {
        if (view === 'page') void loadDiff()
      }, [view, loadDiff])

      if (view === 'summary') return t('summary')
      if (!form) return h('p', { style: styles.hint }, t('unavailable'))
      if (!snapshot) return h('p', { style: styles.hint }, t('stateLoading'))

      const disabled = busy || snapshot?.status !== 'ready' || snapshot?.writable === false
      const configured = pairing?.configured === true
      const paired = pairing?.paired === true
      const needsPassphraseConfirm = keyState?.unlocked !== true && keyState?.remote?.present !== true
      const passphraseReady = Array.from(keyPassphrase).length >= 12
        && (!needsPassphraseConfirm || keyPassphraseConfirm === keyPassphrase)
      const localKeys = (keyState?.local?.refs ?? 0) + (keyState?.local?.records ?? 0)
      const remoteKeys = (keyState?.remote?.refs ?? 0) + (keyState?.remote?.records ?? 0)
      const keyErrorMessage = (error) => {
        if (error?.code === 'keys-wrong-passphrase') return t('keysWrongPassphrase')
        if (error?.code === 'keys-weak-passphrase') return t('keysWeakPassphrase')
        if (error?.code === 'keys-locked') return t('keysLockedError')
        if (error?.code === 'keys-disabled') return t('keysDisabledError')
        if (error?.code === 'unsupported-adapter' || error?.code === 'unsupported-platform') return t('keysUnsupported')
        return t('failed')
      }

      const save = async () => {
        setBusy(true); setMessage(''); setFailure(''); setKeyNote(''); setKeyFailure(''); setKeyConflict(null)
        try {
          if (syncKeys && keyPassphrase !== '') {
            if (Array.from(keyPassphrase).length < 12) { setKeyFailure(t('keysWeakPassphrase')); return }
            if (needsPassphraseConfirm && keyPassphraseConfirm !== keyPassphrase) {
              setKeyFailure(t('keysPassphraseMismatch')); return
            }
          }
          const ok = await form.mutate([
            { op: 'set', path: ['serverUrl'], value: serverUrl.trim() },
            { op: 'set', path: ['space'], value: space.trim() },
            { op: 'set', path: ['schedule'], value: schedule },
            { op: 'set', path: ['allowSecrets'], value: allowSecrets },
            { op: 'set', path: ['syncKeys'], value: syncKeys },
          ])
          if (ok) {
            let unlockFailed = false
            if (syncKeys && keyPassphrase !== '') {
              try {
                await api('/plugins/config-sync/keys/unlock', {
                  method: 'POST',
                  body: JSON.stringify({ passphrase: keyPassphrase }),
                })
                setKeyPassphrase('')
                setKeyPassphraseConfirm('')
              } catch (error) {
                unlockFailed = true
                setKeyFailure(keyErrorMessage(error))
              }
            }
            setMessage(t('saved'))
            await loadPairing()
            await loadKeyState()
            void loadDiff()
          } else {
            setFailure(t('saveFailed'))
          }
        } catch {
          setFailure(t('saveFailed'))
        } finally {
          setBusy(false)
        }
      }

      const pair = async () => {
        if (code.trim() === '') return
        setBusy(true); setMessage(''); setFailure('')
        try {
          await api('/plugins/config-sync/pair', { method: 'POST', body: JSON.stringify({ code: code.trim() }) })
          setCode('')
          setMessage(t('pairedNow'))
          await loadPairing()
          void loadDiff()
        } catch (error) {
          if (error.code === 'expired') setFailure(t('codeExpired'))
          else if (error.code === 'rate-limited') setFailure(t('rateLimited'))
          else if (error.code === 'wrong-space') setFailure(t('wrongSpace'))
          else if (error.code === 'not-configured') setFailure(t('notConfiguredError'))
          else setFailure(t('failed'))
        } finally {
          setBusy(false)
        }
      }

      const sync = async (direction, options = {}) => {
        const allowSecretsNow = options.allowSecrets === true
        const conflictPolicy = options.conflictPolicy ?? ''
        const approvedBuilds = options.approvedBuilds
        if (syncKeys && keyPassphrase !== '') {
          if (Array.from(keyPassphrase).length < 12) { setKeyFailure(t('keysWeakPassphrase')); return }
          if (needsPassphraseConfirm && keyPassphraseConfirm !== keyPassphrase) {
            setKeyFailure(t('keysPassphraseMismatch')); return
          }
        }
        setBusy(true); setMessage(''); setFailure(''); setSecretConsent(false)
        setKeyNote(''); setKeyFailure('')
        setKeyConflict(null)
        setPluginNote(''); setPluginFailure(''); setInstallReport(null); setPendingBuilds([])
        setLastDirection(direction)
        try {
          const body = { direction, allowSecrets: allowSecretsNow }
          if (conflictPolicy !== '') body.conflict = conflictPolicy
          if (syncKeys && keyPassphrase !== '') body.passphrase = keyPassphrase
          if (Array.isArray(approvedBuilds) && approvedBuilds.length > 0) body.approvedBuilds = approvedBuilds
          const result = await api('/plugins/config-sync/sync', { method: 'POST', body: JSON.stringify(body) })
          const files = result.files ?? {}
          const wrote = files.wrote?.length ?? 0
          const deleted = files.deleted?.length ?? 0
          const uploaded = files.uploaded ?? 0
          const parts = []
          if (uploaded > 0) parts.push(t('syncUploaded') + ' ' + uploaded)
          if (wrote > 0) parts.push(t('syncWrote') + ' ' + wrote)
          if (deleted > 0) parts.push(t('syncDeleted') + ' ' + deleted)
          if (parts.length === 0) parts.push(t('syncNoChanges'))
          if (result.keys?.skipped === true) {
            if (result.keys.reason === 'no-passphrase') parts.push(t('keysSkipped'))
          } else if (result.keys) {
            const total = (result.keys.total?.refs ?? 0) + (result.keys.total?.records ?? 0)
            const summary = t('keysDone') + ' · ' + t('keysChanged') + ' ' + String(result.keys.changed ?? 0)
              + ' · ' + t('keysTotal') + ' ' + String(total)
            parts.push(summary)
            setKeyNote(summary)
            setKeyPassphrase('')
            setKeyPassphraseConfirm('')
          }
          const pluginResult = result.plugins
          if (Array.isArray(pluginResult?.results) && pluginResult.results.length > 0) {
            setInstallReport(pluginResult.results)
            const builds = []
            let failed = false
            let incompatible = false
            let restart = false
            for (const item of pluginResult.results) {
              if (Array.isArray(item.pendingBuilds)) builds.push(...item.pendingBuilds)
              if (item.application === 'failed') {
                failed = true
                if (item.code === 'incompatible-version') incompatible = true
              }
              if (item.application === 'restart-required') restart = true
            }
            setPendingBuilds([...new Set(builds)])
            if (incompatible) setPluginFailure(t('pluginsIncompatible'))
            else if (failed) setPluginFailure(t('pluginsFailed'))
            else setPluginNote(t('pluginsInstalled') + (restart ? ' · ' + t('pluginsRestart') : ''))
          }
          setMessage(t('syncDone') + ' · ' + parts.join(' · '))
          await loadKeyState()
        } catch (error) {
          if (error.code === 'conflict') {
            setFailure(t('syncConflict'))
          }
          else if (error.code === 'secrets') { setFailure(t('syncSecrets')); setSecretConsent(true) }
          else if (error.code === 'local-link') setFailure(t('syncLocalLink'))
          else if (error.code === 'keys-conflict') {
            setKeyConflict({
              direction,
              keys: Array.isArray(error.details?.keys) ? error.details.keys : [],
            })
          }
          else if (['keys-wrong-passphrase', 'keys-weak-passphrase', 'keys-locked', 'keys-disabled',
            'unsupported-adapter', 'unsupported-platform'].includes(error.code)) {
            setKeyFailure(keyErrorMessage(error))
          }
          else if (error.code === 'not-paired') setFailure(t('notPairedError'))
          else setFailure(t('failed'))
          if (String(error.code ?? '').startsWith('keys-') || error.code === 'not-paired') void loadKeyState()
        } finally {
          setBusy(false)
          if (paired) void loadDiff()
        }
      }

      const logout = async () => {
        setBusy(true); setMessage(''); setFailure('')
        try {
          await api('/plugins/config-sync/logout', { method: 'POST', body: '{}' })
          setMessage(t('logoutDone'))
          await loadPairing()
          setDiff(null)
          setDiffFailure('')
        } catch {
          setFailure(t('failed'))
        } finally {
          setBusy(false)
        }
      }

      const forgetKeys = async () => {
        if (!window.confirm(t('keysForgetConfirm'))) return
        setKeyBusy(true); setKeyNote(''); setKeyFailure(''); setKeyConflict(null)
        try {
          await api('/plugins/config-sync/keys/forget', { method: 'POST', body: '{}' })
          setKeyPassphrase('')
          setKeyPassphraseConfirm('')
          setKeyNote(t('keysForgotten'))
          await loadKeyState()
        } catch (error) {
          setKeyFailure(keyErrorMessage(error))
        } finally {
          setKeyBusy(false)
        }
      }

      const incompatibleReport = (installReport ?? []).filter((item) => item.code === 'incompatible-version')

      const reportLine = (item) => {
        if (item.code === 'incompatible-version' && Array.isArray(item.incompatible) && item.incompatible.length > 0) {
          const detail = item.incompatible[0]
          const requirement = detail.requirements?.['engines.dsh']
          return item.name + (detail.version ? '@' + detail.version : '') + ' · ' + t('pluginsIncompatibleShort')
            + (requirement ? ' · engines.dsh ' + requirement : '')
            + (detail.runtimeVersion ? ' · ' + t('pluginsCurrent') + ' ' + detail.runtimeVersion : '')
        }
        return item.name + (item.action ? ' · ' + item.action : '') + (item.from ? ' · ' + item.from + ' → ' + item.to : '') + ' · ' + item.application + (item.code ? ' · ' + item.code : '')
      }

      const stateText = (entry) => {
        if (entry?.enabled === true) return t('stateEnabled')
        if (entry?.enabled === false) return t('stateDisabled')
        return t('stateUnset')
      }
      const pluginText = (entry) => {
        const pin = entry?.spec !== undefined ? entry.spec : entry?.version
        return pin === undefined ? stateText(entry) : pin + ' · ' + stateText(entry)
      }
      const pluginDiffLine = (entry) => {
        if (entry.state === 'only-local') return entry.name + ' · ' + t('diffOnlyLocal') + ' · ' + pluginText(entry.local)
        if (entry.state === 'only-remote') return entry.name + ' · ' + t('diffOnlyRemote') + ' · ' + pluginText(entry.remote)
        return entry.name + ' · ' + t('diffLocal') + ' ' + pluginText(entry.local) + ' → ' + t('diffRemote') + ' ' + pluginText(entry.remote)
      }
      const fileDiffs = diff?.files ? [
        ...(diff.files.changed ?? []).map((path) => ({ path, label: t('diffFileChanged') })),
        ...(diff.files.onlyLocal ?? []).map((path) => ({ path, label: t('diffOnlyLocal') })),
        ...(diff.files.onlyRemote ?? []).map((path) => ({ path, label: t('diffOnlyRemote') })),
        ...(diff.files.deletedRemote ?? []).map((path) => ({ path, label: t('diffDeletedRemote') })),
        ...(diff.files.deletedLocal ?? []).map((path) => ({ path, label: t('diffDeletedLocal') })),
      ] : []
      const pluginDiffs = diff?.plugins?.differences ?? []
      const pluginDiffError = diff?.plugins?.error ?? ''
      const diffSame = diff !== null && fileDiffs.length === 0 && pluginDiffs.length === 0 && pluginDiffError === ''

      return h('div', { style: styles.root },
        h('div', { style: styles.section },
          h('label', { style: styles.label, htmlFor: 'config-sync-server' }, t('serverUrl')),
          h('input', {
            id: 'config-sync-server', style: styles.input, type: 'url', value: serverUrl,
            placeholder: 'https://sync.example.com', autoComplete: 'off', spellCheck: false,
            disabled: busy || snapshot?.status !== 'ready' || snapshot?.writable === false,
            onChange: (event) => { setServerUrl(event.target.value); setMessage('') },
          }),
          h('p', { style: styles.hint }, t('serverUrlHint')),
        ),
        h('div', { style: styles.section },
          h('label', { style: styles.label, htmlFor: 'config-sync-space' }, t('space')),
          h('input', {
            id: 'config-sync-space', style: styles.input, type: 'text', value: space,
            placeholder: 'dsh/desktop', autoComplete: 'off', spellCheck: false,
            disabled: busy || snapshot?.status !== 'ready' || snapshot?.writable === false,
            onChange: (event) => { setSpace(event.target.value); setMessage('') },
          }),
          h('p', { style: styles.hint }, t('spaceHint')),
        ),
        h('div', { style: styles.section },
          h('label', { style: styles.label, htmlFor: 'config-sync-schedule' }, t('schedule')),
          h('select', {
            id: 'config-sync-schedule', style: styles.input, value: schedule,
            disabled: busy || snapshot?.status !== 'ready' || snapshot?.writable === false,
            onChange: (event) => { setSchedule(event.target.value); setMessage('') },
          },
            h('option', { value: 'off' }, t('scheduleOff')),
            h('option', { value: 'minute' }, t('scheduleMinute')),
            h('option', { value: 'hour' }, t('scheduleHour')),
            h('option', { value: 'day' }, t('scheduleDay')),
          ),
          h('p', { style: styles.hint }, t('scheduleHint')),
        ),
        h('label', { style: { ...styles.section, gridTemplateColumns: 'auto 1fr', alignItems: 'start', gap: '8px' } },
          h('input', {
            type: 'checkbox', checked: allowSecrets,
            disabled: busy || snapshot?.status !== 'ready' || snapshot?.writable === false,
            onChange: (event) => { setAllowSecrets(event.target.checked); setMessage('') },
          }),
          h('span', null,
            h('span', { style: styles.label }, t('allowSecrets')),
            h('span', { style: styles.hint }, ' ' + t('allowSecretsHint')),
          ),
        ),
        h('label', { style: { ...styles.section, gridTemplateColumns: 'auto 1fr', alignItems: 'start', gap: '8px' } },
          h('input', {
            type: 'checkbox', checked: syncKeys,
            disabled: busy || snapshot?.status !== 'ready' || snapshot?.writable === false,
            onChange: (event) => {
              setSyncKeys(event.target.checked)
              setMessage('')
              setKeyNote('')
              setKeyFailure('')
              setKeyPassphrase('')
              setKeyPassphraseConfirm('')
              setKeyConflict(null)
            },
          }),
          h('span', null,
            h('span', { style: styles.label }, t('syncKeys')),
            h('span', { style: styles.hint }, ' ' + t('syncKeysHint')),
          ),
        ),
        syncKeys
          ? h('div', { style: styles.panel },
            h('div', { style: styles.row },
              h('strong', { style: styles.label }, t('keysTitle')),
              keyLoading && keyState === null
                ? h('span', { style: styles.muted }, t('stateLoading'))
                : keyStateFailed
                  ? h('span', { style: styles.bad }, t('keysStateFailed'))
                  : keyState?.unlocked === true
                    ? h('span', { style: styles.ok }, t('keysUnlocked'))
                    : h('span', { style: styles.muted }, t('keysLocked')),
            ),
            keyStateFailed
              ? h('div', { style: styles.row },
                h('button', { type: 'button', style: styles.button, disabled: busy, onClick: () => loadKeyState() }, t('retry')))
              : null,
            keyState?.supported === false
              ? h('p', { style: styles.hint }, t('keysUnsupported'))
              : null,
            keyState?.remoteError?.code === 'keys-wrong-passphrase' || keyState?.remoteError?.code === 'keys-corrupt'
              ? h('p', { style: styles.bad, role: 'alert' }, t('keysMismatch'))
              : keyState?.remoteError
                ? h('p', { style: styles.hint }, t('keysRemoteUnavailable'))
                : null,
            keyState && keyState.supported !== false
              ? h('div', { style: styles.row },
                h('span', { style: styles.muted }, t('keysLocal') + ': ' + String(localKeys)),
                h('span', { style: styles.muted }, t('keysRemote') + ': '
                  + (keyState.remote?.present === true
                    ? (keyState.remote?.refs === undefined ? t('keysRemotePresent') : String(remoteKeys))
                    : keyState.remote === null || keyState.remote === undefined
                      ? '—'
                      : t('keysNoRemote'))),
              )
              : null,
            h('p', { style: styles.hint }, t('keysHint')),
            keyState?.unlocked !== true
              ? h('p', { style: styles.hint }, t('keysNotConfigured'))
              : h('p', { style: styles.hint }, t('keysPassphraseUnlockedHint')),
            keyState?.supported === false
              ? null
              : h('div', { style: styles.row },
                h('input', {
                  style: { ...styles.input, flex: '1 1 220px' },
                  type: 'password',
                  value: keyPassphrase,
                  placeholder: keyState?.unlocked === true ? t('keysPassphraseKeep') : t('keysPassphrase'),
                  autoComplete: 'new-password',
                  spellCheck: false,
                  disabled: keyBusy || busy,
                  onChange: (event) => {
                    setKeyPassphrase(event.target.value)
                    setKeyPassphraseConfirm('')
                    setKeyNote('')
                    setKeyFailure('')
                  },
                  onKeyDown: (event) => {
                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      if (!busy && passphraseReady) void save()
                    }
                  },
                }),
                needsPassphraseConfirm
                  ? h('input', {
                    style: { ...styles.input, flex: '1 1 220px' },
                    type: 'password',
                    value: keyPassphraseConfirm,
                    placeholder: t('keysPassphraseConfirm'),
                    autoComplete: 'new-password',
                    spellCheck: false,
                    disabled: keyBusy || busy,
                    onChange: (event) => { setKeyPassphraseConfirm(event.target.value); setKeyNote(''); setKeyFailure('') },
                  })
                  : null,
              ),
            keyState?.unlocked !== true && keyPassphrase !== '' && Array.from(keyPassphrase).length < 12
              ? h('p', { style: styles.bad }, t('keysWeakPassphrase'))
              : null,
            needsPassphraseConfirm && keyPassphraseConfirm !== '' && keyPassphraseConfirm !== keyPassphrase
              ? h('p', { style: styles.bad }, t('keysPassphraseMismatch'))
              : null,
            keyState?.unlocked === true
              ? h('div', { style: styles.row },
                h('button', { type: 'button', style: styles.button, disabled: keyBusy || busy, onClick: forgetKeys },
                  t('keysForget')))
              : null,
            keyNote !== '' ? h('p', { style: styles.ok, role: 'status' }, keyNote) : null,
            keyFailure !== '' ? h('p', { style: styles.bad, role: 'alert' }, keyFailure) : null,
          )
          : null,
        h('div', { style: styles.row },
          h('button', { type: 'button', style: styles.primary, disabled, onClick: save },
            busy ? t('saving') : t('save')),
          snapshot?.status === 'ready' && snapshot?.writable === false
            ? h('span', { style: styles.muted }, t('readOnly'))
            : null,
        ),
        h('div', { style: styles.panel },
          h('strong', { style: styles.label }, t('diffTitle')),
          h('p', { style: styles.hint }, t('pluginsHint')),
          !paired
            ? h('p', { style: styles.hint }, t('notPairedError'))
            : diffFailure !== ''
              ? h('p', { style: styles.bad, role: 'alert' }, t('diffFailed'))
              : diffLoading && diff === null
                ? h('p', { style: styles.hint }, t('stateLoading'))
                : diff !== null
                  ? h('div', { style: styles.section },
                    pluginDiffError !== ''
                      ? h('p', { style: styles.bad, role: 'alert' }, t('pluginsManifestInvalid') + pluginDiffError)
                      : null,
                    diffSame ? h('p', { style: styles.ok }, t('diffSame')) : null,
                    fileDiffs.length > 0
                      ? h('div', { style: styles.section },
                        h('p', { style: styles.label }, t('diffFiles') + ' (' + fileDiffs.length + ')'),
                        h('ul', { style: styles.list }, fileDiffs.map((item) => h('li', { key: item.path + '·' + item.label },
                          item.path + ' · ' + item.label))))
                      : null,
                    diff?.plugins?.supported !== false && (pluginDiffs.length > 0 || diff?.plugins?.localPresent || diff?.plugins?.remotePresent)
                      ? h('div', { style: styles.section },
                        h('p', { style: styles.label }, t('diffPlugins') + ' (' + pluginDiffs.length + ')'),
                        h('p', { style: styles.hint },
                          t('diffLocal') + ' ' + String(diff.plugins.localCount ?? 0) + ' · '
                          + t('diffRemote') + ' ' + String(diff.plugins.remoteCount ?? 0)),
                        pluginDiffs.length > 0
                          ? h('ul', { style: styles.list }, pluginDiffs.slice(0, 30).map((entry) => h('li', { key: entry.name }, pluginDiffLine(entry))))
                          : null,
                        pluginDiffs.length > 30
                          ? h('p', { style: styles.hint }, t('diffMore') + ' ' + String(pluginDiffs.length - 30))
                          : null,
                      )
                      : null,
                  )
                  : null,
          h('div', { style: styles.row },
            h('button', { type: 'button', style: styles.button, disabled: disabled || !paired, onClick: () => sync('pull') },
              busy ? t('syncing') : t('pullNow')),
            h('button', { type: 'button', style: styles.primary, disabled: disabled || !paired, onClick: () => sync('push') },
              busy ? t('syncing') : t('pushNow')),
          ),
          h('p', { style: styles.hint }, t('diffHint')),
          message !== '' ? h('p', { style: styles.ok, role: 'status' }, message) : null,
          failure !== '' ? h('p', { style: styles.bad, role: 'alert' }, failure) : null,
          keyConflict
            ? h('div', { style: styles.section },
              h('strong', { style: styles.label }, t('keysTitle')),
              h('p', { style: styles.hint }, t('keysConflict')),
              keyConflict.keys.length > 0
                ? h('ul', { style: styles.list }, keyConflict.keys.slice(0, 20).map((name) => h('li', { key: name }, name)))
                : null,
              keyConflict.keys.length > 20
                ? h('p', { style: styles.hint }, t('keysConflictMore') + ' ' + String(keyConflict.keys.length - 20))
                : null,
              h('div', { style: styles.row },
                h('button', {
                  type: 'button',
                  style: styles.button,
                  disabled: busy || keyBusy,
                  onClick: () => sync(keyConflict.direction, { conflictPolicy: 'prefer-local' }),
                }, t('keysUseLocal')),
                h('button', {
                  type: 'button',
                  style: styles.button,
                  disabled: busy || keyBusy,
                  onClick: () => sync(keyConflict.direction, { conflictPolicy: 'prefer-remote' }),
                }, t('keysUseRemote')),
              ),
            )
            : null,
          secretConsent
            ? h('div', { style: styles.row },
              h('button', { type: 'button', style: styles.button, disabled: busy, onClick: () => sync('push', { allowSecrets: true }) },
                busy ? t('syncing') : t('forceUpload')),
              h('span', { style: styles.hint }, t('forceUploadHint')),
            )
            : null,
          pendingBuilds.length > 0
            ? h('div', { style: styles.section },
              h('p', { style: styles.bad }, t('pluginsBuildBlocked') + ' ' + pendingBuilds.join(', ')),
              h('button', {
                type: 'button',
                style: styles.button,
                disabled: disabled,
                onClick: () => sync(lastDirection, { approvedBuilds: pendingBuilds }),
              },
                t('pluginsApproveBuilds')),
            )
            : null,
          installReport && installReport.length > 0
            ? h('div', null,
              h('ul', { style: styles.list }, installReport.map((item) => h('li', { key: item.name, style: item.application === 'failed' ? styles.bad : styles.ok },
                reportLine(item)))),
              incompatibleReport.length > 0
                ? h('p', { style: styles.hint }, t('pluginsIncompatibleHint'))
                : null)
            : null,
          pluginNote !== '' ? h('p', { style: styles.ok }, pluginNote) : null,
          pluginFailure !== '' ? h('p', { style: styles.bad, role: 'alert' }, pluginFailure) : null,
        ),
        h('div', { style: styles.panel },
          h('div', { style: styles.row },
            h('strong', { style: styles.label }, t('pairTitle')),
            h('span', { style: configured ? (paired ? styles.ok : styles.muted) : styles.muted },
              !configured ? t('notConfigured') : paired ? t('paired') : t('notPaired')),
          ),
          paired
            ? h('p', { style: styles.muted }, t('device') + ': ' + (pairing.deviceId || '—') + ' · ' + (pairing.space || ''))
            : null,
          h('p', { style: styles.hint }, t('pairHint')),
          !paired
            ? h('div', { style: styles.row },
              h('input', {
                style: styles.input, type: 'text', value: code, placeholder: t('pairCode'),
                autoComplete: 'off', spellCheck: false, disabled: busy,
                onChange: (event) => setCode(event.target.value),
                onKeyDown: (event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault(); void pair()
                  }
                },
              }),
              h('button', { type: 'button', style: styles.primary, disabled: busy || code.trim() === '', onClick: pair },
                busy ? t('pairing') : t('pair')),
            )
            : null,
          paired
            ? h('div', { style: styles.row },
              h('button', { type: 'button', style: styles.button, disabled: busy, onClick: logout }, t('logout')),
            )
            : null,
        ),
      )
    }

    function ConfigSyncPanelIcon({ size = 18 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      },
        h('path', { d: 'M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }),
        h('path', { d: 'M3 3v5h5' }),
        h('path', { d: 'M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16' }),
        h('path', { d: 'M16 16h5v5' }),
      )
    }

    function ConfigSyncPage({ t, form }) {
      return h('div', {
        style: {
          boxSizing: 'border-box', height: '100%', overflowY: 'auto',
          padding: '28px 24px 40px', color: 'var(--dsw-alias-label-primary)',
        },
      },
        h('div', { style: { maxWidth: '720px', margin: '0 auto', display: 'grid', gap: '4px' } },
          h('h1', { style: { margin: 0, fontSize: '20px', fontWeight: 650 } }, t('panelLabel')),
          h('p', { style: { margin: '0 0 16px', color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' } }, t('panelHint')),
          h(ConfigSyncSettings, { t, form, view: 'page' }),
        ),
      )
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'config-sync: dictionaries')
        const t = ctx.locale.bind(NS)
        const form = ctx.configForms.get(CONFIG_NS)
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ t, form }),
        }, ConfigSyncPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 10,
          locale: NS,
          label: () => t('panelLabel'),
        }, ConfigSyncPanelIcon))
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: '@suirenx/dsh-config-sync',
        }, (props) => h(ConfigSyncSettings, { ...props, t, form })))
      },
    }
  },
})
