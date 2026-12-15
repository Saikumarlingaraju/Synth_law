import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchAnalysisWithRetry } from '../src/utils/analysis-request.js'

describe('fetchAnalysisWithRetry', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('retries one transient gateway response', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 502 }))
      .mockResolvedValueOnce(new Response('{"status":"ok"}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await fetchAnalysisWithRetry('/api/analyze', new FormData())

    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('retries one transient network failure', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(new Response('{"status":"ok"}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await fetchAnalysisWithRetry('/api/analyze', new FormData())

    expect(response.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry a non-transient client response', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('invalid file', { status: 400 })))
    vi.stubGlobal('fetch', fetchMock)

    const response = await fetchAnalysisWithRetry('/api/analyze', new FormData())

    expect(response.status).toBe(400)
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
