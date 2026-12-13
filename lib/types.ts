/** Shapes the backend answers with (see masterdb-backend README). */

export type Me = {
  publicId: string
  email: string
  fullName: string
  isOwner: boolean
  /** Effective permissions, MODULE:ACTION (all of them for the Owner). */
  permissions: string[]
  /** The workspace (business) this sign-in works in; left out when none is chosen or given. */
  workspace?: WorkspaceItem
  /** Every workspace the user may use: all of them for the Owner, the given ones for an Admin. */
  workspaces: WorkspaceItem[]
  /** The user's own look (Settings › General); normalized by lib/preferences. Older backends leave it out. */
  preferences?: unknown
}

/** A workspace = one business (Loans, Travel, Web services, …). */
/** `logoUrl`: the workspace's logo, when it has one (the switcher shows a coloured initial otherwise). */
export type WorkspaceItem = { publicId: string; name: string; logoUrl?: string }

/** GET /api/v1/workspaces: with what it holds (a workspace with data can't be deleted). */
export type WorkspaceView = WorkspaceItem & { current: boolean; lists: number; validationJobs: number; singleChecks: number; brands: number }

export type LoginState = "TWO_FACTOR_REQUIRED" | "TWO_FACTOR_SETUP_REQUIRED" | "AUTHENTICATED"

export type LoginResponse = { state: LoginState; user?: Me; recoveryCodes?: string[] }

export type UserStatus = "ACTIVE" | "INVITED" | "DISABLED"

export type UserItem = {
  publicId: string
  email: string
  fullName: string
  status: UserStatus
  isOwner: boolean
  twoFactorEnabled: boolean
  locked: boolean
  lastLoginAt?: string
  createdAt: string
  inviteExpiresAt?: string
  permissionCount: number
}

export type Page<T> = { items: T[]; page: number; size: number; totalItems: number; totalPages: number }

export type SessionView = {
  publicId: string
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  ip?: string
  userAgent?: string
  current: boolean
}

export type UserDetail = {
  user: UserItem
  permissions: string[]
  recoveryCodesRemaining: number
  sessions: SessionView[]
}

export type Catalogue = {
  modules: { key: string; label: string; actions: { key: string; label: string }[] }[]
  actions: { key: string; label: string }[]
  templates: { key: string; label: string; description: string; permissions: string[] }[]
}

export type ActivityEntry = {
  id: number
  occurredAt: string
  action: string
  actorPublicId?: string
  actorLabel?: string
  targetPublicId?: string
  targetLabel?: string
  ip?: string
  userAgent?: string
  requestId?: string
  details: Record<string, unknown>
  /** The workspace the action happened in (left out outside a workspace, e.g. sign-in). */
  workspacePublicId?: string
  workspaceName?: string
}

/** GET /api/v1/dashboard/summary: counted from the database at the call. */
export type DashboardSummary = {
  generatedAt: string
  users: { total: number; active: number; invited: number; disabled: number }
  openSessions: number
  activity: { last24Hours: number; last7Days: number }
  /** The current workspace's own numbers; left out when the sign-in has no workspace. */
  workspace?: {
    publicId: string
    name: string
    lists: number
    listAddresses: number
    validationJobs: number
    runningJobs: number
    checkedLast7Days: number
    singleChecksLast7Days: number
  }
}

/**
 * GET /api/v1/dashboard/overview: module cards of the current workspace. A card the caller may not see is left
 * out. Counted set-based on the server and cached a few minutes (`computedAt`); `?refresh=true` recounts.
 */
