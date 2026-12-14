import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import type { StyleSpecification } from 'maplibre-gl'
import { checkGccWardCoverage } from '../src/features/issues/gccCoverage.ts'
import { CHENNAI_CENTER } from '../src/features/map/mapConfig.ts'
import {
  applyPmtilesSource,
  computeInitialTileUrls,
  decodeBoundaryTopology,
  inlineVectorTileJson,
} from '../src/features/map/basemapHelpers.ts'

test('decodeBoundaryTopology decodes all 200 GCC wards and zone boundaries with GCC coverage parity', () => {
  const topoRaw = fs.readFileSync(
    new URL('../public/data/wards/chennai-boundaries.topo.json', import.meta.url),
    'utf8',
  )
  const boundary = decodeBoundaryTopology(JSON.parse(topoRaw))

  assert.equal(boundary.wards.features.length, 200)
  assert.ok(boundary.zones && boundary.zones.features.length > 0)

  const sampleCentral = checkGccWardCoverage(80.2613, 13.0806, boundary.wards)
  assert.deepEqual(sampleCentral, { eligible: true, status: 'matched', wardId: '18944' })

  const sampleOutside = checkGccWardCoverage(80.42, 13.03, boundary.wards)
  assert.deepEqual(sampleOutside, { eligible: false, status: 'outside_gcc', wardId: null })
})

test('inlineVectorTileJson replaces matching TileJSON url with inline tiles and bounds', () => {
  const style: StyleSpecification = {
    version: 8,
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
      custom: {
        type: 'vector',
        url: 'https://example.com/custom.json',
      },
    },
    layers: [],
  }

  const bounds: [number, number, number, number] = [80.0023, 12.8175, 80.4633, 13.2697]
  inlineVectorTileJson(
    style,
    'https://tiles.openfreemap.org/planet',
    {
      tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'],
      minzoom: 0,
      maxzoom: 14,
      attribution: 'OpenFreeMap',
    },
    bounds,
  )

  const openmaptiles = style.sources.openmaptiles
  assert.equal(openmaptiles.type, 'vector')
  if (openmaptiles.type === 'vector') {
    assert.equal(openmaptiles.url, undefined)
    assert.deepEqual(openmaptiles.tiles, ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'])
    assert.deepEqual(openmaptiles.bounds, bounds)
    assert.equal(openmaptiles.maxzoom, 14)
  }

  const custom = style.sources.custom
  if (custom.type === 'vector') {
    assert.equal(custom.url, 'https://example.com/custom.json')
  }
})

test('computeInitialTileUrls derives Chennai center z=11 tile URLs cleanly', () => {
  const urls = computeInitialTileUrls(
    ['https://tiles.openfreemap.org/planet/snap/{z}/{x}/{y}.pbf'],
    CHENNAI_CENTER,
    11,
  )
  assert.equal(urls.length, 4)
  assert.equal(urls[0], 'https://tiles.openfreemap.org/planet/snap/11/1480/949.pbf')
  assert.deepEqual(computeInitialTileUrls([]), [])
})

test('applyPmtilesSource rewires openmaptiles vector source to pmtiles:// URL with zoom bounds', () => {
  const style: StyleSpecification = {
    version: 8,
    sources: {
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
    },
    layers: [],
  }
  const bounds: [number, number, number, number] = [80.0023, 12.8175, 80.4633, 13.2697]
  applyPmtilesSource(
    style,
    'https://madrasite-tiles-chennai.s3.ap-south-1.amazonaws.com/chennai.pmtiles',
    bounds,
    'OSM',
  )
  const src = style.sources.openmaptiles
  assert.equal(src.type, 'vector')
  if (src.type === 'vector') {
    assert.equal(src.url, 'pmtiles://https://madrasite-tiles-chennai.s3.ap-south-1.amazonaws.com/chennai.pmtiles')
    assert.equal(src.minzoom, 9)
    assert.equal(src.maxzoom, 14)
    assert.deepEqual(src.bounds, bounds)
    assert.equal(src.attribution, 'OSM')
  }
})
