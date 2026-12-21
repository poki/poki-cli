import { listCapabilities } from '../../list-capabilities'
import type { CommandSpecBuilder } from './types'

export function addChatSuggestionCommandSpecs ({ apiAction, argument, dataOption, example, gameOption, group, listOptionsFor, mutationOptions, option, outputOptions }: CommandSpecBuilder): void {
  const read = 'can_read_owned_chat_suggestion_requests'
  const path = '/games/:gameID/chat-suggestion-requests'
  group('chat-suggestions', 'Search published chat suggestions.')
  apiAction(['chat-suggestions', 'list'], 'List shared and game-specific suggestions with usage counts.', { method: 'GET', path: '/games/:gameID/chat-suggestions', contacts_api: true }, [read], {
    options: [gameOption, option('--query', 'string', 'Search text across translations.'), ...listOptionsFor(listCapabilities.chatSuggestions)],
    examples: [example('poki chat-suggestions list --query hello --sort=-last_7_days_uses', 'Find existing suggestions before submitting new ones.')]
  })
  group('chat-suggestion-requests', 'Submit translated suggestions and track review decisions.')
  apiAction(['chat-suggestion-requests', 'list'], 'List requests for a game.', { method: 'GET', path, contacts_api: true }, [read], {
    options: [gameOption, option('--status', 'enum', 'Select a review status.', { values: ['pending', 'approved', 'rejected'] }), ...listOptionsFor(listCapabilities.chatSuggestionRequests)]
  })
  apiAction(['chat-suggestion-requests', 'get'], 'Inspect the sentences, published IDs, exclusions and reviewer message.', { method: 'GET', path: path + '/:requestID', contacts_api: true }, [read], {
    arguments: [argument('request-id', 'Request ID.')], options: [gameOption, ...outputOptions], missing_input: 'a request ID'
  })
  apiAction(['chat-suggestion-requests', 'create'], 'Submit translated suggestions for review.', { method: 'POST', path, contacts_api: true }, ['can_create_owned_chat_suggestion_requests'], {
    options: [
      gameOption,
      option('--en', 'string', 'English text.', { required: 'unless --data' }),
      option('--es', 'string', 'Spanish text.', { required: 'unless --data' }),
      option('--pt', 'string', 'Portuguese text.', { required: 'unless --data' }),
      dataOption, ...mutationOptions
    ],
    behavior: [
      'Requires an approved game and a team with chat suggestion requests enabled. Check the live suggestions before submitting.',
      'Provide all three flags for one sentence or use --data with {"sentences":[{"translations":{"en":"Hello","es":"Hola","pt":"Olá"}}]}. Submit 1 to 100 sentences. Each translation must have 1 to 500 characters after trimming. Use [username] in every language or none for each sentence.'
    ],
    missing_input: 'all three translations or --data with sentences',
    side_effects: ['Queues the suggestions for review.'],
    examples: [example('poki chat-suggestion-requests create --en Hello --es Hola --pt Olá --dry-run', 'Preview a translated suggestion.')]
  })
}
