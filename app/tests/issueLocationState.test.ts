import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  resolveLocationBanner,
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

test('resolveLocationBanner persists geolocation errors until user takes another action', () => {
  for (const [status, expectedMessage] of [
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

test('transitionLocationStatusForPinMode avoids false permission denied and preserves existing warnings', () => {
  assert.equal(transitionLocationStatusForPinMode('requesting', true), 'idle')
  assert.equal(transitionLocationStatusForPinMode('outside_gcc', true), 'outside_gcc')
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

