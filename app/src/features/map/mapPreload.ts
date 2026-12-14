import type { StyleSpecification } from 'maplibre-gl'
import {
  applyPmtilesSource,
  decodeBoundaryTopology,
  inlineVectorTileJson,
  isWardFeatureCollection,
  isZoneBoundaryFeatureCollection,
  type BoundaryData,
  type VectorTileJson,
} from './basemapHelpers'
import { MAP_CONFIG, type MapThemeMode } from './mapConfig'
import darkBaseStyle from './styles/openfreemap-dark.json'
import lightBaseStyle from './styles/openfreemap-positron.json'
import type { WardFeatureCollection, ZoneBoundaryFeatureCollection } from './wardTypes'

export type { BoundaryData }

const DEFAULT_OPENFREEMAP_DARK = 'https://tiles.openfreemap.org/styles/dark'
const DEFAULT_OPENFREEMAP_LIGHT = 'https://tiles.openfreemap.org/styles/positron'

let boundaryDataPromise: Promise<BoundaryData> | null = null
let wardDataPromise: Promise<WardFeatureCollection> | null = null
let zoneDataPromise: Promise<ZoneBoundaryFeatureCollection | null> | null = null
let tileJsonPromise: Promise<VectorTileJson | null> | null = null
const basemapStylePromises = new Map<MapThemeMode, Promise<StyleSpecification>>()

export function getBasemapTileBounds(): [number, number, number, number] {
  const [[west, south], [east, north]] = MAP_CONFIG.viewportBounds
  return [west, south, east, north]
}

function resolveInitialTheme(): MapThemeMode {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('madrasite_theme') === 'light'
      ? 'light'
      : 'dark'
  } catch {
    return 'dark'
  }
}

function loadDefaultOpenFreeMapTileJson(): Promise<VectorTileJson | null> {
  if (tileJsonPromise) return tileJsonPromise
  tileJsonPromise = fetch(MAP_CONFIG.openFreeMapTileJsonUrl)
    .then(async (response) => {
      if (!response.ok) return null
      const parsed = (await response.json()) as VectorTileJson
      return Array.isArray(parsed.tiles) && parsed.tiles.length > 0 ? parsed : null
    })
    .catch(() => {
      tileJsonPromise = null
      return null
    })
  return tileJsonPromise
}

