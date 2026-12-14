import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { AppLanguage } from '../map/i18n'
import { ISSUE_STRINGS } from './issueStrings'
import type { IssueCategory, IssueLocation, IssueReceipt } from './issueTypes'
import { ISSUE_CATEGORIES } from './issueTypes'
import { submitIssue } from './issueApi'
import {
  isBrowserLocationAccurate,
  resolveLocationBanner,
  shouldShowLocationRequiredHint,
  transitionLocationStatusForPinMode,
  type LocationStatus,
} from './issueLocationState'
import './issues.css'

const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

type Props = {
  lang: AppLanguage
  location: IssueLocation | null
  isLocationEligible: boolean
  isWithinGccBounds: (longitude: number, latitude: number) => boolean
  pinMode: boolean
  onClose: () => void
  onLocationSelected: (location: IssueLocation | null) => void
  onPinModeChange: (enabled: boolean) => void
  onSubmitted: (receipt: IssueReceipt) => void
}

export function IssueReportPanel({
  lang,
  location,
  isLocationEligible,
  isWithinGccBounds,
  pinMode,
  onClose,
  onLocationSelected,
  onPinModeChange,
  onSubmitted,
}: Props) {
  const text = ISSUE_STRINGS[lang]
  const [locationStatus, setLocationStatus] = useState<LocationStatus>('requesting')
  const [category, setCategory] = useState<IssueCategory | ''>('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const manualPinSelectedRef = useRef(false)
  const locationRequestIdRef = useRef(0)

  const requestLocation = useCallback((resetStatus = true) => {
    const requestId = ++locationRequestIdRef.current
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      window.setTimeout(() => {
        if (locationRequestIdRef.current === requestId) setLocationStatus('insecure_context')
      }, 0)
      return
    }

    let geolocation: Geolocation | undefined
    try {
      geolocation = navigator.geolocation
    } catch {
      geolocation = undefined
    }

    if (!geolocation) {
      window.setTimeout(() => {
        if (locationRequestIdRef.current === requestId) setLocationStatus('unsupported')
      }, 0)
      return
    }
    if (resetStatus) setLocationStatus('requesting')

    const handleSuccess = (position: GeolocationPosition) => {
      if (locationRequestIdRef.current !== requestId || manualPinSelectedRef.current) return
      try {
        const nextLocation: IssueLocation = {
          longitude: position.coords.longitude,
          latitude: position.coords.latitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
        }
        if (!Number.isFinite(nextLocation.longitude) || !Number.isFinite(nextLocation.latitude)) {
          onLocationSelected(null)
          setLocationStatus('unavailable')
          return
        }
        const eligible = isWithinGccBounds(nextLocation.longitude, nextLocation.latitude)
        if (!eligible) {
          onPinModeChange(false)
          onLocationSelected(nextLocation)
          setLocationStatus('outside_gcc')
          return
        }
        if (!isBrowserLocationAccurate(nextLocation.accuracy)) {
          onPinModeChange(false)
          onLocationSelected(null)
          setLocationStatus('imprecise')
          return
        }
        onPinModeChange(false)
        onLocationSelected(nextLocation)
        setLocationStatus('ready')
      } catch {
        setLocationStatus('error')
      }
    }

    const handleError = (error: GeolocationPositionError, allowCoarseFallback: boolean) => {
      if (locationRequestIdRef.current !== requestId || manualPinSelectedRef.current) return
      if (
        allowCoarseFallback &&
        (error.code === error.POSITION_UNAVAILABLE || error.code === error.TIMEOUT)
      ) {
        try {
          geolocation?.getCurrentPosition(
            handleSuccess,
            (fallbackError) => handleError(fallbackError, false),
            { enableHighAccuracy: false, timeout: 5000, maximumAge: resetStatus ? 0 : 120000 },
          )
          return
        } catch {
          setLocationStatus('error')
          return
        }
      }
      if (error.code === error.PERMISSION_DENIED) {
        setLocationStatus('denied')
      } else if (error.code === error.TIMEOUT) {
        setLocationStatus('timeout')
      } else if (error.code === error.POSITION_UNAVAILABLE) {
        setLocationStatus('unavailable')
      } else {
        setLocationStatus('error')
      }
    }

    try {
      geolocation.getCurrentPosition(
        handleSuccess,
        (error) => handleError(error, true),
        { enableHighAccuracy: true, timeout: 3500, maximumAge: resetStatus ? 0 : 30000 },
      )
    } catch {
      setLocationStatus('error')
    }
  }, [isWithinGccBounds, onLocationSelected, onPinModeChange])

  const didRunInitialLocationRef = useRef(false)

  useEffect(() => {
    if (didRunInitialLocationRef.current) return
    const timerId = window.setTimeout(() => {
      didRunInitialLocationRef.current = true
      requestLocation(false)
    }, 0)
    return () => {
      window.clearTimeout(timerId)
      locationRequestIdRef.current += 1
    }
  }, [requestLocation])

  useEffect(() => {
    if (!pinMode) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onPinModeChange(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pinMode, onPinModeChange])

  const handlePhotoChange = (file: File | null) => {
    try {
      setPhoto(null)
      setPhotoError('')
      if (!file) return
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError(text.errors.photoTooLarge)
        return
      }
      if (!PHOTO_TYPES.has(file.type)) {
        setPhotoError(text.errors.photoType)
        return
      }
      setPhoto(file)
    } catch {
      setPhoto(null)
      setPhotoError(text.errors.photoType)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitError('')
    if (!photo) {
      setPhotoError(text.errors.photoMissing)
      return
    }
    if (!category || !location) return
    if (!isLocationEligible || !isWithinGccBounds(location.longitude, location.latitude)) {
      setSubmitError(text.locationOutsideGcc)
      return
    }

    setSubmitting(true)
    try {
      const receipt = await submitIssue(location, category, photo)
      onSubmitted(receipt)
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'The report could not be submitted.')
    } finally {
      setSubmitting(false)
    }
  }

  const {
    message: locationMessage,
    isWarning: isLocationError,
    isOutsideGcc: effectiveOutsideGcc,
  } = resolveLocationBanner({
    status: locationStatus,
    location,
    isLocationEligible,
    pinMode,
    messages: text,
  })

  return (
    <aside className={`issue-panel${pinMode ? ' is-pinning' : ''}`} aria-labelledby="issue-panel-title">
      <div className="issue-panel__header">
        <div>
          <span className="issue-panel__eyebrow">{text.report}</span>
          <h2 id="issue-panel-title">{text.title}</h2>
        </div>
        <button type="button" className="issue-panel__close" onClick={onClose} aria-label={text.close}>×</button>
      </div>

      <p className="issue-panel__privacy">{text.privacy}</p>

      <div className="issue-panel__location">
        <p
          className={isLocationError ? 'issue-panel__status--warning' : undefined}
          role={isLocationError ? 'alert' : 'status'}
        >
          {locationMessage}
        </p>
        {location && (
          <p className="issue-panel__coordinates">
            {effectiveOutsideGcc ? text.detectedOutsidePin : text.selectedPin}: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </p>
        )}
        <div className="issue-panel__location-actions">
          <button
            type="button"
            className="issue-panel__secondary"
            onClick={() => {
              manualPinSelectedRef.current = false
              onPinModeChange(false)
              onLocationSelected(null)
              requestLocation()
            }}
          >
            {text.requestLocation}
          </button>
          <button
            type="button"
            className={`issue-panel__secondary${pinMode ? ' is-active' : ''}`}
            onClick={() => {
              const nextMode = !pinMode
              if (nextMode) {
                manualPinSelectedRef.current = true
                locationRequestIdRef.current += 1
                setLocationStatus((previous) => transitionLocationStatusForPinMode(previous, true))
              }
              onPinModeChange(nextMode)
            }}
          >
            {pinMode ? text.cancelPin : text.choosePin}
          </button>
        </div>
      </div>

      <form className="issue-panel__form" onSubmit={(event) => void handleSubmit(event)}>
        <fieldset>
          <legend>{text.category}</legend>
          <div className="issue-panel__categories">
            {ISSUE_CATEGORIES.map((item) => (
              <label className="issue-panel__category" key={item}>
                <input
                  type="radio"
                  name="issue-category"
                  value={item}
                  checked={category === item}
                  onChange={() => setCategory(item)}
                  required
                />
                <span>{text.categories[item]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="issue-panel__file-label" htmlFor="issue-photo">{text.photo}</label>
        <input
          id="issue-photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          required
          onChange={(event) => handlePhotoChange(event.currentTarget.files?.[0] ?? null)}
        />
        <span className="issue-panel__hint">{text.photoTypes}</span>
        {photoError && <p className="issue-panel__error" role="alert">{photoError}</p>}
        {submitError && <p className="issue-panel__error" role="alert">{submitError}</p>}

        <button
          type="submit"
          className="issue-panel__submit"
          disabled={submitting || !location || !isLocationEligible || !category || !photo}
        >
          {submitting ? text.submitting : text.submit}
        </button>
        {shouldShowLocationRequiredHint({
          status: locationStatus,
          location,
          isLocationEligible,
          pinMode,
        }) && <p className="issue-panel__hint">{text.locationRequired}</p>}
      </form>
    </aside>
  )
}
