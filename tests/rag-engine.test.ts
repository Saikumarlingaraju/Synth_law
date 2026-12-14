import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enhanceWithRAG, generateSmartNegotiation, initializeRAG } from '../src/ai/rag-engine.js'

const ENHANCED_INSIGHT = {
  legalGrounding: {
    relevantSections: ['Section 16: payment due dates'],
    precedents: ['Use objective acceptance criteria'],
    standardPractices: ['Payment within 30 days'],
  },
  alternativeLanguage: {
    hindi: 'भुगतान स्वीकृति के 30 दिनों के भीतर करें।',
    telugu: 'ఆమోదం తర్వాత 30 రోజుల్లో చెల్లించాలి.',
  },
  negotiationStrategy: {
    tone: 'collaborative',
    priority: 8,
    emailTemplate: 'Please revise the payment deadline.',
  },
}

function mockCompletion(content: string, status = 200) {
  return new Response(JSON.stringify({
    choices: [{ message: { content } }],
  }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('NVIDIA NIM integration', () => {
  beforeEach(() => {
    initializeRAG('test-nvidia-key')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('uses the selected Nemotron model without internal reasoning for negotiation emails', async () => {
    const draft = 'Subject: Payment terms\n\nPlease set payment due within 30 days of approval.'
    let requestInit: RequestInit | undefined
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      requestInit = init
      return Promise.resolve(mockCompletion(draft))
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await generateSmartNegotiation([{
      clause: 'Delayed payment',
      severity: 'high',
      negotiation: {
        issue: 'Payment is due 90 days after client approval',
        proposal: 'Payment due within 30 days of approval',
      },
    }])

    expect(result).toBe(draft)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(new Headers(requestInit?.headers).get('Authorization')).toBe('Bearer test-nvidia-key')
    const body = JSON.parse(String(requestInit?.body))
    expect(body.model).toBe('nvidia/nemotron-3.5-lightning-30b-a3b')
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false })
  })

  it('returns validated legal enrichment from a JSON response', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(mockCompletion(JSON.stringify(ENHANCED_INSIGHT))))
    vi.stubGlobal('fetch', fetchMock)

    await expect(enhanceWithRAG({
      contractText: 'Payment is due 90 days after client approval.',
      detectedRisks: [{ clause: 'Delayed payment', severity: 'high' }],
    })).resolves.toEqual(ENHANCED_INSIGHT)
  })

  it('retries malformed enrichment once and accepts a corrected JSON response', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(mockCompletion('not valid JSON'))
      .mockResolvedValueOnce(mockCompletion(JSON.stringify(ENHANCED_INSIGHT)))
    vi.stubGlobal('fetch', fetchMock)

    await expect(enhanceWithRAG({
      contractText: 'A fictional contract.',
      detectedRisks: [],
    })).resolves.toEqual(ENHANCED_INSIGHT)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('falls back when NVIDIA returns malformed enrichment twice or is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetchMock = vi.fn(() => Promise.resolve(mockCompletion('not valid JSON')))
    vi.stubGlobal('fetch', fetchMock)

    await expect(enhanceWithRAG({
      contractText: 'A fictional contract.',
      detectedRisks: [],
    })).resolves.toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)

    fetchMock.mockRejectedValueOnce(new Error('Network unavailable'))
    const email = await generateSmartNegotiation([{
      clause: 'Delayed payment',
      severity: 'high',
      negotiation: {
        issue: 'Payment is due after approval',
        proposal: 'Use an objective payment deadline',
      },
    }])
    expect(email.trim().length).toBeGreaterThan(0)
  })
})
