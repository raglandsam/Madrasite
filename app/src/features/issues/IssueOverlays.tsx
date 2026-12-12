import type { AppLanguage } from '../map/i18n'
import { IssueReportPanel } from './IssueReportPanel'
import { ISSUE_STRINGS } from './issueStrings'
import type { IssueLocation, IssueReceipt } from './issueTypes'
import './issues.css'

type IssueOverlaysProps = {
  lang: AppLanguage
  reportOpen: boolean
  pinMode: boolean
  issueLocation: IssueLocation | null
  isLocationEligible: boolean
  isWithinGccBounds: (longitude: number, latitude: number) => boolean
  issueReceipt: IssueReceipt | null
  issueMapError: boolean
  issueMapTruncated: boolean
  onCloseReport: () => void
  onLocationSelected: (location: IssueLocation | null) => void
  onPinModeChange: (enabled: boolean) => void
  onSubmitted: (receipt: IssueReceipt) => void
  onRetryIssues: () => void
}

export function IssueOverlays({
  lang,
  reportOpen,
  pinMode,
  issueLocation,
  isLocationEligible,
  isWithinGccBounds,
  issueReceipt,
  issueMapError,
  issueMapTruncated,
  onCloseReport,
  onLocationSelected,
  onPinModeChange,
  onSubmitted,
  onRetryIssues,
}: IssueOverlaysProps) {
  const issueText = ISSUE_STRINGS[lang]

  return (
    <>
      {reportOpen && !issueReceipt && (
        <IssueReportPanel
          lang={lang}
          location={issueLocation}
          isLocationEligible={isLocationEligible}
          isWithinGccBounds={isWithinGccBounds}
          pinMode={pinMode}
          onClose={onCloseReport}
          onLocationSelected={onLocationSelected}
          onPinModeChange={onPinModeChange}
          onSubmitted={onSubmitted}
        />
      )}
      {reportOpen && issueReceipt && (
        <aside className="issue-panel issue-receipt" aria-labelledby="issue-receipt-title">
          <div className="issue-panel__header">
            <h2 id="issue-receipt-title">{issueText.receiptTitle}</h2>
            <button type="button" className="issue-panel__close" onClick={onCloseReport} aria-label={issueText.close}>×</button>
          </div>
          <p>{issueText.receiptPrefix}: <code>{issueReceipt.id}</code></p>
          <p>{issueReceipt.wardMatchStatus === 'matched' ? issueText.receiptMatched : issueText.receiptBoundary}</p>
        </aside>
      )}
      {!reportOpen && (
        <div className="issue-legend" aria-label={issueText.pinLegend}>
          <strong>{issueText.pinLegend}</strong>
          {Object.entries(issueText.categories).map(([category, label]) => (
            <span className={`issue-legend__item issue-legend__item--${category}`} key={category}>{label}</span>
          ))}
        </div>
      )}
      {issueMapError && (
        <div className="issue-map-error" role="alert">
          {issueText.issueLoadError}
          <button type="button" onClick={onRetryIssues}>{issueText.retry}</button>
        </div>
      )}
      {!issueMapError && issueMapTruncated && (
        <div className="issue-map-error" role="status">{issueText.issueMapTruncated}</div>
      )}
    </>
  )
}

