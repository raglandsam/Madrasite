import assert from 'node:assert/strict'
import test from 'node:test'
import { CHENNAI_CENTER, MAX_PERIPHERY_RADIUS_KM, MAP_CONFIG, computePeripheryBounds } from '../src/features/map/mapConfig.ts'

function haversineKm(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const r = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}

test('viewportBounds extends ~50 km around Chennai center and minimumZoom blocks wide zoom-out', () => {
  assert.equal(MAX_PERIPHERY_RADIUS_KM, 50)
  assert.ok(MAP_CONFIG.minimumZoom >= 10)

  const [centerLng, centerLat] = CHENNAI_CENTER
  const [[west, south], [east, north]] = MAP_CONFIG.viewportBounds

  const westKm = haversineKm(centerLng, centerLat, west, centerLat)
  const eastKm = haversineKm(centerLng, centerLat, east, centerLat)
  const southKm = haversineKm(centerLng, centerLat, centerLng, south)
  const northKm = haversineKm(centerLng, centerLat, centerLng, north)

  for (const dist of [westKm, eastKm, southKm, northKm]) {
    assert.ok(dist >= 49.5 && dist <= 50.5, `Expected ~50 km radius, got ${dist.toFixed(2)} km`)
  }

  assert.deepEqual(MAP_CONFIG.viewportBounds, computePeripheryBounds(CHENNAI_CENTER, 50))
})
