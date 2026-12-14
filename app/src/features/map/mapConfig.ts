export type MapThemeMode = 'dark' | 'light'

const env: Partial<ImportMetaEnv> = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}

/** Geographic midpoint of the 200 validated GCC 2025 ward boundaries. */
export const CHENNAI_CENTER = [80.2328, 13.0436] as const

/** Default regional PMTiles archive hosted in ap-south-1 (Mumbai). */
export const DEFAULT_PMTILES_URL = 'https://madrasite-tiles-chennai.s3.ap-south-1.amazonaws.com/chennai.pmtiles'

const envPmtilesUrl = env.VITE_PMTILES_URL?.trim()
const resolvedPmtilesUrl =
  envPmtilesUrl && ['off', 'none', 'disabled', 'false'].includes(envPmtilesUrl.toLowerCase())
    ? ''
    : envPmtilesUrl || DEFAULT_PMTILES_URL

/** Maximum allowed panning/zoom-out radius around Chennai's center in kilometers. */
export const MAX_PERIPHERY_RADIUS_KM = 25

const KM_PER_DEGREE_LAT = 110.574
const KM_PER_DEGREE_LON_EQUATOR = 111.32

/**
 * Computes an axisymmetric [west, south] to [east, north] bounding box
 * extending `radiusKm` around `center` in WGS84 degrees.
 */
export function computePeripheryBounds(
  center: readonly [number, number],
  radiusKm: number,
): [[number, number], [number, number]] {
  const [centerLng, centerLat] = center
  const latDelta = radiusKm / KM_PER_DEGREE_LAT
  const cosLat = Math.cos((centerLat * Math.PI) / 180)
  const lngDelta = radiusKm / (KM_PER_DEGREE_LON_EQUATOR * Math.max(0.1, cosLat))
  const round4 = (n: number) => Number(n.toFixed(4))

  return [
    [round4(centerLng - lngDelta), round4(centerLat - latDelta)],
    [round4(centerLng + lngDelta), round4(centerLat + latDelta)],
  ]
}

export const MAP_CONFIG = {
  fallbackCenter: CHENNAI_CENTER,
  fallbackZoom: 10.8,
  minimumZoom: 10,
  maximumZoom: 18,
  maxPeripheryRadiusKm: MAX_PERIPHERY_RADIUS_KM,
  viewportBounds: computePeripheryBounds(CHENNAI_CENTER, MAX_PERIPHERY_RADIUS_KM),
  boundaryTopoDataUrl: '/data/wards/chennai-boundaries.topo.json',
  wardDataUrl: '/data/wards/chennai-wards.json',
  zoneDataUrl: '/data/wards/chennai-zones.json',
  openFreeMapTileJsonUrl: 'https://tiles.openfreemap.org/planet',
  pmtilesUrl: resolvedPmtilesUrl,
  wardSourceUrl: 'https://gisgcc.chennaicorporation.gov.in/server/rest/services/GCCDepts/EDPMobile2025/FeatureServer/2',
  authorityDataUrls: {
    wards: '/data/authorities/ward-profiles.json',
    councillors: '/data/authorities/councillor-profiles.json',
    zones: '/data/authorities/zone-profiles.json',
    assemblies: '/data/authorities/assembly-constituencies.json',
  },
  basemapStyles: {
    dark: env.VITE_BASEMAP_STYLE_URL_DARK?.trim() || 'https://tiles.openfreemap.org/styles/dark',
    light: env.VITE_BASEMAP_STYLE_URL_LIGHT?.trim() || 'https://tiles.openfreemap.org/styles/positron',
  },
  basemapStyleUrl:
    env.VITE_BASEMAP_STYLE_URL?.trim() || 'https://tiles.openfreemap.org/styles/dark',
  basemapTileUrl:
    env.VITE_BASEMAP_TILE_URL?.trim() ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  basemapAttribution:
    env.VITE_BASEMAP_ATTRIBUTION?.trim() ||
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>',
} as const
