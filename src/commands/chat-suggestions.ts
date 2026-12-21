import type { Argv } from 'yargs'

import { ApiClient } from '../api'
import { chatSuggestionRequestsDocumentation, chatSuggestionsDocumentation } from '../docs/resources'
import { inputError } from '../errors'
import { characterCount, requireAllowedFields } from '../input'
import { isRecord } from '../json'
import { jsonApiDocument } from '../jsonapi'
import { listCapabilities } from '../list-capabilities'
import { getProjectGameId } from '../project'
import {
  gamePath, getResource, listResources, render, renderList, renderMutation,
  resolveMutationInput, withDataOption, withDefaultGameOption, withGameMutationOptions,
  withListOptions, withOutputOptions
} from './common'
import { registerResourceDiscovery } from './resource-docs'

const languages = ['en', 'es', 'pt']
const requestType = 'game_chat_suggestion_requests'

async function requestData (argv: Record<string, unknown>): Promise<Record<string, unknown>> {
  const data = await resolveMutationInput(argv, { flags: languages, fields: ['sentences'] }, () => ({
    sentences: [{ translations: { en: argv.en, es: argv.es, pt: argv.pt } }]
  }))
  if (!Array.isArray(data.sentences) || data.sentences.length < 1 || data.sentences.length > 100) {
    throw inputError('Provide between 1 and 100 sentences.')
  }
  for (const [index, sentence] of data.sentences.entries()) {
    if (!isRecord(sentence) || !isRecord(sentence.translations)) throw inputError('Each sentence requires a translations object.')
    requireAllowedFields(sentence, ['translations'])
    const translations = sentence.translations
    requireAllowedFields(translations, languages)
    for (const language of languages) {
      const text = translations[language]
      if (typeof text !== 'string' || text.trim() === '' || characterCount(text.trim()) > 500) {
        throw inputError(`Sentence ${index + 1} requires 1 to 500 characters for ${language}.`)
      }
      translations[language] = text.trim()
      if (text.includes('[username]') !== String(translations.en).includes('[username]')) {
        throw inputError(`Sentence ${index + 1} must use [username] in all translations or none.`)
      }
    }
  }
  return data
}

export function registerChatSuggestionCommands (yargs: Argv, api: ApiClient): Argv {
  const project = getProjectGameId()
  const live = listCapabilities.chatSuggestions
  const requests = listCapabilities.chatSuggestionRequests
  return yargs
    .command('chat-suggestions', 'Search published chat suggestions', group => registerResourceDiscovery(group, chatSuggestionsDocumentation)
      .command('list', 'List shared and game-specific suggestions', list => withDefaultGameOption(withListOptions(list, live, 'chat-suggestions'), project, 'Game using the suggestions')
        .option('query', { type: 'string', describe: 'Search text across translations' }), async argv => {
        const filters: Array<[string, string]> = argv.query === undefined ? [] : [['query', argv.query]]
        renderList(await listResources(api, gamePath(argv.game, 'chat-suggestions'), argv, live, filters), argv, 'chat-suggestions')
      })
      .demandCommand(1, 'Choose chat-suggestions list.'), () => {})
    .command('chat-suggestion-requests', 'Submit and track chat suggestions', group => registerResourceDiscovery(group, chatSuggestionRequestsDocumentation)
      .command('list', 'List requests for this game', list => withDefaultGameOption(withListOptions(list, requests, 'chat-suggestion-requests'), project, 'Game receiving the suggestions')
        .option('status', { choices: ['pending', 'approved', 'rejected'] as const, describe: 'Select a review status' }), async argv => {
        const filters: Array<[string, string]> = argv.status === undefined ? [] : [['status', argv.status]]
        renderList(await listResources(api, gamePath(argv.game, 'chat-suggestion-requests'), argv, requests, filters), argv, 'chat-suggestion-requests')
      })
      .command('get <request-id>', 'Inspect a request and its sentences', get => withDefaultGameOption(withOutputOptions(get), project, 'Game receiving the suggestions')
        .positional('request-id', { type: 'string', demandOption: true, describe: 'Request ID' }), async argv => {
        const id = String(argv.requestId)
        render(await getResource(api, gamePath(argv.game, 'chat-suggestion-requests', id), argv, { type: requestType, id }, 'chat suggestion request'), argv)
      })
      .command('create', 'Submit suggestions for review', create => withGameMutationOptions(withDataOption(create, 'Object with a sentences array'), project, 'Approved game receiving the suggestions')
        .option('en', { type: 'string', describe: 'English text' })
        .option('es', { type: 'string', describe: 'Spanish text' })
        .option('pt', { type: 'string', describe: 'Portuguese text' }), async argv => {
        await renderMutation(api, argv, {
          method: 'POST',
          path: gamePath(argv.game, 'chat-suggestion-requests'),
          body: jsonApiDocument(requestType, await requestData(argv)),
          expected: { type: requestType },
          behavior: { sideEffects: ['Queues the suggestions for review.'] }
        })
      })
      .demandCommand(1, 'Choose chat-suggestion-requests list, get or create.'), () => {})
}
