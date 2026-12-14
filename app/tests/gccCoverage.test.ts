import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { checkGccWardCoverage } from '../src/features/issues/gccCoverage.ts'
import type { WardFeatureCollection } from '../src/features/map/wardTypes.ts'

const wardsPath = resolve(import.meta.dirname, '../public/data/wards/chennai-wards.json')
const wards = JSON.parse(readFileSync(wardsPath, 'utf8')) as WardFeatureCollection

test('recognizes points inside GCC ward boundaries as eligible', () => {
  const central = checkGccWardCoverage(80.2707, 13.0827, wards)
  assert.equal(central.eligible, true)
  assert.notEqual(central.status, 'outside_gcc')

  const adyar = checkGccWardCoverage(80.2572, 13.0067, wards)
  assert.equal(adyar.eligible, true)
})

test('rejects points outside GCC ward boundaries as ineligible', () => {
  // Sriperumbudur (~40km west, outside GCC)
  assert.deepEqual(checkGccWardCoverage(79.9419, 12.9675, wards), {
    eligible: false,
    status: 'outside_gcc',
    wardId: null,
  })

  // Bengaluru
  assert.deepEqual(checkGccWardCoverage(77.5946, 12.9716, wards), {
    eligible: false,
    status: 'outside_gcc',
    wardId: null,
  })

  // NaN / invalid coordinates
  assert.deepEqual(checkGccWardCoverage(Number.NaN, 13.08, wards), {
    eligible: false,
    status: 'outside_gcc',
    wardId: null,
  })
})

test('respects polygon holes in coverage checks', () => {
  const donutCollection: WardFeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          objectid: 1,
          ward_id: 'w-donut',
          ward: '1',
          zone_id: '1',
          zone: '1',
          region: 'North',
          ac_name: null,
          ac_no: null,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
            [[3, 3], [7, 3], [7, 7], [3, 7], [3, 3]],
          ],
        },
      },
    ],
  }

  assert.equal(checkGccWardCoverage(1, 1, donutCollection).eligible, true)
  assert.equal(checkGccWardCoverage(5, 5, donutCollection).eligible, false)
})
