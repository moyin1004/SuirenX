import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const source = readFileSync(new URL("../client.js", import.meta.url), "utf8")
const stylesStart = source.indexOf("    const styles = {")
const stylesEnd = source.indexOf("\n    }\n\n    function ConfigSyncSettings", stylesStart)
const stylesSource = source.slice(stylesStart, stylesEnd)

test("client styles use DSH theme tokens for light and dark modes", () => {
  assert.ok(stylesStart >= 0 && stylesEnd > stylesStart, "client styles block should be present")
  assert.doesNotMatch(stylesSource, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.match(stylesSource, /primary:\s*\{[^}]*background:\s*'var\(--dsw-alias-button-primary-fill\)'[^}]*color:\s*'var\(--dsw-alias-label-primary-foreground\)'/s)
})
