/**
 * DOCX File Parser
 * Handles .docx and .doc files
 */

const fs = require('fs').promises;

// Lazy load mammoth to avoid issues if not installed
let mammoth = null;

async function getMammoth() {
  if (!mammoth) {
    try {
      mammoth = require('mammoth');
    } catch (error) {
      throw new Error('mammoth package not installed. Run: npm install mammoth');
    }
  }
  return mammoth;
}

/**
 * Parse DOCX file
 * @param {string} filePath - Path to the DOCX file
 * @param {Object} options - Parse options
 * @returns {Promise<Object>} Parsed document data
 */
async function parseDocxFile(filePath, options = {}) {
  try {
    const mammothLib = await getMammoth();
    const dataBuffer = await fs.readFile(filePath);
    
    // Extract raw text
    const result = await mammothLib.extractRawText({ buffer: dataBuffer });
    
    const extractedText = result.value || '';
    const messages = result.messages || [];
    
    // Check for warnings
    const hasWarnings = messages.length > 0;
    
    return {
      success: true,
      extractedText: extractedText.trim(),
      pageCount: null, // DOCX doesn't have reliable page count
      slideCount: null,
      metadata: {
        charCount: extractedText.length,
        wordCount: extractedText.split(/\s+/).filter(w => w.length > 0).length,
        warnings: hasWarnings ? messages.map(m => m.message) : [],
        lineCount: extractedText.split('\n').length
      },
      needsOcr: false,
      warnings: hasWarnings ? messages : null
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

module.exports = parseDocxFile;
