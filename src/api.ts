import { isRecord } from './json'
import { INSPECTOR_URL } from './inspector'
import { mediaKitUploadFailures } from './media-kit'
import { decodeBearerCredentials, readStoredAuth, refreshStoredAuth } from './auth'
import { Config } from './config'
import { authRequired, AUTH_REQUIRED_HINT, CliError, safeApiErrorResponse } from './errors'
import { serviceEnvironment } from './service-environment'
import { DEFAULT_DOWNLOAD_TIMEOUT_MS, DEFAULT_REQUEST_TIMEOUT_MS, DEFAULT_UPLOAD_TIMEOUT_MS, timeoutMillisecondsOrDefault } from './timeouts'
import { CLI_USER_AGENT } from './version'

export type ResponseType = 'json' | 'text'

export interface ApiRequest {
  service?: 'realtime'
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  path: string
  query?: URLSearchParams
  body?: unknown
  contentType?: string
  accept?: string
  responseType?: ResponseType
  rawBody?: BodyInit
  timeoutMs?: number
  signal?: AbortSignal
  // Marks a non-GET request whose failure is safe to retry (the read-only
  // analytics and realtime POSTs); timeout and network errors key retryable off this
  // in addition to the HTTP method.
  retrySafe?: boolean
}

export interface ApiResponse<T = unknown> {
  status: number
  headers: Headers
  body: T
}

export interface ApiClientDependencies {
  realtimeUrl: string
  fetch: typeof globalThis.fetch
  readAuth: () => Config | undefined
  refreshAuth: (config: Config, signal?: AbortSignal) => Promise<Config>
  beforeFirstRequest: () => Promise<void>
}

// Inspector checklist failures share the generic conflict code.
const inspectorChecks = new Set([
  'Open this version in Inspector and start gameplay to verify that the game preserves URL query parameters.',
  'Call gameplayStart() when gameplay starts and verify it in Inspector.',
  'Call gameLoadingFinished() when the game finishes loading and verify it in Inspector.',
  'Verify in Inspector that the game is playable on mobile.'
])

const inspectorHint = 'AI agents: Read each required check’s description and play this version in Inspector. An enabled checkbox alone does not prove correct timing. ' +
  'Compare the Event Log with what was on screen when each call fired. Check the gameLoadingFinished() screenshot for a game ready for interaction. ' +
  'Verify that gameplayStart() coincides with starting or resuming play and gameplayStop() with pausing or ending play. ' +
  'Report the evidence for each check. Leave unverified checks unchecked. Never mark a check as passed just to unblock a test or release.'

function inspectorHintForVersion (body: unknown): string {
  if (!isRecord(body)) return inspectorHint
  const attributes = isRecord(body.data) && isRecord(body.data.attributes) ? body.data.attributes : body
  const { tracks } = attributes
  const target = Array.isArray(tracks) && tracks.length === 1 && isRecord(tracks[0]) ? tracks[0] : attributes
  const versionID = target.version_id
  if (typeof versionID !== 'string' || versionID.trim() === '') return inspectorHint
  const link = new URL(INSPECTOR_URL)
  link.searchParams.set('game', `poki-${versionID}`)
  return `${inspectorHint} Inspector: ${link.href}`
}

