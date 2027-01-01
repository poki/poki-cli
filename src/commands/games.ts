import type { Argv } from 'yargs'

import { ApiClient } from '../api'
import { gameEngineInput, gamesDocumentation } from '../docs/resources'
import { CliError, inputError } from '../errors'
import { characterCount, requireChanges } from '../input'
import { isRecord } from '../json'
import { jsonApiDocument, unreadableFields, unreadableFieldsReport } from '../jsonapi'
import { listCapabilities } from '../list-capabilities'
import { getProjectGameId, projectConfigError } from '../project'
import { gameReadiness } from '../readiness'
import { registerResourceDiscovery } from './resource-docs'
import {
  asStrings,
  ExpectedJsonApiResourceResult,
  gamePath,
  getResource,
  listResources,
  mutationInputFields,
  render,
  renderList,
  renderMutation,
  requestTimeout,
  requireExpectedJsonApiResource,
  resolveMutationInput,
  withDataOption,
  withFormatOption,
  withListOptions,
  withMutationOptions,
  withOutputOptions,
  withRequestOptions
} from './common'

const updateInput = mutationInputFields({
  archived: 'archived',
  favorite: 'favorite',
  engine: 'annotations',
  privacyPolicyUrl: 'privacy_policy_url',
  suggestedDescription: 'suggested_description',
  genre: 'genre',
  category: 'categories'
})

function validateAnnotations (value: unknown): void {
  if (value === undefined) return
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw inputError('annotations must be an object containing only engine.')
  const annotations = value as Record<string, unknown>
  const unsupported = Object.keys(annotations).filter(key => key !== 'engine')
  if (unsupported.length > 0) {
    throw inputError('Developer game mutations support only the engine annotation.', {
      unsupported_annotations: unsupported,
      allowed_annotations: ['engine']
    }, 'Use the dedicated game workflow for metadata that is not developer-editable.')
  }
  if (typeof annotations.engine !== 'string') {
    throw inputError('annotations.engine must be a string.')
  }
}

function validateGameMutationData (data: Record<string, unknown>): void {
  for (const field of ['archived', 'favorite'] as const) {
    if (data[field] !== undefined && typeof data[field] !== 'boolean') throw inputError(`${field} must be a boolean.`)
  }
  if (data.suggested_description !== undefined) {
    if (typeof data.suggested_description !== 'string') throw inputError('suggested_description must be a string.')
    if (characterCount(data.suggested_description.trim()) > 4096) throw inputError('suggested_description must contain at most 4096 characters.')
  }
  if (data.genre !== undefined && (!Number.isSafeInteger(data.genre) || Number(data.genre) <= 0)) {
    throw inputError('genre must be a positive integer ID from poki categories list.')
  }
  if (data.categories !== undefined) {
    const categories = typeof data.categories === 'string' ? data.categories.split(',') : undefined
    if (categories === undefined || categories.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) {
      throw inputError('categories must be a comma-separated list of positive integer IDs from poki categories list.')
    }
    const ids = new Set(categories)
    if (ids.size > 7) throw inputError('Choose at most eight categories including the main genre.')
    if (ids.has(String(data.genre))) throw inputError('Exclude the main genre from additional categories.')
  }
  if (data.privacy_policy_url !== undefined) {
    if (typeof data.privacy_policy_url !== 'string') throw inputError('privacy_policy_url must be a string.')
  }
}

// Readiness reads absence as negative state, so every field it derives an
// operation status from must be readable. A field normalization dropped, or one
// hidden by a resource collapsed to its identity, is unknown: reporting it as
// `blocked` would state a condition the CLI never observed.
const readinessStateFields: Readonly<Record<string, readonly string[]>> = {
  games: ['approved', 'content_moderation_status', 'archived', 'content_metadata', 'team_id', 'team', 'uploader_id', 'uploader', 'tracks', 'versions', 'playtest_requests'],
  users: ['team_id', 'team'],
  game_versions: ['state', 'cached_latest_review_status', 'inspector_checklist'],
  playtest_requests: ['version_id', 'version']
}

function readinessStateFieldsFor (type: string): readonly string[] {
  return Object.prototype.hasOwnProperty.call(readinessStateFields, type) ? readinessStateFields[type] : []
}

