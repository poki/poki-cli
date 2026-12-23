import assert from 'node:assert/strict'
import { truncateSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import test from 'node:test'

import { helpDocument } from '../src/docs/commands'
import { apiHarness, jsonApi, listen, parseToon, requestBody, runCli, temporaryDirectory } from './helpers'

void test('upload streams the video without credentials and submits only on a separate change request', async t => {
  const bytes = Buffer.from([1, 0, 255, 13])
  const calls: string[] = []
  const storage = await listen(t, createServer((req, res) => {
    calls.push('storage')
    assert.equal(req.url, '/video?signature=secret')
    assert.equal(req.method, 'PUT')
    assert.equal(req.headers.authorization, undefined)
    assert.equal(req.headers['content-type'], 'video/quicktime')
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      assert.deepEqual(Buffer.concat(chunks), bytes)
      res.writeHead(200).end()
    })
  }))
  const { directory, env } = await apiHarness(t, (req, res) => {
    void (async () => {
      assert.equal(req.headers.authorization, 'Bearer test-token')
      assert.equal(req.method, 'POST')
      calls.push(String(req.url))
      if (req.url === '/games/g/animated_thumbnail/uploads') {
        assert.equal(req.headers['content-type'], 'application/json')
        assert.deepEqual(await requestBody(req), { source_filename: 'video.MOV', source_filesize: bytes.length })
        jsonApi(res, { id: 'upload', upload_url: storage + '/video?signature=secret', content_type: 'video/quicktime', max_filesize: bytes.length }, 201)
        return
      }
      assert.equal(req.url, '/games/g/change_requests')
      const attributes = { animated_thumbnail_upload_id: 'upload' }
      assert.deepEqual(await requestBody(req), { data: { type: 'game_change_requests', attributes } })
      jsonApi(res, { data: { type: 'game_change_requests', id: 'review', attributes } }, 202)
    })()
  }, 'animated-upload')
  const file = join(directory, 'video.MOV')
  writeFileSync(file, bytes)
  writeFileSync(join(directory, 'poki.json'), JSON.stringify({ game_id: 'g' }))
  const args = ['animated-thumbnails', 'upload', '--file', file, '--format', 'json']
  const options = { env, cwd: directory }
  const preview = await runCli([...args, '--dry-run'], options)
  assert.equal(preview.code, 0, preview.stderr)
  const dryRun = JSON.parse(preview.stdout)
  for (const metadata of [helpDocument(['animated-thumbnails', 'upload']), dryRun]) {
    assert.equal(metadata.risk, 'destructive')
    assert.equal(metadata.destructive, true)
    assert.equal(metadata.non_atomic, true)
  }
  assert.deepEqual(dryRun.request.body, { source_filename: 'video.MOV', source_filesize: bytes.length })
  assert.equal((await runCli(args, options)).code, 2)
  assert.deepEqual(calls, [])
  const uploaded = await runCli([...args, '--yes'], options)
  assert.equal(uploaded.code, 0, uploaded.stderr)
  assert.deepEqual(JSON.parse(uploaded.stdout).data, { game_id: 'g', animated_thumbnail_upload_id: 'upload', filename: 'video.MOV' })
  assert.doesNotMatch(uploaded.stdout + uploaded.stderr, /signature|secret/)
  assert.deepEqual(calls, ['/games/g/animated_thumbnail/uploads', 'storage'])
  const submitted = await runCli(['game-change-requests', 'create', '--animated-thumbnail-upload-id', 'upload', '--format', 'json'], options)
  assert.equal(submitted.code, 0, submitted.stderr)
  assert.equal(JSON.parse(submitted.stdout).data.id, 'review')
})

void test('animated thumbnail status only includes public fields and exposes the cancellation ID', async t => {
  let body: unknown = { base: '' }
  const { env } = await apiHarness(t, (req, res) => {
    assert.equal(req.method, 'GET')
    assert.equal(req.url, '/games/g/animated_thumbnail')
    jsonApi(res, body)
  }, 'animated-status')
  const get = async (): ReturnType<typeof runCli> => await runCli(['animated-thumbnails', 'get', '--game', 'g'], { env })
  assert.deepEqual(parseToon((await get()).stdout).data, { base: '' })
  const upload = { filename: 'clip.mp4', submitted: true, change_request_id: 'review' }
  body = { base: 'old', upload: { ...upload, upload_url: 'secret' }, extra: 'hidden' }
  assert.deepEqual(parseToon((await get()).stdout).data, { base: 'old', upload })
  body = { base: '', upload: { filename: 'clip.mp4', failed: true } }
  assert.deepEqual(parseToon((await get()).stdout).data, body)
  body = { base: '', upload: { filename: 'clip.mp4', failed: 'false' } }
  assert.equal((await get()).code, 5)
})

