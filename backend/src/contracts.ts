import type { IssueCategory } from './categories.js'

export type WardMatchStatus = 'matched' | 'boundary_ambiguous'

export type CreateReportInput = {
  id: string
  category: IssueCategory
  longitude: number
  latitude: number
  locationAccuracyM: number | null
  photoStorageKey: string
}

export type ReportReceipt = {
  id: string
  category: IssueCategory
  createdAt: string
  wardMatchStatus: WardMatchStatus
}

export type IssueFeature = {
  type: 'Feature'
  id: string
  geometry: {
    type: 'Point'
    coordinates: [number, number]
  }
  properties: {
    category: IssueCategory
    wardId: string | null
    createdAt: string
  }
}

export type IssueFeatureCollection = {
  type: 'FeatureCollection'
  features: IssueFeature[]
  truncated: boolean
}

export type IssueBounds = {
  west: number
  south: number
  east: number
  north: number
}
