import assert from 'node:assert/strict'
import test from 'node:test'

import { apiHarness, requestBody, runCli } from './helpers'

const options = ['--game', 'g', '--format', 'json']

void test('GitHub build history distinguishes disabled teams and projects only public fields', async t => {
  let response: unknown = { enabled: false }
  const { env } = await apiHarness(t, (req, res) => {
    assert.equal(req.url, '/games/g/github')
    assert.equal(req.headers.accept, 'application/json')
    res.end(JSON.stringify(response))
  }, 'github-list')
  const list = async (): ReturnType<typeof runCli> => await runCli(['github-builds', 'list', ...options], { env })
  assert.deepEqual(JSON.parse((await list()).stdout).data, { enabled: false })
  const build = { game_id: 'g', id: 'b', state: 'error', automatic: false, output_ready: true, connection_revision: 1 }
  const connection = { game_id: 'g', id: 'c', revision: 1, branch: 'main' }
  response = {
    enabled: true,
    authorized: false,
    connection: { ...connection, configuration: '{"mode":"managed","runtime":"internal"}' },
    builds: [{ ...build, provider_id: 'internal' }]
  }
  const result = await list()
  assert.equal(result.code, 0, result.stderr)
  assert.deepEqual(JSON.parse(result.stdout).data, { enabled: true, authorized: false, connection: { ...connection, mode: 'managed' }, builds: [build] })
  response = { enabled: true, authorized: true, connection: null, builds: [{ ...build, game_id: 'other' }] }
  assert.equal((await list()).code, 5)
})

void test('GitHub build commands preview offline and verify queue responses and logs', async t => {
  const requests: string[] = []
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  const { env } = await apiHarness(t, async (req, res) => {
    requests.push(String(req.method) + ' ' + String(req.url))
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/games/g/github/builds') {
      assert.equal(req.headers['content-type'], 'application/json')
      assert.deepEqual(await requestBody(req), { branch: 'feature/demo' })
      res.writeHead(202).end('{"state":"queued"}')
    } else if (req.method === 'POST') {
      res.writeHead(202).end('{"state":"queued_import","id":"b"}')
    } else {
      res.end('{"logs":"build output","internal":true}')
    }
  }, 'github-actions')
  const run = async (...args: string[]): ReturnType<typeof runCli> => await runCli(['github-builds', ...args, ...options], { env })
  const preview = await run('start', '--branch', 'feature/demo', '--dry-run')
  assert.deepEqual(JSON.parse(preview.stdout).request.body, { branch: 'feature/demo' })
  assert.equal((await run('retry', 'b', '--dry-run')).code, 0)
  assert.equal((await run('start', '--branch', 'a'.repeat(256))).code, 2)
  assert.deepEqual(requests, [])
  assert.equal(JSON.parse((await run('start', '--branch', 'feature/demo')).stdout).data.state, 'queued')
  assert.equal(JSON.parse((await run('retry', 'b')).stdout).data.state, 'queued_import')
  assert.deepEqual(JSON.parse((await run('logs', 'b')).stdout).data, { game_id: 'g', id: 'b', logs: 'build output' })
  assert.deepEqual(requests, ['POST /games/g/github/builds', 'POST /games/g/github/builds/b/retry', 'GET /games/g/github/builds/b/logs'])
  assert.equal((await run('retry', 'wrong')).code, 5)
})
