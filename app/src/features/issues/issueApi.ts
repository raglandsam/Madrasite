import { ISSUE_CONFIG } from './issueConfig'
import type { IssueFeatureCollection, IssueLocation, IssueReceipt } from './issueTypes'

function requireApiBaseUrl(): string {
  if (!ISSUE_CONFIG.enabled || !ISSUE_CONFIG.apiBaseUrl) {
    throw new Error('Issue reporting API is not configured for this environment.')
  }
  return ISSUE_CONFIG.apiBaseUrl
}

async function readError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null)
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
    return body.error
  }
  return `Request failed with status ${response.status}.`
}

export async function fetchIssues(
  bounds: [[number, number], [number, number]],
  signal: AbortSignal,
): Promise<IssueFeatureCollection> {
  const apiBaseUrl = requireApiBaseUrl()
  const [southWest, northEast] = bounds
  const bbox = [southWest[0], southWest[1], northEast[0], northEast[1]].join(',')
  const response = await fetch(`${apiBaseUrl}/api/issues?bbox=${encodeURIComponent(bbox)}`, { signal })
  if (!response.ok) throw new Error(await readError(response))
  return (await response.json()) as IssueFeatureCollection
}

export async function submitIssue(
  location: IssueLocation,
  category: string,
  photo: File,
): Promise<IssueReceipt> {
  const apiBaseUrl = requireApiBaseUrl()
  const formData = new FormData()
  formData.set('longitude', String(location.longitude))
  formData.set('latitude', String(location.latitude))
  if (location.accuracy !== null) formData.set('accuracy', String(location.accuracy))
  formData.set('category', category)
  formData.set('photo', photo)

  const response = await fetch(`${apiBaseUrl}/api/issues`, {
    method: 'POST',
    body: formData,
  })
  if (!response.ok) throw new Error(await readError(response))
  return (await response.json()) as IssueReceipt
}
