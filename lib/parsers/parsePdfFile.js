/**
 * PDF File Parser
 * Handles .pdf files with text extraction
 */

const fs = require('fs').promises;

// Lazy load pdf-parse to avoid issues if not installed
let pdfParse = null;

async function getPdfParser() {
  if (!pdfParse) {
    try {
      pdfParse = require('pdf-parse');
    } catch (error) {
      throw new Error('pdf-parse package not installed. Run: npm install pdf-parse');
    }
  }
  return pdfParse;
}

/**
 * Parse PDF file
 * @param {string} filePath - Path to the PDF file
 * @param {Object} options - Parse options
 * @returns {Promise<Object>} Parsed document data
 */
async function parsePdfFile(filePath, options = {}) {
  try {
    const pdfParser = await getPdfParser();
    const dataBuffer = await fs.readFile(filePath);
    
    const pdfData = await pdfParser(dataBuffer);
    
    const extractedText = pdfData.text || '';
    
    // Check if PDF has meaningful text content
    // If text is very short relative to page count, it might be scanned/image PDF
    const pageCount = pdfData.numpages || 1;
    const charCount = extractedText.length;
    const avgCharsPerPage = charCount / pageCount;
    
    // Heuristic: If less than 100 chars per page on average, likely needs OCR
    const needsOcr = avgCharsPerPage < 100 && pageCount > 0;
    
    // If needs OCR, return partial extraction but mark it
    if (needsOcr) {
      return {
        success: true,
        extractedText: extractedText.trim() || '[PDF appears to be image-based or scanned]',
        pageCount: pageCount,
        slideCount: null,
        metadata: {
          charCount: charCount,
          pageCount: pageCount,
          avgCharsPerPage: avgCharsPerPage.toFixed(2),
          info: pdfData.info || {}
        },
        needsOcr: true,
        ocrReason: 'Low text density - PDF may be scanned or image-based'
      };
    }
    
    return {
      success: true,
      extractedText: extractedText.trim(),
      pageCount: pageCount,
      slideCount: null,
      metadata: {
        charCount: charCount,
        pageCount: pageCount,
        avgCharsPerPage: avgCharsPerPage.toFixed(2),
        info: pdfData.info || {}
      },
      needsOcr: false
    };
    
  } catch (error) {
    return {
      success: false,
      error: error.message,
      extractedText: null,
      pageCount: null,
      needsOcr: false
    };
  }
}

module.exports = parsePdfFile;