function prepareStyle(style: StyleSpecification, mode: MapThemeMode, useLocalAssets: boolean): StyleSpecification {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  if (useLocalAssets && origin) {
    style.sprite = `${origin}/sprites/ofm`
    style.glyphs = `${origin}/fonts/{fontstack}/{range}.pbf`
  } else {
    // Use glyphs supporting both Latin and Tamil character sets
    style.glyphs = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
  }

  const bilingualTextField = [
    'case',
    ['all', ['has', 'name:latin'], ['has', 'name:nonlatin']],
    ['concat', ['get', 'name:latin'], '\n', ['get', 'name:nonlatin']],
    ['all', ['has', 'name_en'], ['has', 'name:ta']],
    ['concat', ['get', 'name_en'], '\n', ['get', 'name:ta']],
    ['all', ['has', 'name_en'], ['has', 'name_ta']],
    ['concat', ['get', 'name_en'], '\n', ['get', 'name:ta']],
    ['has', 'name:nonlatin'],
    ['concat', ['coalesce', ['get', 'name:latin'], ['get', 'name_en'], ['get', 'name']], '\n', ['get', 'name:nonlatin']],
    ['coalesce', ['get', 'name_en'], ['get', 'name']],
  ]

  if (Array.isArray(style.layers)) {
    for (const layer of style.layers) {
      if (layer.type === 'symbol') {
        if (layer.layout && 'text-font' in layer.layout) {
          layer.layout['text-font'] = ['Noto Sans Regular']
        }

        if (
          layer.id.startsWith('place_') ||
          layer.id.includes('city') ||
          layer.id.includes('town') ||
          layer.id.includes('village') ||
          layer.id.includes('suburb') ||
          layer.id.includes('neighborhood')
        ) {
          if (layer.layout) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            layer.layout['text-field'] = bilingualTextField as any
          }
        }
      }

      if (mode === 'dark') {
        if (layer.id === 'water' && layer.type === 'fill' && layer.paint) {
          layer.paint['fill-color'] = '#103444'
        }
        if (layer.id === 'waterway' && layer.type === 'line' && layer.paint) {
          layer.paint['line-color'] = '#16485e'
        }
        if (layer.type === 'symbol' && layer.paint) {
          if (layer.id.startsWith('place_') || layer.id.startsWith('highway_name')) {
            layer.paint['text-color'] = '#e2e8f0'
            layer.paint['text-halo-color'] = '#050b0d'
            layer.paint['text-halo-width'] = 1.6
          }
        }
      } else {
        if (layer.type === 'background' && layer.paint) {
          layer.paint['background-color'] = '#f3f6f1'
        }
        if (layer.id === 'water' && layer.type === 'fill' && layer.paint) {
          layer.paint['fill-color'] = '#b6d7d4'
        }
        if (layer.id === 'waterway' && layer.type === 'line' && layer.paint) {
          layer.paint['line-color'] = '#9ac2be'
        }
        if (layer.type === 'symbol' && layer.paint) {
          if (layer.id.includes('place') || layer.id.includes('highway') || layer.id.includes('road')) {
            layer.paint['text-color'] = '#1c3624'
            layer.paint['text-halo-color'] = '#ffffff'
            layer.paint['text-halo-width'] = 1.5
          }
        }
      }
    }

    // Keep symbol labels above geometry; the dark style interleaves the two.
    const basemapGeometryLayers = style.layers.filter((layer) => layer.type !== 'symbol')
    const basemapSymbolLayers = style.layers.filter((layer) => layer.type === 'symbol')
    style.layers = [...basemapGeometryLayers, ...basemapSymbolLayers]
  }

  // Drop unreferenced sources (e.g., low-zoom natural earth shading unused at zoom >= 10)
  const usedSources = new Set(
    style.layers.flatMap((layer) => ('source' in layer && typeof layer.source === 'string' ? [layer.source] : [])),
  )
  for (const sourceId of Object.keys(style.sources)) {
    if (!usedSources.has(sourceId)) {
      delete style.sources[sourceId]
    }
  }

  const tileBounds = getBasemapTileBounds()
  for (const source of Object.values(style.sources)) {
    if (source.type === 'vector' || source.type === 'raster' || source.type === 'raster-dem') {
      source.bounds = tileBounds
    }
  }

  return style
}

async function fetchAndPrepareBasemapStyle(mode: MapThemeMode, signal?: AbortSignal): Promise<StyleSpecification> {
  const url = MAP_CONFIG.basemapStyles[mode]
  if (!url) {
    return {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: [MAP_CONFIG.basemapTileUrl],
          tileSize: 256,
          bounds: getBasemapTileBounds(),
          attribution: MAP_CONFIG.basemapAttribution,
        },
      },
      layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
    }
  }

  const isDefaultOpenFreeMap =
    (mode === 'dark' && url === DEFAULT_OPENFREEMAP_DARK) ||
    (mode === 'light' && url === DEFAULT_OPENFREEMAP_LIGHT)

  if (isDefaultOpenFreeMap) {
    // Use bundled style JSON + local sprites/glyphs so MapLibre starts immediately on frame 1
    // without blocking on external style.json fetches; TileJSON or PMTiles warms in parallel.
    const bundledStyle = structuredClone(
      (mode === 'dark' ? darkBaseStyle : lightBaseStyle) as unknown as StyleSpecification,
    )
    const prepared = prepareStyle(bundledStyle, mode, true)
    return applyPmtilesSource(
      prepared,
      MAP_CONFIG.pmtilesUrl,
      getBasemapTileBounds(),
      MAP_CONFIG.basemapAttribution,
    )
  }

  const res = await fetch(url, { signal })
  if (!res.ok) {
    throw new Error(`Basemap style request failed (${res.status}): ${url}`)
  }
  const style = (await res.json()) as StyleSpecification
  const tileJson =
    !MAP_CONFIG.pmtilesUrl && url.startsWith('https://tiles.openfreemap.org/')
      ? await loadDefaultOpenFreeMapTileJson()
      : null
  const prepared = prepareStyle(style, mode, false)
  if (MAP_CONFIG.pmtilesUrl) {
    return applyPmtilesSource(
      prepared,
      MAP_CONFIG.pmtilesUrl,
      getBasemapTileBounds(),
      MAP_CONFIG.basemapAttribution,
    )
  }
  return inlineVectorTileJson(prepared, MAP_CONFIG.openFreeMapTileJsonUrl, tileJson, getBasemapTileBounds())
}

