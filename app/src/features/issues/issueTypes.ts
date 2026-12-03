export const ISSUE_CATEGORIES = [
  'garbage',
  'potholes',
  'damaged_poles',
  'water_logging',
] as const

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number]

export type IssueLocation = {
  longitude: number
  latitude: number
  accuracy: number | null
}

export type IssueFeatureCollection = {
  type: 'FeatureCollection'
  features: {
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
  }[]
  truncated: boolean
}

export type IssueReceipt = {
  id: string
  category: IssueCategory
  createdAt: string
  wardMatchStatus: 'matched' | 'boundary_ambiguous'
}
