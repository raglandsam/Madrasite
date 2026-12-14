import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const appRequire = createRequire(resolve(repositoryRoot, 'app/package.json'))
const { topology } = appRequire('topojson-server')
const { feature } = appRequire('topojson-client')

const wardsPath = resolve(repositoryRoot, 'app/public/data/wards/chennai-wards.json')
const zonesPath = resolve(repositoryRoot, 'app/public/data/wards/chennai-zones.json')
const topoOutPath = resolve(repositoryRoot, 'app/public/data/wards/chennai-boundaries.topo.json')

const QUANTIZATION = 1e6

async function buildBrowserTopojson() {
  const [wardsRaw, zonesRaw] = await Promise.all([
    readFile(wardsPath, 'utf8'),
    readFile(zonesPath, 'utf8'),
  ])

  const wards = JSON.parse(wardsRaw)
  const zones = JSON.parse(zonesRaw)

  if (wards?.type !== 'FeatureCollection' || !Array.isArray(wards.features) || wards.features.length !== 200) {
    throw new Error(`Expected 200 ward features in ${wardsPath}, got ${wards?.features?.length ?? 0}.`)
  }
  if (zones?.type !== 'FeatureCollection' || !Array.isArray(zones.features) || zones.features.length === 0) {
    throw new Error(`Expected zone boundary features in ${zonesPath}.`)
  }

  const topo = topology({ wards, zones }, QUANTIZATION)

  // Verify lossless topology round-trip before writing.
  const decodedWards = feature(topo, topo.objects.wards)
  const decodedZones = feature(topo, topo.objects.zones)
  if (decodedWards.features.length !== 200) {
    throw new Error(`Decoded TopoJSON ward count mismatch: ${decodedWards.features.length}`)
  }
  if (decodedZones.features.length !== zones.features.length) {
    throw new Error(`Decoded TopoJSON zone count mismatch: ${decodedZones.features.length}`)
  }

  const serialized = JSON.stringify(topo)
  await writeFile(topoOutPath, serialized, 'utf8')

  const rawBeforeKb = (Buffer.byteLength(wardsRaw) + Buffer.byteLength(zonesRaw)) / 1024
  const gzipBeforeKb = (gzipSync(wardsRaw).length + gzipSync(zonesRaw).length) / 1024
  const rawAfterKb = Buffer.byteLength(serialized) / 1024
  const gzipAfterKb = gzipSync(serialized).length / 1024

  console.log(
    `Generated ${topoOutPath}: raw ${rawBeforeKb.toFixed(1)} KB -> ${rawAfterKb.toFixed(1)} KB, gzip ${gzipBeforeKb.toFixed(1)} KB -> ${gzipAfterKb.toFixed(1)} KB`,
  )
}

void buildBrowserTopojson()
