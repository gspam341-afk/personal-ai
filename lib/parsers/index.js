/**
 * Document Parsers Index
 * Central export for all file type parsers
 */

const parseTextFile = require('./parseTextFile');
const parsePdfFile = require('./parsePdfFile');
const parseDocxFile = require('./parseDocxFile');
const parsePptxFile = require('./parsePptxFile');
const parseImageFile = require('./parseImageFile');

// Map file extensions to parsers
const parsers = {
  // Text files
  'txt': parseTextFile,
  'md': parseTextFile,
  'markdown': parseTextFile,
  
  // PDF
  'pdf': parsePdfFile,
  
  // Word
  'docx': parseDocxFile,
  'doc': parseDocxFile,
  
  // PowerPoint
  'pptx': parsePptxFile,
  'ppt': parsePptxFile,
  
  // Images (placeholder for now)
  'png': parseImageFile,
  'jpg': parseImageFile,
  'jpeg': parseImageFile,
  'webp': parseImageFile
};

/**
 * Get parser for a given file extension
 * @param {string} extension - File extension (without dot)
 * @returns {Function|null} Parser function or null if not supported
 */
function getParser(extension) {
  const ext = extension.toLowerCase().replace(/^\./, '');
  return parsers[ext] || null;
}

/**
 * Check if file type is supported
 * @param {string} extension - File extension
 * @returns {boolean}
 */
function isSupported(extension) {
  return getParser(extension) !== null;
}

/**
 * Get list of supported extensions
 * @returns {string[]}
 */
function getSupportedExtensions() {
  return Object.keys(parsers);
}

/**
 * Get MIME type for file extension
 * @param {string} extension 
 * @returns {string}
 */
function getMimeType(extension) {
  const mimeTypes = {
    'txt': 'text/plain',
    'md': 'text/markdown',
    'markdown': 'text/markdown',
    'pdf': 'application/pdf',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'doc': 'application/msword',
    'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'ppt': 'application/vnd.ms-powerpoint',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'webp': 'image/webp'
  };
  
  const ext = extension.toLowerCase().replace(/^\./, '');
  return mimeTypes[ext] || 'application/octet-stream';
}

module.exports = {
  getParser,
  isSupported,
  getSupportedExtensions,
  getMimeType,
  parsers: {
    parseTextFile,
    parsePdfFile,
    parseDocxFile,
    parsePptxFile,
    parseImageFile
  }
};
