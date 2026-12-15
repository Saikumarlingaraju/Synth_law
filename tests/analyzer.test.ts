import { describe, it, expect, vi } from 'vitest'
import { analyzeContract } from '../src/ai/analyzer.js'
import { initializeRAG } from '../src/ai/rag-engine.js'

const SAMPLE_CONTRACT = `
The freelancer assigns all intellectual property to the client in perpetuity and waives moral rights.
Payment terms are Net-90 from the date of invoice.
The freelancer agrees to indemnify and hold harmless the client for all losses with unlimited liability.
This agreement is governed by Delaware courts.
`;

const FIVE_RISK_CONTRACT = `
1. The client may terminate this agreement at any time without paying for work completed.
2. Payment will be made within ninety (90) days after receipt of the invoice.
3. All copyrights in the deliverables are transferred to the client in perpetuity.
4. The freelancer has unlimited liability for any losses.
5. The client may request unlimited free revisions until satisfied.
`;

describe('analyzeContract', () => {
  it('detects major risk patterns and produces negotiation output', async () => {
    const result = await analyzeContract(SAMPLE_CONTRACT);

    const ids = result.risks.map((r) => r.id);

    expect(ids).toContain('ip_transfer');
    expect(ids).toContain('net_payment');
    expect(ids).toContain('unlimited_liability');
    expect(result.riskScore).toBeGreaterThan(0);
    expect(result.simplification.simplifiedText.length).toBeGreaterThan(0);
    expect(result.negotiation.draftEmail.length).toBeGreaterThan(0);
  });

  it('detects the five risky clause types in the production retest scenario', async () => {
    const result = await analyzeContract(FIVE_RISK_CONTRACT);
    const ids = result.risks.map((risk) => risk.id);

    expect(ids).toEqual(expect.arrayContaining([
      'termination_nonpayment',
      'net_payment',
      'ip_transfer',
      'unlimited_liability',
      'unlimited_revisions',
    ]));
    expect(ids).toHaveLength(5);
    expect(result.riskScore).toBe(100);
  });

  it('detects long payment periods tied to client approval', async () => {
    const result = await analyzeContract('Payment is due 90 days after client approval.');
    const paymentRisk = result.risks.find((risk) => risk.id === 'net_payment');

    expect(paymentRisk).toBeDefined();
    expect(paymentRisk?.severity).toBe('high');
    expect(paymentRisk?.legalReference).toContain('MSMED Act, Section 15');
    expect(paymentRisk?.legalReference).toContain('only if supplier eligibility');
    expect(paymentRisk?.legalReference).not.toContain('Indian Contract Act 1872');
    expect(paymentRisk?.explanation).toContain('client approval');
    expect(paymentRisk?.negotiation?.issue).toContain('client approval');
  });

  it('does not flag payment within 14 days of delivery', async () => {
    const result = await analyzeContract('Client pays within 14 days of delivery.');
    const ids = result.risks.map((risk) => risk.id);

    expect(ids).not.toContain('net_payment');
  });

  it('runs NVIDIA enrichment and email generation concurrently', async () => {
    const previousKey = process.env.NVIDIA_API_KEY;
    initializeRAG('test-nvidia-key');
    let activeRequests = 0;
    let maxConcurrentRequests = 0;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      activeRequests += 1;
      maxConcurrentRequests = Math.max(maxConcurrentRequests, activeRequests);
      await new Promise(resolve => setTimeout(resolve, 10));
      activeRequests -= 1;

      const request = JSON.parse(String(init?.body)) as {
        messages: Array<{ role: string; content: string }>;
      };
      const isEmailRequest = request.messages.some(message =>
        message.content.includes('Draft a professional contract negotiation email')
      );
      const content = isEmailRequest
        ? 'Subject: Payment terms\n\nPlease set payment due within 30 days.'
        : JSON.stringify({
            legalGrounding: { relevantSections: [], precedents: [], standardPractices: ['Use clear payment milestones.'] },
            alternativeLanguage: { hindi: 'भुगतान की समय-सीमा स्पष्ट रखें।', telugu: 'చెల్లింపు గడువును స్పష్టంగా ఉంచండి.' },
            negotiationStrategy: { tone: 'collaborative', priority: 8, emailTemplate: 'Please clarify the payment timeline.' },
          });
      return new Response(JSON.stringify({
        choices: [{ message: { content } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);

    try {
      const result = await analyzeContract('Payment is due 90 days after client approval.');
      expect(maxConcurrentRequests).toBe(2);
      expect(result.ragInsights).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
      initializeRAG(previousKey);
    }
  });
});
