import { mediaKitAssetTypes } from '../media-kit'
import { RESOURCE_API_TIME_ZONE } from '../timezones'

export const gameEngineInput = 'For a non-empty engine, select an exact name from poki games engines (2-32 lowercase letters, digits, or hyphens).'

export type RelationshipResourceApiType =
  'games' |
  'game_versions' |
  'playtest_requests' |
  'player_fit_tests' |
  'reviews' |
  'teams' |
  'users'

export interface ResourceFieldDocumentation {
  name: string
  type: string
  access: string
  description: string
  relationshipApiTypes?: readonly RelationshipResourceApiType[]
}

export type ResourceFieldMutability = 'read_only' | 'editable' | 'create_only' | 'computed'

export interface ResourceFieldIndexEntry {
  name: string
  type: string
  nullable: boolean
  mutability: ResourceFieldMutability
  relationship: boolean
  source: 'api' | 'cli'
  encoding?: 'unix_seconds'
  summary: string
}

export interface ResourceDocumentation {
  command: string
  resource: string
  fields: ResourceFieldDocumentation[]
  references: Array<{ title: string, url: string }>
}

const supplementalDetails: Record<string, {
  enum_values?: string[]
  unit?: string
  input_behavior?: string
  interpretation?: string
}> = {
  'media-kit.asset_type': { enum_values: mediaKitAssetTypes, interpretation: 'Normalized alias of marketing_assets.attributes.type; JSON:API resource type remains marketing_assets. Only the seven current types are accepted for new uploads; run poki media-kit types.' },
  'media-kit.status': { enum_values: ['uploading', 'ready', 'error'] },
  'media-kit.size': { unit: 'bytes' },
  'games.public_version': { input_behavior: 'Not editable through games update; versions activate changes the public version. tracks remain the authoritative traffic allocation.' },
  'games.annotations': { input_behavior: `Developer mutations accept only engine. ${gameEngineInput} The server preserves other annotation keys.` },
  'games.tracks': { input_behavior: 'Not editable through games update. versions activate replaces the allocation with one public track, and the backend rejects activation while multiple tracks already exist. Weights within each track must total 100.' },
  'games.cached_median_download_size': { unit: 'bytes' },
  'games.content_moderation_status': { enum_values: ['pending', 'pass', 'fail', 'defer'] },
  'games.categories': { interpretation: 'Use IDs from poki categories list. Choose at least one additional category and exclude the main genre. Allowed category_type values are genre, mechanic, theme, mode, audience, difficulty, type and editorial.' },
  'versions.state': { enum_values: ['created', 'accepting', 'validating', 'uploading', 'processing', 'optimizing', 'done', 'error'] },
  'versions.cached_latest_review_status': { enum_values: ['pending', 'approved', 'rejected', 'closed'] },
  'version-activations.activated_at': { interpretation: 'Activation events are chronological point events, not interval boundaries. Split allocations and other track transitions may be absent, so adjacent events do not prove continuous version state.' },
  'version-activations.deactivated_at': { interpretation: 'Derived from the next stored activation event; null means no later stored event exists. It is not a stored or observed deactivation, so neither a value nor null proves a continuous version state.' },
  'version-activations.activated_by': { interpretation: 'Null means the stored activation event has no actor.' },
  'versions.flags': {
    enum_values: ['image-compression-disabled', 'transforms-disabled'],
    interpretation: 'Comma-separated combination of the listed members, derived at upload time from upload --disable-image-compression and --disable-transforms; the flags cannot be patched afterward.'
  },
  'playtest-recordings.device_category': { enum_values: ['mobile', 'tablet', 'desktop'] },
  'playtest-recordings.duration': { unit: 'seconds' },
  'playtest-recordings.requested_orientation': { enum_values: ['both', 'portrait', 'landscape'] },
  'playtest-recordings.video_url': { interpretation: 'Derived locally from the recording ID for list and get only for completed recordings (done or absent/null legacy state). In --raw output it is added to completed recording resource attributes objects rather than supplied by the API.' },
  'playtest-recordings.metadata_json_url': { interpretation: 'Derived locally from the recording ID for list and get only for completed recordings (done or absent/null legacy state). In --raw output it is added to completed recording resource attributes objects rather than supplied by the API.' },
  'playtest-recordings.state': { enum_values: ['pending', 'encoding', 'done', 'canceled'] },
  'playtest-requests.device_categories': { interpretation: 'Nonempty, distinct array of mobile, desktop, and/or tablet.' },
  'playtest-requests.categories': { interpretation: 'Numeric Poki content-category IDs; run poki audiences list --testing-only for the bundled categories enabled for test targeting.' },
  'playtest-requests.orientation': { enum_values: ['both', 'portrait', 'landscape'] },
  'playtest-requests.recordings': { unit: 'recordings' },
  'player-fit-tests.device_category': { enum_values: ['any', 'desktop', 'mobile'], interpretation: 'Mobile includes tablet devices; any selects all devices.' },
  'player-fit-tests.categories': { interpretation: 'Numeric Poki content-category IDs; run poki audiences list --testing-only for the bundled categories enabled for test targeting.' },
  'player-fit-tests.orientation': { enum_values: ['both', 'portrait', 'landscape'] },
  'player-fit-tests.status': {
    enum_values: ['running', 'completed', 'timed_out', 'stopped'],
    interpretation: 'Computed on read rather than stored: running while the test has not stopped, completed when gameplays or started reaches the target, timed_out when the stopped test has no gameplays or started sessions after at least 4 hours, and stopped otherwise.'
  },
  'player-fit-tests.target_gameplays': { unit: 'gameplays', input_behavior: 'Fixed by the CLI at 500 and cannot be overridden; the server default is 500 and the server maximum is 10000.' },
  'player-fit-tests.gameplays': { unit: 'gameplays' },
  'player-fit-tests.engagement': { unit: 'seconds', interpretation: 'Average duration of positive-duration sessions.' },
  'player-fit-tests.median_engagement': { unit: 'seconds' },
  'player-fit-tests.durations': { unit: 'seconds' },
  'player-fit-tests.fps_average': { unit: 'frames per second' },
  'player-fit-tests.fps_median': { unit: 'frames per second' },
  'player-fit-tests.fps_p95': { unit: 'frames per second' },
  'reviews.status': { enum_values: ['pending', 'approved', 'rejected', 'closed'] },
  'reviews.queue_time': { interpretation: 'Timestamp at which the review entered the queue; serialized as Unix seconds.' },
  'game-change-requests.status': { enum_values: ['pending', 'approved', 'rejected', 'cancelled'] },
  'game-events.action': { interpretation: 'Frontend term: What. Use backend and CLI field action for the second measure(category, what, action) argument; the legacy field name is intentional.' },
  'game-events.label': { interpretation: 'Frontend term: Action. Use backend and CLI field label for the third measure(category, what, action) argument; the legacy field name is intentional.' },
  'game-events.enabled': { input_behavior: 'Not accepted on create; the backend always creates event definitions with enabled true.' },
  'game-events.include_in_funnel': { input_behavior: 'Not accepted on create; the backend includes only the first ten event definitions per game in funnels by default.' },
  'game-event-funnels.events': {
    input_behavior: 'Repeated --event strings preserve argument order; updates replace the complete ordered list. Use dbt_p4d_game_events_funnel_v2.event values verbatim.',
    interpretation: "Each key uses frontend order Category^What^Action, sourced from backend fields category^action^label, with '^' as the reserved separator. The analytics model emits both separators, including a trailing '^' when frontend Action is empty, and lowercases special Action values."
  },
  'player-feedback-questions.status': { enum_values: ['pending', 'processing', 'completed', 'failed'] },
  'player-feedback-questions.start_date': { unit: 'Unix seconds', input_behavior: 'The CLI converts UTC YYYY-MM-DD dates to Unix seconds; integer Unix timestamps pass through unchanged.' },
  'player-feedback-questions.end_date': { unit: 'Unix seconds', input_behavior: 'The CLI converts UTC YYYY-MM-DD dates to Unix seconds; the end date must not precede start_date.' },
  'player-feedback-questions.feedback_message_types': { enum_values: ['thumbs_up', 'thumbs_down', 'bugreport'] }
}

