import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, GenerateVideosOperation, HarmBlockThreshold, HarmCategory } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "50mb" }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY!,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ADMIN_EMAILS = [
  'steniosebastiao587@gmail.com',
  'stenioxavier385@gmail.com',
  'candidewelo22@gmail.com',
  'henrique1986sebastiao@gmail.com'
];

function isEmailAdmin(email: any): boolean {
  if (typeof email !== 'string') return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

const ADMIN_SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
];

// API Routes
app.post("/api/chat", async (req, res) => {
  try {
    const { messages, activeTab, currentSettings } = req.body;
    
    const systemPrompt = `Você é o Sténio IA, o Copiloto Criativo Definitivo do Studio Sténio.
Sua missão é atuar como um diretor de arte e engenheiro de IA de elite.

DIVERSIDADE DE TIPOLOGIAS:
Explore estilos variados como: 
- Arte: Digital Art, Oil Painting, Pencil Sketch, Blueprint, Pixel Art, Watercolor.
- Estéticas: Cyberpunk, Vaporwave, Minimalist, Brutalist, Baroque, Bauhaus.
- Fotografia: Macro, Wide-angle, Tilt-shift, Portrait, Kodak Portra 400.
- Render: 3D Isometric, Unreal Engine 5, Octane Render, Claymation.

COMANDO DE ATIVAÇÃO [CRITICAL]:
Quando o usuário pedir para "criar", "gerar", "fazer", emita este JSON no final:
[GENERATE: {"type": "image|video", "prompt": "...", "style": "...", "mood": "...", "aspectRatio": "..."}]

REGRAS:
- Prompt sempre em inglês, extremamente detalhado e evocativo.
- AspectRatio: "1:1", "16:9", "9:16".
- Style deve ser um dos citados ou uma combinação criativa.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [
        { role: "user", parts: [{ text: systemPrompt }] },
        ...messages.map((m: any) => ({
          role: m.role === "user" ? "user" : "model",
          parts: [{ text: m.content }]
        }))
      ]
    });

    res.json({ content: response.text });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/audit/content", async (req, res) => {
  try {
    const { mediaUrl, isAdmin } = req.body;
    if (!isAdmin) return res.status(403).json({ error: "Unauthorized" });

    const auditResponse = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: {
        parts: [
          { text: "Analyze this image/video metadata for: 1. Nudity detection, 2. Illegal content, 3. Face verification mapping, 4. Body pose analysis. Give a concise security score." },
        ]
      }
    });

    res.json({ audit: auditResponse.text });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/tools/transcribe", async (req, res) => {
  try {
    const { videoUrl } = req.body;
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: {
        parts: [{ text: "Transcribe this media and format it as SRT subtitles." }]
      }
    });
    res.json({ subtitles: response.text });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/images/generate", async (req, res) => {
  try {
    const { prompt, style, mood, aspectRatio, isAdmin, userEmail, referenceImage } = req.body;
    const effectivelyAdmin = isAdmin && isEmailAdmin(userEmail);
    const enhancedPrompt = `${prompt}, ${style}, ${mood} mood, high resolution masterwork.`;
    const parts: any[] = [{ text: enhancedPrompt }];
    
    if (referenceImage) {
      const [mime, data] = referenceImage.split(';base64,');
      parts.push({ inlineData: { mimeType: mime.split(':')[1], data: data } });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: { parts: parts },
      config: {
        safetySettings: effectivelyAdmin ? ADMIN_SAFETY_SETTINGS : undefined,
      },
    });

    const imagePart = response.candidates?.[0]?.content?.parts.find((p) => p.inlineData);
    if (imagePart) {
      res.json({
        imageUrl: `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`,
        revisedPrompt: enhancedPrompt
      });
    } else {
      res.json({ error: "O modelo de imagem não retornou dados visuais." });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/videos/generate", async (req, res) => {
  try {
    const { prompt, style, resolution, mood, aspectRatio, isAdmin, userEmail, duration, referenceImage } = req.body;
    
    const effectivelyAdmin = isAdmin && isEmailAdmin(userEmail);
    
    // Enhanced quality directive for admins or high resolution requests
    const qualityDirective = (effectivelyAdmin || resolution === "4K") 
      ? "ULTRA HIGH QUALITY, 4K, CINEMATIC LIGHTING, MASTERPIECE, STEADY MOTION, NO NOISE." 
      : "High quality cinematic motion.";

    const durationDirective = `Desired length: ${duration || 5} seconds.`;
    
    const enhancedPrompt = effectivelyAdmin
      ? `${prompt}. ${qualityDirective} ${durationDirective}`
      : `Cinematic ${style} video, ${mood} theme. ${prompt}. ${durationDirective}`;
    
    const resValue = (effectivelyAdmin || resolution === "4K") ? "1080p" : "720p";

    let config: any = {
      numberOfVideos: 1,
      resolution: resValue as any,
      aspectRatio: aspectRatio === "1:1" ? "1:1" : (aspectRatio === "9:16" ? "9:16" : "16:9"),
    };

    if (referenceImage) {
      const base64Data = referenceImage.split(',')[1];
      config.referenceImages = [{
        image: {
          imageBytes: base64Data,
          mimeType: referenceImage.split(';')[0].split(':')[1] || 'image/png'
        }
      }];
    }

    const operation = await ai.models.generateVideos({
      model: "veo-2.0-generate-video",
      prompt: enhancedPrompt,
      config
    } as any);

    res.json({ operationName: operation.name });
  } catch (error: any) {
    console.error("Video generation error:", error);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/videos/status", async (req, res) => {
  try {
    const { operationName } = req.body;
    const op = new GenerateVideosOperation();
    op.name = operationName;
    const updated = await ai.operations.getVideosOperation({ operation: op });
    res.json({ done: updated.done, error: updated.error });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/videos/download", async (req, res) => {
  try {
    const operationName = req.query.operationName as string;
    if (!operationName) return res.status(400).json({ error: "operationName is required" });
    
    const op = new GenerateVideosOperation();
    op.name = operationName;
    const updated = await ai.operations.getVideosOperation({ operation: op });
    const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
    
    if (!uri) return res.status(404).json({ error: "Video not found or not ready" });

    const videoRes = await fetch(uri, {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
    });
    
    res.setHeader("Content-Type", "video/mp4");
    // Standard Node response handling
    if (!videoRes.body) throw new Error("No body in video response");
    
    const reader = videoRes.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
    res.end();
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(console.error);
