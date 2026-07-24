import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import fs from "fs";
import net from "node:net";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(process.cwd(), ".env.local"), override: true, quiet: true });
dotenv.config({ path: path.join(process.cwd(), ".env"), override: false, quiet: true });

const db = new Database("dermascan.db");
const DEFAULT_PORT = Number(process.env.PORT || 3000);
const DEFAULT_HMR_PORT = Number(process.env.HMR_PORT || 24678);
const HOST = "0.0.0.0";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

type PatientMetadata = {
  age?: number;
  sex?: string;
  localization?: string;
};

const isPortFree = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const tester = net
      .createServer()
      .once("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE") {
          resolve(false);
        } else {
          resolve(false);
        }
      })
      .once("listening", () => {
        tester.close(() => resolve(true));
      })
      .listen(port, host);
  });

const findAvailablePort = async (startPort: number, host: string, maxTries = 20) => {
  for (let i = 0; i < maxTries; i += 1) {
    const candidate = startPort + i;
    // eslint-disable-next-line no-await-in-loop
    const free = await isPortFree(candidate, host);
    if (free) return candidate;
  }
  throw new Error(`No available port found starting at ${startPort}.`);
};

const getGroqKey = () => process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || "";

const buildPrompt = (metadata?: PatientMetadata) => {
  const metadataParts: string[] = [];
  if (metadata?.age !== undefined) metadataParts.push(`age:${metadata.age}`);
  if (metadata?.sex) metadataParts.push(`sex:${metadata.sex}`);
  if (metadata?.localization) metadataParts.push(`loc:${metadata.localization}`);
  const metadataText = metadataParts.length ? ` Metadata: ${metadataParts.join(", ")}.` : "";

  return `Classify the skin lesion image. If not a skin lesion, set class_id="unknown" and explain. Classes: akiec, bcc, bkl, df, mel, nv, vasc.${metadataText} Respond as JSON with class_id, confidence (0-1), reasoning.`;
};

const ensureDataUrl = (image: string) =>
  image.startsWith("data:") ? image : `data:image/jpeg;base64,${image}`;

const getBase64SizeBytes = (dataUrl: string) => {
  const base64Part = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
  if (!base64Part) return 0;
  // Approximate decoded byte size from base64 length
  const padding = base64Part.endsWith("==") ? 2 : base64Part.endsWith("=") ? 1 : 0;
  return Math.floor((base64Part.length * 3) / 4) - padding;
};

