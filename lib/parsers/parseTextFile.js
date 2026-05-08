/**
 * Text File Parser
 * Handles .txt and .md files
 */

const fs = require('fs').promises;

/**
 * Parse text file (.txt, .md)
 * @param {string} filePath - Path to the file
 * @param {Object} options - Parse options
 * @returns {Promise<Object>} Parsed document data
 */
async function parseTextFile(filePath, options = {}) {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    
    return {
      success: true,
      extractedText: content,
      pageCount: null,
      slideCount: null,
      metadata: {
        charCount: content.length,
        lineCount: content.split('\n').length,
        wordCount: content.split(/\s+/).filter(w => w.length > 0).length
      },
      needsOcr: false
    };
  } catch (error) {
    return {
      success: false,
      error: error.message,
      extractedText: null,
      needsOcr: false
    };
  }
}

module.exports = parseTextFile;