void test('invalid files and mixed change requests fail locally', async t => {
  const directory = temporaryDirectory(t, 'animated-validation')
  const file = join(directory, 'clip.webm')
  const check = async (path: string): Promise<void> => {
    const result = await runCli(['animated-thumbnails', 'upload', '--game', 'g', '--dry-run', '--file', path])
    assert.equal(result.code, 2, result.stderr)
  }
  await check(file)
  writeFileSync(file, '')
  await check(file)
  truncateSync(file, 100 * 1024 * 1024 + 1)
  await check(file)
  const image = join(directory, 'image.png')
  writeFileSync(image, 'image')
  await check(image)
  const create = ['game-change-requests', 'create', '--game', 'g', '--dry-run', '--format', 'json']
  const data = { animated_thumbnail_upload_id: 'video' }
  const preview = await runCli([...create, '--data', JSON.stringify(data)])
  assert.equal(preview.code, 0, preview.stderr)
  assert.deepEqual(JSON.parse(preview.stdout).request.body.data.attributes, data)
  for (const input of [{ ...data, steam_url: '' }, { ...data, thumbnail_ab_test_id: 'winner' }, { animated_thumbnail_upload_id: '' }, { animated_thumbnail_upload_id: 42 }]) {
    assert.equal((await runCli([...create, '--data', JSON.stringify(input)])).code, 2)
  }
})

void test('signed upload failures do not leak the URL or follow redirects', async t => {
  const file = join(temporaryDirectory(t, 'animated-failure'), 'clip.mp4')
  writeFileSync(file, 'video')
  let status = 403
  let puts = 0
  const storage = await listen(t, createServer((req, res) => {
    puts++
    res.writeHead(status, { location: '/secret' }).end('secret')
  }))
  const { env } = await apiHarness(t, (_req, res) => {
    jsonApi(res, { id: 'upload', upload_url: storage + '/video?signature=secret', content_type: 'video/mp4', max_filesize: 100 }, 201)
  }, 'animated-failure-api')
  for (status of [403, 307]) {
    const result = await runCli(['animated-thumbnails', 'upload', '--game', 'g', '--file', file, '--yes', '--format', 'json'], { env })
    assert.equal(result.code, status === 403 ? 4 : 5, result.stderr)
    assert.doesNotMatch(result.stdout + result.stderr, /secret|signature/)
    assert.equal(JSON.parse(result.stderr).error.retryable, false)
  }
  assert.equal(puts, 2)
})

void test('change requests show processed animations and can cancel a submission before review', async t => {
  const attributes = { animated_thumbnail_base: 'new', previous_animated_thumbnail_base: 'old', animated_thumbnail_source: 'video.mp4' }
  const resource = { type: 'game_change_requests', id: 'review' }
  const { env } = await apiHarness(t, (req, res) => {
    if (req.method === 'GET') {
      jsonApi(res, { data: [{ ...resource, attributes }] })
      return
    }
    assert.equal(req.method, 'PATCH')
    assert.equal(req.url, '/games/g/change_requests/review')
    void requestBody(req).then(body => {
      const data = { ...resource, attributes: { status: 'cancelled' } }
      assert.deepEqual(body, { data })
      jsonApi(res, { data })
    })
  }, 'animated-requests')
  const list = await runCli(['game-change-requests', 'list', '--game', 'g', '--full', '--format', 'json'], { env })
  assert.equal(list.code, 0, list.stderr)
  assert.deepEqual(JSON.parse(list.stdout).data[0], { ...resource, ...attributes })
  const cancel = await runCli(['game-change-requests', 'cancel', 'review', '--game', 'g', '--yes', '--format', 'json'], { env })
  assert.equal(cancel.code, 0, cancel.stderr)
  assert.equal(JSON.parse(cancel.stdout).data.status, 'cancelled')
})
