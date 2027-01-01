import { listCapabilities } from '../../list-capabilities'
import { gameEngineInput } from '../resources'
import type { CommandSpecBuilder } from './types'

export function addGameCommandSpecs ({ add, apiAction, argument, dataOption, example, formatOption, gameOption, group, listOptionsFor, mutationOptions, option, outputOptions, requestOptions }: CommandSpecBuilder): void {
  group('games', 'List, inspect, assess readiness, and update games.')
  const gameFieldOptions = [
    option('--archived', 'boolean', 'Archive the game; --no-archived restores it. Archiving is blocked during a requested or running Web Fit test.'),
    option('--favorite', 'boolean', 'Favorite for the current user only; --no-favorite removes it.'),
    option('--engine', 'string', gameEngineInput),
    option('--privacy-policy-url', 'string', 'Public privacy-policy URL with a supported network scheme and no whitespace.'),
    option('--suggested-description', 'string', 'Developer-suggested public game description, at most 4096 characters.'),
    option('--genre', 'integer', 'Main genre ID from poki categories list.'),
    option('--category', 'integer', 'Additional category ID, repeat for one to seven distinct categories. Exclude the main genre.', { repeatable: true })
  ]
  const gameDataShapeBehavior = '--data is a flat attribute object, not a JSON:API envelope, and replaces all field flags. Run poki games fields for the editable field reference.'
  apiAction(['games', 'list'], 'List games for one team with bounded pagination.', { method: 'GET', path: '/games', contacts_api: true }, ['can_read_owned_games'], { options: [option('--team', 'string', 'Select an exact team ID; without it the API uses the authenticated user\'s first team.'), ...listOptionsFor(listCapabilities.games)], scope: '--team or the authenticated user\'s first team', behavior: ['This endpoint supports --team, sorting, and pagination. It does not support the generic --filter option or combine all of a user\'s teams.'], examples: [example('poki games list --team TEAM_ID --page 2 --page-size 50', 'Read one bounded page; meta.has_next reports whether more pages exist.'), example('poki games list --all --fields id,title,public_version --format csv', 'Select three developer-visible fields and export the complete list as CSV; a single page is refused unless it proves it is the last one.')] })
  apiAction(['games', 'get'], 'Get one game; positional ID defaults to project game_id.', { method: 'GET', path: '/games/:gameID', contacts_api: true }, ['can_read_owned_games'], { arguments: [argument('game-id', 'Game ID; defaults to project game_id.', false)], options: [option('--game', 'string', 'Game ID; alternative to the positional game-id.'), ...outputOptions] })
  apiAction(['games', 'engines'], 'List existing game engine names for games update.', { method: 'GET', path: '/_annotations/engine', contacts_api: true }, ['can_read_distinct_engine_annotations'], {
    options: requestOptions,
    scope: 'All non-deleted games across teams.',
    output: { shape: '{data: string[], meta: {total}}' },
    examples: [example('poki games engines --format json', 'Look up the exact name to pass to poki games update --engine.')]
  })
  add({
    path: ['games', 'readiness'],
    summary: 'Report visible CLI and backend readiness for activation, Playtest requests, and Player Fit tests.',
    arguments: [argument('game-id', 'Game ID; defaults to project game_id.', false)],
    options: [option('--game', 'string', 'Game ID; alternative to the positional game-id.'), ...requestOptions],
    permission_codes: ['can_read_self', 'can_read_owned_games'],
    permission_logic: 'can_read_self AND can_read_owned_games for this developer-owned game',
    scope: 'project game_id, positional game ID, or --game',
    behavior: [
      'Playtests require Inspector to verify URL query parameters and gameLoadingFinished(). Player Fit also requires gameplayStart(). Versions without Inspector results appear in possible_candidate_version_ids.',
      'Uses the current game, current user, and meta.permissions to report candidates and blockers for versions activate, playtest-requests create, and player-fit-tests create.',
      'Unapproved developer-owned games require content_moderation_status pass for all three operations; pending, fail, defer, and absent status are blockers. Approved games are exempt.',
      'Only CLI-required inputs and backend-enforced conditions represented by those responses are applied. Dashboard-only eligibility is intentionally excluded.',
      'Each operation status is ready, blocked, or backend_check_required. ready is true, false, or null respectively; backend_checks explains any state the responses cannot prove.',
      'The report is point-in-time and advisory: hidden active requests or complete review history may not be visible, and the backend rechecks every mutation.'
    ],
    side_effects: ['GET /users/@me updates last_seen for a non-impersonated user.'],
    network: { method: 'MULTIPLE', path: ['GET /games/:gameID', 'GET /users/@me'], contacts_api: true },
    risk: 'read_only',
    retry_safe: true,
    output: { default_format: 'toon', formats: ['toon', 'json'], shape: '{data: {type: game_readiness, game, operations}, meta: {scope, excluded, point_in_time, backend_authoritative, limitations, requests}}' },
    examples: [example('poki games readiness --format json', 'Discover backend-compatible version candidates and machine-readable blockers for the project game.')]
  })
  add({ path: ['games', 'create'], summary: 'New games can ONLY be created manually in Poki for Developers.', options: [formatOption], behavior: ['New games can ONLY be created manually in Poki for Developers. Game creation is not available through the CLI.', 'Always exits with GAME_CREATION_UNSUPPORTED (exit 2), including with legacy flags, --data, or --dry-run. Does not read input data or contact the API.'], network: { method: 'none', path: 'none', contacts_api: false }, risk: 'offline' })
  apiAction(
    ['games', 'update'],
    'Update developer-editable game fields; positional ID defaults to project game_id.',
    { method: 'PATCH', path: '/games/:gameID', contacts_api: true },
    ['can_edit_game_selected_fields'],
    {
      arguments: [argument('game-id', 'Game ID; defaults to project game_id.', false)],
      options: [option('--game', 'string', 'Game ID; alternative to the positional game-id.'), ...gameFieldOptions, dataOption, ...mutationOptions],
      behavior: [
        'Unapproved games must pass content moderation before game edits, including selected-field edits.',
        'Title, thumbnail, and store URLs are changed through game-change-requests create.',
        'Archive state is shared; favorites belong only to the current user. Use --no-archived or --no-favorite to reverse either setting. Archiving is blocked while Web Fit is requested or running.',
        '--engine sends only annotations.engine in the PATCH; the server preserves every other annotation key.',
        'Choose IDs from poki categories list. The server validates the resulting selection, which must include a main genre and one to seven additional categories. Repeat --category to replace the additional categories. With --data use numeric genre and a comma-separated categories string.',
        gameDataShapeBehavior
      ],
      side_effects: ['May create audit or notification activity.'],
      missing_input: 'changed fields',
      examples: [
        example('poki games update --privacy-policy-url https://example.com/privacy --dry-run', 'Update one field on the project game and inspect the PATCH.'),
        example('poki games update --data @game-update.toon --dry-run', 'Use the project game and inspect the exact PATCH document.')
      ]
    }
  )
}
