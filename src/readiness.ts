import { isRecord } from './json'

// Point-in-time advisory diagnostic derived from one game response and
// /users/@me. It never contacts the API itself and never becomes an automatic
// preflight: the backend stays authoritative for ownership, resource state,
// and effective grants.

function asRecordArray (value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

function idOf (value: unknown): string | undefined {
  if (typeof value === 'string' && value !== '') return value
  if (!isRecord(value) || value.id === undefined) return undefined
  return String(value.id)
}

function stringField (record: Record<string, unknown>, field: string): string | undefined {
  const value = record[field]
  return value === undefined || value === null || String(value) === '' ? undefined : String(value)
}

interface ReadinessBlocker {
  code: string
  message: string
}

function operationReadiness (
  candidates: string[],
  blockers: ReadinessBlocker[],
  requirements: string[],
  backendChecks: string[] = [],
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  const status = blockers.length > 0
    ? 'blocked'
    : backendChecks.length > 0
      ? 'backend_check_required'
      : 'ready'
  return {
    status,
    ready: status === 'ready' ? true : status === 'blocked' ? false : null,
    candidate_version_ids: candidates,
    blockers,
    ...(backendChecks.length === 0 ? {} : { backend_checks: backendChecks }),
    requirements,
    requirements_scope: 'cli_and_backend',
    ...extra
  }
}

const playtestChecks = ['sdk-basics-query-params-preserved', 'sdk-basics-game-loading-finished']
const playerFitChecks = [...playtestChecks, 'sdk-basics-gameplay-start']
const webFitChecks = [...playerFitChecks, 'mobile-optimization-playable']

interface VersionCandidates {
  candidates: string[]
  backendChecks: string[]
  details: Record<string, unknown>
}

function inspectorCandidates (versions: Array<Record<string, unknown>>, checks: string[], blockers: ReadinessBlocker[]): VersionCandidates {
  const candidates: string[] = []
  const unknown: string[] = []
  const unmet: Array<{ version_id: string, checks: string[] }> = []
  for (const version of versions) {
    const id = idOf(version)
    if (id === undefined) continue
    const checklist = version.inspector_checklist
    // The game read can succeed even when Inspector is unavailable.
    if (!isRecord(checklist)) {
      unknown.push(id)
      continue
    }
    const missing = checks.filter(check => checklist[check] !== 'PASSED')
    if (missing.length === 0) candidates.push(id)
    else unmet.push({ version_id: id, checks: missing })
  }
  if (candidates.length === 0 && unknown.length === 0 && unmet.length > 0) {
    blockers.push({ code: 'INSPECTOR_CHECKS_REQUIRED', message: 'No eligible version has passed all required Inspector checks.' })
  }
  return {
    candidates,
    backendChecks: candidates.length === 0 && unknown.length > 0 ? ['Inspector results were unavailable. The backend checks the selected version when the request is submitted.'] : [],
    details: {
      ...(unknown.length > 0 ? { possible_candidate_version_ids: unknown } : {}),
      ...(unmet.length > 0 ? { unmet_inspector_checks: unmet } : {})
    }
  }
}

function activationCandidates (versions: Array<Record<string, unknown>>, direct: boolean, approved: boolean, blockers: ReadinessBlocker[]): VersionCandidates {
  const candidates: string[] = []
  const possible: string[] = []
  for (const version of versions) {
    const id = idOf(version)
    if (id === undefined) continue
    if (direct || (approved && version.cached_latest_review_status === 'approved')) candidates.push(id)
    else if (approved) possible.push(id)
  }
  return {
    candidates,
    backendChecks: blockers.length === 0 && candidates.length === 0 && possible.length > 0
      ? ['The game response exposes only cached latest review status. The backend checks complete review history during activation, so these done versions cannot be classified locally.']
      : [],
    details: possible.length > 0 ? { possible_candidate_version_ids: possible } : {}
  }
}

export function gameReadiness (
  game: Record<string, unknown>,
  user: Record<string, unknown>,
  permissionValues: unknown
): Record<string, unknown> {
  const permissions = new Set(Array.isArray(permissionValues) ? permissionValues.map(String) : [])
  const versions = asRecordArray(game.versions)
  const versionIDs = versions.map(version => idOf(version)).filter((id): id is string => id !== undefined)
  const tracks = asRecordArray(game.tracks)
  const activeRequests = asRecordArray(game.playtest_requests)
  const visibleActiveRequestVersions = new Set(activeRequests
    .map(request => stringField(request, 'version_id') ?? idOf(request.version))
    .filter((id): id is string => id !== undefined))

  const gameTeamID = stringField(game, 'team_id') ?? idOf(game.team)
  const userTeamID = stringField(user, 'team_id') ?? idOf(user.team)
  const ownsGame = gameTeamID !== undefined && gameTeamID === userTeamID
  const hasOwnedPermission = (owned: string): boolean => ownsGame && permissions.has(owned)

  const releaseStatus = isRecord(game.content_metadata) ? game.content_metadata.release_status : undefined
  const liveTest = releaseStatus === 'live-test' || releaseStatus === 'live-test-with-content-restrictions'
  const webFit = releaseStatus === '10k-test' || releaseStatus === '10k-test-with-content-restrictions'
  const canEditTracks = hasOwnedPermission('can_edit_owned_game_tracks')
  const requiresInspector = webFit && !canEditTracks && hasOwnedPermission('can_activate_owned_web_fit_versions')
  const canActivateDirectly = canEditTracks || requiresInspector ||
    (liveTest && hasOwnedPermission('can_activate_owned_live_test_versions'))
  const canActivateApproved = hasOwnedPermission('can_activate_approved_versions')
  const activeIDs = new Set(tracks.filter(track => track.track === 'public').map(track => track.version_id))
  const doneVersions = versions.filter(version => {
    const id = idOf(version)
    return version.state === 'done' && id !== undefined && !activeIDs.has(id)
  })
  const moderationRequirement = 'For an unapproved developer-owned game, content_moderation_status must be pass.'
  const moderationBlockers: ReadinessBlocker[] = game.approved === true || game.content_moderation_status === 'pass'
    ? []
    : [{ code: 'CONTENT_MODERATION_REQUIRED', message: 'The unapproved game has not passed content moderation. Pending, fail, defer, and missing status block this operation.' }]
  const activationBlockers: ReadinessBlocker[] = [...moderationBlockers]
  if (game.approved !== true && !liveTest && !webFit && releaseStatus !== 'no-link-release') {
    activationBlockers.push({ code: 'GAME_NOT_APPROVED_FOR_ACTIVATION', message: 'The game must be approved or in a supported test release (no-link-release, Web Fit or Live Test) before activating versions.' })
  }
  if (tracks.length > 1) {
    activationBlockers.push({ code: 'ACTIVE_VERSION_MULTIPLE_TRACKS', message: 'The backend rejects active-version changes while the game has multiple tracks.' })
  }
  if (!canActivateDirectly && !canActivateApproved) {
    activationBlockers.push({ code: 'ACTIVATION_PERMISSION_NOT_GRANTED', message: 'The current account lacks an applicable track-edit, Web Fit, Live Test or approved-version activation permission for this game.' })
  }
  if (doneVersions.length === 0) {
    activationBlockers.push({ code: 'NO_DONE_VERSION', message: 'No other version is done and available to activate.' })
  }

  const activation = requiresInspector
    ? inspectorCandidates(doneVersions, webFitChecks, activationBlockers)
    : activationCandidates(doneVersions, canActivateDirectly, canActivateApproved, activationBlockers)

  const canCreatePlaytest = hasOwnedPermission('can_edit_owned_playtests')
  // Developer-visible game relationships intentionally omit hidden requests,
  // so their absence can never prove that the backend has no active request.
  const activeRequestVisibilityComplete = false
  const availableVersions = versions.filter(version => {
    const id = idOf(version)
    return id !== undefined && !visibleActiveRequestVersions.has(id)
  })
  const playtestBlockers: ReadinessBlocker[] = [...moderationBlockers]
  if (game.archived === true) playtestBlockers.push({ code: 'GAME_ARCHIVED', message: 'Unarchive the game before requesting Playtests.' })
  if (!canCreatePlaytest) playtestBlockers.push({ code: 'PLAYTEST_PERMISSION_NOT_GRANTED', message: 'The current account lacks scoped playtest edit permission for this game.' })
  if (versionIDs.length === 0) playtestBlockers.push({ code: 'NO_VERSION', message: 'A Playtest request must reference a version belonging to the game.' })
  if (versionIDs.length > 0 && availableVersions.length === 0) {
    playtestBlockers.push({ code: 'ACTIVE_PLAYTEST_REQUESTS', message: 'Every visible game version already has an active Playtest request.' })
  }
  const playtest = inspectorCandidates(availableVersions, playtestChecks, playtestBlockers)
  const playtestBackendChecks = playtestBlockers.length === 0 && !activeRequestVisibilityComplete
    ? ['Hidden active Playtest requests are not visible to this account. The backend rechecks the selected version for an active request.']
    : []

  const canCreatePlayerFit = hasOwnedPermission('can_edit_owned_player_fit_tests')
  const playerFitBlockers: ReadinessBlocker[] = [...moderationBlockers]
  if (game.archived === true) playerFitBlockers.push({ code: 'GAME_ARCHIVED', message: 'Unarchive the game before starting Player Fit.' })
  if (!canCreatePlayerFit) playerFitBlockers.push({ code: 'PLAYER_FIT_PERMISSION_NOT_GRANTED', message: 'The current account lacks scoped Player Fit edit permission for this game.' })
  if (versionIDs.length === 0) playerFitBlockers.push({ code: 'NO_VERSION', message: 'A Player Fit test must reference a version belonging to the game.' })

  const playerFit = inspectorCandidates(versions, playerFitChecks, playerFitBlockers)

  return {
    type: 'game_readiness',
    id: idOf(game) ?? '',
    game: {
      title: game.title ?? null,
      approved: game.approved === true,
      content_moderation_status: game.content_moderation_status ?? null,
      team_id: gameTeamID ?? null,
      owned_by_current_account: ownsGame,
      track_count: tracks.length,
      version_count: versionIDs.length
    },
    operations: {
      versions_activate: operationReadiness(activation.candidates, activationBlockers, [
        moderationRequirement,
        'The game is approved or in a supported test release (no-link-release, 10k-test, live-test or the content-restricted variants of those tests).',
        'At most one existing traffic track.',
        'The selected version belongs to this game, has state done and is not already public.',
        'Scoped track-edit permission, the matching Web Fit or Live Test permission, or approved-version activation permission plus an approved review.',
        ...(requiresInspector ? [`Inspector must report PASSED for ${webFitChecks.join(', ')}.`] : [])
      ], activation.backendChecks, {
        ...activation.details,
        command: 'poki versions activate VERSION_ID --yes',
        cached_review_status_is_advisory: !canActivateDirectly
      }),
      playtest_requests_create: operationReadiness(playtest.candidates, playtestBlockers, [
        moderationRequirement,
        'The game is not archived.',
        'The selected version belongs to this game.',
        'No active Playtest request exists for the selected version.',
        `Inspector must report PASSED for ${playtestChecks.join(', ')}.`,
        'Scoped playtest edit permission.'
      ], [...playtestBackendChecks, ...playtest.backendChecks], { ...playtest.details, command: 'poki playtest-requests create --version VERSION_ID', active_request_visibility_complete: activeRequestVisibilityComplete, visible_active_request_version_ids: [...visibleActiveRequestVersions] }),
      player_fit_tests_create: operationReadiness(playerFit.candidates, playerFitBlockers, [
        moderationRequirement,
        'The game is not archived.',
        'The selected version belongs to this game.',
        `Inspector must report PASSED for ${playerFitChecks.join(', ')}.`,
        'Scoped Player Fit edit permission.'
      ], playerFit.backendChecks, { ...playerFit.details, command: 'poki player-fit-tests create --version VERSION_ID' })
    }
  }
}
