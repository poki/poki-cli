import { CliError, inputError } from './errors'
import { isRecord } from './json'
import { CLI_USER_AGENT } from './version'

export const REPORT_URL = 'https://a.poki-cdn.com/hardware-report/latest.json'

export async function compatibilityReport (section: string | undefined, list: boolean, timeoutMs: number): Promise<Record<string, unknown>> {
  if (list && section !== undefined) throw inputError('Use --list without a section name.')
  const signal = AbortSignal.timeout(timeoutMs)
  let report: unknown
  try {
    const response = await fetch(REPORT_URL, {
      headers: { Accept: 'application/json', 'User-Agent': CLI_USER_AGENT },
      signal
    })
    if (!response.ok) {
      const status = response.status
      throw new CliError(`HTTP_${status}`, `Player device report request failed with status ${status}.`, status >= 500 ? 5 : 4, {
        status,
        retryable: status === 408 || status === 429 || status >= 500,
        retryAfter: response.headers.get('retry-after') ?? undefined
      })
    }
    report = await response.json()
  } catch (error) {
    if (error instanceof CliError) throw error
    if (signal.aborted) throw new CliError('API_TIMEOUT', `Player device report request exceeded ${timeoutMs} ms.`, 5, { retryable: true })
    if (!(error instanceof SyntaxError)) throw new CliError('NETWORK_ERROR', 'Could not fetch the player device report.', 5, { retryable: true })
  }
  if (!isRecord(report) || typeof report.last_update !== 'string') {
    throw new CliError('INVALID_API_RESPONSE', 'Expected a player device report with a last_update timestamp.', 5)
  }
  if (list) return { data: Object.keys(report) }
  if (section !== undefined && !Object.hasOwn(report, section)) {
    throw inputError(`Unknown player device report section "${section}".`, { available_sections: Object.keys(report) })
  }
  return {
    data: section === undefined ? report : { [section]: report[section] },
    meta: {
      last_update: report.last_update,
      source_url: REPORT_URL,
      population: 'Sample of players across all Poki games.',
      interpretation: 'Percentages are fractions (0.98 = 98%). Missing features have unknown support.'
    }
  }
}