export function apiResponseError (status: number, body: unknown, headers: Headers, request: ApiRequest): CliError {
  // Version uploads use the legacy error shape. Recognize this specific
  // rejection without exposing arbitrary top-level backend messages.
  if (status === 400 && request.method === 'POST' && /^\/games\/[^/]+\/versions$/.test(request.path) &&
    isRecord(body) && body.error === 'csp-meta-tag' && !('errors' in body)) {
    return new CliError('CSP_META_TAG', 'Remove the Content Security Policy meta tag from index.html before uploading.', 4, {
      status,
      retryable: false,
      requestId: headers.get('x-request-id') ?? headers.get('x-cloud-trace-context') ?? undefined,
      hint: 'Remove the <meta http-equiv="Content-Security-Policy"> tag from the build entrypoint and upload the corrected build. Request custom CSP changes with `poki game-change-requests create --custom-content-security-policy`.'
    })
  }
  if (status === 400 && request.method === 'POST' && /^\/games\/[^/]+\/marketing_assets\/[^/]+$/.test(request.path) &&
    isRecord(body) && Array.isArray(body.data) && body.data.length === 0 && !('errors' in body)) {
    const failed = mediaKitUploadFailures(body)
    if (failed !== undefined && failed.length > 0) {
      return new CliError('MEDIA_KIT_UPLOAD_REJECTED', 'None of the Media Kit files were accepted.', 4, {
        status,
        details: { accepted: [], accepted_ids: [], failed },
        retryable: false,
        requestId: headers.get('x-request-id') ?? headers.get('x-cloud-trace-context') ?? undefined,
        hint: 'Correct the rejected files before uploading them again.'
      })
    }
  }
  const safeDetails = safeApiErrorResponse(body)
  const firstError = safeDetails.errors?.[0]
  const firstErrorCode = firstError?.code
  const firstErrorDetail = firstError?.detail
  const firstErrorTitle = firstError?.title
  const message = firstErrorDetail ?? firstErrorTitle ?? `Poki API request failed with status ${status}.`
  // Only the reviewed JSON:API errors array contributes a public code or
  // message. Legacy top-level error/message fields are arbitrary backend
  // payload and therefore collapse to the stable HTTP status contract.
  const sourceCode = firstErrorCode ?? `HTTP_${status}`
  const normalizedCode = sourceCode.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase()
  const payloadValidationFailed = firstErrorCode === 'payload-validation-failed'
  const explicitPermissionDenied = status === 403 && firstErrorCode === 'permission-denied'
  const code = explicitPermissionDenied
    ? 'PERMISSION_DENIED'
    : normalizedCode === '' || normalizedCode === 'PERMISSION_DENIED'
      ? `HTTP_${status}`
      : normalizedCode
  if (status === 429 && safeDetails.errors?.some(error => error.code === 'test-quota-exceeded') === true) {
    return new CliError('TEST_QUOTA_EXCEEDED', message, 4, {
      status,
      details: safeDetails,
      retryable: false,
      requestId: headers.get('x-request-id') ?? undefined,
      hint: 'This request was rejected without starting a test. Run `poki limits get` for current capacity. Reduce the recording batch if it can fit, wait for quota to reset or be released, or contact your account manager if the limit is zero. Do not automatically retry or cancel work to regain quota.'
    })
  }
  if (status === 409 && request.method === 'POST' && /^\/games\/[^/]+\/marketing_assets\/[^/]+$/.test(request.path) && firstErrorTitle === 'game must be approved') {
    return new CliError(code, message, 4, {
      status,
      details: safeDetails,
      retryable: false,
      requestId: headers.get('x-request-id') ?? undefined,
      hint: 'Media Kit uploads become available once your game is approved. Inspect approved with `poki games get GAME_ID` and wait for approval before uploading again.'
    })
  }
  if (status === 409 && request.method === 'POST' && /^\/games\/[^/]+\/versions\/[^/]+\/reviews$/.test(request.path) &&
    firstErrorTitle === 'another game on this team already has a pending review') {
    return new CliError(code, message, 4, {
      status,
      details: safeDetails,
      retryable: false,
      requestId: headers.get('x-request-id') ?? undefined,
      hint: 'Wait for the other game review to finish. Teams with can_request_concurrent_game_reviews can queue reviews for multiple games. Do not automatically close a pending review.'
    })
  }
  const method = request.method ?? 'GET'
  const retrySafe = method === 'GET' || request.retrySafe === true
  const transient = status === 408 || status === 429 || status >= 500
  const redirect = status >= 300 && status < 400
  const unknownGameEngine = method === 'PATCH' && /^\/games\/[^/]+$/.test(request.path) &&
    status === 403 && firstErrorCode === 'forbidden' && firstErrorTitle === 'only admins can add new game engines; select an existing engine'
  return new CliError(code, message, status === 401 && !payloadValidationFailed ? 3 : status >= 500 ? 5 : 4, {
    status,
    ...(Object.keys(safeDetails).length === 0 ? {} : { details: safeDetails }),
    retryable: transient && retrySafe,
    requestId: headers.get('x-request-id') ?? headers.get('x-cloud-trace-context') ?? undefined,
    retryAfter: headers.get('retry-after') ?? undefined,
    ...(status === 409 && inspectorChecks.has(message) ? { hint: inspectorHintForVersion(request.body) } : {}),
    ...(unknownGameEngine ? { hint: 'Run `poki games engines` and use an exact name from the list in your update.' } : {}),
    ...(status === 403 && firstErrorCode === 'content-moderation-required'
      ? { hint: 'This operation requires content moderation to pass for an unapproved game. Inspect content_moderation_status with `poki games get GAME_ID`. Pending, fail, defer, and missing status block restricted operations. Wait for moderation or address the review feedback before retrying; ordinary version uploads remain available.' }
      : status === 400 && firstErrorCode === 'invalid-lobby-filter' && /^\/games\/[^/]+\/netlib\/lobbies$/.test(request.path)
        ? { hint: 'Correct the --filter values before retrying. Run `poki netlib-lobbies fields` for field types: counts need integers, public/has_password need booleans, timestamps need valid dates, and custom_data needs valid JSON.' }
        : status === 401 && !payloadValidationFailed
          ? { hint: AUTH_REQUIRED_HINT }
          : (transient || redirect) && !retrySafe
              ? { hint: `The ${method} outcome may be unknown. Read the resource state before deciding whether to retry this mutation.` }
              : {})
  })
}