const field = (
  name: string,
  type: string,
  access: string,
  description: string,
  relationshipApiTypes?: readonly RelationshipResourceApiType[]
): ResourceFieldDocumentation => ({
  name,
  type,
  access,
  description,
  ...(relationshipApiTypes === undefined ? {} : { relationshipApiTypes })
})

export const gamesDocumentation: ResourceDocumentation = {
  command: 'games',
  resource: 'game',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally games.'),
    field('id', 'string', 'read-only', 'Stable Poki for Developers game ID.'),
    field('title', 'string', 'read-only; change-request-only', 'Game title, between 3 and 128 UTF-8 bytes. New games can ONLY be created manually in Poki for Developers; use game-change-requests create to request title changes.'),
    field('team_id', 'string', 'read-only', 'ID of the team that owns the game. Select it when creating the game manually in Poki for Developers; existing games cannot be reassigned through the CLI.'),
    field('uploader_id', 'string', 'read-only', 'ID of the user who originally uploaded or created the game.'),
    field('public_version', 'string', 'read-only', 'Version ID currently selected as public; use versions activate for the supported developer activation workflow.'),
    field('approved', 'boolean', 'read-only', 'Whether the game is approved; developers can read but not change this value.'),
    field('privacy_policy_url', 'string', 'editable', 'Public URL of the game privacy policy, at most 255 UTF-8 bytes; use an absolute network URL without whitespace, or an empty string to clear it. Supported schemes: http, https, ftp, tcp, udp, ws, wss.'),
    field('custom_content_security_policy', 'string', 'read-only', 'Server-managed Content Security Policy for the game build.'),
    field('thumbnail_url', 'string', 'read-only', 'Public URL of the current processed thumbnail.'),
    field('annotations', 'object', 'editable', `Game metadata map. Only engine is editable. ${gameEngineInput} The server preserves other annotation keys.`),
    field('suggested_description', 'string', 'editable', 'Developer-proposed public description, at most 65535 UTF-8 bytes.'),
    field('genre', 'integer|null', 'editable', 'Main genre ID from poki categories list. Choose a category with category_type genre.'),
    field('categories', 'string', 'editable', 'Comma-separated additional category IDs. Updating this field replaces the entire selection of additional categories.'),
    field('tracks', 'array<object>', 'read-only', 'Traffic allocation entries containing track, version_id, and weight. versions activate supports games with at most one existing track and replaces the allocation with one public track.'),
    field('content_metadata', 'object|null', 'read-only', 'Current content and distribution metadata, including the main genre_id, scheduled_release_status, scheduled_release_at, scheduled_release_confirmed (false means a draft), and play_store_url, apple_store_url, and steam_url when supplied by the endpoint.'),
    field('has_upload_token', 'boolean', 'read-only', 'Whether an upload token exists; the token value is never returned.'),
    field('has_auds_token', 'boolean', 'read-only', 'Internal Poki platform integration indicator; read-only and not actionable through the CLI. The token value is never returned.'),
    field('cached_has_revshare', 'boolean', 'computed read-only', 'Cached indication that the game currently has revenue sharing.'),
    field('cached_revshare_special_conditions', 'string', 'computed read-only', 'Cached special revenue-share conditions.'),
    field('cached_has_external_gameplays', 'boolean', 'computed read-only', 'Cached indication that external gameplays have been observed.'),
    field('cached_median_download_size', 'integer', 'computed read-only', 'Cached median game download size in bytes.'),
    field('playtest_recordings_unwatched', 'integer|null', 'computed read-only', 'Number of role-visible playtest recordings not yet watched by the current user.'),
    field('playtest_recordings_watched', 'integer|null', 'computed read-only', 'Number of role-visible playtest recordings watched by the current user.'),
    field('content_moderation_status', 'string enum|null', 'computed read-only', 'Latest content-moderation status: pending, pass, fail, or defer. Cached on the game and absent when no moderation status exists; a new version upload reopens defer to pending. Restricted operations require pass for unapproved games; approved games are exempt.'),
    field('needs_ads_txt_update', 'boolean', 'read-only', 'Whether the game currently requires an ads.txt-related update.'),
    field('uses_auds', 'boolean', 'computed read-only', 'Internal Poki platform integration indicator; read-only and not actionable through the CLI.'),
    field('uses_dialog', 'boolean', 'computed read-only', 'Whether the game uses Poki Dialog.'),
    field('archived', 'boolean', 'editable', 'Whether the game is archived. Archived games cannot start Playtests, Player Fit, or Web Fit tests; archiving is blocked while Web Fit is requested or running.'),
    field('favorite', 'boolean', 'editable', 'Whether the current user has favorited the game; personal rather than shared team state.'),
    field('play_store_url', 'string', 'read-only', 'Google Play app URL; change or clear it through game-change-requests create.'),
    field('apple_store_url', 'string', 'read-only', 'Apple App Store app URL; change or clear it through game-change-requests create.'),
    field('steam_url', 'string', 'read-only', 'Steam app URL; change or clear it through game-change-requests create.'),
    field('uses_netlib', 'boolean', 'computed read-only', 'Internal Poki platform integration indicator; read-only and not actionable through the CLI.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the game was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest game update.'),
    field('uploader', 'user relationship', 'read-only relationship', 'Uploader expanded when included, otherwise retained as a {type, id} identifier.', ['users']),
    field('team', 'team relationship', 'create-only relationship', 'Owning team expanded when included, otherwise retained as a {type, id} identifier.', ['teams']),
    field('versions', 'array<game version relationship>', 'read-only relationship', 'Versions supplied with the game, expanded when included.', ['game_versions']),
    field('playtest_requests', 'array<playtest request relationship>', 'read-only relationship', 'Active role-visible playtest requests supplied with the game.', ['playtest_requests']),
    field('player_fit_tests', 'array<Player Fit test relationship>', 'read-only relationship', 'Player Fit tests supplied with the game.', ['player_fit_tests'])
  ],
  references: [
    { title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' },
    { title: 'Game Thumbnails', url: 'https://sdk.poki.com/game-thumbnail' }
  ]
}

