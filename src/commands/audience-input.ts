import { inputError } from '../errors'
import { asStrings } from './common'

export const deviceCategories = ['any', 'desktop', 'mobile'] as const
export const playtestDeviceCategories = ['mobile', 'desktop', 'tablet'] as const
export const audienceOrientations = ['both', 'portrait', 'landscape'] as const

interface AudienceInputOptions {
  multipleDevices?: boolean
}

export function audienceInputFromFlags (
  argv: Record<string, unknown>,
  options: AudienceInputOptions = {}
): Record<string, unknown> {
  const data: Record<string, unknown> = {}
  if (argv.deviceCategory !== undefined) {
    if (options.multipleDevices === true) {
      data.device_categories = argv.deviceCategory === 'any' ? [...playtestDeviceCategories] : asStrings(argv.deviceCategory)
    } else {
      data.device_category = argv.deviceCategory
    }
  }
  if (argv.orientation !== undefined) data.orientation = argv.orientation
  return data
}

export function applyAudienceInputDefaults (data: Record<string, unknown>, options: AudienceInputOptions = {}): void {
  if (options.multipleDevices === true) {
    data.device_categories ??= [...playtestDeviceCategories]
  } else {
    data.device_category ??= 'any'
  }
  data.orientation ??= 'both'
}

export function validateAudienceInput (
  data: Record<string, unknown>,
  options: AudienceInputOptions = {}
): void {
  if (options.multipleDevices === true) {
    if (!Array.isArray(data.device_categories) || data.device_categories.length === 0 ||
        data.device_categories.some(device => !playtestDeviceCategories.includes(device)) ||
        new Set(data.device_categories).size !== data.device_categories.length) {
      throw inputError('device_categories must be a nonempty, distinct array of mobile, desktop, and tablet.')
    }
  } else if (typeof data.device_category !== 'string' || !deviceCategories.includes(data.device_category as typeof deviceCategories[number])) {
    throw inputError('device_category must be any, desktop, or mobile.')
  }
  if (typeof data.orientation !== 'string' || !audienceOrientations.includes(data.orientation as typeof audienceOrientations[number])) {
    throw inputError('orientation must be both, portrait, or landscape.')
  }
}
