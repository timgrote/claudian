# Claudian Permissions Schema Fix - Work in Progress

**Date:** 2026-01-07
**Issue:** https://github.com/YishenTu/claudian/issues/48
**Branch:** `fix/permissions-schema-compatibility`
**Fork:** https://github.com/timgrote/claudian

## Problem

Claudian was storing `permissions` in `.claude/settings.json` as an array:
```json
"permissions": [
  { "toolName": "WebSearch", "pattern": "...", "approvedAt": 123, "scope": "always" }
]
```

Claude Code CLI expects an object:
```json
"permissions": {
  "allow": ["Bash(npm run lint)", "Read(~/.zshrc)"],
  "deny": [],
  "ask": []
}
```

This caused Claude Code CLI to fail with: `permissions: Expected object, but received array`

## Status: Ready for Testing

All code changes are complete and the build passes.

## Changes Made

| File | Description |
|------|-------------|
| `src/core/types/settings.ts` | Added `PermissionsObject`, `SessionPermission`, `LegacyPermission` types; updated `ClaudianSettings.permissions` type |
| `src/core/types/index.ts` | Updated exports |
| `src/core/storage/SettingsStorage.ts` | Added `normalizePermissions()` with automatic migration |
| `src/core/security/ApprovalManager.ts` | Added `parsePermissionString()`, `formatPermissionString()`; updated class to work with new format |
| `src/core/security/index.ts` | Updated exports |
| `src/core/agent/ClaudianService.ts` | Updated persist callback for new string format |
| `src/features/settings/ClaudianSettings.ts` | Updated UI to display/remove from `allow` array |

## Migration Logic

When settings are loaded, `normalizePermissions()` in `SettingsStorage.ts`:
1. Detects if `permissions` is an array (old format)
2. Filters for `scope: 'always'` entries
3. Converts to `"ToolName(pattern)"` strings in `allow` array
4. Returns proper `{ allow: [], deny: [], ask: [] }` object

## To Test

```bash
cd /mnt/d/repos/claudian
npm run build
```

Then copy built files to Obsidian vault and verify:
1. Claude Code CLI no longer shows settings error
2. Existing approvals migrate correctly
3. New "Always Allow" approvals save in correct format
4. Settings UI displays and removes permissions correctly

## Next Steps

1. **Test the changes** in Obsidian with both Claudian and Claude Code CLI
2. **Create PR to upstream** when testing passes:
   ```bash
   cd /mnt/d/repos/claudian
   gh pr create --repo YishenTu/claudian --title "Fix permissions schema for Claude Code CLI compatibility" --body "..."
   ```

## Tim's settings.json Fix

The original broken settings file at `/mnt/d/Dropbox/Personal/.claude/settings.json` was fixed by removing the `permissions` array. Claude Code CLI will recreate it in the correct format.
