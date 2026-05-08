/**
 * Document Processor
 * Central module for document ingestion, parsing, chunking, and embedding
 */

const path = require('path');
const { v4: uuidv4 } = require('uuid');
const parsers = require('./parsers');
const { generateEmbedding } = require('./embeddings');

// Chunking configuration
const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;

/**
 * Process a document from file upload to ready state
 * @param {Object} options - Processing options
 * @param {string} options.filePath - Path to uploaded file
 * @param {string} options.originalName - Original filename
 * @param {string} options.notebookId - Workspace/notebook ID
 * @param {Function} options.onStatusUpdate - Callback for status updates
 * @returns {Promise<Object>} Processed document
 */
async function processDocument({ filePath, originalName, notebookId, onStatusUpdate, existingDocumentId }) {
  const documentId = existingDocumentId || uuidv4();
  const ext = path.extname(originalName).toLowerCase().replace(/^\./, '');
  const fileType = ext;
  
  // Check if file type is supported
  if (!parsers.isSupported(ext)) {
    throw new Error(`Unsupported file type: ${ext}`);
  }
  
  // Get file stats
  const fs = require('fs').promises;
  const stats = await fs.stat(filePath);
  
  // Initialize document
  let document = {
    id: documentId,
    notebookId: notebookId,
    filename: originalName,
    fileType: fileType,
    mimeType: parsers.getMimeType(ext),
    originalSize: stats.size,
    extractedText: null,
    chunks: [],
    status: 'uploaded',
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: {}
  };
  
  try {
    // Step 1: Extract text
    updateStatus(document, 'extracting', onStatusUpdate);
    
    const parser = parsers.getParser(ext);
    const parseResult = await parser(filePath);
    
    if (!parseResult.success) {
      throw new Error(`Failed to parse document: ${parseResult.error}`);
    }
    
    document.extractedText = parseResult.extractedText;
    document.metadata = {
      ...document.metadata,
      ...parseResult.metadata
    };
    
    // Check if OCR is needed
    if (parseResult.needsOcr) {
      document.status = 'ocr_needed';
      document.error = parseResult.ocrReason || 'OCR required';
      document.updatedAt = new Date().toISOString();
      updateStatus(document, 'ocr_needed', onStatusUpdate);
      return document;
    }
    
    // Step 2: Chunk the text
    updateStatus(document, 'chunking', onStatusUpdate);
    
    const chunks = createChunks(document.extractedText, {
      documentId: documentId,
      notebookId: notebookId,
      filename: originalName,
      fileType: fileType,
      slideTexts: parseResult.slideTexts || null,
      pageCount: parseResult.pageCount
    });
    
    document.chunks = chunks;
    
    // Step 3: Generate embeddings for chunks
    updateStatus(document, 'embedding', onStatusUpdate);
    
    for (let i = 0; i < document.chunks.length; i++) {
      const chunk = document.chunks[i];
      
      try {
        const embedding = await generateEmbedding(chunk.content);
        chunk.embedding = embedding;
        chunk.embeddingStatus = 'embedded';
        chunk.embeddingCreatedAt = new Date().toISOString();
      } catch (embeddingError) {
        console.error(`Failed to embed chunk ${chunk.chunkIndex}:`, embeddingError);
        chunk.embeddingStatus = 'error';
        chunk.embeddingError = embeddingError.message;
      }
      
      // Update progress every 5 chunks
      if (i % 5 === 0) {
        document.metadata.embeddingProgress = {
          current: i + 1,
          total: document.chunks.length
        };
        updateStatus(document, 'embedding', onStatusUpdate);
      }
    }
    
    // Mark as ready
    document.status = 'ready';
    document.updatedAt = new Date().toISOString();
    updateStatus(document, 'ready', onStatusUpdate);
    
    return document;
    
  } catch (error) {
    document.status = 'error';
    document.error = error.message;
    document.updatedAt = new Date().toISOString();
    updateStatus(document, 'error', onStatusUpdate);
    return document;
  }
}

/**
 * Create chunks from extracted text
 * @param {string} text - Full extracted text
 * @param {Object} metadata - Chunk metadata
 * @returns {Array} Array of chunks
 */