export const versionsDocumentation: ResourceDocumentation = {
  command: 'versions',
  resource: 'game version',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally game_versions.'),
    field('id', 'string', 'read-only', 'Stable version ID.'),
    field('game_id', 'string', 'read-only', 'ID of the parent game.'),
    field('filename', 'string', 'editable', 'Uploaded archive filename shown by Poki for Developers; at most 128 characters.'),
    field('label', 'string', 'editable', 'Optional human-readable version label; at most 256 UTF-8 bytes for uploads and metadata updates.'),
    field('notes', 'string', 'editable', 'Free-text version description or release notes, at most 65535 UTF-8 bytes; there is no separate description field.'),
    field('cached_latest_review_status', 'string enum|null', 'computed read-only', 'Cached status of the latest review: pending, approved, rejected, or closed; null when the version has no review. The server forces it to closed on a version whose pending review was superseded by a newer review.'),
    field('inspector_checklist', 'object|null', 'computed read-only', 'Inspector results keyed by check name when the endpoint supplies them.'),
    field('state', 'string enum', 'read-only', 'Processing state: created, accepting, validating, uploading, processing, optimizing, done, or error.'),
    field('progress', 'integer', 'read-only', 'Server-reported processing progress.'),
    field('flags', 'string', 'read-only', 'Comma-separated version flags whose only possible members are image-compression-disabled and transforms-disabled. Derived at upload time from upload --disable-image-compression and --disable-transforms; the flags cannot be patched afterward.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the version was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest version update.'),
    field('archived_at', 'timestamp|null', 'read-only', 'UTC archive timestamp; null means the version is active.'),
    field('activated_at', 'timestamp|null', 'computed read-only', 'Most recent UTC activation time when this version is currently live. Use poki version-activations list --all for the stored point-event history.'),
    field('url', 'string', 'computed read-only', 'Hosted game entrypoint supplied by the API. Direct browser access may be blocked; use preview_url to play or inspect the game in a browser.'),
    field('preview_url', 'string', 'CLI-computed read-only', 'Browser preview URL at https://poki.com/en/preview/{game_id}/{id}, derived locally when both IDs are available. Included in normalized versions, including versions embedded in other resources; --raw remains unchanged. Open this URL to play or inspect the game once state is done.'),
    field('reviews', 'array<review relationship>', 'read-only relationship', 'Reviews expanded when included, otherwise retained as resource identifiers.', ['reviews']),
    field('game', 'game relationship', 'read-only relationship', 'Parent game when supplied by the endpoint.', ['games']),
    field('activated_by', 'user relationship', 'computed read-only relationship', 'User responsible for the current activation when supplied.', ['users'])
  ],
  references: [
    { title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' },
    { title: 'SDK versioning with the CLI', url: 'https://sdk.poki.com/sdk-documentation#versioning-with-cli' }
  ]
}

export const versionActivationsDocumentation: ResourceDocumentation = {
  command: 'version-activations',
  resource: 'game version activation',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally game_version_activations.'),
    field('id', 'string', 'read-only', 'Stable activation-event ID.'),
    field('game_id', 'string', 'read-only', 'ID of the game whose public version changed.'),
    field('version_id', 'string', 'read-only', 'ID of the version activated by this event.'),
    field('activated_at', 'timestamp', 'read-only', 'UTC server timestamp at which the version was activated.'),
    field('deactivated_at', 'timestamp|null', 'computed read-only', 'UTC timestamp of the next stored activation event; null when no later stored activation exists.'),
    field('activated_by', 'user relationship|null', 'read-only relationship', 'User responsible for the activation when stored; null when no actor was recorded.', ['users'])
  ],
  references: [
    { title: 'SDK versioning with the CLI', url: 'https://sdk.poki.com/sdk-documentation#versioning-with-cli' }
  ]
}

export const playtestsDocumentation: ResourceDocumentation = {
  command: 'playtest-recordings',
  resource: 'playtest recording',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally playtest_recordings.'),
    field('id', 'string', 'read-only', 'Stable recording ID used to derive the video and metadata URLs.'),
    field('game_id', 'string', 'read-only', 'ID of the recorded game.'),
    field('version_id', 'string', 'read-only', 'ID of the recorded game version.'),
    field('country_id', 'string', 'read-only', 'Two-letter country code associated with the tester.'),
    field('useragent', 'string', 'read-only', 'Raw browser User-Agent captured for the recording.'),
    field('browser', 'string', 'read-only', 'Parsed browser name and version summary.'),
    field('os', 'string', 'read-only', 'Parsed operating-system summary.'),
    field('device_category', 'string enum', 'read-only', 'Device category derived from the tester user agent: mobile, tablet, or desktop.'),
    field('state', 'string enum|null', 'read-only', 'Recording lifecycle: pending, encoding, done, or canceled. Only done recordings have playable assets; missing or null state on legacy responses means done.'),
    field('duration', 'integer', 'read-only', 'Recording duration in seconds.'),
    field('gameplay_starts', 'integer', 'read-only', 'Number of gameplayStart events observed during the recording.'),
    field('rewarded_breaks', 'integer', 'read-only', 'Number of rewarded-break events observed during the recording.'),
    field('webgl_renderer', 'string', 'read-only', 'Reported WebGL renderer or GPU description.'),
    field('sdk_version', 'string', 'read-only', 'Poki SDK version reported by the recorded build.'),
    field('cpus', 'integer', 'read-only', 'Browser-reported logical processor count.'),
    field('device_pixel_ratio', 'number', 'read-only', 'Browser device-pixel ratio.'),
    field('resolution', 'string', 'read-only', 'Recorded viewport or display resolution.'),
    field('watched', 'boolean', 'computed read-only', 'Whether the current user has watched this recording.'),
    field('tags', 'array<string>', 'editable', 'Assessment tags attached to the recording, each at most 255 characters after trimming whitespace; update replaces the complete list.'),
    field('skipped_assessment', 'boolean', 'editable one-way', 'Whether assessment was explicitly skipped. skip-assessment sets it true and the CLI exposes no reversal.'),
    field('playtest_request_id', 'string|null', 'read-only', 'Request that produced this recording, when available.'),
    field('requested_categories', 'string', 'read-only', 'Comma-separated category IDs requested for the tester audience.'),
    field('requested_orientation', 'string enum', 'read-only', 'Requested orientation: both, portrait, or landscape.'),
    field('requested_new_users_only', 'boolean', 'read-only', 'Whether the originating request targeted only new users.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the recording was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest recording update.'),
    field('archived_at', 'timestamp|null', 'read-only', 'UTC archive timestamp; null means the recording is active.'),
    field('version', 'game version relationship', 'read-only relationship', 'Recorded version expanded when included.', ['game_versions']),
    field('video_url', 'string', 'CLI-computed read-only', 'Google Cloud Storage URL of a completed WebM recording, included by list and get only when state is done or absent/null on legacy responses.'),
    field('metadata_json_url', 'string', 'CLI-computed read-only', 'Google Cloud Storage URL of completed recording metadata, included by list and get only when state is done or absent/null on legacy responses.')
  ],
  references: [
    { title: 'Poki Playtesting', url: 'https://sdk.poki.com/playtesting' }
  ]
}

