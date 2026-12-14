/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PMTILES_URL?: string
  readonly VITE_BASEMAP_STYLE_URL?: string
  readonly VITE_BASEMAP_STYLE_URL_DARK?: string
  readonly VITE_BASEMAP_STYLE_URL_LIGHT?: string
  readonly VITE_BASEMAP_TILE_URL?: string
  readonly VITE_BASEMAP_ATTRIBUTION?: string
  readonly VITE_API_BASE_URL?: string
  readonly VITE_ENABLE_ISSUES?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