function createChunks(text, metadata) {
  const chunks = [];
  const { documentId, notebookId, filename, fileType, slideTexts, pageCount } = metadata;
  
  // Special handling for PPTX with slide texts
  if (slideTexts && slideTexts.length > 0) {
    // Create chunks per slide
    slideTexts.forEach((slide) => {
      if (!slide.text || slide.text.trim().length === 0) return;
      
      const chunkId = uuidv4();
      chunks.push({
        id: chunkId,
        documentId: documentId,
        notebookId: notebookId,
        filename: filename,
        fileType: fileType,
        chunkIndex: chunks.length,
        pageNumber: null,
        slideNumber: slide.slideNumber,
        content: slide.text.trim(),
        embedding: null,
        embeddingStatus: 'pending',
        createdAt: new Date().toISOString()
      });
    });
    
    return chunks;
  }
  
  // Standard chunking for other document types
  let start = 0;
  let chunkIndex = 0;
  
  while (start < text.length) {
    const end = Math.min(start + CHUNK_SIZE, text.length);
    const chunkContent = text.slice(start, end);
    
    // Try to break at sentence or paragraph boundary
    const adjustedEnd = findBetterBreak(text, start, end);
    const finalContent = text.slice(start, adjustedEnd);
    
    if (finalContent.trim().length === 0) {
      start = adjustedEnd - CHUNK_OVERLAP;
      if (start >= adjustedEnd) start = adjustedEnd;
      continue;
    }
    
    const chunkId = uuidv4();
    
    // Estimate page number if we have total page count
    let pageNumber = null;
    if (pageCount && text.length > 0) {
      const progress = start / text.length;
      pageNumber = Math.floor(progress * pageCount) + 1;
    }
    
    chunks.push({
      id: chunkId,
      documentId: documentId,
      notebookId: notebookId,
      filename: filename,
      fileType: fileType,
      chunkIndex: chunkIndex,
      pageNumber: pageNumber,
      slideNumber: null,
      content: finalContent.trim(),
      embedding: null,
      embeddingStatus: 'pending',
      createdAt: new Date().toISOString()
    });
    
    chunkIndex++;
    
    // Move start position with overlap
    start = adjustedEnd - CHUNK_OVERLAP;
    
    // Prevent infinite loop
    if (start >= adjustedEnd) {
      start = adjustedEnd;
    }
  }
  
  return chunks;
}

/**
 * Find better break point at sentence or paragraph boundary
 * @param {string} text - Full text
 * @param {number} start - Start position
 * @param {number} end - End position
 * @returns {number} Adjusted end position
 */
function findBetterBreak(text, start, end) {
  if (end >= text.length) return end;
  
  // Look for paragraph break first
  const searchRange = Math.min(100, end - start);
  for (let i = 0; i < searchRange; i++) {
    const pos = end - i;
    if (pos <= start) break;
    
    // Check for paragraph break (double newline)
    if (text.slice(pos - 2, pos) === '\n\n') {
      return pos;
    }
  }
  
  // Look for sentence end
  for (let i = 0; i < searchRange; i++) {
    const pos = end - i;
    if (pos <= start) break;
    
    const char = text[pos];
    const prevChar = text[pos - 1];
    
    // Sentence end followed by space or newline
    if ((char === ' ' || char === '\n') && /[.!?]/.test(prevChar)) {
      return pos;
    }
  }
  
  // Look for any whitespace
  for (let i = 0; i < searchRange; i++) {
    const pos = end - i;
    if (pos <= start) break;
    
    if (/\s/.test(text[pos])) {
      return pos;
    }
  }
  
  return end;
}

/**
 * Update document status and notify callback
 * @param {Object} document - Document object
 * @param {string} status - New status
 * @param {Function} callback - Status update callback
 */
function updateStatus(document, status, callback) {
  document.status = status;
  document.updatedAt = new Date().toISOString();
  
  if (callback && typeof callback === 'function') {
    callback(document);
  }
}

/**
 * Get status text for display
 * @param {string} status - Status code
 * @returns {string} Human-readable status
 */
function getStatusText(status) {
  const statusMap = {
    'uploaded': 'Uploaded',
    'extracting': 'Extracting text...',
    'extracted': 'Text extracted',
    'chunking': 'Chunking...',
    'embedding': 'Embedding...',
    'ready': 'Ready',
    'ocr_needed': 'OCR needed',
    'error': 'Error'
  };
  return statusMap[status] || status;
}

module.exports = {
  processDocument,
  createChunks,
  getStatusText,
  CHUNK_SIZE,
  CHUNK_OVERLAP
};
