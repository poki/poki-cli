import type { Argv } from 'yargs'

import { ApiClient } from '../api'
import { getAuthStatus } from '../auth'
import { compatibilityReport } from '../compatibility'
import { compatibilityListOption } from '../docs/commands'
import { AUTH_LOGIN_USER_ACTION_HINT } from '../errors'
import { readProjectConfigContext } from '../project'
import { CLI_VERSION } from '../version'
import { applySpecOption, getResource, render, requestTimeout, withFormatOption, withOutputOptions, withRequestOptions } from './common'

export function registerDiscoveryCommands (yargs: Argv, api: ApiClient): Argv {
  return yargs
    .command('context', 'Describe the effective local project, API, CLI, and authentication context without contacting the API', context => withFormatOption(context), argv => {
      const project = readProjectConfigContext()
      const auth = getAuthStatus()
      const hints: string[] = []
      if (project.config.game_id === undefined || project.config.game_id === '') {
        hints.push('No project game configured. Run `poki init --game GAME_ID` here, or pass --game to game-scoped commands.')
      }
      if (!auth.authenticated) {
        hints.push(`Not authenticated. ${AUTH_LOGIN_USER_ACTION_HINT}`)
      }
      render({
        project: {
          source: project.source,
          path: project.path ?? null,
          game_id: project.config.game_id ?? null,
          build_dir: project.config.build_dir ?? null
        },
        api: { base_url: api.baseUrl, timeout_ms: api.timeoutMs },
        cli: { version: CLI_VERSION },
        auth,
        offline: true,
        ...(hints.length === 0 ? {} : { hints })
      }, argv)
    })
    .command('compatibility [section]', 'Check Poki player device support before choosing game APIs and fallbacks', command => applySpecOption(withRequestOptions(command), compatibilityListOption)
      .positional('section', { type: 'string', describe: 'Exact top-level key from the player device report' }), async argv => {
      render(await compatibilityReport(argv.section, argv.list === true, requestTimeout(argv) ?? api.timeoutMs), argv)
    })
    .command('whoami', 'Return the authenticated Poki for Developers user, team relationship, and exact permission identifiers', whoami => withOutputOptions(whoami), async argv => {
      render(await getResource(api, '/users/@me', argv, { type: 'users' }, 'current-user read'), argv)
    })
}
