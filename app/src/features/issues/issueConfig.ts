export type IssueFeatureEnv = {
  VITE_API_BASE_URL?: string
  VITE_ENABLE_ISSUES?: string
}

export type IssueFeatureDisabledReason = 'disabled_by_flag' | 'missing_api_url' | 'invalid_api_url'

export type IssueFeatureConfig = {
  enabled: boolean
  apiBaseUrl: string | null
  disabledReason: IssueFeatureDisabledReason | null
}

const FALSE_FLAGS = new Set(['false', '0', 'no', 'off'])

/**
 * Resolves and validates runtime configuration for the issue-reporting feature.
 * Static deployments without a valid VITE_API_BASE_URL stay cleanly in map-only mode
 * instead of falling back to localhost/loopback URLs.
 */
export function resolveIssueConfig(env: IssueFeatureEnv, pageProtocol?: string): IssueFeatureConfig {
  const enableFlag = env.VITE_ENABLE_ISSUES?.trim().toLowerCase() ?? ''
  if (FALSE_FLAGS.has(enableFlag)) {
    return { enabled: false, apiBaseUrl: null, disabledReason: 'disabled_by_flag' }
  }

  const rawBaseUrl = env.VITE_API_BASE_URL?.trim() ?? ''
  if (!rawBaseUrl) {
    return { enabled: false, apiBaseUrl: null, disabledReason: 'missing_api_url' }
  }

  let parsed: URL
  try {
    parsed = new URL(rawBaseUrl)
  } catch {
    return { enabled: false, apiBaseUrl: null, disabledReason: 'invalid_api_url' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { enabled: false, apiBaseUrl: null, disabledReason: 'invalid_api_url' }
  }

  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return { enabled: false, apiBaseUrl: null, disabledReason: 'invalid_api_url' }
  }

  // Prevent mixed-content / insecure HTTP API calls from HTTPS deployments.
  if (pageProtocol === 'https:' && parsed.protocol !== 'https:') {
    return { enabled: false, apiBaseUrl: null, disabledReason: 'invalid_api_url' }
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '')
  return {
    enabled: true,
    apiBaseUrl: `${parsed.origin}${normalizedPath}`,
    disabledReason: null,
  }
}

const runtimeProtocol = typeof window !== 'undefined' ? window.location.protocol : undefined

const runtimeEnv: IssueFeatureEnv =
  typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}

export const ISSUE_CONFIG: IssueFeatureConfig = resolveIssueConfig(runtimeEnv, runtimeProtocol)