const getModelLabel = (modelId: string) => {
  if (modelId === DEFAULT_GROQ_MODEL) return "Llama 4 Scout";
  return modelId;
};

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    image_data TEXT,
    disease_name TEXT,
    confidence REAL,
    description TEXT,
    precautions TEXT,
    model_used TEXT,
    patient_metadata TEXT
  );
  
  CREATE TABLE IF NOT EXISTS system_stats (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

const scanColumns = db.prepare("PRAGMA table_info(scans)").all() as { name: string }[];
const hasPatientMetadata = scanColumns.some((column) => column.name === "patient_metadata");
if (!hasPatientMetadata) {
  db.exec("ALTER TABLE scans ADD COLUMN patient_metadata TEXT");
}

async function startServer() {
  const app = express();
  const PORT = await findAvailablePort(DEFAULT_PORT, HOST);
  const HMR_PORT = await findAvailablePort(DEFAULT_HMR_PORT, HOST);

  if (PORT !== DEFAULT_PORT) {
    console.warn(`[server] Port ${DEFAULT_PORT} in use. Using ${PORT} instead.`);
  }
  if (HMR_PORT !== DEFAULT_HMR_PORT) {
    console.warn(`[server] HMR port ${DEFAULT_HMR_PORT} in use. Using ${HMR_PORT} instead.`);
  }

  app.use(express.json({ limit: '10mb' }));
  app.use((req, res, next) => {
    const origin = req.headers.origin as string | undefined;
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    } else {
      res.setHeader("Access-Control-Allow-Origin", "*");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  const parseScanRow = (row: any) => {
    if (!row) return row;
    const parsed = { ...row };
    if (parsed.patient_metadata) {
      try {
        parsed.patient_metadata = JSON.parse(parsed.patient_metadata);
      } catch {
        parsed.patient_metadata = undefined;
      }
    }
    return parsed;
  };

  // API Routes
  app.get("/api/stats", (req, res) => {
    const totalScans = db.prepare("SELECT COUNT(*) as count FROM scans").get() as { count: number };
    const recentScans = db.prepare("SELECT * FROM scans ORDER BY timestamp DESC LIMIT 10").all().map(parseScanRow);
    const diseaseDistribution = db.prepare("SELECT disease_name, COUNT(*) as count FROM scans GROUP BY disease_name").all();
    
    res.json({
      totalScans: totalScans.count,
      recentScans,
      diseaseDistribution
    });
  });

  app.post("/api/save-scan", (req, res) => {
    const { id, image_data, disease_name, confidence, description, precautions, model_used, patient_metadata } = req.body;
    try {
      const stmt = db.prepare(`
        INSERT INTO scans (id, image_data, disease_name, confidence, description, precautions, model_used, patient_metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const serializedMetadata = patient_metadata ? JSON.stringify(patient_metadata) : null;
      stmt.run(id, image_data, disease_name, confidence, description, precautions, model_used, serializedMetadata);
      res.json({ success: true });
    } catch (error) {
      console.error("Database error:", error);
      res.status(500).json({ error: "Failed to save scan" });
    }
  });

  app.get("/api/scans", (req, res) => {
    const scans = db.prepare("SELECT * FROM scans ORDER BY timestamp DESC").all().map(parseScanRow);
    res.json(scans);
  });

  app.post("/api/clear-history", (req, res) => {
    try {
      db.prepare("DELETE FROM scans").run();
      res.json({ success: true });
    } catch (error) {
      console.error("Database error:", error);
      res.status(500).json({ error: "Failed to clear history" });
    }
  });

  app.post("/api/classify", async (req, res) => {
    const { image, metadata, model } = req.body || {};
    if (!image || typeof image !== "string") {
      res.status(400).json({ error: "Image is required." });
      return;
    }

    const apiKey = getGroqKey();
    if (!apiKey) {
      res.status(500).json({ error: "API key is missing. Set GROQ_API_KEY (or GEMINI_API_KEY) in .env.local and restart the server." });
      return;
    }

    const primaryModel = model || process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL;
    const fallbackModel = process.env.GROQ_FALLBACK_MODEL || DEFAULT_GROQ_MODEL;
    const prompt = buildPrompt(metadata as PatientMetadata | undefined);
    const imageUrl = ensureDataUrl(image);
    const imageBytes = getBase64SizeBytes(imageUrl);
    const maxBase64Bytes = 4 * 1024 * 1024;
    if (imageBytes > maxBase64Bytes) {
      res.status(413).json({
        error: "Image is too large for Groq base64 limits (4MB). Please upload a smaller image."
      });
      return;
    }

    const runModel = async (modelToUse: string) => {
      const payload = {
        model: modelToUse,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageUrl } }
            ]
          }
        ],
        temperature: 0.2,
        max_completion_tokens: 256,
        response_format: { type: "json_object" }
      };

      const groqResponse = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload)
      });

      const groqJson = await groqResponse.json().catch(() => ({}));
      if (!groqResponse.ok) {
        const message = groqJson?.error?.message || groqJson?.message || "Groq request failed.";
        const error: any = new Error(message);
        error.status = groqResponse.status;
        throw error;
      }

      const content = groqJson?.choices?.[0]?.message?.content;
      if (!content) {
        const error: any = new Error("No response received from the model.");
        error.status = 502;
        throw error;
      }

      let parsed: any;
      try {
        parsed = JSON.parse(content);
      } catch {
        const error: any = new Error("Model response was not valid JSON.");
        error.status = 502;
        throw error;
      }

      return {
        parsed,
        modelId: modelToUse
      };
    };

    const mapGroqError = (error: any) => {
      const message = (error?.message || "").toLowerCase();
      if (error?.status === 401 || message.includes("invalid api key")) {
        return { status: 401, error: "Invalid API Key. Please check your environment settings." };
      }
      if (error?.status === 429 || message.includes("rate limit") || message.includes("quota")) {
        return { status: 429, error: "Service quota exceeded. Please try again later." };
      }
      if (error?.status === 413) {
        return { status: 413, error: "Image is too large. Please upload a smaller image." };
      }
      return { status: error?.status || 500, error: error?.message || "Analysis failed. Please try again." };
    };

    try {
      const { parsed, modelId } = await runModel(primaryModel);
      res.json({
        ...parsed,
        model_used: `${getModelLabel(modelId)} (Groq)`
      });
      return;
    } catch (error: any) {
      const shouldFallback = fallbackModel && fallbackModel !== primaryModel;
      if (shouldFallback) {
        try {
          const { parsed, modelId } = await runModel(fallbackModel);
          res.json({
            ...parsed,
            model_used: `${getModelLabel(modelId)} (Groq)`
          });
          return;
        } catch (fallbackError: any) {
          const mapped = mapGroqError(fallbackError);
          res.status(mapped.status).json({ error: mapped.error });
          return;
        }
      }

      const mapped = mapGroqError(error);
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          port: HMR_PORT,
          clientPort: HMR_PORT
        }
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
