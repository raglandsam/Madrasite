import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveIssueConfig } from '../src/features/issues/issueConfig.ts'

test('disables issue reporting when VITE_API_BASE_URL is missing or blank', () => {
  assert.deepEqual(resolveIssueConfig({}, 'https:'), {
    enabled: false,
    apiBaseUrl: null,
    disabledReason: 'missing_api_url',
  })

  assert.deepEqual(resolveIssueConfig({ VITE_API_BASE_URL: '   ' }, 'http:'), {
    enabled: false,
    apiBaseUrl: null,
    disabledReason: 'missing_api_url',
  })
})

test('respects explicit VITE_ENABLE_ISSUES kill switch even when URL is present', () => {
  for (const flag of ['false', 'FALSE', '0', 'no', 'off']) {
    assert.deepEqual(
      resolveIssueConfig({
        VITE_API_BASE_URL: 'http://127.0.0.1:3001',
        VITE_ENABLE_ISSUES: flag,
      }, 'http:'),
      {
        enabled: false,
        apiBaseUrl: null,
        disabledReason: 'disabled_by_flag',
      },
    )
  }
})

test('accepts valid local HTTP URL in HTTP development environments and strips trailing slashes', () => {
  assert.deepEqual(
    resolveIssueConfig({ VITE_API_BASE_URL: 'http://127.0.0.1:3001///' }, 'http:'),
    {
      enabled: true,
      apiBaseUrl: 'http://127.0.0.1:3001',
      disabledReason: null,
    },
  )
})

test('accepts valid HTTPS URL with base path in production HTTPS environments', () => {
  assert.deepEqual(
    resolveIssueConfig({ VITE_API_BASE_URL: 'https://api.madrasite.org/civic/' }, 'https:'),
    {
      enabled: true,
      apiBaseUrl: 'https://api.madrasite.org/civic',
      disabledReason: null,
    },
  )
})

test('fails closed on malformed URLs, unsupported schemes, credentials, or HTTP URLs on HTTPS pages', () => {
  const invalidUrls = [
    'not-a-url',
    'ftp://files.madrasite.org',
    'javascript:alert(1)',
    'http://user:pass@127.0.0.1:3001',
    'http://127.0.0.1:3001/?debug=1',
    'http://127.0.0.1:3001/#hash',
  ]

  for (const url of invalidUrls) {
    assert.deepEqual(resolveIssueConfig({ VITE_API_BASE_URL: url }, 'http:'), {
      enabled: false,
      apiBaseUrl: null,
      disabledReason: 'invalid_api_url',
    })
  }

  assert.deepEqual(
    resolveIssueConfig({ VITE_API_BASE_URL: 'http://127.0.0.1:3001' }, 'https:'),
    {
      enabled: false,
      apiBaseUrl: null,
      disabledReason: 'invalid_api_url',
    },
  )
})
