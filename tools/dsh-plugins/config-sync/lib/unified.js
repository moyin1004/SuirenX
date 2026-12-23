/**
 * One sync run for the plugin page and the schedule: configuration files
 * first, then encrypted API keys when a passphrase/unlock material is
 * available, then the plugin manifest is applied locally. Keys are never
 * transferred without a configured passphrase, even when syncKeys is on.
 */
export async function runUnifiedSync({
  direction,
  allowSecrets = false,
  conflictPolicy,
  approvedBuilds,
  passphrase = "",
  files,
  keys,
  plugins,
}) {
  const report = { ok: true, direction, files: null, keys: null, plugins: null }
  report.files = await files.sync({ direction, allowSecrets, conflictPolicy })
  if (keys !== undefined && keys !== null) {
    const state = await keys.state()
    if (state.enabled !== true) report.keys = { skipped: true, reason: "disabled" }
    else if (String(passphrase) === "" && state.unlocked !== true) {
      report.keys = { skipped: true, reason: "no-passphrase" }
    } else {
      report.keys = await keys.sync({ direction, passphrase, conflictPolicy })
    }
  }
  if (plugins !== undefined && plugins !== null) {
    report.plugins = await plugins.sync({
      ...(Array.isArray(approvedBuilds) && approvedBuilds.length > 0 ? { approvedBuilds } : {}),
      conflictPolicy,
    })
  }
  return report
}
