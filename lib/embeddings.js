/**
 * Embeddings Module
 * Handles text embedding generation using nomic-embed-text
 */

const fetch = require('node-fetch');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text';

/**
 * Generate embedding for a text
 * @param {string} text - Text to embed
 * @returns {Promise<number[]>} Embedding vector
 */
async function generateEmbedding(text) {
  if (!text || text.trim().length === 0) {
    throw new Error('Cannot embed empty text');
  }
  
  // Truncate very long texts (nomic-embed-text has ~8192 token limit)
  const maxChars = 30000; // Conservative limit
  const truncatedText = text.length > maxChars 
    ? text.slice(0, maxChars) + '...'
    : text;
  
  try {
    const response = await fetch(`${OLLAMA_URL}/api/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: EMBED_MODEL,
        prompt: truncatedText
      })
    });
    
    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Embedding API error: ${response.status} - ${error}`);
    }
    
    const data = await response.json();
    
    if (!data.embedding || !Array.isArray(data.embedding)) {
      throw new Error('Invalid embedding response from API');
    }
    
    return data.embedding;
    
  } catch (error) {
    console.error('Embedding generation failed:', error);
    throw error;
  }
}

/**
 * Generate embeddings for multiple texts in batch
 * @param {string[]} texts - Array of texts
 * @param {Object} options - Batch options
 * @returns {Promise<Array>} Array of {text, embedding} objects
 */
async function generateEmbeddingsBatch(texts, options = {}) {
  const { onProgress } = options;
  const results = [];
  
  for (let i = 0; i < texts.length; i++) {
    try {
      const embedding = await generateEmbedding(texts[i]);
      results.push({
        text: texts[i],
        embedding: embedding,
        success: true
      });
      
      if (onProgress) {
        onProgress({
          current: i + 1,
          total: texts.length,
          success: true
        });
      }
    } catch (error) {
      console.error(`Failed to embed text ${i}:`, error);
      results.push({
        text: texts[i],
        embedding: null,
        success: false,
        error: error.message
      });
      
      if (onProgress) {
        onProgress({
          current: i + 1,
          total: texts.length,
          success: false,
          error: error.message
        });
      }
    }
  }
  
  return results;
}

/**
 * Calculate cosine similarity between two vectors
 * @param {number[]} a - First vector
 * @param {number[]} b - Second vector
 * @returns {number} Cosine similarity (-1 to 1)
 */
function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  
  if (normA === 0 || normB === 0) return 0;
  
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Find most similar chunks to a query
 * @param {number[]} queryEmbedding - Query embedding vector
 * @param {Array} chunks - Array of chunks with embeddings
 * @param {number} topN - Number of results to return
 * @returns {Array} Top N most similar chunks
 */
function findSimilarChunks(queryEmbedding, chunks, topN = 5) {
  // Filter chunks that have embeddings
  const embeddableChunks = chunks.filter(c => c.embedding && Array.isArray(c.embedding));
  
  if (embeddableChunks.length === 0) {
    return [];
  }
  
  // Calculate similarity for each chunk
  const scored = embeddableChunks.map(chunk => ({
    ...chunk,
    similarity: cosineSimilarity(queryEmbedding, chunk.embedding)
  }));
  
  // Sort by similarity (descending) and take top N
  const sorted = scored
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topN);
  
  return sorted;
}

module.exports = {
  generateEmbedding,
  generateEmbeddingsBatch,
  cosineSimilarity,
  findSimilarChunks,
  EMBED_MODEL
};