function unreadableReadinessFields (resource: ExpectedJsonApiResourceResult, type: string): string[] {
  const unreadable = new Set(unreadableFields(resource.raw, resource.normalized, readinessStateFieldsFor(type))
    .map(field => `${type}.${field}`))
  // Expanded versions and requests carry state too, so a dropped field on one
  // of them is just as unusable as a dropped field on the game itself.
  for (const entry of unreadableFieldsReport(resource.document)) {
    for (const field of entry.fields) {
      if (readinessStateFieldsFor(entry.type).includes(field)) unreadable.add(`${entry.type}.${field}`)
    }
  }
  return [...unreadable]
}

function gameFlags (argv: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = {}
  const mappings: Array<[string, string]> = [
    ['archived', 'archived'],
    ['favorite', 'favorite'],
    ['privacyPolicyUrl', 'privacy_policy_url'],
    ['suggestedDescription', 'suggested_description'],
    ['genre', 'genre']
  ]
  for (const [flag, field] of mappings) {
    if (argv[flag] !== undefined) data[field] = argv[flag]
  }

  if (argv.category !== undefined) {
    data.categories = asStrings(argv.category)?.join(',')
  }

  if (argv.engine !== undefined) data.annotations = { engine: String(argv.engine) }
  return data
}

async function mutationData (
  argv: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const data = await resolveMutationInput(argv, updateInput, () => gameFlags(argv))
  validateAnnotations(data.annotations)
  validateGameMutationData(data)
  return data
}

function withGameFieldOptions (yargs: Argv): Argv {
  return withDataOption(withMutationOptions(withOutputOptions(yargs)), 'JSON or TOON object, @file, or - for stdin; mutually exclusive with field flags')
    .option('archived', { describe: 'Archive the game; use --no-archived to restore it', type: 'boolean' })
    .option('favorite', { describe: 'Favorite the game for the current user; use --no-favorite to remove it', type: 'boolean' })
    .option('engine', {
      describe: gameEngineInput,
      type: 'string'
    })
    .option('privacy-policy-url', {
      describe: 'Public privacy-policy URL with a supported network scheme and no whitespace',
      type: 'string'
    })
    .option('suggested-description', {
      describe: 'Developer-suggested public game description, at most 4096 characters',
      type: 'string'
    })
    .option('genre', { describe: 'Main genre ID from poki categories list', type: 'number' })
    .option('category', {
      describe: 'Additional category ID, repeat for one to seven distinct categories',
      requiresArg: true,
      type: 'array',
      string: true
    })
}

