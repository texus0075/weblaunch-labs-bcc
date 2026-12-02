import { normalizePhoneNumber } from './phone';
import type { ParsedSpreadsheet } from './excel';

export interface PdfTextToken {
  text: string;
  x: number;
  y: number;
  width: number;
}

export interface PdfVisualLine {
  y: number;
  tokens: PdfTextToken[];
}

const PDF_HEADER_KEYWORDS =
  /business|company|shop|clinic|hotel|cafe|restaurant|name|mobile|phone|whatsapp|contact|number|\bmob\b|city|location|address|category|email|status|rating|notes/i;

/**
 * Groups positioned PDF text items into top-to-bottom visual lines sorted left-to-right.
 */
export function groupPdfTokensIntoLines(tokens: PdfTextToken[]): PdfVisualLine[] {
  const nonEmpty = tokens.filter((t) => t.text.trim().length > 0);
  nonEmpty.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: PdfVisualLine[] = [];
  for (const token of nonEmpty) {
    const existing = lines.find((line) => Math.abs(line.y - token.y) <= 3.5);
    if (existing) {
      existing.tokens.push(token);
    } else {
      lines.push({ y: token.y, tokens: [token] });
    }
  }

  for (const line of lines) {
    line.tokens.sort((a, b) => a.x - b.x);
  }
  return lines;
}

function splitLineIntoCells(tokens: PdfTextToken[]): Array<{ x: number; text: string }> {
  if (tokens.length === 0) return [];
  const cells: Array<{ x: number; endX: number; text: string }> = [];

  for (const token of tokens) {
    const clean = token.text.trim();
    if (!clean) continue;
    const prev = cells[cells.length - 1];
    const gap = prev ? token.x - prev.endX : Infinity;
    if (prev && gap < 10) {
      prev.text = `${prev.text} ${clean}`.replace(/\s+/g, ' ').trim();
      prev.endX = Math.max(prev.endX, token.x + Math.max(token.width, clean.length * 4));
    } else {
      cells.push({
        x: token.x,
        endX: token.x + Math.max(token.width, clean.length * 4),
        text: clean,
      });
    }
  }

  return cells.map(({ x, text }) => ({ x, text }));
}

function tryExtractTableFromPdfPages(pages: PdfVisualLine[][]): ParsedSpreadsheet | null {
  for (let p = 0; p < pages.length; p++) {
    const lines = pages[p];
    const scanLimit = Math.min(20, lines.length);
    for (let i = 0; i < scanLimit; i++) {
      const cells = splitLineIntoCells(lines[i].tokens);
      if (cells.length < 2) continue;

      const keywordMatches = cells.filter((c) => c.text.length <= 45 && PDF_HEADER_KEYWORDS.test(c.text));
      const hasNameOrPhone = cells.some((c) => /business|name|shop|clinic|mobile|phone|whatsapp|contact|number|\bmob\b/i.test(c.text));
      if (keywordMatches.length < 2 || !hasNameOrPhone) continue;

      const headers = cells.map((c, idx) => c.text || `Column ${idx + 1}`);
      const colAnchors = cells.map((c) => c.x);
      const rows: Record<string, unknown>[] = [];

      for (let pageIdx = p; pageIdx < pages.length; pageIdx++) {
        const startRow = pageIdx === p ? i + 1 : 0;
        for (let r = startRow; r < pages[pageIdx].length; r++) {
          const rowCells = splitLineIntoCells(pages[pageIdx][r].tokens);
          if (rowCells.length === 0) continue;

          // Skip repeated table header rows on subsequent pages
          const rowJoined = rowCells.map((c) => c.text).join('|');
          if (rowJoined === headers.join('|')) continue;

          const rowObj: Record<string, unknown> = {};
          headers.forEach((h) => {
            rowObj[h] = '';
          });

          for (const cell of rowCells) {
            let bestCol = 0;
            let bestDist = Infinity;
            for (let cIdx = 0; cIdx < colAnchors.length; cIdx++) {
              const dist = Math.abs(cell.x - colAnchors[cIdx]);
              if (dist < bestDist) {
                bestDist = dist;
                bestCol = cIdx;
              }
            }
            const key = headers[bestCol];
            rowObj[key] = rowObj[key] ? `${String(rowObj[key])} ${cell.text}` : cell.text;
          }

          if (Object.values(rowObj).some((v) => String(v).trim() !== '')) {
            rows.push(rowObj);
          }
        }
      }

      if (rows.length > 0) {
        return {
          fileName: 'imported-leads.pdf',
          sheetNames: ['PDF Table'],
          sheets: { 'PDF Table': { headers, rows } },
        };
      }
    }
  }
  return null;
}