export function loadBasemapStyle(mode: MapThemeMode, signal?: AbortSignal): Promise<StyleSpecification> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  const existing = basemapStylePromises.get(mode)
  if (existing) return existing.then((style) => structuredClone(style))

  const promise = fetchAndPrepareBasemapStyle(mode).catch((error) => {
    basemapStylePromises.delete(mode)
    throw error
  })
  basemapStylePromises.set(mode, promise)
  return promise.then((style) => structuredClone(style))
}

export function loadWardData(signal?: AbortSignal): Promise<WardFeatureCollection> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  if (wardDataPromise) return wardDataPromise

  wardDataPromise = fetch(MAP_CONFIG.wardDataUrl)
    .then(async (response) => {
      if (!response.ok) throw new Error('Ward data request failed with status ' + response.status + '.')
      const parsed: unknown = await response.json()
      if (!isWardFeatureCollection(parsed)) throw new Error('The ward dataset is not a valid GeoJSON FeatureCollection.')
      return parsed
    })
    .catch((error) => {
      wardDataPromise = null
      throw error
    })
  return wardDataPromise
}

export function loadZoneData(signal?: AbortSignal): Promise<ZoneBoundaryFeatureCollection | null> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  if (zoneDataPromise) return zoneDataPromise

  zoneDataPromise = fetch(MAP_CONFIG.zoneDataUrl)
    .then(async (response) => {
      if (!response.ok) return null
      const parsed: unknown = await response.json()
      return isZoneBoundaryFeatureCollection(parsed) ? parsed : null
    })
    .catch(() => {
      zoneDataPromise = null
      return null
    })
  return zoneDataPromise
}

export function loadBoundaryData(signal?: AbortSignal): Promise<BoundaryData> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }
  if (boundaryDataPromise) return boundaryDataPromise

  boundaryDataPromise = fetch(MAP_CONFIG.boundaryTopoDataUrl)
    .then(async (response) => {
      if (!response.ok) {
        throw new Error('Boundary topology request failed with status ' + response.status + '.')
      }
      const parsed: unknown = await response.json()
      return decodeBoundaryTopology(parsed)
    })
    .catch(async () => {
      boundaryDataPromise = null
      const [wards, zones] = await Promise.all([loadWardData(), loadZoneData()])
      return { wards, zones }
    })

  return boundaryDataPromise
}

/** Kick off parallel TopoJSON boundary, bundled style prep, and PMTiles/TileJSON warmup at boot. */
export function preloadMapResources(): void {
  const initialTheme = resolveInitialTheme()
  void loadBoundaryData().catch(() => {})
  void loadBasemapStyle(initialTheme).catch(() => {})
  if (MAP_CONFIG.pmtilesUrl && typeof fetch === 'function') {
    void fetch(MAP_CONFIG.pmtilesUrl, {
      headers: { Range: 'bytes=0-16383' },
      mode: 'cors',
    }).catch(() => {})
  } else if (MAP_CONFIG.basemapStyles[initialTheme].startsWith('https://tiles.openfreemap.org/')) {
    void loadDefaultOpenFreeMapTileJson().catch(() => {})
  }
}
