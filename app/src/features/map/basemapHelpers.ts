import type { StyleSpecification } from 'maplibre-gl'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { WardFeatureCollection, ZoneBoundaryFeatureCollection } from './wardTypes'

export type BoundaryData = {
  wards: WardFeatureCollection
  zones: ZoneBoundaryFeatureCollection | null
}

export type VectorTileJson = {
  tiles?: string[]
  minzoom?: number
  maxzoom?: number
  attribution?: string
}

export function isWardFeatureCollection(value: unknown): value is WardFeatureCollection {
  if (!value || typeof value !== 'object') return false
  const candidate = value as { type?: unknown; features?: unknown }
  return candidate.type === 'FeatureCollection' && Array.isArray(candidate.features) && candidate.features.length > 0
}

export function isZoneBoundaryFeatureCollection(value: unknown): value is ZoneBoundaryFeatureCollection {
  if (!value || typeof value !== 'object') return false
  const candidate = value as { type?: unknown; features?: unknown }
  return candidate.type === 'FeatureCollection' && Array.isArray(candidate.features)
}

export function decodeBoundaryTopology(topo: unknown): BoundaryData {
  if (!topo || typeof topo !== 'object' || (topo as { type?: unknown }).type !== 'Topology') {
    throw new Error('Boundary payload is not a valid TopoJSON Topology.')
  }

  const typedTopo = topo as Topology<{
    wards: GeometryCollection
    zones?: GeometryCollection
  }>

  if (!typedTopo.objects?.wards) {
    throw new Error('Boundary TopoJSON is missing the wards object.')
  }

  const decodedWards = feature(typedTopo, typedTopo.objects.wards) as unknown
  if (!isWardFeatureCollection(decodedWards)) {
    throw new Error('Decoded TopoJSON wards did not produce a valid GeoJSON FeatureCollection.')
  }

  let decodedZones: ZoneBoundaryFeatureCollection | null = null
  if (typedTopo.objects.zones) {
    const candidateZones = feature(typedTopo, typedTopo.objects.zones) as unknown
    if (isZoneBoundaryFeatureCollection(candidateZones)) {
      decodedZones = candidateZones
    }
  }

  return { wards: decodedWards, zones: decodedZones }
}

export function inlineVectorTileJson(
  style: StyleSpecification,
  targetTileJsonUrl: string,
  tileJson: VectorTileJson | null,
  tileBounds: [number, number, number, number],
): StyleSpecification {
  if (!tileJson?.tiles?.length) return style

  for (const source of Object.values(style.sources)) {
    if (source.type === 'vector' && source.url === targetTileJsonUrl) {
      delete source.url
      source.tiles = [...tileJson.tiles]
      source.bounds = tileBounds
      if (typeof tileJson.minzoom === 'number') source.minzoom = tileJson.minzoom
      if (typeof tileJson.maxzoom === 'number') source.maxzoom = tileJson.maxzoom
      if (tileJson.attribution && !source.attribution) source.attribution = tileJson.attribution
    }
  }

  return style
}

export function applyPmtilesSource(
  style: StyleSpecification,
  pmtilesUrl: string,
  tileBounds: [number, number, number, number],
  attribution?: string,
  maxZoom = 14,
): StyleSpecification {
  const trimmed = pmtilesUrl.trim()
  if (!trimmed) return style

  const openmaptiles = style.sources.openmaptiles
  if (openmaptiles && openmaptiles.type === 'vector') {
    delete openmaptiles.tiles
    openmaptiles.url = `pmtiles://${trimmed}`
    openmaptiles.bounds = tileBounds
    openmaptiles.minzoom = 9
    openmaptiles.maxzoom = maxZoom
    if (attribution && !openmaptiles.attribution) {
      openmaptiles.attribution = attribution
    }
  }

  return style
}

export function computeInitialTileUrls(
  tileTemplates: readonly string[],
  center: readonly [number, number],
  zoom = 11,
): string[] {
  if (tileTemplates.length === 0) return []
  const template = tileTemplates[0]
  const n = 2 ** zoom
  const [lon, lat] = center
  const centerX = Math.floor(((lon + 180) / 360) * n)
  const rad = (lat * Math.PI) / 180
  const centerY = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)

  // Warm a 2x2 neighborhood covering central Chennai at the initial zoom
  const coords = [
    [centerX, centerY],
    [centerX - 1, centerY],
    [centerX, centerY + 1],
    [centerX - 1, centerY + 1],
  ]

  return coords
    .filter(([x, y]) => x >= 0 && x < n && y >= 0 && y < n)
    .map(([x, y]) =>
      template
        .replace('{z}', String(zoom))
        .replace('{x}', String(x))
        .replace('{y}', String(y)),
    )
}