export type DashboardOverview = {
  workspacePublicId: string
  workspaceName: string
  computedAt: string
  cacheSeconds: number
  contacts?: {
    total: number
    newLast7Days: number
    newLast30Days: number
    byBrand: { publicId: string; name: string; archived: boolean; contacts: number }[]
    bySourceType: { type: "CONTACT_IMPORT" | "LIST_IMPORT" | "MANUAL"; contacts: number }[]
    topSources: { type: "CONTACT_IMPORT" | "LIST_IMPORT" | "MANUAL"; label: string; contacts: number }[]
  }
  health?: {
    fresh: number
    stale: number
    never: number
    freshMonths: number
    categories: Record<"VALID" | "CATCH_ALL" | "BOUNCE" | "SOFT_BOUNCE" | "REJECT" | "NONE", number>
  }
  doNotEmail?: {
    global: number
    business: number
    unsubscribes: number
    addedLast7Days: number
    recent: { email: string; scope: "GLOBAL" | "WORKSPACE" | "BRAND"; reason: string; brandName?: string; createdAt: string }[]
  }
  consent?: {
    publicId: string
    name: string
    consentRequired: boolean
    contacts: number
    valid: number
    expired: number
    withdrawn: number
    none: number
  }[]
  imports?: {
    recent: { publicId: string; name: string; status: string; records: number; held: number; createdAt: string }[]
    listsInReview: number
    heldRows: number
    reviewLists: { publicId: string; name: string; status: string; held: number }[]
    duplicatesRefused30Days: number
    duplicatesRefused: number
    canReview: boolean
  }
  validation?: {
    running: DashboardJob[]
    recent: DashboardJob[]
    jobsLast7Days: number
    recheck: { enabled: boolean; dailyCap: number; lastRunAt?: string; lastQueued?: number; lastMessage?: string; nextRunAt?: string }
  }
  audiences?: {
    exportsLast7Days: number
    eligibleLast7Days: number
    recent: { publicId: string; brandName: string; eligible: number; downloads: number; expired: boolean; createdAt: string }[]
  }
  /** Oldest week first; a series the caller may not see is left out. */
  trend?: { weeks: { weekStart: string; contacts?: number; blocks?: number }[] }
  /** Owner only. */
  allBusinesses?: {
    contacts: number
    globalBlocks: number
    workspaces: { publicId: string; name: string; contacts: number; businessBlocks: number }[]
    computedAt: string
  }
}

export type DashboardJob = {
  publicId: string
  name: string
  source: "PASTE" | "LIST" | "RECHECK"
  status: string
  total: number
  pending: number
  createdAt: string
  finishedAt?: string
}

/** GET /api/v1/dns/namecheap/account. The API key is never sent back, only `apiKeySet`. */
export type NamecheapAccount = {
  configured: boolean
  apiUser?: string
  username?: string
  apiKeySet: boolean
  /** The IP this server sends as ClientIp; it must be whitelisted in Namecheap. */
  clientIp: string
  createdAt?: string
  updatedAt?: string
  lastTest?: { at: string; ok: boolean; message: string }
}

export type NamecheapTestResult = { ok: boolean; code?: string; message: string; domainCount?: number }

export type DomainSource = "MANUAL" | "NAMECHEAP"
export type HealthStatus = "OK" | "PROBLEM" | "ERROR"

/** GET /api/v1/dns/domains (one row) and /api/v1/dns/domains/{id}. */
export type DomainItem = {
  publicId: string
  name: string
  source: DomainSource
  /** Namecheap metadata (dates as YYYY-MM-DD); absent for manual domains. */
  registeredAt?: string
  expiresAt?: string
  expired?: boolean
  autoRenew?: boolean
  locked?: boolean
  usesNamecheapDns?: boolean
  namecheapSyncedAt?: string
  /** Absent = never checked. */
  healthStatus?: HealthStatus
  healthCheckedAt?: string
  createdAt: string
  updatedAt: string
}

/** GET /api/v1/dns/namecheap/domains: one domain of the Namecheap account. */
export type AccountDomain = {
  name: string
  expiresAt?: string
  expired: boolean
  autoRenew: boolean
  locked: boolean
  usesNamecheapDns: boolean
  alreadyAdded: boolean
}

export type ImportResult = { added: string[]; updated: string[]; skipped: string[] }

/** The records MasterDB manages for a domain (A, MX, SPF, DKIM, DMARC, BIMI) and what health checks expect. */
export type DnsSettings = {
  mailIp?: string
  dkimSelector: string
  dkimPublicKey?: string
  dmarcPolicy: "none" | "quarantine" | "reject"
  bimiLogoUrl?: string
  bimiCertificateUrl?: string
  updatedAt?: string
  /** A linked server (Server management): mailIp is its IP and can't be typed. */
  mailServer?: { publicId: string; name: string; ip: string }
}

/** One host record as Namecheap has it. */
export type HostRecord = { name: string; type: string; address: string; mxPref?: string; ttl: string }

export type RecordChange = { change: "ADD" | "REMOVE" | "KEEP"; managed: boolean; record: HostRecord }