export function registerGameCommands (yargs: Argv, api: ApiClient): Argv {
  const projectGameId = getProjectGameId()
  const selectedGame = (argv: Record<string, unknown>): string => {
    const positional = typeof argv.gameId === 'string' && argv.gameId !== '' ? argv.gameId : undefined
    const flag = typeof argv.game === 'string' && argv.game !== '' ? argv.game : undefined
    if (positional !== undefined && flag !== undefined && positional !== flag) {
      throw inputError(`The positional game ID '${positional}' conflicts with --game '${flag}'.`)
    }
    const selected = positional ?? flag ?? projectGameId
    if (selected !== undefined) return selected
    const configError = projectConfigError()
    if (configError !== undefined) throw configError
    throw inputError('A game ID is required. Pass it positionally, pass --game, or configure game_id in poki.json or package.json.', {
      accepted_inputs: ['poki games get GAME_ID', '--game GAME_ID', 'project game_id']
    })
  }
  const gameFlag = (yargs: Argv): Argv => yargs.option('game', {
    describe: 'Game ID; alternative to the positional game-id',
    type: 'string'
  })

  return yargs.command('games', 'List, inspect, assess readiness, and update Poki for Developers games', games => registerResourceDiscovery(games, gamesDocumentation)
    .command('list', 'List games for --team or the authenticated user\'s first team', list => withListOptions(list, listCapabilities.games, 'games')
      .option('team', {
        describe: 'Only return games owned by this team ID',
        type: 'string'
      }), async argv => {
      const result = await listResources(api, '/games', argv, listCapabilities.games, [], argv.team === undefined ? [] : [['team_id', argv.team]])
      renderList(result, argv, 'games')
    })
    .command('engines', 'List existing game engine names', engines => withRequestOptions(engines), async argv => {
      const { body } = await api.request({ path: '/_annotations/engine', accept: 'application/json', timeoutMs: requestTimeout(argv) })
      if (!isRecord(body) || !Array.isArray(body.engine) || !body.engine.every(name => typeof name === 'string')) {
        throw new CliError('INVALID_API_RESPONSE', 'Expected a list of engine names from the Poki API.', 5)
      }
      render({ data: body.engine, meta: { total: body.engine.length } }, argv)
    })
    .command('get [game-id]', 'Get one game; defaults to the configured project game', get => gameFlag(withOutputOptions(get))
      .positional('game-id', { describe: 'Poki for Developers game ID; defaults to project game_id', type: 'string' }), async argv => {
      const gameID = selectedGame(argv)
      render(await getResource(api, gamePath(gameID), argv, { type: 'games', id: gameID }, 'game read'), argv)
    })
    .command('readiness [game-id]', 'Report visible CLI and backend readiness for version activation, Playtests, and Player Fit', readiness => gameFlag(withRequestOptions(readiness))
      .positional('game-id', { describe: 'Poki for Developers game ID; defaults to project game_id', type: 'string' }), async argv => {
      const gameID = selectedGame(argv)
      // Both reads are issued before either is validated: readiness documents
      // that it reads /users/@me, and that must not depend on the game response.
      const gameResponse = await api.request({ path: gamePath(gameID), timeoutMs: requestTimeout(argv) })
      const userResponse = await api.request({ path: '/users/@me', timeoutMs: requestTimeout(argv) })
      const gameResource = requireExpectedJsonApiResource(gameResponse.body, { type: 'games', id: gameID }, 'game readiness read')
      const userResource = requireExpectedJsonApiResource(userResponse.body, { type: 'users' }, 'current-user readiness read')
      const unreadable = [
        ...unreadableReadinessFields(gameResource, 'games'),
        ...unreadableReadinessFields(userResource, 'users')
      ]
      if (unreadable.length > 0) {
        throw new CliError('INVALID_API_RESPONSE', 'Readiness cannot be derived from responses whose documented state fields could not be read.', 5, {
          details: { unreadable_fields: unreadable },
          retryable: false,
          hint: `Inspect the responses with \`poki games get ${gameID} --raw\`. An unreadable field is never reported as a blocking condition.`
        })
      }
      const game = gameResource.normalized
      const user = userResource.normalized
      if (game.id === undefined || user.id === undefined) {
        throw new CliError('INVALID_API_RESPONSE', 'Readiness requires one game resource and one current-user resource.', 5)
      }
      render({
        data: gameReadiness(game, user, userResource.document.meta.permissions),
        meta: {
          scope: 'CLI-required inputs and backend-enforced mutation conditions represented by the current game and permission responses.',
          excluded: 'Dashboard-only eligibility rules are intentionally not applied.',
          point_in_time: true,
          backend_authoritative: true,
          limitations: [
            'The backend rechecks permissions, content moderation, review history, version ownership, active requests, and version state when a mutation is sent.',
            'Hidden active Playtest requests and complete review history may not be represented in the game response.'
          ],
          requests: [`GET /games/${gameID}`, 'GET /users/@me']
        }
      }, argv)
    })
    // Accept legacy arguments so every old invocation gets the manual workflow guidance.
    .command('create', 'New games can ONLY be created manually in Poki for Developers', create => withFormatOption(create).strictOptions(false).strictCommands(false), () => {
      throw new CliError('GAME_CREATION_UNSUPPORTED', 'New games can ONLY be created manually in Poki for Developers. Game creation is not available through the CLI.', 2)
    })
    .command('update [game-id]', 'Update editable game settings; defaults to the configured project game', update => gameFlag(withGameFieldOptions(update))
      .positional('game-id', { describe: 'Poki for Developers game ID; defaults to project game_id', type: 'string' }), async argv => {
      const data = await mutationData(argv)
      const gameID = selectedGame(argv)
      requireChanges(data)
      const path = gamePath(gameID)
      const body = jsonApiDocument('games', data, gameID)
      await renderMutation(api, argv, { method: 'PATCH', path, body, expected: { type: 'games', id: gameID }, behavior: { sideEffects: ['May create audit or notification activity.'] } })
    })
    .demandCommand(1, 'Choose games list, games engines, games get, games readiness, or games update.'), () => {})
}