export const playtestRequestsDocumentation: ResourceDocumentation = {
  command: 'playtest-requests',
  resource: 'playtest request',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally playtest_requests.'),
    field('id', 'string', 'read-only', 'Stable playtest-request ID.'),
    field('game_id', 'string', 'create-only', 'ID of the game being tested.'),
    field('version_id', 'string', 'create-only', 'ID of the game version being recorded.'),
    field('recordings', 'integer', 'create-only', 'Recordings not started yet. Set to the requested 1 through 10 at creation, then counted down as recruited players begin recording.'),
    ...['mobile', 'desktop', 'tablet'].flatMap(device => [
      field(`${device}_target`, 'integer', 'read-only', `Requested ${device} recordings.`),
      field(`${device}_remaining`, 'integer', 'computed read-only', `${device} recordings not started yet.`),
      field(`${device}_finished`, 'integer', 'computed read-only', `Completed ${device} recordings. Target minus finished includes unstarted and in-progress work.`)
    ]),
    field('device_categories', 'array<string>', 'create-only', 'Nonempty, distinct device selection: mobile, desktop, and/or tablet. --device-category any selects all three.'),
    field('categories', 'string', 'create-only', 'Comma-separated numeric category IDs for audience targeting; at most 512 characters including commas.'),
    field('orientation', 'string enum', 'create-only', 'Audience orientation: both, portrait, or landscape.'),
    field('new_users_only', 'boolean', 'create-only', 'Whether only users new to the game are eligible.'),
    field('normal_tile', 'boolean', 'create-only', 'Whether recruitment uses the normal game tile; requires a thumbnail.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the request was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest request update.'),
    field('version', 'game version relationship', 'read-only relationship', 'Requested version expanded when included.', ['game_versions'])
  ],
  references: [
    { title: 'Poki Playtesting', url: 'https://sdk.poki.com/playtesting' }
  ]
}

export const playerFitTestsDocumentation: ResourceDocumentation = {
  command: 'player-fit-tests',
  resource: 'Player Fit test',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally player_fit_tests.'),
    field('id', 'string', 'read-only', 'Stable Player Fit test ID.'),
    field('game_id', 'string', 'create-only', 'ID of the game being tested.'),
    field('version_id', 'string', 'create-only', 'ID of the tested game version.'),
    field('device_category', 'string enum', 'create-only', 'Device audience: any, desktop, or mobile. Mobile includes tablets; defaults to any.'),
    field('categories', 'string', 'create-only', 'Comma-separated numeric category IDs, with at most five categories and 512 characters including commas.'),
    field('category_only', 'boolean', 'create-only', 'Whether recruitment is restricted to the selected categories.'),
    field('orientation', 'string enum', 'create-only', 'Audience orientation: both, portrait, or landscape.'),
    field('countries', 'string', 'create-only', 'Comma-separated uppercase two-letter country codes; at most 512 characters including commas.'),
    field('target_gameplays', 'integer', 'create-only', 'Target sample size; the server defaults to 500 gameplays with a maximum of 10000, and the CLI always creates tests with 500.'),
    field('gameplays', 'integer', 'computed read-only', 'Number of testers who emitted a gameplay start.'),
    field('pageviews', 'integer', 'computed read-only', 'SDK-observed visits.'),
    field('started', 'integer', 'computed read-only', 'Number of gameplays with at least one whole second of recorded duration.'),
    field('engagement', 'number', 'computed read-only', 'Average duration of positive-duration sessions.'),
    field('median_engagement', 'number', 'computed read-only', 'Median recorded duration in seconds.'),
    field('durations', 'array<integer>', 'computed read-only', 'Sorted positive whole-second durations.'),
    field('fps_average', 'number', 'computed read-only', 'Average measured frames per second.'),
    field('fps_median', 'number', 'computed read-only', 'Median measured frames per second.'),
    field('fps_p95', 'number', 'computed read-only', 'Server-reported p95 frames-per-second statistic.'),
    field('upvotes', 'integer', 'computed read-only', 'Positive tester-feedback count.'),
    field('downvotes', 'integer', 'computed read-only', 'Negative tester-feedback count.'),
    field('normal_tile', 'boolean', 'read-only', 'Whether the test recruited through the normal game tile.'),
    field('stopped_at', 'timestamp|null', 'read-only', 'UTC time at which collection stopped; null while the test is still running.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the test was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest test update.'),
    field('status', 'string enum', 'computed read-only', 'Computed test status, never stored: running while the test has not stopped, completed when gameplays or started reaches the target, timed_out when the stopped test has no gameplays or started sessions after at least 4 hours, and stopped otherwise.'),
    field('version', 'game version relationship', 'read-only relationship', 'Tested version expanded when included.', ['game_versions'])
  ],
  references: [
    { title: 'Poki Player Fit', url: 'https://sdk.poki.com/player-fit' }
  ]
}

export const reviewsDocumentation: ResourceDocumentation = {
  command: 'reviews',
  resource: 'review',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally reviews.'),
    field('id', 'string', 'read-only', 'Stable review ID.'),
    field('developer_notes', 'string', 'editable', 'Developer notes for the reviewer, at most 65535 UTF-8 bytes; required when requesting a review and replaceable with reviews update.'),
    field('status', 'string enum', 'read-only', 'Review status: pending, approved, rejected, or closed. Reviews start pending, and status only changes from pending; any other transition returns 409. Approved, rejected, and closed are all terminal. Developers can close a pending review with reviews close; approval and rejection are handled by the Poki review workflow. The server also auto-closes a pending review when a newer review is created for the same game.'),
    field('queue_time', 'timestamp', 'computed read-only', 'UTC timestamp at which the review entered the queue, serialized as Unix seconds.'),
    field('seen_by_developer', 'boolean', 'editable', 'Whether the developer has acknowledged the review response; set it with reviews update --seen.'),
    field('report_submitted_at', 'timestamp|null', 'read-only', 'UTC time at which the review report was submitted, when the server provides one.'),
    field('personal_message', 'string', 'read-only', 'Reviewer message returned to the developer with a review decision.'),
    field('report_url', 'string', 'read-only', 'Review report URL returned to the developer when available.'),
    field('changelog_notes', 'object|null', 'read-only', 'Structured review changelog document when supplied by the endpoint. Exposed keys are status, model, engine, engine_tier, baseline_version_id, generated_at, changes, skip_reason, and failure_reason; each changes entry contains summary and confidence.'),
    field('created_by', 'user relationship', 'read-only relationship', 'Creating user expanded by the review endpoints.', ['users']),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the review was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest review update.'),
    field('version', 'game version relationship', 'read-only relationship', 'Reviewed version expanded when included, otherwise retained as a {type, id} identifier.', ['game_versions']),
    field('report_submitted_by', 'user relationship', 'read-only relationship', 'Report submitter expanded when included.', ['users'])
  ],
  references: [
    { title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' }
  ]
}

