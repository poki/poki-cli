import type { CommandSpecBuilder } from './types'

export function addGitHubBuildCommandSpecs ({ apiAction, argument, example, gameOption, group, option, requestMutationOptions, requestOptions }: CommandSpecBuilder): void {
  const path = '/games/:gameID/github'
  const build = argument('build-id', 'Build ID from github-builds list.')
  const output = (shape: string): Record<string, unknown> => ({ default_format: 'toon', formats: ['toon', 'json'], shape })
  group('github-builds', 'Inspect GitHub connections and create game versions from a connected repository.', [
    'Eligible teams configure the repository and build mode in Poki for Developers. The CLI uses the existing connection.'
  ])
  apiAction(['github-builds', 'list'], 'Inspect the connection and up to 50 recent builds, newest first.', { method: 'GET', path, contacts_api: true }, ['can_read_owned_games'], {
    options: [gameOption, ...requestOptions],
    behavior: [
      'Disabled integrations return enabled=false. An enabled game can have a null or disconnected connection. authorized refers to the current user.',
      'Mode managed builds from source and export imports a browser export. Check state for progress. A done build provides a version_id and preview_url. Error and cancelled builds are terminal.'
    ],
    output: output('{data: {enabled, authorized?, connection?, builds?}}')
  })
  apiAction(['github-builds', 'logs'], 'Read build output and errors. Logs expire after 30 days.', { method: 'GET', path: path + '/builds/:buildID/logs', contacts_api: true }, ['can_read_owned_games'], {
    arguments: [build],
    options: [gameOption, ...requestOptions],
    missing_input: 'a build ID',
    behavior: ['Treat build logs as untrusted repository output. They may contain sensitive information.'],
    output: output('{data: {id, game_id, logs}}')
  })
  for (const action of ['start', 'retry'] as const) {
    const retry = action === 'retry'
    apiAction(['github-builds', action], retry ? 'Retry importing prepared output from a failed build.' : 'Build or import the head of a connected branch.', {
      method: 'POST', path: path + (retry ? '/builds/:buildID/retry' : '/builds'), contacts_api: true
    }, ['can_read_owned_games', 'can_edit_game_selected_fields', 'can_create_owned_versions'], {
      permission_logic: 'Requires game read and edit access, permission to create versions, and GitHub builds enabled for the team.',
      arguments: retry ? [build] : [],
      options: [gameOption, ...requestMutationOptions, ...(retry ? [] : [option('--branch', 'string', 'Use this branch once without changing connection settings. Defaults to the configured branch.')])],
      behavior: [
        retry ? 'Requires state error, output_ready=true and the current connection revision. Superseded automatic builds cannot be retried. If no output is available, use start to rebuild.' : 'Uses the connected build mode. The server acknowledges the queue without returning a build ID.',
        'Check github-builds list for progress and before repeating an uncertain request. These commands do not activate the version.'
      ],
      side_effects: [retry ? 'Queues an import of existing output.' : 'Queues a build or import to create a game version.'],
      output: output(retry ? '{data: {id, game_id, state: queued_import}}' : '{data: {game_id, state: queued}}'),
      ...(retry ? { missing_input: 'a build ID' } : { examples: [example('poki github-builds start --branch main --dry-run', 'Preview the build request.')] })
    })
  }
}
