import { describe, it, expect } from 'vitest'
import PDFDocument from 'pdfkit'

const { extractContractText } = await import('../src/ai/utils/document-processor.js')

async function createPdf(text: string): Promise<Buffer> {
  const document = new PDFDocument()
  const chunks: Buffer[] = []
  document.on('data', (chunk: Buffer) => chunks.push(chunk))
  const finished = new Promise<void>((resolve, reject) => {
    document.on('end', resolve)
    document.on('error', reject)
  })

  document.text(text)
  document.end()
  await finished

  return Buffer.concat(chunks)
}

describe('extractContractText', () => {
  it('extracts text from a text-based PDF', async () => {
    const buffer = await createPdf(
      'Freelancer assigns intellectual property. Payment terms are Net-90.'
    )

    const text = await extractContractText({
      buffer,
      originalname: 'sample.pdf',
      mimetype: 'application/pdf',
    });

    expect(text).toMatch(/intellectual property/i);
    expect(text).toMatch(/Net-90/i);
    expect(text.length).toBeGreaterThan(20);
  });

  it('recovers readable text when a PDF cross-reference entry is invalid', async () => {
    const buffer = await createPdf('Readable contract with unlimited liability.')
    const xrefStart = buffer.indexOf(Buffer.from('\nxref\n')) + 1
    expect(xrefStart).toBeGreaterThan(0)

    const firstEntryStart = buffer.indexOf(Buffer.from('\n'), xrefStart) + 1
    const firstObjectEntryStart = buffer.indexOf(Buffer.from('\n'), firstEntryStart) + 1
    const firstInUseEntryStart = buffer.indexOf(Buffer.from('\n'), firstObjectEntryStart) + 1
    const malformedPdf = Buffer.from(buffer)
    malformedPdf.write('9999999999', firstInUseEntryStart, 'ascii')

    const text = await extractContractText({
      buffer: malformedPdf,
      originalname: 'malformed-xref.pdf',
      mimetype: 'application/pdf',
    })

    expect(text).toMatch(/unlimited liability/i)
  });
});