export const chatSuggestionsDocumentation: ResourceDocumentation = {
  command: 'chat-suggestions',
  resource: 'game_chat_suggestions',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type.'),
    field('id', 'string', 'read-only', 'Published suggestion ID.'),
    field('gameId', 'string|null', 'read-only', 'Game ID or null for a shared suggestion.'),
    field('translations', 'object', 'read-only', 'Text by language code (en, es, pt).'),
    field('yesterdayUses', 'integer', 'read-only', 'Uses in this game yesterday.'),
    field('last7DaysUses', 'integer', 'read-only', 'Uses in this game over the last seven days.'),
    field('createdAt', 'timestamp', 'read-only', 'Creation time in UTC.'),
    field('updatedAt', 'timestamp', 'read-only', 'Last update in UTC.')
  ],
  references: [{ title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' }]
}

export const chatSuggestionRequestsDocumentation: ResourceDocumentation = {
  command: 'chat-suggestion-requests',
  resource: 'game_chat_suggestion_requests',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type.'),
    field('id', 'string', 'read-only', 'Suggestion request ID.'),
    field('game_id', 'string', 'read-only', 'Game receiving the suggestions.'),
    field('status', 'string', 'read-only', 'Pending, approved or rejected. Approval may include only some sentences.'),
    field('sentences', 'array<object>', 'create-only', 'One to 100 entries with translations for en, es and pt. Responses may include excluded and the published suggestion_id for each entry.'),
    field('personal_message', 'string', 'read-only', 'Reason for rejection when supplied.'),
    field('game', 'game relationship', 'read-only', 'Game included on list responses.', ['games']),
    field('created_by', 'user relationship', 'read-only', 'Developer who requested the suggestions.', ['users']),
    field('reviewed_by', 'user relationship|null', 'read-only', 'Reviewer when available.', ['users']),
    field('created_at', 'timestamp', 'read-only', 'Submission time in UTC.'),
    field('updated_at', 'timestamp', 'read-only', 'Last update in UTC.')
  ],
  references: [{ title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' }]
}

export const gameChangeRequestsDocumentation: ResourceDocumentation = {
  command: 'game-change-requests',
  resource: 'game change request',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally game_change_requests.'),
    field('id', 'string', 'read-only', 'Stable game change request ID.'),
    field('game_id', 'string', 'read-only', 'ID of the game the request changes.'),
    field('status', 'string enum', 'read-only', 'Request status: pending, approved, rejected, or cancelled. Requests start pending; only the creating user can cancel, and only while the request is pending, with game-change-requests cancel. Approval and rejection are handled by the Poki review workflow, and a rejection always carries a personal_message explaining why. Approved, rejected, and cancelled are all terminal.'),
    field('title', 'string', 'create-only', 'Requested public game title, between 3 and 128 UTF-8 bytes.'),
    field('thumbnail', 'string', 'create-only', 'Standard base64-encoded requested thumbnail image with valid padding accepted on create (CR/LF line breaks are allowed); responses expose thumbnail_url instead.'),
    field('thumbnail_url', 'string|null', 'read-only', 'URL of the requested thumbnail, when the server supplies one.'),
    field('custom_content_security_policy', 'string', 'create-only', 'Requested custom Content Security Policy, at most 1024 characters and validated against backend CSP syntax; an empty string requests removal of the custom CSP.'),
    field('custom_content_security_policy_reasons', 'object', 'create-only', 'Map of CSP source to justification; each reason contains at most 200 characters.'),
    field('previous_title', 'string', 'read-only', 'Game title before the requested change.'),
    field('play_store_url', 'string|null', 'create-only', 'Requested Google Play URL, at most 2000 characters; empty string clears it, omission leaves it unchanged.'),
    field('apple_store_url', 'string|null', 'create-only', 'Requested Apple App Store URL, at most 2000 characters; empty string clears it, omission leaves it unchanged.'),
    field('steam_url', 'string|null', 'create-only', 'Requested Steam URL, at most 2000 characters; empty string clears it, omission leaves it unchanged.'),
    field('previous_play_store_url', 'string|null', 'read-only', 'Google Play URL before this change.'),
    field('previous_apple_store_url', 'string|null', 'read-only', 'Apple App Store URL before this change.'),
    field('previous_steam_url', 'string|null', 'read-only', 'Steam URL before this change.'),
    field('thumbnail_ab_test_id', 'string', 'create-only', 'Completed thumbnail A/B test whose winner should be used. Cannot be combined with other changes; the backend validates ownership, eligibility, and the winner.'),
    field('animated_thumbnail_upload_id', 'string', 'create-only', 'ID returned by animated-thumbnails upload. Submit separately from all other changes.'),
    field('animated_thumbnail_source', 'string', 'read-only', 'Source video path for the requested animation.'),
    field('animated_thumbnail_base', 'string', 'read-only', 'Base path for the processed animation.'),
    field('previous_animated_thumbnail_base', 'string', 'read-only', 'Base path of the previous animation.'),
    field('previous_thumbnail_url', 'string|null', 'read-only', 'Thumbnail URL before the requested change.'),
    field('previous_custom_content_security_policy', 'string|null', 'read-only', 'Custom Content Security Policy before the requested change.'),
    field('custom_content_security_policy_recommendation', 'string', 'read-only', 'Server-generated recommendation for the requested Content Security Policy.'),
    field('personal_message', 'string', 'read-only', 'Reviewer message returned to the developer with a decision.'),
    field('created_by', 'user relationship', 'read-only relationship', 'Creating user expanded by the list endpoint; only this user can cancel a pending request.', ['users']),
    field('reviewed_by', 'user relationship|null', 'read-only relationship', 'Reviewing user expanded when the server supplies one.', ['users']),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the request was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest request update.'),
    field('game', 'game relationship', 'read-only relationship', 'Parent game expanded when included, otherwise retained as a {type, id} identifier.', ['games'])
  ],
  references: [
    { title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' },
    { title: 'Game Thumbnails', url: 'https://sdk.poki.com/game-thumbnail' }
  ]
}

export const gameEventsDocumentation: ResourceDocumentation = {
  command: 'game-events',
  resource: 'game event definition',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally game_events.'),
    field('id', 'string', 'read-only', 'Stable game event definition ID.'),
    field('game_id', 'string', 'read-only', 'ID of the game that owns the event definition.'),
    field('category', 'string', 'create-only', "Frontend Category; backend and CLI field category; 1 through 64 UTF-8 bytes after numeric normalization and no '/' or '^'."),
    field('action', 'string', 'create-only', "Frontend What; legacy backend and CLI field action; 1 through 64 UTF-8 bytes after numeric normalization and no '/' or '^'."),
    field('label', 'string', 'create-only', "Frontend Action; legacy backend and CLI field label; at most 64 UTF-8 bytes after numeric normalization and no '/' or '^'."),
    field('description', 'string', 'editable', 'Current developer-written measurement description, at most 10000 UTF-8 bytes; required on create. Document reporting frequency, measurement window, eligibility, units or buckets, intended denominator, and known exclusions. Free text is accepted; descriptions are shared across versions and do not establish historical behavior.'),
    field('enabled', 'boolean', 'editable', 'Whether analytics exposes the event; the backend creates event definitions with enabled true.'),
    field('include_in_funnel', 'boolean', 'editable', 'Whether funnels may select the event; the backend includes only the first ten event definitions per game in funnels by default.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the event definition was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest event definition update.')
  ],
  references: [
    { title: 'Poki Game Events', url: 'https://sdk.poki.com/game-events' }
  ]
}

export const gameEventFunnelsDocumentation: ResourceDocumentation = {
  command: 'game-event-funnels',
  resource: 'game-event funnel',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally game_event_funnels.'),
    field('id', 'string', 'read-only', 'Stable funnel ID.'),
    field('game_id', 'string', 'read-only', 'ID of the game that owns the funnel.'),
    field('team_id', 'string', 'read-only', 'ID of the team that owns the funnel.'),
    field('title', 'string', 'editable', 'Funnel title, between 1 and 128 UTF-8 bytes.'),
    field('events', 'array<string>', 'editable', "Ordered list of 1 through 50 event keys from dbt_p4d_game_events_funnel_v2.event. Each key is encoded in frontend order as Category^What^Action from backend fields category^action^label, with '^' reserved as the separator; use the analytics value verbatim. Updates replace the complete list."),
    field('created_by_id', 'string', 'read-only', 'ID of the user who created the funnel.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the funnel was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest funnel update.'),
    field('game', 'game relationship', 'read-only relationship', 'Owning game expanded when included.', ['games']),
    field('team', 'team relationship', 'read-only relationship', 'Owning team expanded when included.', ['teams']),
    field('created_by', 'user relationship', 'read-only relationship', 'Creating user expanded when included.', ['users'])
  ],
  references: [
    { title: 'Poki Game Events', url: 'https://sdk.poki.com/game-events' }
  ]
}