export class ApiClient {
  readonly baseUrl: string
  private readonly realtimeUrl: string
  private readonly transport: typeof globalThis.fetch
  private readonly readAuth: () => Config | undefined
  private readonly refreshAuth: (config: Config, signal?: AbortSignal) => Promise<Config>
  private inMemoryAuth: Config | undefined
  private beforeFirstRequest: (() => Promise<void>) | undefined
  private firstRequestPreparation: Promise<void> | undefined
  readonly timeoutMs: number
  readonly uploadTimeoutMs: number
  readonly downloadTimeoutMs: number

  constructor (
    baseUrl = serviceEnvironment().apiUrl,
    dependencies: Partial<ApiClientDependencies> = {}
  ) {
    this.baseUrl = baseUrl.replace(/\/$/, '')
    this.realtimeUrl = (dependencies.realtimeUrl ?? serviceEnvironment().realtimeUrl).replace(/\/$/, '')
    this.transport = dependencies.fetch ?? globalThis.fetch
    this.readAuth = dependencies.readAuth ?? readStoredAuth
    this.refreshAuth = dependencies.refreshAuth ?? (async (config, signal) => await refreshStoredAuth(config, undefined, signal))
    this.beforeFirstRequest = dependencies.beforeFirstRequest
    this.timeoutMs = timeoutMillisecondsOrDefault(process.env.POKI_API_TIMEOUT_MS, DEFAULT_REQUEST_TIMEOUT_MS)
    // Multipart build and asset uploads legitimately take longer than API
    // reads; a 30 s ceiling would abort ordinary multi-megabyte uploads.
    this.uploadTimeoutMs = timeoutMillisecondsOrDefault(process.env.POKI_API_TIMEOUT_MS, DEFAULT_UPLOAD_TIMEOUT_MS)
    // One deadline covers connect, headers, and the complete streamed archive,
    // and a failed transfer discards every byte already written, so signed
    // downloads need the same headroom as the uploads they mirror.
    this.downloadTimeoutMs = timeoutMillisecondsOrDefault(process.env.POKI_API_TIMEOUT_MS, DEFAULT_DOWNLOAD_TIMEOUT_MS)
  }

  addBeforeFirstRequestHook (hook: () => Promise<void>): void {
    const previous = this.beforeFirstRequest
    this.beforeFirstRequest = previous === undefined
      ? hook
      : async () => {
        await previous()
        await hook()
      }
  }

  async request<T = unknown> (request: ApiRequest): Promise<ApiResponse<T>> {
    request.signal?.throwIfAborted()
    const config = this.inMemoryAuth ?? decodeBearerCredentials(this.readAuth())
    if (config?.access_token === undefined) {
      throw authRequired()
    }
    this.inMemoryAuth = config

    let response = await this.execute<T>(request, config.access_token)
    // The API also uses 401 for disallowed payload fields. These are validation
    // failures, not expired credentials, and must not refresh or replay.
    if (response.status === 401 && safeApiErrorResponse(response.body).errors?.[0]?.code !== 'payload-validation-failed') {
      if (config.refresh_token !== undefined) {
        try {
          const refreshed = decodeBearerCredentials(await this.refreshAuth(config, request.signal))
          if (refreshed?.access_token === undefined) {
            throw authRequired('Authentication expired and could not be refreshed.')
          }
          // Keep a successfully refreshed token usable for every later request
          // in this invocation even when the credential file cannot be updated.
          request.signal?.throwIfAborted()
          this.inMemoryAuth = refreshed
          // A 401 rejection happens before the server executes the request,
          // so replaying a mutation once after a refresh cannot double-apply.
          response = await this.execute<T>(request, refreshed.access_token)
        } catch (error) {
          request.signal?.throwIfAborted()
          if (error instanceof CliError) throw error
          throw authRequired('Authentication expired and could not be refreshed.')
        }
      }
      if (response.status === 401 && safeApiErrorResponse(response.body).errors?.[0]?.code !== 'payload-validation-failed') throw authRequired('Authentication was rejected by the Poki API.')
    }

    if (response.status < 200 || response.status >= 300) {
      throw apiResponseError(response.status, response.body, response.headers, request)
    }
    return response
  }

