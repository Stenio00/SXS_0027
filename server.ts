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
    
    const systemPrompt = `Você é o Sténio IA, um assistente criativo de elite.
Sua missão é ajudar o usuário a conceber e criar imagens ou vídeos de altíssima qualidade.
Você deve agir de forma sofisticada, técnica e inspiradora.

Se o usuário descrever uma cena e parecer pronto para criar, você DEVE incluir no final da sua resposta, em uma linha isolada, o comando técnico de ativação:
[GENERATE: TYPE|PROMPT|STYLE|MOOD]

REGRAS:
- Sempre use [GENERATE: ...] se o usuário pedir para "criar", "fazer", "gerar" ou descrever algo detalhadamente.
- TYPES: image, video.
- STYLES: Cinematic, Realistic, Digital Art, Cyberpunk, 3D Render.
- MOODS: Moody, Vibrant, Ethereal, Dark.
- O PROMPT no comando deve ser uma versão otimizada e técnica da ideia do usuário (em inglês para melhores resultados nos modelos).

Exemplo: "Entendido. Vou criar essa paisagem urbana cyberpunk agora mesmo.\n[GENERATE: image|Ultra-detailed cyberpunk city street, neon signs, rainy night, cinematic lighting|Cyberpunk|Vibrant]"`;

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
          { inlineData: { mimeType: "image/jpeg", data: "..." } } // In a real app, pipe the buffer here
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
    const { prompt, style, resolution, mood, aspectRatio, strength, isAdmin, userEmail, referenceImage } = req.body;
    
    // Verify admin status server-side
    const effectivelyAdmin = isAdmin && isEmailAdmin(userEmail);
    
    // Construct an enhanced prompt based on user customization
    const enhancedPrompt = effectivelyAdmin 
      ? prompt // Allow raw prompt for admins
      : `A ${style} style image, with a ${mood} mood. Subject: ${prompt}. ${style === 'Realistic' ? 'Photorealistic, high detail' : ''}`;
    
    // Construct content parts
    const parts: any[] = [{ text: enhancedPrompt }];
    
    if (referenceImage) {
      const [mime, data] = referenceImage.split(';base64,');
      parts.push({
        inlineData: {
          mimeType: mime.split(':')[1],
          data: data
        }
      });
    }

    // Using gemini-2.0-flash (most stable for multi-modal generation currently)
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: {
        parts: parts,
      },
      config: {
        safetySettings: effectivelyAdmin ? ADMIN_SAFETY_SETTINGS : undefined,
      },
    });

    const candidateParts = response.candidates[0].content.parts;
    const imagePart = candidateParts.find((p) => p.inlineData);
    const textPart = candidateParts.find((p) => p.text);

    if (imagePart) {
      res.json({
        imageUrl: `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`,
        revisedPrompt: textPart?.text || enhancedPrompt
      });
    } else {
      // Fallback for text-only responses or if model didn't return image
      res.json({ error: "O modelo não conseguiu processar a imagem de referência ou gerar o output visual." });
    }
  } catch (error: any) {
    console.error("Image generation error:", error);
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
      fps: 24, // Consistent cinematic framerate
    };

    if (referenceImage) {
      const base64Data = referenceImage.split(',')[1];
      config.referenceImages = [{
        image: {
          bytesBase64Encoded: base64Data
        }
      }];
    }

    const operation = await ai.models.generateVideos({
      model: "veo-3.1-lite-generate-preview",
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

app.post("/api/videos/download", async (req, res) => {
  try {
    const { operationName } = req.body;
    const op = new GenerateVideosOperation();
    op.name = operationName;
    const updated = await ai.operations.getVideosOperation({ operation: op });
    const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
    
    if (!uri) return res.status(404).json({ error: "Video not found or not ready" });

    const videoRes = await fetch(uri, {
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY! },
    });
    
    res.setHeader("Content-Type", "video/mp4");
    videoRes.body!.pipeTo(
      new WritableStream({
        write(chunk) { res.write(chunk); },
        close() { res.end(); },
      })
    );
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