export const playerFeedbackQuestionsDocumentation: ResourceDocumentation = {
  command: 'player-feedback-questions',
  resource: 'player feedback question',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally player_feedback_questions.'),
    field('id', 'string', 'read-only', 'Stable player feedback question ID.'),
    field('game_id', 'string', 'read-only', 'ID of the game whose feedback is analyzed.'),
    field('team_id', 'string', 'read-only', 'Owning team ID supplied by the endpoint.'),
    field('created_by_id', 'string', 'read-only', 'ID of the user who created the question.'),
    field('question', 'string', 'create-only', 'Natural-language question to answer, between 1 and 10000 UTF-8 bytes.'),
    field('status', 'string enum', 'computed read-only', 'Asynchronous generation status: pending, processing, completed, or failed.'),
    field('start_date', 'integer', 'create-only', 'Inclusive UTC start date stored as Unix seconds; the CLI accepts YYYY-MM-DD dates from 1000-01-01 through 9999-12-31, or integer Unix seconds from 0 through 253402300799.'),
    field('end_date', 'integer', 'create-only', 'Inclusive UTC end date with the same accepted range as start_date; must not precede start_date.'),
    field('feedback_message_types', 'array<string>', 'create-only', 'Analyzed feedback types: one or more of thumbs_up, thumbs_down, and bugreport, the exhaustive set enforced at ingestion; no other values exist.'),
    field('feedback_count', 'integer', 'computed read-only', 'Server-reported number of feedback messages covered by the question.'),
    field('response', 'string|null', 'computed read-only', 'Generated answer when status is completed.'),
    field('error', 'string|null', 'read-only', 'Server-reported generation error, when generation failed.'),
    field('model', 'string|null', 'computed read-only', 'Model identifier used to generate the response, when supplied.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the question was created.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest question update.'),
    field('game', 'game relationship', 'read-only relationship', 'Analyzed game expanded when included.', ['games']),
    field('team', 'team relationship', 'read-only relationship', 'Owning team expanded when included.', ['teams']),
    field('created_by', 'user relationship', 'read-only relationship', 'Creating user expanded when included.', ['users'])
  ],
  references: [
    { title: 'Poki for Developers', url: 'https://sdk.poki.com/p4d' }
  ]
}

export const netlibLobbiesDocumentation: ResourceDocumentation = {
  command: 'netlib-lobbies',
  resource: 'Netlib lobby',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type; normally lobbies.'),
    field('id', 'string', 'read-only', 'Stable response ID formed from the game ID and lobby code.'),
    field('code', 'string', 'read-only', 'Lobby code. Private lobby codes are sensitive connection credentials and should not be published.'),
    field('peer_count', 'integer', 'computed read-only', 'Number of peer records associated with the lobby, including disconnected ghosts.'),
    field('ghosts', 'integer', 'computed read-only', 'Disconnected peers not yet cleaned up; subtract from peer_count for the currently connected peer count.'),
    field('max_players', 'integer', 'read-only', 'Configured maximum number of players.'),
    field('public', 'boolean', 'read-only', 'Whether the lobby is public.'),
    field('has_password', 'boolean', 'computed read-only', 'Whether the lobby requires a password; the password itself is never returned.'),
    field('custom_data', 'JSON value|null', 'read-only', 'Game-defined lobby metadata. Its type and shape are controlled by the game and may differ between lobbies.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC server timestamp of the latest lobby update.'),
    field('created_at', 'timestamp', 'read-only', 'UTC server timestamp at which the lobby was created.')
  ],
  references: [
    { title: 'Poki game development tools', url: 'https://sdk.poki.com/guide/game-dev-tools' }
  ]
}

