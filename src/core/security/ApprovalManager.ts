/**
 * Approval Manager
 *
 * Manages approved tool actions for Safe mode permission handling.
 * Handles both session-scoped and persistent approvals.
 */

import {
  TOOL_BASH,
  TOOL_EDIT,
  TOOL_GLOB,
  TOOL_GREP,
  TOOL_NOTEBOOK_EDIT,
  TOOL_READ,
  TOOL_WRITE,
} from '../tools/toolNames';
import type { PermissionsObject, SessionPermission } from '../types';

/**
 * Callback to persist a new permanent approval to settings.
 * The permission string is in Claude Code format: "ToolName(pattern)"
 */
export type PersistApprovalCallback = (permissionString: string) => Promise<void>;

/**
 * Generate a pattern from tool input for matching.
 */
export function getActionPattern(toolName: string, input: Record<string, unknown>): string {
  switch (toolName) {
    case TOOL_BASH:
      return typeof input.command === 'string' ? input.command.trim() : '';
    case TOOL_READ:
    case TOOL_WRITE:
    case TOOL_EDIT:
      return (input.file_path as string) || '*';
    case TOOL_NOTEBOOK_EDIT:
      return (input.notebook_path as string) || (input.file_path as string) || '*';
    case TOOL_GLOB:
      return (input.pattern as string) || '*';
    case TOOL_GREP:
      return (input.pattern as string) || '*';
    default:
      return JSON.stringify(input);
  }
}

/**
 * Generate a human-readable description of the action.
 */
export function getActionDescription(toolName: string, input: Record<string, unknown>): string {
  switch (toolName) {
    case TOOL_BASH:
      return `Run command: ${input.command}`;
    case TOOL_READ:
      return `Read file: ${input.file_path}`;
    case TOOL_WRITE:
      return `Write to file: ${input.file_path}`;
    case TOOL_EDIT:
      return `Edit file: ${input.file_path}`;
    case TOOL_GLOB:
      return `Search files matching: ${input.pattern}`;
    case TOOL_GREP:
      return `Search content matching: ${input.pattern}`;
    default:
      return `${toolName}: ${JSON.stringify(input)}`;
  }
}

/**
 * Check if a pattern matches an approved pattern.
 * Bash commands require exact match; file tools allow prefix matching.
 */
export function matchesPattern(
  toolName: string,
  actionPattern: string,
  approvedPattern: string
): boolean {
  if (toolName === TOOL_BASH) {
    return actionPattern === approvedPattern;
  }

  const normalizedAction = normalizeMatchPattern(actionPattern);
  const normalizedApproved = normalizeMatchPattern(approvedPattern);

  // Wildcard matches everything
  if (normalizedApproved === '*') return true;

  // Exact match
  if (normalizedAction === normalizedApproved) return true;

  // File tools: prefix match with path-segment boundary awareness.
  if (
    toolName === TOOL_READ ||
    toolName === TOOL_WRITE ||
    toolName === TOOL_EDIT ||
    toolName === TOOL_NOTEBOOK_EDIT
  ) {
    return isPathPrefixMatch(normalizedAction, normalizedApproved);
  }

  // Other tools: allow simple prefix matching.
  if (normalizedAction.startsWith(normalizedApproved)) return true;

  return false;
}

function normalizeMatchPattern(value: string): string {
  return value.replace(/\\/g, '/');
}

function isPathPrefixMatch(actionPath: string, approvedPath: string): boolean {
  if (!actionPath.startsWith(approvedPath)) {
    return false;
  }

  if (approvedPath.endsWith('/')) {
    return true;
  }

  if (actionPath.length === approvedPath.length) {
    return true;
  }

  return actionPath.charAt(approvedPath.length) === '/';
}

/**
 * Parse a Claude Code permission string into tool name and pattern.
 * Format: "ToolName(pattern)" -> { toolName: "ToolName", pattern: "pattern" }
 */
export function parsePermissionString(permString: string): { toolName: string; pattern: string } | null {
  const match = permString.match(/^([^(]+)\((.+)\)$/);
  if (!match) return null;
  return { toolName: match[1], pattern: match[2] };
}

/**
 * Format a tool name and pattern into Claude Code permission string.
 * Format: { toolName: "ToolName", pattern: "pattern" } -> "ToolName(pattern)"
 */
export function formatPermissionString(toolName: string, pattern: string): string {
  return `${toolName}(${pattern})`;
}

/**
 * Manages approved actions for Safe mode permission handling.
 */
export class ApprovalManager {
  private sessionApprovedActions: SessionPermission[] = [];
  private persistCallback: PersistApprovalCallback | null = null;
  private getPermissions: () => PermissionsObject;

  constructor(getPermissions: () => PermissionsObject) {
    this.getPermissions = getPermissions;
  }

  /**
   * Set callback for persisting permanent approvals.
   */
  setPersistCallback(callback: PersistApprovalCallback | null): void {
    this.persistCallback = callback;
  }

  /**
   * Check if an action is pre-approved (either session or permanent).
   */
  isActionApproved(toolName: string, input: Record<string, unknown>): boolean {
    const pattern = getActionPattern(toolName, input);

    // Check session-scoped approvals
    const sessionApproved = this.sessionApprovedActions.some(
      action => action.toolName === toolName && matchesPattern(toolName, pattern, action.pattern)
    );
    if (sessionApproved) return true;

    // Check permanent approvals (Claude Code format: "ToolName(pattern)")
    const permissions = this.getPermissions();
    const permanentApproved = permissions.allow.some((permString) => {
      const parsed = parsePermissionString(permString);
      if (!parsed) return false;
      return parsed.toolName === toolName && matchesPattern(toolName, pattern, parsed.pattern);
    });
    return permanentApproved;
  }

  /**
   * Add an action to the approved list.
   */
  async approveAction(
    toolName: string,
    input: Record<string, unknown>,
    scope: 'session' | 'always'
  ): Promise<void> {
    const pattern = getActionPattern(toolName, input);

    if (scope === 'session') {
      const sessionAction: SessionPermission = {
        toolName,
        pattern,
        approvedAt: Date.now(),
      };
      this.sessionApprovedActions.push(sessionAction);
    } else {
      if (this.persistCallback) {
        const permString = formatPermissionString(toolName, pattern);
        await this.persistCallback(permString);
      }
    }
  }

  /**
   * Clear session-scoped approvals.
   */
  clearSessionApprovals(): void {
    this.sessionApprovedActions = [];
  }

  /**
   * Get session-scoped approvals (for testing/debugging).
   */
  getSessionApprovals(): SessionPermission[] {
    return [...this.sessionApprovedActions];
  }
}
