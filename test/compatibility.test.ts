import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'

import { REPORT_URL } from '../src/compatibility'
import { listen, parseToon, runCli } from './helpers'

void test('compatibility passes through new report sections and data points without auth or a project', async t => {
  const report = {
    last_update: '2026-12-01T00:00:00Z',
    device_capabilities: [{ name: 'New API', user_percentage: 0.91 }],
    future_section: { new_field: [1, 2] }
  }
  const env = {
    POKI_CLI_TEST_REPORT_URL: await listen(t, createServer((req, res) => {
      assert.equal(req.headers.authorization, undefined)
      res.end(JSON.stringify(report))
    }))
  }
  const listed = await runCli(['compatibility', '--list'], { env })
  assert.equal(listed.code, 0, listed.stderr)
  assert.deepEqual(parseToon(listed.stdout), { data: Object.keys(report) })

  const meta = {
    last_update: report.last_update,
    source_url: REPORT_URL,
    population: 'Sample of players across all Poki games.',
    interpretation: 'Percentages are fractions (0.98 = 98%). Missing features have unknown support.'
  }
  const full = await runCli(['compatibility', '--format', 'json'], { env })
  assert.equal(full.code, 0, full.stderr)
  assert.deepEqual(JSON.parse(full.stdout), { data: report, meta })

  const selected = await runCli(['compatibility', 'future_section'], { env })
  assert.equal(selected.code, 0, selected.stderr)
  assert.deepEqual(parseToon(selected.stdout), { data: { future_section: report.future_section }, meta })

  const unknown = await runCli(['compatibility', 'constructor', '--format', 'json'], { env })
  assert.equal(unknown.code, 2, unknown.stderr)
  assert.deepEqual(JSON.parse(unknown.stderr).error.details.available_sections, Object.keys(report))
})

void test('compatibility documents public access and rejects a section with --list before fetching', async () => {
  const help = await runCli(['help', 'compatibility', '--format', 'json'])
  assert.equal(help.code, 0, help.stderr)
  assert.doesNotMatch(help.stdout, /auth login/)
  assert.match(help.stdout, /--list/)

  const result = await runCli(['compatibility', 'webgl', '--list'])
  assert.equal(result.code, 2, result.stderr)
  assert.match(result.stderr, /Use --list without a section/)
})

void test('compatibility reports invalid data and transient CDN errors', async t => {
  let status = 200
  const env = {
    POKI_CLI_TEST_REPORT_URL: await listen(t, createServer((_req, res) => {
      res.writeHead(status).end('invalid')
    }))
  }
  const invalid = await runCli(['compatibility'], { env })
  assert.equal(invalid.code, 5, invalid.stderr)
  assert.match(invalid.stderr, /INVALID_API_RESPONSE/)
  status = 503
  const failed = await runCli(['compatibility', '--format', 'json'], { env })
  assert.equal(failed.code, 5, failed.stderr)
  assert.equal(JSON.parse(failed.stderr).error.retryable, true)
})