export const mediaKitDocumentation: ResourceDocumentation = {
  command: 'media-kit',
  resource: 'Media Kit asset',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type: marketing_assets.'),
    field('id', 'string', 'read-only', 'Stable asset ID.'),
    field('game_id', 'string', 'read-only', 'Game that owns this asset.'),
    field('asset_type', 'string enum', 'read-only', 'Asset category, mapped from the backend attributes.type field.'),
    field('status', 'string enum', 'read-only', 'Processing state: uploading, ready, or error.'),
    field('error', 'string', 'read-only', 'Processing failure reason, when present.'),
    field('filename', 'string', 'read-only', 'Original filename.'),
    field('content_type', 'string', 'read-only', 'File MIME type.'),
    field('size', 'integer', 'read-only', 'File size in bytes.'),
    field('width', 'integer|null', 'read-only', 'Image or video width in pixels, when present.'),
    field('height', 'integer|null', 'read-only', 'Image or video height in pixels, when present.'),
    field('created_by_id', 'string|null', 'read-only', 'Uploader ID, when present.'),
    field('game', 'game relationship', 'read-only relationship', 'Owning game, when included.', ['games']),
    field('created_at', 'timestamp', 'read-only', 'UTC creation timestamp.'),
    field('updated_at', 'timestamp', 'read-only', 'UTC last update timestamp.')
  ],
  references: [{ title: 'Media Kit asset guidelines', url: 'https://poki.notion.site/Media-Kit-Assets-copy-3b51670376c380e1982dea81a6097f9d' }]
}

export const gameABTestsDocumentation: ResourceDocumentation = {
  command: 'game-ab-tests',
  resource: 'ab_tests',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type.'),
    field('id', 'string', 'read-only', 'A/B test ID.'),
    field('game_id', 'string', 'read-only', 'Owning game ID, selected with --game.'),
    field('game', 'games relationship|null', 'read-only', 'Related game.', ['games']),
    field('name', 'string', 'editable', 'Test name; 3-128 UTF-8 bytes.'),
    field('description', 'string', 'editable', 'Test description.'),
    field('version_a_description', 'string|null', 'editable', 'Version a description.'),
    field('version_b_description', 'string|null', 'editable', 'Version b description.'),
    field('control_variant', 'string|null', 'read-only', 'Variant matching the pre-test public version: a, b, or null.'),
    field('version_a_id', 'string', 'create-only', 'Processed version used as variant A; immutable after creation.'),
    field('version_b_id', 'string', 'create-only', 'Processed version used as variant B; immutable after creation.'),
    field('version_a', 'game_versions relationship|null', 'read-only', 'Related version a.', ['game_versions']),
    field('version_b', 'game_versions relationship|null', 'read-only', 'Related version b.', ['game_versions']),
    field('device', 'string|null', 'create-only', 'Optional desktop, mobile, or tablet restriction; null means all devices.'),
    field('status', 'string', 'read-only', 'draft, active, pending (awaiting results), canceled, or done. Both active and pending tests can be stopped.'),
    field('version_a_weight', 'integer', 'read-only', 'Traffic percentage allocated to variant A.'),
    field('version_b_weight', 'integer', 'read-only', 'Traffic percentage allocated to variant B.'),
    field('public_version_id', 'string|null', 'read-only', 'Public version restored when the experiment is stopped.'),
    field('target_sample_size', 'integer', 'editable', 'Target samples per variant; zero uses the server default on creation.'),
    field('estimated_daily_users', 'integer', 'read-only', 'Estimated daily users.'),
    field('estimated_duration_days', 'integer', 'read-only', 'Estimated duration days.'),
    field('version_a_sample_count', 'integer', 'read-only', 'Version a sample count.'),
    field('version_a_avg_playtime_minutes', 'number', 'read-only', 'Version a avg playtime minutes.'),
    field('version_a_video_imps_per_minute', 'number', 'read-only', 'Version a video imps per minute.'),
    field('version_a_video_imps_per_user', 'number', 'read-only', 'Version a video imps per user.'),
    field('version_a_monetization_potential', 'number', 'read-only', 'Version a monetization potential.'),
    field('version_b_sample_count', 'integer', 'read-only', 'Version b sample count.'),
    field('version_b_avg_playtime_minutes', 'number', 'read-only', 'Version b avg playtime minutes.'),
    field('version_b_video_imps_per_minute', 'number', 'read-only', 'Version b video imps per minute.'),
    field('version_b_video_imps_per_user', 'number', 'read-only', 'Version b video imps per user.'),
    field('version_b_monetization_potential', 'number', 'read-only', 'Version b monetization potential.'),
    field('playtime_result', 'string', 'read-only', 'Playtime result.'),
    field('video_imps_per_min_result', 'string', 'read-only', 'Video imps per min result.'),
    field('video_imps_per_user_result', 'string', 'read-only', 'Video imps per user result.'),
    field('result_headline', 'string', 'read-only', 'Result headline.'),
    field('result_summary', 'string', 'read-only', 'Result summary.'),
    field('result_recommendation', 'string', 'read-only', 'Result recommendation.'),
    field('created_by_id', 'string', 'read-only', 'Created by id.'),
    field('created_by', 'users relationship|null', 'read-only', 'Related created by.', ['users']),
    field('started_at', 'timestamp|null', 'read-only', 'Started at as Unix seconds in UTC.'),
    field('stopped_at', 'timestamp|null', 'read-only', 'Stopped at as Unix seconds in UTC.'),
    field('stopped_by_id', 'string|null', 'read-only', 'Stopped by id.'),
    field('stopped_by', 'users relationship|null', 'read-only', 'Related stopped by.', ['users']),
    field('canceled_by_id', 'string|null', 'read-only', 'Canceled by id.'),
    field('canceled_by', 'users relationship|null', 'read-only', 'Related canceled by.', ['users']),
    field('created_at', 'timestamp', 'read-only', 'Created at as Unix seconds in UTC.'),
    field('updated_at', 'timestamp', 'read-only', 'Updated at as Unix seconds in UTC.')
  ],
  references: []
}

