import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enhanceWithRAG, generateSmartNegotiation, initializeRAG } from '../src/ai/rag-engine.js'

const ENHANCED_INSIGHT = {
  legalGrounding: {
    relevantSections: ['Section 17, Indian Contract Act, 1872: lawful objects'],
    precedents: ['Invented v. Case'],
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

const SAFE_ENHANCED_INSIGHT = {
  ...ENHANCED_INSIGHT,
  legalGrounding: {
    ...ENHANCED_INSIGHT.legalGrounding,
    relevantSections: [],
    precedents: [],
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

  it('retries a transient NVIDIA response once', async () => {
    const draft = 'Subject: Payment terms\n\nPlease set payment due within 30 days.'
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(mockCompletion('', 503))
      .mockResolvedValueOnce(mockCompletion(draft))
    vi.stubGlobal('fetch', fetchMock)

    await expect(generateSmartNegotiation([{
      clause: 'Delayed payment',
      severity: 'high',
      negotiation: {
        issue: 'Payment is due 90 days after approval',
        proposal: 'Set a clear payment deadline',
      },
    }])).resolves.toBe(draft)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('retries once when a NVIDIA request times out', async () => {
    const draft = 'Subject: Payment terms\n\nPlease set payment due within 30 days.'
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new DOMException('The request timed out', 'TimeoutError'))
      .mockResolvedValueOnce(mockCompletion(draft))
    vi.stubGlobal('fetch', fetchMock)

    await expect(generateSmartNegotiation([{
      clause: 'Delayed payment',
      severity: 'high',
      negotiation: {
        issue: 'Payment is due 90 days after approval',
        proposal: 'Set a clear payment deadline',
      },
    }])).resolves.toBe(draft)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('removes model-generated statute citations and precedents from enrichment', async () => {
    const unsafeResponse = {
      ...ENHANCED_INSIGHT,
      extraCommentary: 'Section 17 of the Indian Contract Act defines lawful objects.',
    }
    const fetchMock = vi.fn(() => Promise.resolve(mockCompletion(JSON.stringify(unsafeResponse))))
    vi.stubGlobal('fetch', fetchMock)

    await expect(enhanceWithRAG({
      contractText: 'Payment is due 90 days after client approval.',
      detectedRisks: [{ clause: 'Delayed payment', severity: 'high' }],
    })).resolves.toEqual(SAFE_ENHANCED_INSIGHT)
  })

  it('retries malformed enrichment once and accepts a corrected JSON response', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(mockCompletion('not valid JSON'))
      .mockResolvedValueOnce(mockCompletion(JSON.stringify(ENHANCED_INSIGHT)))
    vi.stubGlobal('fetch', fetchMock)

    await expect(enhanceWithRAG({
      contractText: 'A fictional contract.',
      detectedRisks: [],
    })).resolves.toEqual(SAFE_ENHANCED_INSIGHT)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('retries enrichment when citations appear in generated prose', async () => {
    const citationBearingInsight = {
      ...ENHANCED_INSIGHT,
      legalGrounding: {
        ...ENHANCED_INSIGHT.legalGrounding,
        standardPractices: ['Section 17 of the Indian Contract Act defines lawful objects.'],
      },
    }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(mockCompletion(JSON.stringify(citationBearingInsight)))
      .mockResolvedValueOnce(mockCompletion(JSON.stringify(ENHANCED_INSIGHT)))
    vi.stubGlobal('fetch', fetchMock)

    await expect(enhanceWithRAG({
      contractText: 'A fictional contract.',
      detectedRisks: [],
    })).resolves.toEqual(SAFE_ENHANCED_INSIGHT)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('uses the rule-based email if NVIDIA generates a legal citation', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(mockCompletion(
      'Subject: Contract terms\n\nSection 17 of the Indian Contract Act applies.',
    )))
    vi.stubGlobal('fetch', fetchMock)

    const email = await generateSmartNegotiation([{
      clause: 'Delayed payment',
      severity: 'high',
      negotiation: {
        issue: 'Payment is due 90 days after approval',
        proposal: 'Set a clear payment deadline',
      },
    }])

    expect(email).toContain('Subject: Request for Contract Alignment')
    expect(email).not.toMatch(/Section 17/i)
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
