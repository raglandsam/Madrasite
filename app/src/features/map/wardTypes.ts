export type WardProperties = {
  objectid: number
  ward_id: string
  ward: string
  zone_id: string
  zone: string
  region: string | null
  ac_name: string | null
  ac_no: string | null
}

export type WardGeometry =
  | {
      type: 'Polygon'
      coordinates: number[][][]
    }
  | {
      type: 'MultiPolygon'
      coordinates: number[][][][]
    }

export type WardFeature = {
  type: 'Feature'
  properties: WardProperties
  geometry: WardGeometry
}

export type WardFeatureCollection = {
  type: 'FeatureCollection'
  features: WardFeature[]
}

export type ZoneBoundaryFeatureCollection = {
  type: 'FeatureCollection'
  features: {
    type: 'Feature'
    properties: Record<string, unknown>
    geometry: {
      type: 'MultiLineString'
      coordinates: number[][][]
    }
  }[]
}

