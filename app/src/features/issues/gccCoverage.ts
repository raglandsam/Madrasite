import type { WardFeatureCollection, WardGeometry } from '../map/wardTypes'

export type WardCoverageResult =
  | { eligible: true; status: 'matched' | 'boundary_ambiguous'; wardId: string | null }
  | { eligible: false; status: 'outside_gcc'; wardId: null }

const BOUNDARY_EPSILON_SQ = 1e-20

function isPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) {
    const pxDx = px - ax
    const pyDy = py - ay
    return pxDx * pxDx + pyDy * pyDy <= BOUNDARY_EPSILON_SQ
  }

  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
  const projX = ax + t * dx
  const projY = ay + t * dy
  const distSq = (px - projX) * (px - projX) + (py - projY) * (py - projY)
  return distSq <= BOUNDARY_EPSILON_SQ
}

function isPointInRing(px: number, py: number, ring: number[][]): boolean {
  if (ring.length < 3) return false

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const coord of ring) {
    const x = coord[0] ?? 0
    const y = coord[1] ?? 0
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }

  if (px < minX - 1e-10 || px > maxX + 1e-10 || py < minY - 1e-10 || py > maxY + 1e-10) {
    return false
  }

  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]?.[0] ?? 0
    const yi = ring[i]?.[1] ?? 0
    const xj = ring[j]?.[0] ?? 0
    const yj = ring[j]?.[1] ?? 0

    if (isPointOnSegment(px, py, xi, yi, xj, yj)) {
      return true
    }

    const intersects = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi
    if (intersects) inside = !inside
  }

  return inside
}

function isPointInPolygonRings(px: number, py: number, rings: number[][][]): boolean {
  const outerRing = rings[0]
  if (!outerRing || !isPointInRing(px, py, outerRing)) return false

  // Exclude points strictly inside interior polygon holes, while keeping hole boundary points.
  for (let i = 1; i < rings.length; i++) {
    const hole = rings[i]
    if (!hole) continue
    let onHoleEdge = false
    for (let a = 0, b = hole.length - 1; a < hole.length; b = a++) {
      if (isPointOnSegment(px, py, hole[a]?.[0] ?? 0, hole[a]?.[1] ?? 0, hole[b]?.[0] ?? 0, hole[b]?.[1] ?? 0)) {
        onHoleEdge = true
        break
      }
    }
    if (!onHoleEdge && isPointInRing(px, py, hole)) return false
  }

  return true
}

export function isPointInWardGeometry(longitude: number, latitude: number, geometry: WardGeometry): boolean {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return false
  if (geometry.type === 'Polygon') {
    return isPointInPolygonRings(longitude, latitude, geometry.coordinates as number[][][])
  }
  if (geometry.type === 'MultiPolygon') {
    const polygons = geometry.coordinates as number[][][][]
    return polygons.some((rings) => isPointInPolygonRings(longitude, latitude, rings))
  }
  return false
}

export function checkGccWardCoverage(
  longitude: number,
  latitude: number,
  wards: WardFeatureCollection,
): WardCoverageResult {
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
    return { eligible: false, status: 'outside_gcc', wardId: null }
  }

  const matchedWardIds: string[] = []
  for (const feature of wards.features) {
    if (isPointInWardGeometry(longitude, latitude, feature.geometry)) {
      matchedWardIds.push(feature.properties.ward_id)
      if (matchedWardIds.length > 1) {
        return { eligible: true, status: 'boundary_ambiguous', wardId: null }
      }
    }
  }

  if (matchedWardIds.length === 1) {
    return { eligible: true, status: 'matched', wardId: matchedWardIds[0] ?? null }
  }

  return { eligible: false, status: 'outside_gcc', wardId: null }
}
