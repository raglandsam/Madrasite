import type { IssueLocation } from './issueTypes'

/** Maximum acceptable accuracy radius (meters) for browser geolocation fixes. */
export const MAX_BROWSER_LOCATION_ACCURACY_METERS = 2000

export type LocationStatus =
  | 'idle'
  | 'requesting'
  | 'ready'
  | 'outside_gcc'
  | 'imprecise'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'insecure_context'
  | 'unsupported'
  | 'error'

export type LocationMessages = {
  requesting: string
  locationReady: string
  locationOutsideGcc: string
  locationImprecise: string
  locationDenied: string
  locationUnavailable: string
  locationTimeout: string
  locationInsecureContext: string
  locationUnsupported: string
  locationErrorFallback: string
  locationRequired: string
  pinning: string
}

export type ResolvedLocationBanner = {
  message: string
  isWarning: boolean
  isOutsideGcc: boolean
}

export function isBrowserLocationAccurate(accuracy: number | null): boolean {
  return accuracy !== null && Number.isFinite(accuracy) && accuracy <= MAX_BROWSER_LOCATION_ACCURACY_METERS
}

export function transitionLocationStatusForPinMode(
  currentStatus: LocationStatus,
  enteringPinMode: boolean,
): LocationStatus {
  if (enteringPinMode && currentStatus === 'requesting') {
    return 'idle'
  }
  return currentStatus
}

export function shouldShowLocationRequiredHint({
  status,
  location,
  isLocationEligible,
  pinMode,
}: {
  status: LocationStatus
  location: IssueLocation | null
  isLocationEligible: boolean
  pinMode: boolean
}): boolean {
  if (pinMode || status === 'requesting') return false
  return !location || !isLocationEligible
}

export function resolveLocationBanner({
  status,
  location,
  isLocationEligible,
  pinMode,
  messages,
}: {
  status: LocationStatus
  location: IssueLocation | null
  isLocationEligible: boolean
  pinMode: boolean
  messages: LocationMessages
}): ResolvedLocationBanner {
  const isOutsideGcc = Boolean(location) && !isLocationEligible

  if (pinMode) {
    return {
      message: messages.pinning,
      isWarning: false,
      isOutsideGcc,
    }
  }

  if (status === 'requesting') {
    return {
      message: messages.requesting,
      isWarning: false,
      isOutsideGcc,
    }
  }

  if (isOutsideGcc) {
    return {
      message: messages.locationOutsideGcc,
      isWarning: true,
      isOutsideGcc: true,
    }
  }

  if (location) {
    return {
      message: messages.locationReady,
      isWarning: false,
      isOutsideGcc: false,
    }
  }

  const fallbackMessages: Record<Exclude<LocationStatus, 'requesting'>, string> = {
    idle: messages.locationRequired,
    ready: messages.locationReady,
    outside_gcc: messages.locationOutsideGcc,
    imprecise: messages.locationImprecise,
    denied: messages.locationDenied,
    unavailable: messages.locationUnavailable,
    timeout: messages.locationTimeout,
    insecure_context: messages.locationInsecureContext,
    unsupported: messages.locationUnsupported,
    error: messages.locationErrorFallback,
  }

  return {
    message: fallbackMessages[status],
    isWarning: status !== 'idle' && status !== 'ready',
    isOutsideGcc: false,
  }
}
