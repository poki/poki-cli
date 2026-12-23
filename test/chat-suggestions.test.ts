import assert from 'node:assert/strict'
import test from 'node:test'

import { apiHarness, jsonApi, requestBody, runCli } from './helpers'

const translations = { en: 'Hello', es: 'Hola', pt: 'Olá' }
const type = 'game_chat_suggestion_requests'
const options = ['--game', 'g', '--format', 'json']

void test('search chat translations and inspect partially approved requests', async t => {
  const sentence = { translations, suggestion_id: 's' }
  const { env } = await apiHarness(t, (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname === '/games/g/chat-suggestions') {
      assert.equal(url.searchParams.get('filter[query]'), 'Hello')
      assert.equal(url.searchParams.get('sort'), '-last_7_days_uses')
      jsonApi(res, { data: [{ type: 'game_chat_suggestions', id: 's', attributes: { gameId: null, translations, last7DaysUses: 7 } }] })
      return
    }
    const request = { type, id: 'r', attributes: { status: 'approved', sentences: [{ ...sentence, internal: true }, { translations, excluded: true }] } }
    if (url.pathname === '/games/g/chat-suggestion-requests') {
      assert.equal(url.searchParams.get('filter[status]'), 'approved')
      jsonApi(res, { data: [request] })
      return
    }
    assert.equal(url.pathname, '/games/g/chat-suggestion-requests/r')
    jsonApi(res, { data: request })
  }, 'chat-read')
  const live = await runCli(['chat-suggestions', 'list', '--query', 'Hello', '--sort=-last_7_days_uses', ...options], { env })
  assert.equal(live.code, 0, live.stderr)
  assert.deepEqual(JSON.parse(live.stdout).data[0], { type: 'game_chat_suggestions', id: 's', gameId: null, translations, last7DaysUses: 7 })
  const list = await runCli(['chat-suggestion-requests', 'list', '--status', 'approved', ...options], { env })
  assert.equal(JSON.parse(list.stdout).data[0].status, 'approved')
  const get = await runCli(['chat-suggestion-requests', 'get', 'r', ...options], { env })
  assert.deepEqual(JSON.parse(get.stdout).data.sentences, [sentence, { translations, excluded: true }])
})

void test('submit translated sentences with flags or a validated batch', async t => {
  const args = ['chat-suggestion-requests', 'create', ...options]
  const sentence = { translations }
  const bodies: unknown[] = []
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  const { env } = await apiHarness(t, async (req, res) => {
    assert.equal(req.method, 'POST')
    assert.equal(req.url, '/games/g/chat-suggestion-requests')
    bodies.push(await requestBody(req))
    jsonApi(res, { data: { type, id: 'r', attributes: { status: 'pending' } } })
  }, 'chat-create')
  const created = await runCli([...args, '--en', ' Hello ', '--es', 'Hola', '--pt', 'Olá'], { env })
  assert.equal(created.code, 0, created.stderr)
  const batch = { sentences: [sentence, sentence] }
  const preview = await runCli([...args, '--data', JSON.stringify(batch), '--dry-run'], { env })
  assert.deepEqual(JSON.parse(preview.stdout).request.body, { data: { type, attributes: batch } })
  for (const sentences of [[], Array(101).fill(sentence), [{ ...sentence, excluded: false }], [{ translations: { ...translations, pt: '' } }], [{ translations: { ...translations, en: 'Hello [username]' } }]]) {
    const result = await runCli([...args, '--data', JSON.stringify({ sentences })], { env })
    assert.equal(result.code, 2, result.stderr)
  }
  assert.deepEqual(bodies, [{ data: { type, attributes: { sentences: [sentence] } } }])
})
