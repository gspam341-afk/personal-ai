/**
 * PPTX File Parser
 * Handles .pptx and .ppt files with slide text extraction
 */

const fs = require('fs').promises;

// Lazy load pptx-parser
let PptxParser = null;

async function getPptxParser() {
  if (!PptxParser) {
    try {
      const pptxModule = require('pptx-parser');
      PptxParser = pptxModule;
    } catch (error) {
      // Fallback: try node-pptx
      try {
        PptxParser = require('node-pptx');
      } catch (fallbackError) {
        throw new Error('No PPTX parser available. Run: npm install pptx-parser or node-pptx');
      }
    }
  }
  return PptxParser;
}

/**
 * Parse PPTX file
 * @param {string} filePath - Path to the PPTX file
 * @param {Object} options - Parse options
 * @returns {Promise<Object>} Parsed document data with per-slide text
 */
async function parsePptxFile(filePath, options = {}) {
  try {
    // Read file
    const dataBuffer = await fs.readFile(filePath);
    
    // Try to use pptx2json if available (simpler approach)
    let slideTexts = [];
    
    try {
      const pptx2json = require('pptx2json');
      const pptxData = await pptx2json.parse(filePath);
      
      // Extract text from each slide
      if (pptxData && pptxData.slides) {
        slideTexts = pptxData.slides.map((slide, index) => {
          const texts = [];
          
          // Extract text from all shapes in the slide
          if (slide.shapes) {
            slide.shapes.forEach(shape => {
              if (shape.text) {
                texts.push(shape.text);
              }
            });
          }
          
          return {
            slideNumber: index + 1,
            text: texts.join('\n').trim()
          };
        });
      }
    } catch (parserError) {
      // Fallback: use basic extraction
      console.log('PPTX parser not available, using basic mode');
      return {
        success: true,
        extractedText: '[PPTX file uploaded - text extraction requires pptx2json package]',
        pageCount: null,
        slideCount: null,
        slideTexts: [],
        metadata: {
          fileSize: dataBuffer.length,
          note: 'Install pptx2json for full extraction: npm install pptx2json'
        },
        needsOcr: false,
        partialExtraction: true
      };
    }
    
    // Combine all slide texts with slide markers
    const fullText = slideTexts
      .filter(s => s.text.length > 0)
      .map(s => `[Slide ${s.slideNumber}]\n${s.text}`)
      .join('\n\n');
    
    return {
      success: true,
      extractedText: fullText.trim(),
      pageCount: null,
      slideCount: slideTexts.length,
      slideTexts: slideTexts.filter(s => s.text.length > 0),
      metadata: {
        charCount: fullText.length,
        slideCount: slideTexts.length,
        nonEmptySlides: slideTexts.filter(s => s.text.length > 0).length
      },
      needsOcr: false
    };
    
  } catch (error) {
    return {
      success: false,
      error: error.message,
      extractedText: null,
      pageCount: null,
      slideCount: null,
      needsOcr: false
    };
  }
}

module.exports = parsePptxFile;