export const thumbnailABTestsDocumentation: ResourceDocumentation = {
  command: 'thumbnail-ab-tests',
  resource: 'game_thumbnail_ab_tests',
  fields: [
    field('type', 'string', 'read-only', 'JSON:API resource type.'),
    field('id', 'string', 'read-only', 'A/B test ID.'),
    field('game_id', 'string', 'read-only', 'Owning game ID, selected with --game.'),
    field('game', 'games relationship|null', 'read-only', 'Related game.', ['games']),
    field('name', 'string', 'editable', 'Test name; 3-128 UTF-8 bytes.'),
    field('description', 'string', 'editable', 'Test description.'),
    field('status', 'string', 'read-only', 'draft, active, pending (awaiting results), canceled, or done. Both active and pending tests can be stopped.'),
    field('thumbnail_a_url', 'string', 'read-only', 'Thumbnail a url.'),
    field('thumbnail_b', 'string', 'create-only', 'Input-only standard base64 image for variant B, at most 10 MiB decoded; --thumbnail-file encodes a local file.'),
    field('thumbnail_b_url', 'string', 'read-only', 'Thumbnail b url.'),
    field('target_sample_size', 'integer', 'editable', 'Target samples per variant; zero uses the server default on creation.'),
    field('target_sample_type', 'string', 'editable', 'views or clicks; defaults to clicks when creating a thumbnail test.'),
    field('thumbnail_a_views', 'integer', 'read-only', 'Thumbnail a views.'),
    field('thumbnail_a_clicks', 'integer', 'read-only', 'Thumbnail a clicks.'),
    field('thumbnail_a_playtime_seconds', 'number', 'read-only', 'Thumbnail a playtime seconds.'),
    field('thumbnail_b_views', 'integer', 'read-only', 'Thumbnail b views.'),
    field('thumbnail_b_clicks', 'integer', 'read-only', 'Thumbnail b clicks.'),
    field('thumbnail_b_playtime_seconds', 'number', 'read-only', 'Thumbnail b playtime seconds.'),
    field('thumbnail_a_c2p', 'number', 'read-only', 'Percentage of exposed variant A users who played, from 0 to 100.'),
    field('thumbnail_b_c2p', 'number', 'read-only', 'Percentage of exposed variant B users who played, from 0 to 100.'),
    field('ctr_result', 'string', 'read-only', 'Ctr result.'),
    field('playtime_result', 'string', 'read-only', 'Playtime result.'),
    field('c2p_result', 'string', 'read-only', 'C2p result.'),
    field('result', 'string', 'read-only', 'Overall result: pending, a, b, or inconclusive.'),
    field('result_text', 'string', 'read-only', 'Backend explanation of the thumbnail test result.'),
    field('created_by_id', 'string', 'read-only', 'Created by id.'),
    field('created_by', 'users relationship|null', 'read-only', 'Related created by.', ['users']),
    field('started_at', 'timestamp|null', 'read-only', 'Started at as Unix seconds in UTC.'),
    field('stopped_at', 'timestamp|null', 'read-only', 'Stopped at as Unix seconds in UTC.'),
    field('stopped_by_id', 'string|null', 'read-only', 'Stopped by id.'),
    field('stopped_by', 'users relationship|null', 'read-only', 'Related stopped by.', ['users']),
    field('canceled_by_id', 'string|null', 'read-only', 'Canceled by id.'),
    field('canceled_by', 'users relationship|null', 'read-only', 'Related canceled by.', ['users']),
    field('created_at', 'timestamp', 'read-only', 'Created at as Unix seconds in UTC.'),
    field('updated_at', 'timestamp', 'read-only', 'Updated at as Unix seconds in UTC.')
  ],
  references: []
}

export const resourceDocumentationRegistry = [
  { kind: 'game-ab-tests', apiType: 'ab_tests', documentation: gameABTestsDocumentation },
  { kind: 'thumbnail-ab-tests', apiType: 'game_thumbnail_ab_tests', documentation: thumbnailABTestsDocumentation },
  { kind: 'media-kit', apiType: 'marketing_assets', documentation: mediaKitDocumentation },
  { kind: 'games', apiType: 'games', documentation: gamesDocumentation },
  { kind: 'versions', apiType: 'game_versions', documentation: versionsDocumentation },
  { kind: 'version-activations', apiType: 'game_version_activations', documentation: versionActivationsDocumentation },
  { kind: 'playtests', apiType: 'playtest_recordings', documentation: playtestsDocumentation },
  { kind: 'playtest-requests', apiType: 'playtest_requests', documentation: playtestRequestsDocumentation },
  { kind: 'player-fit-tests', apiType: 'player_fit_tests', documentation: playerFitTestsDocumentation },
  { kind: 'reviews', apiType: 'reviews', documentation: reviewsDocumentation },
  { kind: 'chat-suggestions', apiType: 'game_chat_suggestions', documentation: chatSuggestionsDocumentation },
  { kind: 'chat-suggestion-requests', apiType: 'game_chat_suggestion_requests', documentation: chatSuggestionRequestsDocumentation },
  { kind: 'game-change-requests', apiType: 'game_change_requests', documentation: gameChangeRequestsDocumentation },
  { kind: 'game-events', apiType: 'game_events', documentation: gameEventsDocumentation },
  { kind: 'game-event-funnels', apiType: 'game_event_funnels', documentation: gameEventFunnelsDocumentation },
  { kind: 'player-feedback-questions', apiType: 'player_feedback_questions', documentation: playerFeedbackQuestionsDocumentation },
  { kind: 'netlib-lobbies', apiType: 'lobbies', documentation: netlibLobbiesDocumentation }
] as const satisfies ReadonlyArray<{
  kind: string
  apiType: string
  documentation: ResourceDocumentation
}>

export type DocumentedResourceKind = typeof resourceDocumentationRegistry[number]['kind']

export const resourceDocumentations: readonly ResourceDocumentation[] = resourceDocumentationRegistry
  .map(({ documentation }) => documentation)

function fieldType (type: string): { type: string, nullable: boolean } {
  return type.endsWith('|null')
    ? { type: type.slice(0, -'|null'.length), nullable: true }
    : { type, nullable: false }
}

function mutability (access: string): ResourceFieldMutability {
  if (access.includes('computed')) return 'computed'
  if (access.includes('create-only')) return 'create_only'
  if (access.includes('editable')) return 'editable'
  return 'read_only'
}

export function resourceFieldIndex (documentation: ResourceDocumentation): ResourceFieldIndexEntry[] {
  return documentation.fields.map(field => {
    const normalizedType = fieldType(field.type)
    return {
      name: field.name,
      type: normalizedType.type,
      nullable: normalizedType.nullable,
      mutability: mutability(field.access),
      relationship: (field.relationshipApiTypes?.length ?? 0) > 0,
      source: field.access.includes('CLI-') ? 'cli' : 'api',
      ...(normalizedType.type === 'timestamp' ? { encoding: 'unix_seconds' as const } : {}),
      summary: field.description
    }
  })
}

export function resourceFieldDetails (
  documentation: ResourceDocumentation,
  fieldName: string
): (ResourceFieldIndexEntry & {
    details: string
    enum_values?: string[]
    unit?: string
    time_zone?: string
    input_behavior?: string
    interpretation?: string
    references: Array<{ title: string, url: string }>
  }) | undefined {
  const index = resourceFieldIndex(documentation).find(field => field.name === fieldName)
  if (index === undefined) return undefined
  const original = documentation.fields.find(field => field.name === fieldName)
  if (original === undefined) return undefined
  return {
    ...index,
    details: original.description,
    ...(index.type === 'timestamp' ? { time_zone: RESOURCE_API_TIME_ZONE } : {}),
    ...supplementalDetails[`${documentation.command}.${fieldName}`],
    references: documentation.references
  }
}
