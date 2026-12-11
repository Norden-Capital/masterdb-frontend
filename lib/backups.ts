/**
 * Backups (plan M10.3–M10.6). The backend reads the VPS backup scripts'
 * status and queues every action for a root-side helper, so actions answer
 * with a request row and finish later. Owner only. Shapes agreed with the
 * main session on 2026-11-11 (GET /api/v1/backups).
 */

export type BackupKind = "NIGHTLY" | "MANUAL" | "SAFETY"
export type RequestStatus = "QUEUED" | "RUNNING" | "DONE" | "FAILED"
export type BackupAction = "RUN" | "PAUSE" | "RESUME" | "SETTINGS" | "DELETE" | "RESTORE_TEST" | "RESTORE"

export type BackupItem = {
  id: string
  fileName: string
  createdAt: string
  sizeBytes: number | null
  ok: boolean
  kind: BackupKind
  offsiteCopied: boolean
}

export type BackupRequest = {
  id: string
  action: BackupAction
  backupId: string | null
  status: RequestStatus
  message: string | null
  createdAt: string
  finishedAt: string | null
  by: string
}

export type BackupStatus = {
  lastRunAt: string | null
  lastOk: boolean | null
  lastSizeBytes: number | null
  lastError: string | null
  nextRunAt: string | null
  paused: boolean
  /** null until the server has written its first backup status. */
  schedule: "DAILY" | "WEEKLY" | null
  time: string | null
  weekday: number | null
  retentionDays: number | null
  updatedAt?: string | null
  lastRestoreTestAt: string | null
  lastRestoreTestOk: boolean | null
  offsite: { target: string; lastCopyAt: string | null; ok: boolean | null } | null
}

export type BackupsView = { status: BackupStatus; items: BackupItem[]; requests: BackupRequest[] }

export const KIND_LABEL: Record<BackupKind, string> = { NIGHTLY: "Scheduled", MANUAL: "Run by hand", SAFETY: "Safety copy" }

export const ACTION_LABEL: Record<BackupAction, string> = {
  RUN: "Back up now", PAUSE: "Pause backups", RESUME: "Resume backups", SETTINGS: "Change schedule",
  DELETE: "Delete a backup", RESTORE_TEST: "Test restore", RESTORE: "Restore over live data",
}

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: string }> = {
  QUEUED: { label: "Waiting", tone: "grey" },
  RUNNING: { label: "Running", tone: "blue" },
  DONE: { label: "Done", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

/** "Every day at 03:15" / "Every Sunday at 03:15". weekday: 1 = Monday … 7 = Sunday. */
export function scheduleLabel(s: Pick<BackupStatus, "schedule" | "time" | "weekday">): string {
  if (!s.schedule || !s.time) return "Schedule not known yet"
  if (s.schedule === "WEEKLY" && s.weekday) return `Every ${WEEKDAYS[s.weekday - 1]} at ${s.time}`
  return `Every day at ${s.time}`
}

/** A time typed as HH:MM, 00:00–23:59. */
export function validTime(t: string | null | undefined): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test((t ?? "").trim())
}

/** True while an action is still waiting or running, so the page keeps refreshing. */
export function busy(requests: BackupRequest[]): boolean {
  return requests.some((r) => r.status === "QUEUED" || r.status === "RUNNING")
}