/**
 * Converts structured or unstructured PDF lines into spreadsheet rows by matching table headers
 * first, then falling back to phone-anchored lead extraction for directory/list PDFs.
 */
export function extractLeadsFromPdfPages(pages: PdfVisualLine[][], fileName = 'leads.pdf'): ParsedSpreadsheet {
  const tableResult = tryExtractTableFromPdfPages(pages);
  if (tableResult) {
    return { ...tableResult, fileName };
  }

  const allLineTexts = pages
    .flat()
    .map((line) =>
      line.tokens
        .map((t) => t.text.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean);

  const phoneRegex = /(?:\+?91[\s.-]*)?(?:0\d{2,4}[\s.-]*)?[6-9]\d{4}[\s.-]?\d{5}|\+\d{1,3}[\s.-]?\d{6,12}/g;
  const rows: Record<string, unknown>[] = [];

  for (let i = 0; i < allLineTexts.length; i++) {
    const lineText = allLineTexts[i];
    const matches = lineText.match(phoneRegex);
    if (!matches) continue;

    const validPhone = matches.find((m) => normalizePhoneNumber(m).isValid);
    if (!validPhone) continue;

    const emailMatch = lineText.match(/[\w.+-]+@[\w.-]+\.\w+/);
    const ratingMatch = lineText.match(/(\d\.\d)\s*(?:★|\*?rating)/i);

    let remainder = lineText;
    for (const m of matches) {
      remainder = remainder.replace(m, ' ');
    }
    if (emailMatch) remainder = remainder.replace(emailMatch[0], ' ');

    const segments = remainder
      .split(/\s*[|•·—–]\s*|\s+-\s+/)
      .map((s) => s.replace(/^[\d.)\s-]+/, '').trim())
      .filter((s) => s.length > 1 && !/^(tel|mob|mobile|phone|call|whatsapp|ph):?$/i.test(s));

    let businessName = segments[0] ?? '';
    let city = segments[1] ?? '';
    const extraSegments = segments.slice(2);

    // If the phone number was on its own line, look one line above for business name
    if (!businessName && i > 0) {
      const prevLine = allLineTexts[i - 1];
      if (!prevLine.match(phoneRegex)) {
        businessName = prevLine.replace(/^[\d.)\s-]+/, '').trim();
      }
    }

    if (!businessName) continue;

    const notesParts: string[] = [];
    if (emailMatch) notesParts.push(`Email: ${emailMatch[0]}`);
    if (extraSegments.length > 0) notesParts.push(extraSegments.join(' | '));

    rows.push({
      'Business Name': businessName,
      'Mobile Number': validPhone,
      'City / Location': city,
      'Rating': ratingMatch ? ratingMatch[1] : '',
      'Additional Notes': notesParts.join(' | '),
    });
  }

  if (rows.length === 0) {
    throw new Error(
      'No readable business phone leads were found in this PDF. If it is a scanned image PDF, export it as Excel/CSV or copy-paste the text.'
    );
  }

  return {
    fileName,
    sheetNames: ['PDF Extracted Leads'],
    sheets: {
      'PDF Extracted Leads': {
        headers: ['Business Name', 'Mobile Number', 'City / Location', 'Rating', 'Additional Notes'],
        rows,
      },
    },
  };
}

export async function parsePdfLeadsFile(file: File): Promise<ParsedSpreadsheet> {
  const pdfjs = await import('pdfjs-dist');
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  const pages: PdfVisualLine[][] = [];
  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const tokens: PdfTextToken[] = [];
    for (const item of content.items) {
      if ('str' in item && typeof item.str === 'string' && item.str.trim()) {
        tokens.push({
          text: item.str,
          x: Number(item.transform?.[4] ?? 0),
          y: Number(item.transform?.[5] ?? 0),
          width: Number(item.width ?? 0),
        });
      }
    }
    pages.push(groupPdfTokensIntoLines(tokens));
  }

  return extractLeadsFromPdfPages(pages, file.name);
}