/** Before/after of a write to Namecheap (setup or restore). `token` must be sent back to write. */
export type RecordPlan = {
  domain: string
  emailType: string
  token: string
  changes: RecordChange[]
  before: HostRecord[]
  after: HostRecord[]
  warnings: string[]
}

export type WriteResult = { verified: boolean; missing: HostRecord[]; snapshotId: string }

export type DnsSnapshot = {
  publicId: string
  createdAt: string
  actorLabel?: string
  reason: "BEFORE_SETUP" | "BEFORE_RESTORE"
  emailType: string
  recordCount: number
  records?: HostRecord[]
}

export type RecordHealth = {
  record: "A" | "MX" | "SPF" | "DKIM" | "DMARC" | "BIMI" | "PTR"
  status: "OK" | "PROBLEM" | "ERROR" | "NOT_CHECKED"
  detail: string
  expected?: string
  found?: string
}

/** GET /api/v1/dns/domains/{id}/health; `records` empty = never checked. */
export type HealthReport = { domain: string; status?: HealthStatus; checkedAt?: string; records: RecordHealth[] }

// ---- Server management ----------------------------------------------------------

export type ConnectionStatus = "NEW" | "KEY_PENDING" | "CONNECTED" | "AUTH_FAILED" | "UNREACHABLE" | "KEY_CHANGED"

/** A host key: the trusted one (`at` = when pinned) or one the server showed (`at` = when seen). */
export type KeyView = { type: string; fingerprint: string; at?: string }

/** GET /api/v1/servers (one row) and /api/v1/servers/{id}. */
export type ServerItem = {
  publicId: string
  name: string
  ip: string
  sshPort: number
  sshUser: string
  /** YYYY-MM-DD. */
  expiresOn: string
  /** Days from today (UTC) to expiresOn; negative when past. */
  daysLeft: number
  notes?: string
  domain?: { publicId: string; name: string }
  connectionStatus: ConnectionStatus
  connectionMessage?: string
  connectionCheckedAt?: string
  hostKey?: KeyView
  presentedKey?: KeyView
  os?: string
  privileged?: boolean
  /** Absent = never checked. */
  healthStatus?: ServerHealthStatus
  healthCheckedAt?: string
  /** Probe identity on the linked domain (present only while a domain is linked). */
  heloHost?: string
  mailFrom?: string
  createdAt: string
  updatedAt: string
}

export type ServerHealthStatus = "OK" | "WARNING" | "PROBLEM" | "ERROR"

export type ServerCheck = {
  check: "SSH" | "PORT25" | "PTR" | "DNSBL" | "EXPIRY"
  status: ServerHealthStatus | "NOT_CHECKED"
  detail: string
  found?: string
}

/** GET /api/v1/servers/{id}/health; `checks` empty = never checked. */
export type ServerHealthReport = { serverId: string; status?: ServerHealthStatus; checkedAt?: string; checks: ServerCheck[] }

/** GET /api/v1/servers/ssh-key: MasterDB's public key (the private key never leaves the backend). */
export type SshPublicKey = { publicKey: string; fingerprint: string; installCommand: string; createdAt: string }

/** POST /api/v1/servers/{id}/connect, /host-key/trust, /host-key/replace. */
export type ConnectResult = { outcome: ConnectionStatus; message?: string; server: ServerItem }

// ---- MTA ---------------------------------------------------------------------------

export type InstallStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "INTERRUPTED"

export type InstallStep = { key: string; label: string; state: "DONE" | "RUNNING" | "FAILED" | "PENDING" }

/** GET /api/v1/mta/installs/{id}?logFrom=n: `log` is the part from `logFrom`; `logLength` is the next logFrom. */
export type MtaInstall = {
  publicId: string
  serverId: string
  serverName?: string
  domain: string
  domainId?: string
  heloHost: string
  /** The OS the user picked, e.g. "almalinux-9", and its label. */
  os: string
  osLabel: string
  /** A new DKIM key was asked for (otherwise the saved one was reused). */
  newDkimKey: boolean
  webmail: boolean
  webmailLogin?: string
  status: InstallStatus
  stepsDone: number
  stepsTotal: number
  currentStep?: string
  error?: string
  steps: InstallStep[]
  log: string
  logLength: number
  logFrom: number
  dkimSelector: string
  dkimPublicKey?: string
  startedBy?: string
  createdAt: string
  startedAt?: string
  finishedAt?: string
}

