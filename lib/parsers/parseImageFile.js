/**
 * Image File Parser (Placeholder)
 * Handles image files - currently marks as OCR needed
 * Future: Implement OCR using Tesseract or similar
 */

const fs = require('fs').promises;
const path = require('path');

/**
 * Parse image file (placeholder)
 * @param {string} filePath - Path to the image file
 * @param {Object} options - Parse options
 * @returns {Promise<Object>} Parsed document data
 */
async function parseImageFile(filePath, options = {}) {
  try {
    const stats = await fs.stat(filePath);
    const ext = path.extname(filePath).toLowerCase();
    
    // Image processing is not implemented yet
    // Future: Use Tesseract.js or similar for OCR
    
    return {
      success: true,
      extractedText: `[Image file uploaded: ${path.basename(filePath)}]\n\nOCR/vision support not yet implemented. The image is stored and can be processed when OCR is available.`,
      pageCount: null,
      slideCount: null,
      metadata: {
        fileSize: stats.size,
        fileType: ext,
        dimensions: 'unknown', // Would need sharp or similar to get dimensions
        mimeType: getImageMimeType(ext)
      },
      needsOcr: true,
      ocrReason: 'Image files require OCR/vision processing which is not yet implemented'
    };
    
  } catch (error) {
    return {
      success: false,
      error: error.message,
      extractedText: null,
      needsOcr: true
    };
  }
}

function getImageMimeType(ext) {
  const mimeTypes = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp'
  };
  return mimeTypes[ext] || 'image/unknown';
}

module.exports = parseImageFile;