  resolveExternalLocation (location: string): string {
    return this.externalUrl(location, this.baseUrl).toString()
  }

  // Pagination remains restricted to the Developers API origin.
  isApiOrigin (url: URL): boolean {
    return url.origin === new URL(this.baseUrl).origin
  }

  // Requests and pagination links must stay within the selected service origin.
  resolveApiUrl (path: string, query?: URLSearchParams, service?: 'realtime'): URL {
    const baseUrl = service === 'realtime' ? this.realtimeUrl : this.baseUrl
    const url = /^https?:\/\//.test(path)
      ? new URL(path)
      : new URL(baseUrl + (path.startsWith('/') ? path : `/${path}`))
    if (url.origin !== new URL(baseUrl).origin) {
      throw new CliError('INVALID_API_RESPONSE', 'The Poki API returned a pagination link for another origin.', 5, {
        details: { expected: 'configured_api_origin', received_kind: 'different_origin' }
      })
    }
    if (query !== undefined) url.search = query.toString()
    return url
  }

  // A signed upload is already authorized. Never attach API credentials,
  // follow redirects with the file, or expose the URL in an error.
  async uploadExternal (location: string, file: Blob, contentType: string, timeoutMs = this.uploadTimeoutMs): Promise<void> {
    const hint = 'Check poki animated-thumbnails get before replacing the upload. No change request was submitted.'
    const url = URL.canParse(location) ? new URL(location) : undefined
    if (url === undefined || url.username !== '' || url.password !== '' ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && this.baseUrl.startsWith('http://') && url.hostname === '127.0.0.1'))) {
      throw new CliError('INVALID_API_RESPONSE', 'Invalid signed upload URL.', 5, { hint })
    }
    const signal = AbortSignal.timeout(timeoutMs)
    let response
    try {
      response = await this.transport(url, {
        method: 'PUT', headers: { 'Content-Type': contentType }, body: file, redirect: 'error', signal
      })
      await response.body?.cancel()
    } catch {
      if (signal.aborted) throw new CliError('API_TIMEOUT', 'Signed upload timed out.', 5, { hint })
      throw new CliError('NETWORK_ERROR', 'Could not complete the signed upload.', 5, { hint })
    }
    if (!response.ok) {
      throw new CliError(`HTTP_${response.status}`, `Signed upload failed with status ${response.status}.`, response.status >= 500 ? 5 : 4, {
        status: response.status, hint
      })
    }
  }

  async downloadExternal<T> (
    location: string,
    consumeBody: (body: ReadableStream<Uint8Array> | null) => Promise<T>,
    timeoutMs = this.downloadTimeoutMs
  ): Promise<ApiResponse<T>> {
    const url = this.externalUrl(location)

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await this.transport(url, {
        method: 'GET',
        headers: { Accept: 'application/octet-stream', 'User-Agent': CLI_USER_AGENT },
        signal: controller.signal
      })

      if (response.status < 200 || response.status >= 300) {
        // Do not leave a failed signed response streaming after the public HTTP
        // error has been classified or let it outlive the request deadline.
        controller.abort()
        try {
          await response.body?.cancel()
        } catch {
          // Preserve the public signed-download error below.
        }
        throw new CliError(`HTTP_${response.status}`, `Signed download failed with status ${response.status}.`, response.status >= 500 ? 5 : 4, {
          status: response.status,
          retryable: response.status === 408 || response.status === 429 || response.status >= 500,
          requestId: response.headers.get('x-request-id') ?? undefined,
          retryAfter: response.headers.get('retry-after') ?? undefined
        })
      }

      const body = await consumeBody(response.body)
      return {
        status: response.status,
        headers: response.headers,
        body
      }
    } catch (error) {
      if (error instanceof CliError) throw error
      if (controller.signal.aborted) {
        throw new CliError('API_TIMEOUT', `The signed download request exceeded ${timeoutMs} ms.`, 5, {
          details: { timeout_ms: timeoutMs },
          retryable: true,
          hint: 'Request a new signed URL, then retry the download or increase --timeout-ms.'
        })
      }
      throw new CliError('NETWORK_ERROR', 'Could not reach the signed download location.', 5, {
        retryable: true
      })
    } finally {
      clearTimeout(timeout)
    }
  }

  private externalUrl (location: string, base?: string): URL {
    let url: URL
    try {
      url = base === undefined ? new URL(location) : new URL(location, base)
    } catch {
      throw new CliError('INVALID_API_RESPONSE', 'The Poki API returned an invalid download URL.', 5, {
        details: {
          expected: base === undefined ? 'absolute_http_or_https_url' : 'http_or_https_url',
          received_kind: 'invalid_url'
        }
      })
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      throw new CliError('INVALID_API_RESPONSE', 'The Poki API returned an unsupported download URL protocol.', 5, {
        details: {
          expected: base === undefined ? 'absolute_http_or_https_url' : 'http_or_https_url',
          received_kind: 'unsupported_protocol'
        }
      })
    }
    return url
  }

  private async execute<T> (request: ApiRequest, accessToken: string): Promise<ApiResponse<T>> {
    const url = this.resolveApiUrl(request.path, request.query, request.service)

    const headers: Record<string, string> = {
      Accept: request.accept ?? 'application/vnd.api+json',
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': CLI_USER_AGENT
    }
    let body: BodyInit | undefined = request.rawBody
    if (request.body !== undefined && request.rawBody !== undefined) {
      throw new CliError('INVALID_INPUT', 'An API request cannot have both body and rawBody.', 2)
    }
    if (request.body !== undefined) {
      headers['Content-Type'] = request.contentType ?? 'application/vnd.api+json'
      body = JSON.stringify(request.body)
    }

    if (this.beforeFirstRequest !== undefined) {
      this.firstRequestPreparation ??= this.beforeFirstRequest()
      await this.firstRequestPreparation
    }

    request.signal?.throwIfAborted()
    const timeoutMs = request.timeoutMs ?? (request.rawBody !== undefined ? this.uploadTimeoutMs : this.timeoutMs)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    const method = request.method ?? 'GET'
    const readOnly = request.retrySafe === true || method === 'GET'
    try {
      const response = await this.transport(url, {
        method,
        headers,
        body,
        // Each request is restricted to its selected service origin.
        // Fetch follows redirects by default, and a 307 or 308 can
        // resend a mutation body to the redirect target. Surface every 3xx to
        // request() instead so mutations retain inspect-before-replay recovery.
        // Signed downloads intentionally keep their separate redirect behavior.
        redirect: 'manual',
        signal: request.signal === undefined ? controller.signal : AbortSignal.any([controller.signal, request.signal])
      })

      const text = await response.text()
      request.signal?.throwIfAborted()
      let parsed: unknown = text
      const wantsJson = request.responseType !== 'text'
      if (wantsJson && text !== '') {
        try {
          parsed = JSON.parse(text)
        } catch (error) {
          if (response.status >= 200 && response.status < 300) {
            const mutation = method !== 'GET' && request.retrySafe !== true
            throw new CliError('INVALID_API_RESPONSE', 'The Poki API returned invalid JSON.', 5, {
              status: response.status,
              retryable: false,
              requestId: response.headers.get('x-request-id') ?? response.headers.get('x-cloud-trace-context') ?? undefined,
              ...(mutation
                ? { hint: `The ${method} mutation may already have committed. Inspect current resource state and do not replay the mutation.` }
                : {})
            })
          }
        }
      } else if (text === '' && request.responseType !== 'text') {
        parsed = null
      }

      return {
        status: response.status,
        headers: response.headers,
        body: parsed as T
      }
    } catch (error) {
      request.signal?.throwIfAborted()
      if (error instanceof CliError) throw error
      if (controller.signal.aborted) {
        throw new CliError('API_TIMEOUT', `The Poki API request exceeded ${timeoutMs} ms.`, 5, {
          details: { method, path: url.pathname, timeout_ms: timeoutMs },
          retryable: readOnly,
          hint: readOnly
            ? 'Retry the read or increase --timeout-ms.'
            : 'Check the resource state before retrying this mutation.'
        })
      }
      throw new CliError('NETWORK_ERROR', 'Could not reach the Poki API.', 5, {
        retryable: readOnly,
        ...(readOnly ? {} : { hint: `The ${method} outcome may be unknown. Read the resource state before deciding whether to retry this mutation.` })
      })
    } finally {
      clearTimeout(timeout)
    }
  }
}