/** GET /api/v1/mta/candidates: can this server get an MTA now, and if not, why. */
export type MtaCandidate = {
  publicId: string
  name: string
  ip: string
  os?: string
  /** The OS choice that matches what the server reported at Connect, if any. */
  detectedOs?: string
  domain?: string
  heloHost?: string
  ready: boolean
  reason?: string
  mtaInstalledAt?: string
  /** MasterDB already made a DKIM key for this server (a re-install reuses it unless a new one is asked for). */
  dkimKeySaved: boolean
  lastInstallId?: string
  lastInstallStatus?: InstallStatus
}

export type MtaServiceState = { name: "postfix" | "dovecot" | "opendkim"; state: string }

/** GET /api/v1/mta/servers (one row): a server's MTA with the last status read over SSH. */
export type MtaItem = {
  serverId: string
  name: string
  ip: string
  domain?: string
  heloHost?: string
  installedAt: string
  webmail: boolean
  status?: { services: MtaServiceState[]; versions: Record<string, string>; queue?: number }
  checkedAt?: string
  message?: string
  connectionStatus: ConnectionStatus
}

export type MtaLogView = { source: string; lines: number; text: string; readAt: string }

export type MtaQueueEntry = { queueId: string; queue: string; arrivedAt?: string; size: number; sender: string; recipients: number; reason?: string }

export type MtaQueue = { count: number; entries: MtaQueueEntry[]; readAt: string }

// ---- Validation ---------------------------------------------------------------

/** The 6 categories, in the fixed display order. */
export type Category = "VALID" | "BOUNCE" | "SOFT_BOUNCE" | "REJECT" | "CATCH_ALL" | "UNKNOWN"

/** A server as the validation pages see it (GET /api/v1/validation/servers). */
export type ValidationServer = {
  publicId: string
  name: string
  ip: string
  domain?: string
  heloHost?: string
  mailFrom?: string
  healthStatus?: string
  ready: boolean
  reason?: string
}

/** One single check (POST/GET /api/v1/validation/checks). */
export type CheckResult = {
  publicId: string
  email: string
  serverId?: string
  serverName: string
  serverIp: string
  heloHost: string
  mailFrom: string
  category: Category
  smtpCode: number
  mxHost: string
  reason: string
  reply: string
  transcript: string[]
  durationMs: number
  checkedBy?: string
  createdAt: string
}

/** PREPARING: a job on a list while its addresses are copied from the list on the server. */
export type JobStatus = "PREPARING" | "RUNNING" | "STOPPED" | "COMPLETED"

/** One server of a bulk job; state/message only while the job runs. */
export type JobServer = { publicId: string; name: string; ip: string; checked: number; state?: string; message?: string }

/** A bulk validation job (GET /api/v1/validation/jobs/{id}). pending + the six = total. */
export type ValidationJob = {
  publicId: string
  name: string
  source: string
  status: JobStatus
  total: number
  pending: number
  checked: number
  valid: number
  bounce: number
  softBounce: number
  reject: number
  catchAll: number
  unknown: number
  duplicates: number
  invalid: number
  retries: number
  message?: string
  servers: JobServer[]
  perMinute?: number
  startedBy?: string
  createdAt: string
  startedAt: string
  finishedAt?: string
  /** source LIST: the list (or part) it came from; no publicId once the list was deleted. */
  list?: { publicId?: string; name?: string; part?: number }
}

/** One address of a job, or its latest result in List status. category absent = still to check. */
export type EmailResult = {
  email: string
  category?: Category
  smtpCode?: number
  mxHost?: string
  reason?: string
  reply?: string
  serverName?: string
  checkedAt?: string
  jobName: string
  jobId: string
}

export type ListStatus = { addresses: number; jobs: number; categories: Record<Category, number> }

export type PacingProvider = {
  key: string
  label: string
  suffixes: string[]
  gapMs: number
  globalGapMs: number
  rateCooldownS: number
  blockCooldownS: number
  maxCooldownS: number
}

export type PacingPause = { serverName: string; serverIp: string; provider: string; label: string; failures: number; until: string; reason?: string }

export type PacingView = { providers: PacingProvider[]; paused: PacingPause[] }

/** GET /api/v1/mta/os-choices: the systems the install supports (AlmaLinux 9 is the default). */
export type OsChoice = { key: string; label: string; isDefault: boolean }
