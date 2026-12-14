import type { Map as MapLibreMap } from 'maplibre-gl'
import type { IssueFeatureCollection } from './issueTypes'

export const ISSUE_SOURCE_ID = 'madrasite-issues'
export const ISSUE_CLUSTER_LAYER_ID = 'madrasite-issues-clusters'
export const ISSUE_CLUSTER_COUNT_LAYER_ID = 'madrasite-issues-cluster-count'
export const ISSUE_POINT_LAYER_ID = 'madrasite-issues-points'

export function addIssueLayers(map: MapLibreMap, data: IssueFeatureCollection) {
  if (!map.getSource(ISSUE_SOURCE_ID)) {
    map.addSource(ISSUE_SOURCE_ID, {
      type: 'geojson',
      data,
      cluster: true,
      clusterRadius: 40,
      clusterMaxZoom: 14,
    })
  }

  if (!map.getLayer(ISSUE_CLUSTER_LAYER_ID)) {
    map.addLayer({
      id: ISSUE_CLUSTER_LAYER_ID,
      type: 'circle',
      source: ISSUE_SOURCE_ID,
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#f59e0b',
        'circle-radius': ['step', ['get', 'point_count'], 15, 20, 20, 100, 26],
        'circle-stroke-color': '#fff7ed',
        'circle-stroke-width': 2,
      },
    })
  }

  if (!map.getLayer(ISSUE_CLUSTER_COUNT_LAYER_ID)) {
    map.addLayer({
      id: ISSUE_CLUSTER_COUNT_LAYER_ID,
      type: 'symbol',
      source: ISSUE_SOURCE_ID,
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': 12,
        'text-font': ['Noto Sans Regular'],
      },
      paint: { 'text-color': '#172b24' },
    })
  }

  if (!map.getLayer(ISSUE_POINT_LAYER_ID)) {
    map.addLayer({
      id: ISSUE_POINT_LAYER_ID,
      type: 'circle',
      source: ISSUE_SOURCE_ID,
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': [
          'match',
          ['get', 'category'],
          'garbage', '#16a34a',
          'potholes', '#f97316',
          'damaged_poles', '#dc2626',
          'water_logging', '#2563eb',
          '#64748b',
        ],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 4, 14, 7],
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 1.5,
      },
    })
  }
}
