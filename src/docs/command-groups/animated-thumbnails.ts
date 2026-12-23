import type { CommandSpecBuilder } from './types'

export function addAnimatedThumbnailCommandSpecs ({ apiAction, example, gameOption, group, option, requestOptions, uploadMutationOptions }: CommandSpecBuilder): void {
  const path = '/games/:gameID/animated_thumbnail'
  group('animated-thumbnails', 'Inspect and upload thumbnail videos.')
  apiAction(['animated-thumbnails', 'get'], 'Read the current animation and pending upload.', { method: 'GET', path, contacts_api: true }, ['can_read_owned_game_change_requests'], {
    options: [gameOption, ...requestOptions],
    behavior: [
      'base is empty when there is no current animation. A pending upload shows its filename. submitted means processing was requested. If failed, upload a replacement.',
      'Use game-change-requests cancel with change_request_id when available. After processing, check game-change-requests list for pending review or base for an applied change.'
    ],
    output: { shape: '{data: {base, upload?: {filename, submitted?, failed?, change_request_id?}}}' }
  })
  apiAction(['animated-thumbnails', 'upload'], 'Upload a video for a separate change request.', {
    method: 'MULTIPLE', path: [`POST ${path}/uploads`, 'PUT video to the signed URL without API credentials'], contacts_api: true
  }, ['can_create_owned_game_change_requests'], {
    options: [gameOption, option('--file', 'path', 'Nonempty MP4, MOV, WebM, MKV or AVI video up to 100 MiB.', { required: true }), ...uploadMutationOptions.filter(value => value.name !== '--raw')],
    risk: 'destructive',
    destructive: true,
    non_atomic: true,
    missing_input: '--file',
    behavior: [
      'Use --yes to upload. Dry-run checks the local file and previews the upload request without sending video bytes.',
      'Save animated_thumbnail_upload_id from the result. Submit it separately using poki game-change-requests create --animated-thumbnail-upload-id ID. Status reads do not return the upload ID.'
    ],
    side_effects: ['Starting an upload replaces any unsubmitted video even if the file transfer fails. A submitted video or pending animation review blocks replacement.'],
    output: { shape: '{data: {game_id, animated_thumbnail_upload_id, filename}}' },
    examples: [example('poki animated-thumbnails upload --file trailer.mp4 --dry-run', 'Check a video before replacing an upload.')]
  })
}
