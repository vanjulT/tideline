// Reads the text out of a CV file, inside the browser. The file is never uploaded anywhere.
// Supports PDF, Word (.docx) and plain text (.txt, .md).

export const ACCEPTED = '.pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain'

const MAX_FILE = 10 * 1024 * 1024 // 10 MB
const MAX_TEXT = 20 * 1024 * 1024 // a small Word file can unpack into something enormous
const MAX_PAGES = 50
const TOO_BIG = 'This file is too big for a CV. Use one under 10 MB, with 50 pages at most.'

export async function readCvFile(file) {
  if (file.size > MAX_FILE) throw new Error(TOO_BIG)
  const name = file.name.toLowerCase()
  let text
  if (name.endsWith('.pdf') || file.type === 'application/pdf') text = await readPdf(file)
  else if (name.endsWith('.docx')) text = await readDocx(file)
  else if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) text = await file.text()
  else throw new Error('Use a PDF, Word (.docx) or text file.')

  text = text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (text.length < 30) {
    throw new Error('No text found in this file. If your CV is a scanned image, export it again as a PDF with text, or paste it below.')
  }
  return text
}

// ---------- PDF (pdf.js, loaded only when needed) ----------

async function readPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  if (pdf.numPages > MAX_PAGES) throw new Error(TOO_BIG)
  const pages = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n)
    const content = await page.getTextContent()
    let line = ''
    const lines = []
    for (const item of content.items) {
      line += item.str
      if (item.hasEOL) {
        lines.push(line)
        line = ''
      } else if (item.str && !item.str.endsWith(' ')) {
        line += ' '
      }
    }
    if (line) lines.push(line)
    pages.push(lines.join('\n'))
  }
  return pages.join('\n\n')
}

// ---------- Word .docx (a zip file; we only need word/document.xml) ----------

async function readDocx(file) {
  const xml = await unzipEntry(new Uint8Array(await file.arrayBuffer()), 'word/document.xml')
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

// A tiny zip reader: finds one file in the zip and unpacks it with the browser's own DecompressionStream.
export async function unzipEntry(bytes, wanted, maxBytes = MAX_TEXT) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  // The "end of central directory" record sits at the end of the file.
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('This Word file looks damaged.')

  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const decoder = new TextDecoder()

  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break
    const method = view.getUint16(p + 10, true)
    const compressedSize = view.getUint32(p + 20, true)
    const nameLength = view.getUint16(p + 28, true)
    const extraLength = view.getUint16(p + 30, true)
    const commentLength = view.getUint16(p + 32, true)
    const localOffset = view.getUint32(p + 42, true)
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLength))

    if (name === wanted) {
      const localNameLength = view.getUint16(localOffset + 26, true)
      const localExtraLength = view.getUint16(localOffset + 28, true)
      const start = localOffset + 30 + localNameLength + localExtraLength
      const data = bytes.subarray(start, start + compressedSize)
      if (method === 0) return decoder.decode(data)
      if (method !== 8) throw new Error('This Word file uses an unusual format. Save it again as .docx or PDF.')
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      // Stops while unpacking, before the browser's memory fills up
      let total = 0
      const parts = []
      const reader = stream.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.length
        if (total > maxBytes) {
          reader.cancel().catch(() => {})
          throw new Error(TOO_BIG)
        }
        parts.push(value)
      }
      return await new Blob(parts).text()
    }
    p += 46 + nameLength + extraLength + commentLength
  }
  throw new Error('This does not look like a Word .docx file.')
}
