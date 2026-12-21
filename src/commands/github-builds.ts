import type { Argv } from 'yargs'

import { ApiClient } from '../api'
import { CliError, inputError } from '../errors'
import { isRecord } from '../json'
import { getProjectGameId } from '../project'
import { gamePath, mutationPreview, render, requestTimeout, withDefaultGameOption, withGameActionOptions, withRequestOptions } from './common'

function invalidResponse (mutation = false): never {
  throw new CliError('INVALID_API_RESPONSE', 'Unexpected GitHub build response from the Poki API.', 5, {
    ...(mutation ? { hint: 'The request may have succeeded. Inspect github-builds list before trying again.' } : {})
  })
}

// Configuration is stored as JSON text and can contain internal runtime details.
function buildMode (configuration: unknown): string | undefined {
  if (typeof configuration !== 'string') return
  try {
    const value: unknown = JSON.parse(configuration)
    if (isRecord(value) && typeof value.mode === 'string') return value.mode
  } catch {
    // Old configurations may no longer parse. Build history is still useful.
  }
}

function buildSummary (value: unknown, game: string, connection: boolean): Record<string, unknown> {
  if (!isRecord(value) || value.game_id !== game || typeof value.id !== 'string' || value.id === '') invalidResponse()
  const fields = connection
    ? ['repository', 'branch', 'project_dir', 'last_commit', 'disconnected_at']
    : ['repository', 'branch', 'commit', 'commit_title', 'version_id', 'preview_url', 'error', 'created_at', 'finished_at']
  const result: Record<string, unknown> = { id: value.id, game_id: game }
  const mode = buildMode(value.configuration)
  if (mode !== undefined) result.mode = mode
  for (const field of fields) {
    const item = value[field]
    if (item === undefined) continue
    if (typeof item !== 'string' && item !== null) invalidResponse()
    result[field] = item
  }
  if (connection) {
    if (!Number.isSafeInteger(value.revision)) invalidResponse()
    result.revision = value.revision
  } else {
    if (typeof value.state !== 'string' || value.state === '' || typeof value.output_ready !== 'boolean' ||
      !Number.isSafeInteger(value.connection_revision) || typeof value.automatic !== 'boolean') invalidResponse()
    result.state = value.state
    result.output_ready = value.output_ready
    result.connection_revision = value.connection_revision
    result.automatic = value.automatic
  }
  return result
}

async function queueBuild (api: ApiClient, argv: Record<string, unknown>, buildID?: string): Promise<void> {
  const branch = argv.branch
  if (branch !== undefined && (typeof branch !== 'string' || branch.trim() === '' || Buffer.byteLength(branch) > 255 || /[\0\r\n]/.test(branch))) {
    throw inputError('--branch must be a non-empty branch name of at most 255 UTF-8 bytes without NUL or line breaks.')
  }
  const path = buildID === undefined
    ? gamePath(argv.game, 'github', 'builds')
    : gamePath(argv.game, 'github', 'builds', buildID, 'retry')
  const body = buildID === undefined ? (branch === undefined ? {} : { branch }) : undefined
  const effect = buildID === undefined ? 'Queues a version from the connected repository.' : 'Retries importing the prepared output into a version.'
  if (mutationPreview('POST', path, body, argv, { sideEffects: [effect] })) return
  const response = await api.request({ method: 'POST', path, body, accept: 'application/json', contentType: 'application/json', timeoutMs: requestTimeout(argv) })
  const state = buildID === undefined ? 'queued' : 'queued_import'
  if (response.status !== 202 || !isRecord(response.body) || response.body.state !== state ||
    (buildID !== undefined && response.body.id !== buildID)) invalidResponse(true)
  render({ data: { game_id: argv.game, state, ...(buildID === undefined ? {} : { id: buildID }) } }, argv)
}

export function registerGitHubBuildCommands (yargs: Argv, api: ApiClient): Argv {
  const project = getProjectGameId()
  const read = (command: Argv): Argv => withDefaultGameOption(withRequestOptions(command), project)
  const write = (command: Argv): Argv => withGameActionOptions(command, project, 'Game with a connected GitHub repository')
  const build = (command: Argv): Argv => command.positional('build-id', { type: 'string', demandOption: true, describe: 'Build ID from github-builds list' })
  return yargs.command('github-builds', 'Inspect and run GitHub builds and imports', group => group
    .command('list', 'Inspect the connection and recent builds', read, async argv => {
      const game = String(argv.game)
      const { body } = await api.request({ path: gamePath(game, 'github'), accept: 'application/json', timeoutMs: requestTimeout(argv) })
      if (!isRecord(body) || typeof body.enabled !== 'boolean') invalidResponse()
      if (!body.enabled) return render({ data: { enabled: false } }, argv)
      if (typeof body.authorized !== 'boolean' || !Array.isArray(body.builds)) invalidResponse()
      const connection = body.connection === null ? null : buildSummary(body.connection, game, true)
      const builds = body.builds.map(item => buildSummary(item, game, false))
      render({ data: { enabled: true, authorized: body.authorized, connection, builds } }, argv)
    })
    .command('start', 'Queue a build or import', start => write(start)
      .option('branch', { type: 'string', describe: 'Override the connected branch for this run' }), async argv => await queueBuild(api, argv))
    .command('retry <build-id>', 'Retry a failed import with prepared output', retry => build(write(retry)), async argv => await queueBuild(api, argv, String(argv.buildId)))
    .command('logs <build-id>', 'Read build logs', logs => build(read(logs)), async argv => {
      const path = gamePath(argv.game, 'github', 'builds', argv.buildId, 'logs')
      const { body } = await api.request({ path, accept: 'application/json', timeoutMs: requestTimeout(argv) })
      if (!isRecord(body) || typeof body.logs !== 'string') invalidResponse()
      render({ data: { id: argv.buildId, game_id: argv.game, logs: body.logs } }, argv)
    })
    .demandCommand(1, 'Choose github-builds list, start, retry or logs.'), () => {})
}
