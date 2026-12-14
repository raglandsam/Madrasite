import { createHash } from 'node:crypto'
import { open, mkdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appRequire = createRequire(resolve(repositoryRoot, 'app/package.json'))
const { Compression, PMTiles, TileType, zxyToTileId } = appRequire('pmtiles')

const CHENNAI_CENTER = [80.2328, 13.0436]
const CHENNAI_BOUNDS = [80.0023, 12.8175, 80.4633, 13.2697] // 25 km periphery box
const MIN_ZOOM = 9
const MAX_ZOOM = 14
const OUTPUT_PATH = resolve(repositoryRoot, 'data/tiles/chennai.pmtiles')

function lon2tile(lon, zoom) {
  return Math.floor(((lon + 180) / 360) * 2 ** zoom)
}

function lat2tile(lat, zoom) {
  const rad = (lat * Math.PI) / 180
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** zoom)
}

function writeVarint(bytes, value) {
  let v = BigInt(value)
  while (v >= 0x80n) {
    bytes.push(Number((v & 0x7fn) | 0x80n))
    v >>= 7n
  }
  bytes.push(Number(v))
}

function serializeDirectory(entries) {
  const bytes = []
  writeVarint(bytes, entries.length)

  let lastId = 0n
  for (const entry of entries) {
    const id = BigInt(entry.tileId)
    writeVarint(bytes, id - lastId)
    lastId = id
  }
  for (const entry of entries) {
    writeVarint(bytes, entry.runLength)
  }
  for (const entry of entries) {
    writeVarint(bytes, entry.length)
  }
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (i > 0 && entry.offset === entries[i - 1].offset + entries[i - 1].length) {
      writeVarint(bytes, 0)
    } else {
      writeVarint(bytes, entry.offset + 1)
    }
  }
  return gzipSync(Buffer.from(bytes))
}

function serializeHeader(fields) {
  const buf = Buffer.alloc(127)
  buf.write('PMTiles', 0, 'ascii')
  buf.writeUInt8(3, 7) // spec version 3
  buf.writeBigUInt64LE(BigInt(fields.rootDirOffset), 8)
  buf.writeBigUInt64LE(BigInt(fields.rootDirLength), 16)
  buf.writeBigUInt64LE(BigInt(fields.jsonMetadataOffset), 24)
  buf.writeBigUInt64LE(BigInt(fields.jsonMetadataLength), 32)
  buf.writeBigUInt64LE(0n, 40) // leafDirOffset
  buf.writeBigUInt64LE(0n, 48) // leafDirLength
  buf.writeBigUInt64LE(BigInt(fields.tileDataOffset), 56)
  buf.writeBigUInt64LE(BigInt(fields.tileDataLength), 64)
  buf.writeBigUInt64LE(BigInt(fields.numAddressedTiles), 72)
  buf.writeBigUInt64LE(BigInt(fields.numTileEntries), 80)
  buf.writeBigUInt64LE(BigInt(fields.numTileContents), 88)
  buf.writeUInt8(fields.clustered ? 1 : 0, 96)
  buf.writeUInt8(Compression.Gzip, 97) // internalCompression
  buf.writeUInt8(Compression.Gzip, 98) // tileCompression
  buf.writeUInt8(TileType.Mvt, 99)
  buf.writeUInt8(fields.minZoom, 100)
  buf.writeUInt8(fields.maxZoom, 101)
  buf.writeInt32LE(Math.round(fields.minLon * 1e7), 102)
  buf.writeInt32LE(Math.round(fields.minLat * 1e7), 106)
  buf.writeInt32LE(Math.round(fields.maxLon * 1e7), 110)
  buf.writeInt32LE(Math.round(fields.maxLat * 1e7), 114)
  buf.writeUInt8(fields.centerZoom, 118)
  buf.writeInt32LE(Math.round(fields.centerLon * 1e7), 119)
  buf.writeInt32LE(Math.round(fields.centerLat * 1e7), 123)
  return buf
}

async function fetchTileWithRetry(url, attempts = 4) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url)
      if (res.status === 404 || res.status === 204) return null
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
      const raw = Buffer.from(await res.arrayBuffer())
      if (raw.length === 0) return null
      return raw
    } catch (error) {
      if (i === attempts - 1) throw error
      await new Promise((r) => setTimeout(r, 400 * (i + 1)))
    }
  }
  return null
}

