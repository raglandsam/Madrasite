import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { AppLanguage } from '../map/i18n'
import { ISSUE_STRINGS } from './issueStrings'
import type { IssueCategory, IssueLocation, IssueReceipt } from './issueTypes'
import { ISSUE_CATEGORIES } from './issueTypes'
import { submitIssue } from './issueApi'
import './issues.css'

const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

type Props = {
  lang: AppLanguage
  location: IssueLocation | null
  pinMode: boolean
  onClose: () => void
  onLocationSelected: (location: IssueLocation) => void
  onPinModeChange: (enabled: boolean) => void
  onSubmitted: (receipt: IssueReceipt) => void
}

export function IssueReportPanel({
  lang,
  location,
  pinMode,
  onClose,
  onLocationSelected,
  onPinModeChange,
  onSubmitted,
}: Props) {
  const text = ISSUE_STRINGS[lang]
  const [locationStatus, setLocationStatus] = useState<'requesting' | 'ready' | 'denied' | 'unsupported'>('requesting')
  const [category, setCategory] = useState<IssueCategory | ''>('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const manualPinSelectedRef = useRef(false)
  const locationRequestIdRef = useRef(0)

  const requestLocation = useCallback((resetStatus = true) => {
    const requestId = ++locationRequestIdRef.current
    if (!navigator.geolocation) {
      window.setTimeout(() => {
        if (locationRequestIdRef.current === requestId) setLocationStatus('unsupported')
      }, 0)
      return
    }
    if (resetStatus) setLocationStatus('requesting')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (locationRequestIdRef.current !== requestId || manualPinSelectedRef.current) return
        onLocationSelected({
          longitude: position.coords.longitude,
          latitude: position.coords.latitude,
          accuracy: position.coords.accuracy,
        })
        setLocationStatus('ready')
      },
      (error) => {
        if (locationRequestIdRef.current !== requestId) return
        setLocationStatus(error.code === error.PERMISSION_DENIED || error.code === error.POSITION_UNAVAILABLE
          ? 'denied'
          : 'unsupported')
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    )
  }, [onLocationSelected])

  useEffect(() => {
    const requestId = window.setTimeout(() => requestLocation(false), 0)
    return () => {
      window.clearTimeout(requestId)
      locationRequestIdRef.current += 1
    }
  }, [requestLocation])

  const handlePhotoChange = (file: File | null) => {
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
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitError('')
    if (!photo) {
      setPhotoError(text.errors.photoMissing)
      return
    }
    if (!category || !location) return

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

  const locationMessage = location ? text.locationReady : {
    requesting: text.requesting,
    ready: text.locationReady,
    denied: text.locationDenied,
    unsupported: text.locationUnsupported,
  }[locationStatus]

  return (
    <aside className="issue-panel" aria-labelledby="issue-panel-title">
      <div className="issue-panel__header">
        <div>
          <span className="issue-panel__eyebrow">{text.report}</span>
          <h2 id="issue-panel-title">{text.title}</h2>
        </div>
        <button type="button" className="issue-panel__close" onClick={onClose} aria-label={text.close}>×</button>
      </div>

      <p className="issue-panel__privacy">{text.privacy}</p>

      <div className="issue-panel__location">
        <p role="status">{pinMode ? text.pinning : locationMessage}</p>
        {location && (
          <p className="issue-panel__coordinates">
            {text.selectedPin}: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </p>
        )}
        <div className="issue-panel__location-actions">
          <button
            type="button"
            className="issue-panel__secondary"
            onClick={() => {
              manualPinSelectedRef.current = false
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
                setLocationStatus('denied')
              }
              onPinModeChange(nextMode)
            }}
          >
            {text.choosePin}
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
          disabled={submitting || !location || !category || !photo}
        >
          {submitting ? text.submitting : text.submit}
        </button>
        {!location && <p className="issue-panel__hint">{text.locationRequired}</p>}
      </form>
    </aside>
  )
}
