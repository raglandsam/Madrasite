import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  isBrowserLocationAccurate,
  MAX_BROWSER_LOCATION_ACCURACY_METERS,
  resolveLocationBanner,
  shouldShowLocationRequiredHint,
  transitionLocationStatusForPinMode,
} from '../src/features/issues/issueLocationState.ts'
import { ISSUE_STRINGS } from '../src/features/issues/issueStrings.ts'

const messages = ISSUE_STRINGS.en

test('resolveLocationBanner persists outside-GCC warning for both GPS and manual pins', () => {
  const outsideGps = resolveLocationBanner({
    status: 'outside_gcc',
    location: { longitude: 80.12, latitude: 12.92, accuracy: 25 },
    isLocationEligible: false,
    pinMode: false,
    messages,
  })
  assert.deepEqual(outsideGps, {
    message: messages.locationOutsideGcc,
    isWarning: true,
    isOutsideGcc: true,
  })

  const outsideManualPin = resolveLocationBanner({
    status: 'ready',
    location: { longitude: 80.42, latitude: 13.03, accuracy: null },
    isLocationEligible: false,
    pinMode: false,
    messages,
  })
  assert.deepEqual(outsideManualPin, {
    message: messages.locationOutsideGcc,
    isWarning: true,
    isOutsideGcc: true,
  })
})

test('resolveLocationBanner persists geolocation errors including imprecise network fixes', () => {
  for (const [status, expectedMessage] of [
    ['imprecise', messages.locationImprecise],
    ['denied', messages.locationDenied],
    ['unavailable', messages.locationUnavailable],
    ['timeout', messages.locationTimeout],
    ['insecure_context', messages.locationInsecureContext],
    ['unsupported', messages.locationUnsupported],
    ['error', messages.locationErrorFallback],
  ] as const) {
    const resolved = resolveLocationBanner({
      status,
      location: null,
      isLocationEligible: false,
      pinMode: false,
      messages,
    })
    assert.deepEqual(resolved, {
      message: expectedMessage,
      isWarning: true,
      isOutsideGcc: false,
    })
  }
})

test('isBrowserLocationAccurate accepts <= 2 km fixes and rejects imprecise or missing accuracy', () => {
  assert.equal(isBrowserLocationAccurate(25), true)
  assert.equal(isBrowserLocationAccurate(MAX_BROWSER_LOCATION_ACCURACY_METERS), true)
  assert.equal(isBrowserLocationAccurate(MAX_BROWSER_LOCATION_ACCURACY_METERS + 1), false)
  assert.equal(isBrowserLocationAccurate(15000), false)
  assert.equal(isBrowserLocationAccurate(null), false)
  assert.equal(isBrowserLocationAccurate(Number.NaN), false)
})

test('shouldShowLocationRequiredHint hides bottom hint while requesting or pinning to prevent transient flicker', () => {
  assert.equal(
    shouldShowLocationRequiredHint({
      status: 'requesting',
      location: null,
      isLocationEligible: false,
      pinMode: false,
    }),
    false,
  )
  assert.equal(
    shouldShowLocationRequiredHint({
      status: 'denied',
      location: null,
      isLocationEligible: false,
      pinMode: true,
    }),
    false,
  )
  assert.equal(
    shouldShowLocationRequiredHint({
      status: 'imprecise',
      location: null,
      isLocationEligible: false,
      pinMode: false,
    }),
    true,
  )
  assert.equal(
    shouldShowLocationRequiredHint({
      status: 'ready',
      location: { longitude: 80.2613, latitude: 13.0806, accuracy: 25 },
      isLocationEligible: true,
      pinMode: false,
    }),
    false,
  )
})

test('transitionLocationStatusForPinMode avoids false permission denied and preserves existing warnings', () => {
  assert.equal(transitionLocationStatusForPinMode('requesting', true), 'idle')
  assert.equal(transitionLocationStatusForPinMode('outside_gcc', true), 'outside_gcc')
  assert.equal(transitionLocationStatusForPinMode('imprecise', true), 'imprecise')
  assert.equal(transitionLocationStatusForPinMode('denied', true), 'denied')

  const canceledFromRequesting = resolveLocationBanner({
    status: transitionLocationStatusForPinMode('requesting', true),
    location: null,
    isLocationEligible: false,
    pinMode: false,
    messages,
  })
  assert.deepEqual(canceledFromRequesting, {
    message: messages.locationRequired,
    isWarning: false,
    isOutsideGcc: false,
  })
})
