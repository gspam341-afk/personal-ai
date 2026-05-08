const express = require("express");
const path = require("path");
const multer = require("multer");
const { v4: uuidv4 } = require("uuid");
const fs = require("fs").promises;

// Import document processing modules
const { processDocument, getStatusText } = require("./lib/documentProcessor");
const { generateEmbedding, findSimilarChunks } = require("./lib/embeddings");
const parsers = require("./lib/parsers");

const app = express();
const PORT = 3456;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// In-memory storage for documents (in production, use database)
const documents = new Map();
const chunks = new Map();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, "uploads");
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/^\./, "");
    if (parsers.isSupported(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${ext}. Supported: ${parsers.getSupportedExtensions().join(", ")}`));
    }
  }
});

// Chat-modeller du har hentet i Ollama
const CHAT_MODELS = [
  {
    id: "qwen3:8b",
    name: "Qwen3 8B",
    mode: "Deep Work",
    description: "Bedste allround model til analyse, kode og konceptudvikling"
  },
  {
    id: "qwen3:4b",
    name: "Qwen3 4B",
    mode: "Fast Chat",
    description: "Hurtig og let model til korte svar og flow"
  },
  {
    id: "gemma3:12b",
    name: "Gemma 3 12B",
    mode: "Writer Mode",
    description: "God til opsummering, tekst og pæn formulering"
  },
  {
    id: "deepseek-r1:8b",
    name: "DeepSeek R1 8B",
    mode: "Critic Mode",
    description: "God til kritik, reasoning og svage antagelser"
  },
  {
    id: "llama3.2",
    name: "Llama 3.2",
    mode: "Backup",
    description: "Ekstra backup-model"
  }
];

// Embedding-model, bruges senere til dokument-søgning/RAG
const EMBEDDING_MODEL = "nomic-embed-text";

// Sender listen af modeller til frontend
app.get("/api/models", (req, res) => {
  res.json({
    chatModels: CHAT_MODELS,
    embeddingModel: EMBEDDING_MODEL,
    defaultModel: "qwen3:8b"
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message, model } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        error: "Du skal skrive en besked."
      });
    }

    const selectedModel = model || "qwen3:8b";

    const allowedModel = CHAT_MODELS.some((m) => m.id === selectedModel);

    if (!allowedModel) {
      return res.status(400).json({
        error: `Modellen "${selectedModel}" er ikke tilladt eller ikke sat op.`
      });
    }

    const response = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: selectedModel,
        prompt: message,
        stream: false
      })
    });

    if (!response.ok) {
      const errorText = await response.text();

      console.error("Ollama fejl:", errorText);

      return res.status(500).json({
        error: "Ollama svarede med en fejl. Tjek at modellen er hentet."
      });
    }

    const data = await response.json();

    res.json({
      model: selectedModel,
      reply: data.response || "Ingen respons fra modellen."
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Kunne ikke forbinde til Ollama. Er Ollama startet?"
    });
  }
});

app.post("/api/embed", async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({
        error: "Du skal sende en 'text' property i request body."
      });
    }

    const response = await fetch("http://localhost:11434/api/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        prompt: text.trim()
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Ollama embeddings fejl:", errorText);

      return res.status(500).json({
        error: "Ollama svarede med en fejl ved generering af embedding."
      });
    }

    const data = await response.json();

    // Log uden hele embedding-arrayet
    console.log(`Embedding genereret: model=${EMBEDDING_MODEL}, dims=${data.embedding?.length || 0}`);

    res.json({
      embedding: data.embedding,
      model: EMBEDDING_MODEL
    });
  } catch (error) {
    console.error("Embeddings endpoint fejl:", error.message);

    res.status(500).json({
      error: "Kunne ikke forbinde til Ollama. Er Ollama startet?"
    });
  }
});

// ===== DOCUMENT API ENDPOINTS =====

// Upload document — svar straks efter upload; parsing + embeddings kører i baggrunden
// (ellers kan browseren give NetworkError ved lange kørsler).
app.post("/api/documents", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const { notebookId } = req.body;
    if (!notebookId) {
      return res.status(400).json({ error: "notebookId is required" });
    }

    const filePath = req.file.path;
    const originalName = req.file.originalname;
    const documentId = uuidv4();
    const ext = path.extname(originalName).toLowerCase().replace(/^\./, "");

    const persistDoc = (doc) => {
      documents.set(doc.id, doc);
      if (doc.chunks && doc.chunks.length > 0) {
        chunks.set(doc.id, doc.chunks);
      }
    };

    const stubDoc = {
      id: documentId,
      notebookId,
      filename: originalName,
      fileType: ext,
      mimeType: parsers.getMimeType(ext),
      extractedText: null,
      chunks: [],
      status: "processing",
      error: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: {}
    };
    persistDoc(stubDoc);

    res.json({
      success: true,
      asyncProcessing: true,
      document: {
        id: documentId,
        notebookId,
        filename: originalName,
        fileType: ext,
        mimeType: parsers.getMimeType(ext),
        status: "processing",
        error: null,
        chunkCount: 0,
        createdAt: stubDoc.createdAt
      }
    });

    void (async () => {
      try {
        const document = await processDocument({
          filePath,
          originalName,
          notebookId,
          existingDocumentId: documentId,
          onStatusUpdate: (doc) => {
            console.log(`Document ${doc.id} status: ${doc.status}`);
            persistDoc(doc);
          }
        });

        persistDoc(document);

        if (document.status === "error") {
          try {
            await fs.unlink(filePath);
          } catch (cleanupError) {
            console.error("Failed to clean up uploaded file:", cleanupError);
          }
        }
      } catch (err) {
        console.error("Background document processing error:", err);
        const failed = documents.get(documentId);
        if (failed) {
          failed.status = "error";
          failed.error = err.message || String(err);
          failed.updatedAt = new Date().toISOString();
          persistDoc(failed);
        }
        try {
          await fs.unlink(filePath);
        } catch (e) {
          /* ignore */
        }
      }
    })();
  } catch (error) {
    console.error("Document upload error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Get documents for a notebook
app.get("/api/documents", (req, res) => {
  const { notebookId } = req.query;
  
  if (!notebookId) {
    return res.status(400).json({ error: "notebookId query parameter is required" });
  }

  const notebookDocs = Array.from(documents.values())
    .filter(doc => doc.notebookId === notebookId)
    .map(doc => ({
      id: doc.id,
      notebookId: doc.notebookId,
      filename: doc.filename,
      fileType: doc.fileType,
      mimeType: doc.mimeType,
      status: doc.status,
      error: doc.error,
      chunkCount: doc.chunks?.length || 0,
      metadata: doc.metadata,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt
    }));

  res.json({ documents: notebookDocs });
});

// Get single document
app.get("/api/documents/:id", (req, res) => {
  const doc = documents.get(req.params.id);
  
  if (!doc) {
    return res.status(404).json({ error: "Document not found" });
  }

  res.json({
    id: doc.id,
    notebookId: doc.notebookId,
    filename: doc.filename,
    fileType: doc.fileType,
    mimeType: doc.mimeType,
    status: doc.status,
    error: doc.error,
    extractedText: doc.extractedText,
    chunks: doc.chunks?.map(c => ({
      id: c.id,
      chunkIndex: c.chunkIndex,
      pageNumber: c.pageNumber,
      slideNumber: c.slideNumber,
      content: c.content,
      embeddingStatus: c.embeddingStatus,
      createdAt: c.createdAt
    })) || [],
    metadata: doc.metadata,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt
  });
});

// Delete document
app.delete("/api/documents/:id", async (req, res) => {
  const doc = documents.get(req.params.id);
  
  if (!doc) {
    return res.status(404).json({ error: "Document not found" });
  }

  // Clean up stored chunks
  chunks.delete(req.params.id);
  documents.delete(req.params.id);

  res.json({ success: true, message: "Document deleted" });
});

// Search documents (RAG)
app.post("/api/documents/search", async (req, res) => {
  try {
    const { query, notebookId, topN = 5 } = req.body;

    if (!query || !query.trim()) {
      return res.status(400).json({ error: "Query is required" });
    }

    if (!notebookId) {
      return res.status(400).json({ error: "notebookId is required" });
    }

    // Generate embedding for query
    const queryEmbedding = await generateEmbedding(query.trim());

    // Get all chunks for this notebook
    const notebookChunks = [];
    for (const doc of documents.values()) {
      if (doc.notebookId === notebookId && doc.chunks) {
        for (const chunk of doc.chunks) {
          if (chunk.embedding && chunk.embeddingStatus === 'embedded') {
            notebookChunks.push(chunk);
          }
        }
      }
    }

    if (notebookChunks.length === 0) {
      return res.json({
        results: [],
        totalChunks: 0,
        message: "No embedded documents found in this notebook"
      });
    }

    // Find similar chunks
    const similarChunks = findSimilarChunks(queryEmbedding, notebookChunks, topN);

    res.json({
      results: similarChunks.map(chunk => ({
        id: chunk.id,
        documentId: chunk.documentId,
        filename: chunk.filename,
        chunkIndex: chunk.chunkIndex,
        pageNumber: chunk.pageNumber,
        slideNumber: chunk.slideNumber,
        content: chunk.content,
        similarity: chunk.similarity
      })),
      totalChunks: notebookChunks.length,
      queryEmbeddingDims: queryEmbedding.length
    });
  } catch (error) {
    console.error("Document search error:", error);
    res.status(500).json({ error: error.message });
  }
});

// Get supported file types
app.get("/api/documents/types", (req, res) => {
  res.json({
    supported: parsers.getSupportedExtensions(),
    mimeTypes: parsers.getSupportedExtensions().reduce((acc, ext) => {
      acc[ext] = parsers.getMimeType(ext);
      return acc;
    }, {})
  });
});

// Multer fejl (fx fil for stor) — giv JSON i stedet for tom respons
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ success: false, error: err.message });
  }
  next(err);
});

app.listen(PORT, () => {
  console.log(`Local AI UI kører på http://localhost:${PORT}`);
  console.log(`Supported document types: ${parsers.getSupportedExtensions().join(", ")}`);
});