async function buildChennaiPmtiles() {
  const tileJsonRes = await fetch('https://tiles.openfreemap.org/planet')
  if (!tileJsonRes.ok) throw new Error(`Failed to fetch OpenFreeMap TileJSON: ${tileJsonRes.status}`)
  const tileJson = await tileJsonRes.json()
  const template = tileJson.tiles?.[0]
  if (!template) throw new Error('OpenFreeMap TileJSON did not contain a tile URL template.')

  const [west, south, east, north] = CHENNAI_BOUNDS
  const coords = []
  for (let z = MIN_ZOOM; z <= MAX_ZOOM; z++) {
    const xMin = lon2tile(west, z)
    const xMax = lon2tile(east, z)
    const yMin = lat2tile(north, z)
    const yMax = lat2tile(south, z)
    for (let x = xMin; x <= xMax; x++) {
      for (let y = yMin; y <= yMax; y++) {
        coords.push({ z, x, y, tileId: zxyToTileId(z, x, y) })
      }
    }
  }
  coords.sort((a, b) => a.tileId - b.tileId)
  console.log(`Downloading ${coords.length} OpenMapTiles tiles (z=${MIN_ZOOM}..${MAX_ZOOM}) from ${template}...`)

  const dedupMap = new Map()
  const tileBlobs = []
  let tileDataLength = 0
  const entries = []

  const results = new Array(coords.length)
  let nextIdx = 0
  const CONCURRENCY = 16
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (true) {
        const idx = nextIdx++
        if (idx >= coords.length) break
        const { z, x, y } = coords[idx]
        const url = template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))
        const raw = await fetchTileWithRetry(url)
        results[idx] = raw ? gzipSync(raw) : null
      }
    }),
  )

  for (let i = 0; i < coords.length; i++) {
    const gz = results[i]
    if (!gz) continue
    const hash = createHash('sha256').update(gz).digest('hex')
    let loc = dedupMap.get(hash)
    if (!loc) {
      loc = { offset: tileDataLength, length: gz.length }
      dedupMap.set(hash, loc)
      tileBlobs.push(gz)
      tileDataLength += gz.length
    }
    entries.push({
      tileId: coords[i].tileId,
      offset: loc.offset,
      length: loc.length,
      runLength: 1,
    })
  }

  const metadataJson = gzipSync(
    Buffer.from(
      JSON.stringify({
        name: 'Madrasite Chennai OpenMapTiles',
        description: 'Clipped OpenMapTiles vector extract for Chennai 25 km bounds',
        format: 'pbf',
        minzoom: String(MIN_ZOOM),
        maxzoom: String(MAX_ZOOM),
        bounds: CHENNAI_BOUNDS.join(','),
        center: `${CHENNAI_CENTER[0]},${CHENNAI_CENTER[1]},11`,
        attribution: tileJson.attribution ?? 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',
        vector_layers: tileJson.vector_layers ?? [],
      }),
    ),
  )

  const rootDir = serializeDirectory(entries)
  const rootDirOffset = 127
  const jsonMetadataOffset = rootDirOffset + rootDir.length
  const tileDataOffset = jsonMetadataOffset + metadataJson.length

  const header = serializeHeader({
    rootDirOffset,
    rootDirLength: rootDir.length,
    jsonMetadataOffset,
    jsonMetadataLength: metadataJson.length,
    tileDataOffset,
    tileDataLength,
    numAddressedTiles: entries.length,
    numTileEntries: entries.length,
    numTileContents: tileBlobs.length,
    clustered: true,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    minLon: west,
    minLat: south,
    maxLon: east,
    maxLat: north,
    centerZoom: 11,
    centerLon: CHENNAI_CENTER[0],
    centerLat: CHENNAI_CENTER[1],
  })

  await mkdir(dirname(OUTPUT_PATH), { recursive: true })
  const handle = await open(OUTPUT_PATH, 'w')
  try {
    await handle.write(header)
    await handle.write(rootDir)
    await handle.write(metadataJson)
    for (const blob of tileBlobs) {
      await handle.write(blob)
    }
  } finally {
    await handle.close()
  }

  // Verify readability using the official PMTiles reader
  const fileBuf = await readFile(OUTPUT_PATH)
  const pmt = new PMTiles({
    getKey: () => OUTPUT_PATH,
    getBytes: async (offset, length) => ({
      data: fileBuf.buffer.slice(fileBuf.byteOffset + offset, fileBuf.byteOffset + offset + length),
    }),
  })
  const verifiedHeader = await pmt.getHeader()
  const sampleTile = await pmt.getZxy(11, 1480, 949)
  if (!sampleTile?.data?.byteLength) {
    throw new Error('Verification failed: sample tile z=11/1480/949 missing in generated PMTiles!')
  }
  console.log(
    `Built & verified ${OUTPUT_PATH}: ${(fileBuf.length / (1024 * 1024)).toFixed(2)} MiB (${entries.length} tiles, ${tileBlobs.length} unique blobs, header z=${verifiedHeader.minZoom}..${verifiedHeader.maxZoom})`,
  )
}

void buildChennaiPmtiles()
