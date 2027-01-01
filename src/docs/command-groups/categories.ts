import type { CommandSpecBuilder } from './types'

export function addCategoryCommandSpecs ({ apiAction, example, group, requestOptions }: CommandSpecBuilder): void {
  group('categories', 'Live content categories.')
  apiAction(['categories', 'list'], 'List current Poki content categories.', { method: 'GET', path: '/categories', contacts_api: true }, ['can_read_self'], {
    options: requestOptions,
    behavior: [
      'Returns the complete category list without pagination. Requires authentication.',
      'Use IDs for games update --genre and --category. Choose a main genre and one to seven additional categories.',
      'Player Fit and Playtests use your saved Game settings.'
    ],
    examples: [example('poki categories list --format json', 'Discover current category IDs for games update.')],
    output: { shape: '{data: [{id, title, category_type}], meta: {total}}' }
  })
}
