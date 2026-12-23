import { constants, openAsBlob } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import type { Argv } from 'yargs'

import { ApiClient } from '../api'
import { CliError, inputError } from '../errors'
import { isRecord } from '../json'
import { getProjectGameId } from '../project'
import { DEFAULT_UPLOAD_TIMEOUT_MS } from '../timeouts'
import {
  gamePath, mutationPreview, render, requestTimeout, requireConfirmation,
  withDefaultGameOption, withFormatOption, withMutationOptions, withRequestOptions, withTimeoutOption
} from './common'

function thumbnailStatus (body: unknown): Record<string, unknown> {
  if (isRecord(body) && typeof body.base === 'string') {
    const upload = body.upload
    if (upload === undefined) return { base: body.base }
    if (isRecord(upload) && typeof upload.filename === 'string' && upload.filename !== '' &&
      (upload.change_request_id === undefined || typeof upload.change_request_id === 'string') &&
      (upload.submitted === undefined || typeof upload.submitted === 'boolean') &&
      (upload.failed === undefined || typeof upload.failed === 'boolean')) {
      const fields = ['filename', 'change_request_id', 'submitted', 'failed']
      return { base: body.base, upload: Object.fromEntries(Object.entries(upload).filter(([name]) => fields.includes(name))) }
    }
  }
  throw new CliError('INVALID_API_RESPONSE', 'Invalid animated thumbnail status.', 5)
}

async function videoFile (path: string): Promise<Blob> {
  if (!['.mp4', '.mov', '.webm', '.mkv', '.avi'].includes(extname(path).toLowerCase()) || /[\r\n]/.test(basename(path))) {
    throw inputError('Choose an MP4, MOV, WebM, MKV or AVI video.')
  }
  try {
    await access(path, constants.R_OK)
    if ((await stat(path)).isFile()) {
      const file = await openAsBlob(path)
      if (file.size > 0 && file.size <= 100 * 1024 * 1024) return file
    }
  } catch {
    // Report the same input error for missing and unreadable files.
  }
  throw inputError('Choose a readable, nonempty video file of at most 100 MiB.')
}

async function upload (api: ApiClient, argv: Record<string, unknown>): Promise<void> {
  requireConfirmation(argv, 'Replacing an animated thumbnail upload')
  const file = await videoFile(String(argv.file))
  const path = gamePath(argv.game, 'animated_thumbnail', 'uploads')
  const body = { source_filename: basename(String(argv.file)), source_filesize: file.size }
  if (mutationPreview('POST', path, body, argv, {
    destructive: true,
    nonAtomic: true,
    sideEffects: ['Replaces any unsubmitted upload before sending the video by signed PUT. Submit the returned ID separately.']
  })) return
  const timeoutMs = requestTimeout(argv) ?? api.uploadTimeoutMs
  const { body: ticket, status } = await api.request({ method: 'POST', path, body, accept: 'application/json', contentType: 'application/json', timeoutMs })
  if (status !== 201 || !isRecord(ticket) || typeof ticket.id !== 'string' || ticket.id.trim() === '' ||
    typeof ticket.upload_url !== 'string' || typeof ticket.content_type !== 'string' || !ticket.content_type.startsWith('video/') ||
    !Number.isSafeInteger(ticket.max_filesize) || Number(ticket.max_filesize) < file.size) {
    throw new CliError('INVALID_API_RESPONSE', 'Invalid animated thumbnail upload instructions.', 5, {
      hint: 'The previous upload may have been replaced. Inspect poki animated-thumbnails get.'
    })
  }
  await api.uploadExternal(ticket.upload_url, file, ticket.content_type, timeoutMs)
  render({ data: { game_id: argv.game, animated_thumbnail_upload_id: ticket.id, filename: body.source_filename } }, argv)
}

export function registerAnimatedThumbnailCommands (yargs: Argv, api: ApiClient): Argv {
  const project = getProjectGameId()
  return yargs.command('animated-thumbnails', 'Inspect and upload animated game thumbnails', group => group
    .command('get', 'Inspect the current animation and pending upload', get => withDefaultGameOption(withRequestOptions(get), project), async argv => {
      const { body } = await api.request({ path: gamePath(argv.game, 'animated_thumbnail'), accept: 'application/json', timeoutMs: requestTimeout(argv) })
      render({ data: thumbnailStatus(body) }, argv)
    })
    .command('upload', 'Upload a video for a separate game change request', command => withDefaultGameOption(
      withMutationOptions(withTimeoutOption(withFormatOption(command), DEFAULT_UPLOAD_TIMEOUT_MS), { destructive: true, nonAtomic: true }), project)
      .option('file', { describe: 'Thumbnail video up to 100 MiB', type: 'string', demandOption: true }), async argv => await upload(api, argv))
    .demandCommand(1, 'Choose animated-thumbnails get or upload.'), () => {})
}
