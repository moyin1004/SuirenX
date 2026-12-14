/**
 * The agent-facing tool: one action per operation, and never a token argument,
 * because tool arguments are recorded in the session log.
 */
import { SyncError } from "./protocol.js"

export function buildTool({ defineTool, service }) {
  return defineTool({
    name: "config_sync",
    host: "independent",
    description: [
      "Synchronize this machine's configuration with the configured config-sync server.",
      "status compares without writing; pull writes the merged server copy after a backup; push uploads",
      "and refuses to overwrite when both sides changed the same file. On a conflict, retry the same",
      "action with a conflict policy instead of editing the plugin configuration. pair redeems a one-time pairing",
      "code on a new machine and pair_issue mints one on this machine. Tokens are never parameters:",
      "they live in the credential store. Credentials, sessions and caches are never transferred.",
    ].join(" "),
    parameters: {
      action: {
        type: "string",
        required: true,
        enum: ["status", "pull", "push", "plugins", "pair", "pair_issue", "logout"],
        description: "status: compare only. pull: merge and write locally. push: merge and upload. plugins: compare plugins.json with this profile's dependencies without installing. pair: redeem a pairing code. pair_issue: mint a pairing code for another machine. logout: forget this machine's token.",
      },
      conflict: {
        type: "string",
        enum: ["abort", "keep-both", "prefer-local", "prefer-remote"],
        description: "Conflict policy for pull, push and sync. Default abort: stop without writing and report the paths. After that, retry the same action with keep-both (write the local copy beside the remote file), prefer-local, or prefer-remote.",
      },
      code: {
        type: "string",
        description: "The one-time pairing code, for action pair. Not a token.",
      },
    },
    output: {
      schema: { type: "string" },
      render: (_args, value) => [{ type: "text", text: value }],
    },
    async execute(args) {
      try {
        return JSON.stringify(await service.run(args))
      } catch (error) {
        if (error instanceof SyncError) {
          return JSON.stringify({ ok: false, code: error.code, message: error.message, details: error.details })
        }
        throw error
      }
    },
    presentCall: (args) => ({
      card: "generic",
      title: "Config sync: " + args.action,
      kind: args.action === "push" || args.action === "pair" ? "other" : "read",
      rawInput: args,
    }),
  })
}
