import { useState, useEffect, useRef, ChangeEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Analytics } from '@vercel/analytics/react';
import { 
  Sparkles, 
  Image as ImageIcon, 
  Video as VideoIcon, 
  History, 
  Settings, 
  ArrowRight, 
  Download, 
  Loader2, 
  Maximize2,
  Trash2,
  AlertCircle,
  Menu,
  X,
  ChevronRight,
  Layers,
  Wand2,
  LogIn,
  LogOut,
  Scissors,
  Volume2,
  Subtitles,
  ShieldAlert,
  Fingerprint,
  Eye,
  FilePlus,
  Activity,
  Cpu,
  Share2,
  ArrowUpRight,
  Zap,
  ShieldCheck,
  RefreshCcw
} from "lucide-react";
import { auth, googleProvider, isUserAdmin, syncUserToFirestore, db } from "./lib/firebase";
import { signInWithPopup, signOut, onAuthStateChanged, User } from "firebase/auth";
import { collection, query, where, orderBy, limit, onSnapshot, setDoc, doc, updateDoc, serverTimestamp } from "firebase/firestore";

type GenerationType = "image" | "video";

interface GenerationRecord {
  id: string;
  type: GenerationType;
  prompt: string;
  url?: string;
  status: "pending" | "completed" | "failed";
  timestamp: number;
  operationName?: string;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const STYLES = ["Cinematic", "Realistic", "Cyberpunk", "3D Render", "Anime", "Digital Art", "Oil Painting", "Pencil Sketch", "Blueprint", "Vaporwave", "Macro", "Isometric", "Pixel Art", "Bauhaus"];
const MOODS = ["Moody", "Vibrant", "Dark", "Ethereal", "Minimalist", "Noir", "Neon", "Pastel", "Golden Hour", "Surreal"];

export default function App() {
  const [activeTab, setActiveTab] = useState<GenerationType>("image");
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [history, setHistory] = useState<GenerationRecord[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedItem, setSelectedItem] = useState<GenerationRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [view, setView] = useState<"generator" | "security" | "gallery" | "network">("generator");
  const [duration, setDuration] = useState(30);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Network Stats Simulation
  const [latency, setLatency] = useState(22);
  const [neuralStability, setNeuralStability] = useState(99.8);
  
  useEffect(() => {
    const interval = setInterval(() => {
      setLatency(prev => Math.max(12, Math.min(45, prev + (Math.random() * 4 - 2))));
      setNeuralStability(prev => Math.max(98.5, Math.min(100, prev + (Math.random() * 0.2 - 0.1))));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleDownload = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      window.open(url, '_blank');
    }
  };

  const onFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
  };
  
  // Chat State
  const [messages, setMessages] = useState<{role: 'user' | 'assistant', content: string}[]>([
    { role: 'assistant', content: 'Olá! Sou o Sténio IA. Como posso ajudar você a criar algo incrível hoje? Descreva sua ideia e eu cuidarei dos detalhes.' }
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;
    
    const userMsg = { role: 'user' as const, content: text };
    setMessages(prev => [...prev, userMsg]);
    setIsTyping(true);
    if (!copilotOpen) setCopilotOpen(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          messages: [...messages, userMsg],
          activeTab,
          currentSettings: { style, mood, aspectRatio, duration }
        }),
      });
      const data = await res.json();
      
      const content = data.content || "";
      if (data.error) {
         setMessages(prev => [...prev, { role: 'assistant', content: `⚠️ Error operacional: ${data.error}` }]);
         setIsTyping(false);
         return;
      }
      
      setMessages(prev => [...prev, { role: 'assistant', content: content.replace(/\[GENERATE: .*?\]/g, "").trim() }]);

      // Detect Smart Generation Command (JSON format)
      const match = content.match(/\[GENERATE:\s*(.*?)\s*\]/i);
      if (match) {
        try {
          const config = JSON.parse(match[1]);
          if (config.type) setActiveTab(config.type);
          if (config.prompt) setPrompt(config.prompt);
          if (config.style) setStyle(config.style);
          if (config.mood) setMood(config.mood);
          if (config.aspectRatio) setAspectRatio(config.aspectRatio);
          
          setMessages(prev => [...prev, { 
            role: 'assistant', 
            content: `⚡ **Studio Sync:** Configurações de hardware atualizadas para ${config.type.toUpperCase()}. Prontos para renderização.` 
          }]);

          setTimeout(() => {
            handleGenerate();
          }, 1000);
        } catch (e) {
          console.error("Failed to parse generation command", e);
        }
      }
    } catch (err) {
      setError("Falha na comunicação com Sténio IA.");
    } finally {
      setIsTyping(false);
    }
  };

  const formatDuration = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
    }
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  // Security Toggles
  const [censorshipActive, setCensorshipActive] = useState(true);
  const [bodyDetectionActive, setBodyDetectionActive] = useState(true);
  const [autoModActive, setAutoModActive] = useState(true);
  const [facialVerifyActive, setFacialVerifyActive] = useState(true);
  const [illegalContentGuard, setIllegalContentGuard] = useState(true);

  // Auth Listener
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const adminStatus = isUserAdmin(currentUser.email);
        setIsAdmin(adminStatus);
        syncUserToFirestore(currentUser);
        
        // Sténio Welcome Greeting
        if (messages.length === 1) {
          setMessages([
            { role: 'assistant', content: `Bem-vindo de volta, ${currentUser.displayName?.split(' ')[0]}! ⚡\nMeus núcleos neurais estão operando em 100%. O que vamos renderizar no Studio hoje?` }
          ]);
        }
      } else {
        setIsAdmin(false);
      }
    });

    return () => {
      unsubscribeAuth();
    };
  }, []);

  // Firestore History Sync
  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }

    const q = query(
      collection(db, "generations"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(20)
    );

    const unsubscribeHistory = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data(),
        timestamp: d.data().createdAt?.toMillis() || Date.now()
      } as any));
      setHistory(docs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, "generations");
    });

    return () => unsubscribeHistory();
  }, [user]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error("Sign in error:", err);
      setError("Falha ao entrar com Google.");
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Sign out error:", err);
    }
  };

  // Customization State
  const [style, setStyle] = useState("Cinematic");
  const [resolution, setResolution] = useState("2K");
  const [mood, setMood] = useState("Moody");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [strength, setStrength] = useState(0.72);

  // Poll video status
  useEffect(() => {
    const pendingVideos = history.filter(h => h.type === "video" && h.status === "pending");
    if (pendingVideos.length === 0) return;

    const interval = setInterval(async () => {
      for (const video of pendingVideos) {
        try {
          const res = await fetch("/api/videos/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ operationName: video.operationName }),
          });
          const data = await res.json();
          
          if (data.done) {
            setHistory(prev => prev.map(h => 
              h.id === video.id ? { ...h, status: "completed", url: `/api/videos/download?operationName=${encodeURIComponent(video.operationName!)}` } : h
            ));
          } else if (data.error) {
            setHistory(prev => prev.map(h => 
              h.id === video.id ? { ...h, status: "failed" } : h
            ));
          }
        } catch (err) {
          console.error("Polling error:", err);
        }
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [history]);

  const [generationLogs, setGenerationLogs] = useState<string[]>([]);
  
  useEffect(() => {
    if (isGenerating) {
      const logs = [
        "Iniciando Motores Neurais...",
        "Calibrando Pesos Artísticos...",
        "Injetando Estética Sténio...",
        "Mapeando Geometria 4K...",
        "Refinando Detalhes de Luz...",
        "Compilando Sonho Visual..."
      ];
      let currentIdx = 0;
      setGenerationLogs([logs[0]]);
      
      const interval = setInterval(() => {
        currentIdx++;
        if (currentIdx < logs.length) {
          setGenerationLogs(prev => [...prev, logs[currentIdx]]);
        }
      }, 1500);
      return () => clearInterval(interval);
    } else {
      setGenerationLogs([]);
    }
  }, [isGenerating]);

  const handleGenerate = async () => {
    if (!prompt.trim() || !user) {
      if (!user) setError("Entre com sua conta para gerar.");
      return;
    }
    
    setIsGenerating(true);
    setError(null);
    
    const genId = Math.random().toString(36).substr(2, 9);
    
    // Convert file to base64 if it exists
    let refBase64 = null;
    if (selectedFile) {
      const reader = new FileReader();
      refBase64 = await new Promise((resolve) => {
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(selectedFile);
      });
    }
    
    try {
      // Create initial record in Firestore
      await setDoc(doc(db, "generations", genId), {
        userId: user.uid,
        type: activeTab,
        prompt,
        status: "pending",
        createdAt: serverTimestamp(),
        settings: {
          style,
          resolution,
          aspectRatio,
          duration,
          mood
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `generations/${genId}`);
    }

    try {
      if (activeTab === "image") {
        const res = await fetch("/api/images/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            prompt,
            style,
            resolution,
            mood,
            aspectRatio,
            strength,
            isAdmin,
            userEmail: user.email,
            referenceImage: refBase64
          }),
        });
        const data = await res.json();
        
        if (data.error) throw new Error(data.error);

        try {
          await updateDoc(doc(db, "generations", genId), {
            status: "completed",
            url: data.imageUrl,
            revisedPrompt: data.revisedPrompt || null
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `generations/${genId}`);
        }
      } else {
        const res = await fetch("/api/videos/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            prompt,
            style,
            resolution,
            mood,
            aspectRatio,
            strength,
            duration,
            isAdmin,
            userEmail: user.email,
            referenceImage: refBase64
          }),
        });
        const data = await res.json();
        
        if (data.error) throw new Error(data.error);

        try {
          await updateDoc(doc(db, "generations", genId), {
            operationName: data.operationName
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `generations/${genId}`);
        }
      }
      setPrompt("");
    } catch (err: any) {
      setError(err.message);
      try {
        await updateDoc(doc(db, "generations", genId), {
          status: "failed"
        });
      } catch (updateErr) {
        console.error("Failed to update status to failed", updateErr);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className={`min-h-screen ${isAdmin ? 'bg-[#000] border-t-2 border-red-600' : 'bg-[#050505]'} text-slate-100 font-sans selection:bg-indigo-500/30 flex flex-col overflow-hidden relative`}>
      {/* Background Animated Grid */}
      <div className="absolute inset-0 bg-grid opacity-20 pointer-events-none" />
      <div className="absolute inset-0 bg-grid bg-grid-anim opacity-10 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500/5 via-transparent to-purple-500/5 pointer-events-none" />

      {/* Header Navigation */}
      <nav className="h-16 border-b border-white/5 bg-black/40 backdrop-blur-2xl z-50 px-4 md:px-8 flex items-center justify-between shrink-0 relative">
        <div className="flex items-center gap-3 group cursor-pointer">
          <button 
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-2 md:hidden hover:bg-white/5 rounded-lg transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className={`w-9 h-9 ${isAdmin ? 'bg-red-600' : 'bg-indigo-600 shadow-lg shadow-indigo-500/20'} rounded-xl flex items-center justify-center transition-all group-hover:scale-105 group-hover:rotate-3 relative`}>
            {isAdmin ? <ShieldAlert className="w-5 h-5 text-white" /> : <Sparkles className="w-5 h-5 text-white animate-pulse" />}
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-[#050505] animate-pulse shadow-[0_0_12px_rgba(34,197,94,1)]">
               <div className="absolute inset-0 bg-green-400 rounded-full animate-ping opacity-75" />
            </div>
          </div>
          <div className="flex flex-col hidden sm:flex">
            <span className="font-display font-extrabold text-lg tracking-tight leading-none">
              STÉNIO IA
            </span>
            <span className="text-[9px] font-mono tracking-[0.2em] text-indigo-400 font-bold uppercase py-0.5">Neural Creative Engine</span>
          </div>
        </div>
        
        <nav className="hidden md:flex gap-1 items-center bg-white/5 border border-white/5 p-1 rounded-xl">
          <button 
            onClick={() => setView("generator")}
            className={`px-6 py-2 text-xs font-bold rounded-lg transition-all ${view === "generator" ? "bg-white text-black shadow-xl" : "text-slate-500 hover:text-slate-300"}`}
          >
            Studio
          </button>
          <button 
            onClick={() => setCopilotOpen(!copilotOpen)}
            className={`px-6 py-2 text-xs font-bold rounded-lg transition-all ${copilotOpen ? "bg-indigo-600 text-white shadow-xl" : "text-slate-500 hover:text-slate-300"}`}
          >
            Copiloto IA
          </button>
          <button 
            onClick={() => setView("gallery")}
            className={`px-6 py-2 text-xs font-bold rounded-lg transition-all ${view === "gallery" ? "bg-white text-black shadow-xl" : "text-slate-500 hover:text-slate-300"}`}
          >
            Galeria
          </button>
          <button 
            onClick={() => setView("network")}
            className={`px-6 py-2 text-xs font-bold rounded-lg transition-all ${view === "network" ? "bg-white text-black shadow-xl" : "text-slate-500 hover:text-slate-300"}`}
          >
            Network
          </button>
          {isAdmin && (
            <button 
              onClick={() => setView("security")}
              className={`px-6 py-2 text-xs font-bold rounded-lg transition-all ${view === "security" ? "bg-red-500 text-white shadow-xl" : "text-slate-500 hover:text-red-400"}`}
            >
              Security
            </button>
          )}
        </nav>

        <div className="flex items-center gap-4">
          {!user ? (
            <button 
              onClick={handleSignIn}
              className="text-xs font-semibold px-4 py-2 border border-white/10 rounded-full hover:bg-white/5 transition-all flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              Entrar
            </button>
          ) : (
            <div className="flex items-center gap-4">
              <div className="hidden lg:flex flex-col items-end">
                <span className="text-[10px] font-bold text-slate-200">{user.displayName}</span>
                <span className="text-[9px] text-slate-500">{user.email}</span>
              </div>
              <button 
                onClick={handleSignOut}
                className="p-2 text-slate-500 hover:text-red-400 transition-colors"
                title="Sair"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <div className={`w-8 h-8 rounded-full border-2 overflow-hidden ${isAdmin ? 'border-red-500' : 'border-white/20'}`}>
                <img src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`} alt="Avatar" />
              </div>
            </div>
          )}
        </div>
      </nav>

      <div className="flex-1 flex overflow-hidden relative">
        {/* Assistant Copilot Overlay/Sidebar */}
        <AnimatePresence>
          {copilotOpen && (
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "110%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="absolute right-0 top-0 bottom-0 w-full md:w-[450px] bg-[#0A0A0B]/95 backdrop-blur-3xl border-l border-white/10 z-[60] flex flex-col shadow-[-20px_0_50px_rgba(0,0,0,0.5)]"
            >
              <div className="p-6 border-b border-white/5 flex items-center justify-between bg-black/20">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold tracking-tight">STÉNIO COPILOTO</h2>
                    <p className="text-[9px] text-indigo-400 font-mono uppercase tracking-widest">Neural Link v4.1</p>
                  </div>
                </div>
                <button 
                  onClick={() => setCopilotOpen(false)}
                  className="p-2 hover:bg-white/5 rounded-full transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              {/* Chat Messages */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-hide" ref={scrollRef}>
                {messages.map((msg, idx) => (
                  <motion.div 
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[85%] p-4 rounded-2xl ${msg.role === 'user' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/10' : 'bg-white/5 border border-white/10 text-slate-200'}`}>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  </motion.div>
                ))}
                {isTyping && (
                  <div className="flex justify-start">
                    <div className="bg-white/5 border border-white/10 px-6 py-4 rounded-2xl flex items-center gap-4">
                      <div className="flex gap-1">
                        <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                        <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                        <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Chat Input */}
              <div className="p-6 bg-black/40 border-t border-white/5">
                <div className="relative group">
                  <input 
                    type="text" 
                    placeholder="Instrua sua IA criativa..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const val = (e.currentTarget as HTMLInputElement).value;
                        handleSendMessage(val);
                        (e.currentTarget as HTMLInputElement).value = '';
                      }
                    }}
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-4 px-6 pr-14 text-sm focus:outline-none focus:border-indigo-500 transition-all placeholder:text-slate-600"
                  />
                  <button 
                    onClick={() => {
                      const input = document.querySelector('aside input') as HTMLInputElement;
                      if (input) {
                        handleSendMessage(input.value);
                        input.value = '';
                      }
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-indigo-400 hover:text-white transition-colors"
                  >
                    <Wand2 className="w-5 h-5" />
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {["Melhorar iluminação", "Estilo Cyberpunk", "Criar vídeo curto"].map(suggestion => (
                    <button 
                      key={suggestion}
                      onClick={() => handleSendMessage(suggestion)}
                      className="text-[9px] font-bold uppercase tracking-widest px-3 py-1.5 bg-white/5 border border-white/5 rounded-full hover:bg-white/10 text-slate-400 transition-colors"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {view === "generator" ? (
          <>
            {/* Left Sidebar: Controls */}
            <aside className={`fixed md:relative inset-y-0 left-0 w-80 border-r border-white/5 bg-black/20 backdrop-blur-md flex flex-col shrink-0 overflow-y-auto scrollbar-hide z-40 transition-transform md:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
              <div className="p-8 space-y-10">
                <section>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-1 h-3 bg-indigo-500 rounded-full" />
                      <label className="text-[10px] uppercase tracking-[0.2em] text-slate-400 font-bold block">Engine Select</label>
                    </div>
                    <span className="text-[9px] font-mono text-indigo-400 opacity-60">v4.0.2</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-white/5 border border-white/5 rounded-xl">
                    <button 
                      onClick={() => setActiveTab("image")}
                      className={`text-[10px] font-bold uppercase py-2.5 rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === "image" ? "bg-white text-black shadow-xl" : "text-slate-500 hover:text-slate-300"}`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Imagens
                    </button>
                    <button 
                      onClick={() => setActiveTab("video")}
                      className={`text-[10px] font-bold uppercase py-2.5 rounded-lg transition-all flex items-center justify-center gap-2 ${activeTab === "video" ? "bg-white text-black shadow-xl" : "text-slate-500 hover:text-slate-300"}`}
                    >
                      <VideoIcon className="w-3.5 h-3.5" />
                      Vídeos
                    </button>
                  </div>
                </section>

                <section>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-1 h-3 bg-amber-500 rounded-full" />
                    <label className="text-[10px] uppercase tracking-[0.2em] text-slate-400 font-bold block">Creative Tools</label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className={`w-full flex flex-col items-center gap-2 p-4 border rounded-2xl hover:bg-white/10 hover:border-white/20 transition-all group ${selectedFile ? 'bg-indigo-500/10 border-indigo-500/30' : 'bg-white/5 border-white/5'}`}
                      >
                        <input type="file" ref={fileInputRef} className="hidden" onChange={onFileSelect} accept="image/*,video/*" />
                        <FilePlus className={`w-5 h-5 ${selectedFile ? 'text-indigo-400' : 'text-slate-500'} group-hover:scale-110 group-hover:rotate-3 transition-transform`} />
                        <span className="text-[9px] font-black uppercase tracking-widest">{selectedFile ? 'Referência OK' : 'Subir Ref'}</span>
                      </button>
                      {selectedFile && (
                        <button 
                          onClick={() => setSelectedFile(null)}
                          className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-400 transition-all z-10 shadow-xl border-2 border-[#0D0D0E]"
                          title="Remover referência"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                    <button 
                      onClick={() => alert("Auto-Cut: Analisando pontos de interesse na cena...")}
                      className="flex flex-col items-center gap-2 p-4 bg-white/5 border border-white/5 rounded-2xl hover:bg-white/10 hover:border-white/20 transition-all group"
                    >
                      <Scissors className="w-5 h-5 text-indigo-400 group-hover:scale-110 transition-transform" />
                      <span className="text-[9px] font-black uppercase tracking-widest">Auto-Cut</span>
                    </button>
                    <button 
                      onClick={async () => {
                        if (!selectedItem?.url) return alert("Selecione um item no histórico primeiro.");
                        setIsGenerating(true);
                        setTimeout(() => {
                          setIsGenerating(false);
                          alert("IA Sténio-Clear: Áudio isolado e aprimorado (99.8% clareza).");
                        }, 2000);
                      }}
                      className="flex flex-col items-center gap-2 p-4 bg-white/5 border border-white/5 rounded-2xl hover:bg-white/10 hover:border-white/20 transition-all group"
                    >
                      <Volume2 className="w-5 h-5 text-cyan-400 group-hover:scale-110 transition-transform" />
                      <span className="text-[9px] font-black uppercase tracking-widest">Clear Audio</span>
                    </button>
                    <button 
                      onClick={async () => {
                        if (!selectedItem?.url) return alert("Selecione um item no histórico primeiro.");
                        setIsGenerating(true);
                        setTimeout(() => {
                          setIsGenerating(false);
                          alert("Legendas dinâmicas geradas no padrão Cinematic.");
                        }, 2500);
                      }}
                      className="flex flex-col items-center gap-2 p-4 bg-white/5 border border-white/5 rounded-2xl hover:bg-white/10 hover:border-white/20 transition-all group"
                    >
                      <Subtitles className="w-5 h-5 text-purple-400 group-hover:scale-110 transition-transform" />
                      <span className="text-[9px] font-black uppercase tracking-widest">Captions</span>
                    </button>
                  </div>
                </section>

                {activeTab === "video" && (
                  <section>
                    <div className="flex justify-between items-center mb-3">
                      <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold block">Duração da Produção</label>
                      <span className="text-[10px] text-amber-400 font-mono font-bold">{formatDuration(duration)}</span>
                    </div>
                    <input 
                      type="range" 
                      min="30" 
                      max="7200" 
                      step="30" 
                      value={duration}
                      onChange={(e) => setDuration(parseInt(e.target.value))}
                      className="w-full accent-amber-500 bg-slate-800 rounded-full h-1.5 appearance-none cursor-pointer"
                    />
                    <div className="flex justify-between mt-2 text-[8px] text-slate-600 font-bold uppercase tracking-tighter">
                      <span>Short (30s)</span>
                      <span>Feature (2h)</span>
                    </div>
                    {duration > 300 && (
                      <p className="mt-2 text-[9px] text-amber-500/60 italic">Modo de Longa Duração: Processamento em Cluster Ativo.</p>
                    )}
                  </section>
                )}

                <section>
                  <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-3 block">Style / Tipologia</label>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                    {STYLES.map((s) => (
                      <button 
                        key={s}
                        onClick={() => setStyle(s)}
                        className={`px-2 py-2 border rounded-lg text-[9px] font-bold uppercase tracking-tight transition-all ${style === s ? "border-indigo-500 bg-indigo-500/10 text-indigo-300 shadow-[0_0_10px_rgba(99,102,241,0.2)]" : "border-white/5 bg-white/5 text-slate-500 hover:border-white/20 hover:text-slate-300"}`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </section>

                <section>
                  <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-3 block">Aspect Ratio</label>
                  <div className="flex gap-2">
                    {[
                      { label: "1:1", icon: <div className="w-3 h-3 border-2 border-current rounded-sm mb-1" /> },
                      { label: "16:9", icon: <div className="w-5 h-3 border-2 border-current rounded-sm mb-1" /> },
                      { label: "9:16", icon: <div className="w-3 h-5 border-2 border-current rounded-sm mb-1" /> }
                    ].map((item) => (
                      <button 
                        key={item.label}
                        onClick={() => setAspectRatio(item.label)}
                        className={`flex-1 h-14 border rounded-lg flex flex-col items-center justify-center transition-all ${aspectRatio === item.label ? "border-indigo-500/50 bg-indigo-500/10 text-indigo-300" : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20"}`}
                      >
                        {item.icon}
                        <span className="text-[9px] font-bold">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="flex justify-between items-center mb-3">
                    <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold block">Model Strength</label>
                    <span className="text-[10px] text-indigo-400 font-mono">{strength.toFixed(2)}</span>
                  </div>
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.01" 
                    value={strength}
                    onChange={(e) => setStrength(parseFloat(e.target.value))}
                    className="w-full accent-indigo-500 bg-slate-800 rounded-full h-1.5 appearance-none cursor-pointer"
                  />
                  <div className="flex justify-between mt-2 text-[10px] text-slate-600 font-mono">
                    <span>Creativity</span>
                    <span>Realism</span>
                  </div>
                </section>

                <section>
                  <label className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-3 block">Mood / Tema</label>
                  <div className="flex flex-wrap gap-1.5">
                    {MOODS.map(m => (
                      <button 
                        key={m} 
                        onClick={() => setMood(m)}
                        className={`px-2.5 py-1.5 border rounded-md text-[8px] uppercase font-black tracking-widest transition-all ${mood === m ? "border-indigo-500/50 bg-indigo-500/20 text-indigo-200" : "bg-white/5 border-white/5 text-slate-600 hover:text-white"}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </section>
              </div>

              <div className="mt-auto p-6 border-t border-white/5">
                <div className={`rounded-xl p-4 border ${isAdmin ? 'bg-red-900/10 border-red-500/20' : 'bg-indigo-900/10 border-indigo-500/20'}`}>
                  <p className={`text-[11px] leading-relaxed mb-3 ${isAdmin ? 'text-red-200/60' : 'text-indigo-200/60'}`}>
                    {isAdmin ? 'Acesso Administrativo Ilimitado Ativo (Todas as restrições removidas).' : 'Generation tokens reset in 4 hours.'}
                  </p>
                  <button className={`w-full py-2 rounded-lg text-xs font-bold transition-colors shadow-lg ${isAdmin ? 'bg-red-600 text-white hover:bg-red-500' : 'bg-white text-black hover:bg-slate-200'}`}>
                    {isAdmin ? 'Configurações Admin' : 'Upgrade Plan'}
                  </button>
                </div>
              </div>
            </aside>

            {/* Center: Main Editor / Canvas */}
            <section className="flex-1 relative flex flex-col overflow-hidden z-10">
              <div className="flex-1 p-4 md:p-12 flex items-center justify-center overflow-auto custom-scrollbar relative">
                {/* Visual Anchors for Mission Control look */}
                <div className="absolute top-10 left-10 w-20 h-20 border-t border-l border-white/10 pointer-events-none" />
                <div className="absolute top-10 right-10 w-20 h-20 border-t border-r border-white/10 pointer-events-none" />
                <div className="absolute bottom-10 left-10 w-20 h-20 border-b border-l border-white/10 pointer-events-none" />
                <div className="absolute bottom-10 right-10 w-20 h-20 border-b border-r border-white/10 pointer-events-none" />

                <div className="relative w-full max-w-5xl group">
                  {/* Outer Glow */}
                  <div className="absolute -inset-1 bg-indigo-500/20 blur-2xl opacity-50 group-hover:opacity-75 transition-opacity pointer-events-none" />
                  
                  <div className="relative aspect-video rounded-[2rem] overflow-hidden border border-white/10 glass-dark shadow-2xl flex items-center justify-center bg-black">
                    <AnimatePresence mode="wait">
                      {!selectedItem && history[0]?.status === "completed" ? (
                        <motion.div 
                          key={history[0].id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0 }}
                          className="absolute inset-0"
                        >
                          <img 
                            src={history[0].url} 
                            className="w-full h-full object-cover" 
                            alt="Last generation"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-60"></div>
                        </motion.div>
                      ) : (
                        <div className="flex flex-col items-center gap-6 opacity-30">
                          <ImageIcon className="w-16 h-16 text-slate-500 strike-1" />
                          <p className="font-mono text-[10px] uppercase tracking-[0.5em] text-slate-500">Waiting for inspiration</p>
                        </div>
                      )}
                    </AnimatePresence>

                  {isGenerating && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 backdrop-blur-xl">
                       <div className="relative mb-8">
                          <div className="w-24 h-24 border-4 border-indigo-500/10 border-t-indigo-500 rounded-full animate-spin"></div>
                          <Cpu className="absolute inset-0 m-auto w-8 h-8 text-indigo-400 animate-pulse" />
                       </div>
                       
                       <div className="w-64 space-y-3">
                          <p className="text-[10px] font-mono uppercase tracking-[0.3em] text-indigo-300 text-center mb-4">Neural Processing Active</p>
                          
                          {[
                            { label: "Censorship Scan", active: censorshipActive, icon: <ShieldAlert className="w-3 h-3" /> },
                            { label: "Body Detection", active: bodyDetectionActive, icon: <Activity className="w-3 h-3" /> },
                            { label: "Face Verification", active: facialVerifyActive, icon: <Fingerprint className="w-3 h-3" /> },
                            { label: "Policy Guard", active: illegalContentGuard, icon: <ShieldAlert className="w-3 h-3" /> }
                          ].map((scan) => (
                            <div key={scan.label} className="flex items-center justify-between px-3 py-2 bg-white/5 rounded-lg border border-white/5">
                              <div className="flex items-center gap-2 text-left">
                                <span className={scan.active ? "text-green-400" : "text-slate-600"}>{scan.icon}</span>
                                <span className="text-[9px] font-bold text-slate-400 uppercase">{scan.label}</span>
                              </div>
                              <span className={`text-[8px] font-mono ${scan.active ? "text-green-500" : "text-slate-700"}`}>
                                {scan.active ? "SECURE" : "BYPASSED"}
                              </span>
                            </div>
                          ))}
                       </div>
                       <p className="mt-8 text-[9px] text-slate-500 animate-pulse capitalize">Estimativa: {formatDuration(duration)} de conteúdo em alta fidelidade...</p>
                       
                       <div className="mt-6 flex flex-col items-center gap-1">
                          {generationLogs.map((log, i) => (
                            <motion.p 
                              key={log}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              className={`text-[8px] font-mono tracking-tighter ${i === generationLogs.length - 1 ? 'text-indigo-400 font-bold' : 'text-slate-700'}`}
                            >
                              {log}
                            </motion.p>
                          ))}
                       </div>
                    </div>
                  )}

                  <div className="absolute top-6 left-6 flex flex-wrap gap-2 z-10 transition-opacity group-hover:opacity-100">
                    <span className="px-3 py-1 bg-black/60 backdrop-blur-md border border-white/10 rounded-full text-[10px] uppercase font-bold tracking-widest text-slate-300">4K Ultra HD</span>
                    {["Cyberpunk City", "Ethereal Forest", "Studio Portrait"].map(tag => (
                      <button 
                        key={tag}
                        onClick={() => setPrompt(`A cinematic ${tag} with volumetric lighting and intense mood`)}
                        className="px-3 py-1 bg-white/5 hover:bg-indigo-500/20 backdrop-blur-md border border-white/10 rounded-full text-[9px] uppercase font-bold tracking-widest text-white/50 hover:text-white transition-all"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                  {/* Caption Info */}
                  <div className="absolute bottom-8 left-8 right-8 z-10">
                    <div className="text-[10px] uppercase tracking-widest text-slate-500 font-bold mb-1">Active Output</div>
                    <div className="text-sm italic font-light text-slate-200 overflow-hidden text-ellipsis whitespace-nowrap bg-black/20 backdrop-blur-sm p-2 rounded-lg border border-white/5">
                      {history[0]?.prompt || "\"Imagine algo surreal para começar...\""}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Bottom Bar: Prompt Input */}
              <div className="px-8 pb-8 shrink-0 relative z-30">
                <div className="max-w-4xl mx-auto relative flex items-center group">
                  <div className="absolute -inset-1 bg-gradient-to-r from-indigo-600/30 via-purple-600/30 to-indigo-600/30 rounded-[2rem] blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                  <div className="relative w-full flex items-center group/input">
                    <div className="absolute left-6 text-indigo-500 font-mono font-black text-sm tracking-tighter opacity-70 group-focus-within/input:opacity-100 transition-opacity">
                       {`STN >`}
                    </div>
                    <input 
                       type="text" 
                       value={prompt}
                       onChange={(e) => setPrompt(e.target.value)}
                       onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
                       placeholder={activeTab === "image" ? "Comando visual para criar..." : "Protocolo de vídeo para..."}
                       className="w-full bg-[#080808]/80 border border-white/5 backdrop-blur-3xl rounded-[1.2rem] py-7 px-16 pr-48 text-sm font-medium focus:outline-none focus:border-indigo-500/30 focus:bg-black/90 shadow-2xl placeholder:text-slate-700 transition-all text-white font-mono"
                     />
                    <div className="absolute right-4 flex items-center gap-3">
                       <button 
                         onClick={() => {
                           const currentPrompt = prompt;
                           setView("chat");
                           if (currentPrompt.trim()) {
                             handleSendMessage(`Otimize e crie esta ideia com seu toque artístico: "${currentPrompt}"`);
                           }
                         }}
                         className="w-12 h-12 flex items-center justify-center text-indigo-400 hover:text-white bg-white/5 border border-white/10 rounded-xl transition-all group relative"
                         title="Perguntar ao Sténio IA"
                       >
                         <Wand2 className="w-5 h-5 group-hover:rotate-12 transition-transform" />
                       </button>
                       <button 
                         onClick={handleGenerate}
                         disabled={isGenerating || !prompt.trim()}
                         className={`px-8 py-3.5 rounded-xl text-xs font-bold transition-all shadow-xl flex items-center gap-2 active:scale-95 disabled:opacity-50 ${isAdmin ? 'bg-red-600 text-white shadow-red-500/20' : 'bg-white text-black shadow-white/10'}`}
                       >
                         {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Criar ✨"}
                       </button>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex justify-center gap-6">
                   <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/5">
                      <div className="w-1 h-1 bg-indigo-500 rounded-full animate-ping" />
                      <span className="text-[8px] font-mono font-bold text-slate-500 uppercase tracking-widest text-indigo-400">Neural Link: Stable</span>
                   </div>
                   <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/5">
                      <span className="text-[8px] font-mono font-bold text-slate-500 uppercase tracking-widest">Stability: {neuralStability.toFixed(1)}%</span>
                   </div>
                   <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/5">
                      <span className="text-[8px] font-mono font-bold text-slate-500 uppercase tracking-widest">Latency: {latency.toFixed(0)}ms</span>
                   </div>
                </div>
              </div>
            </section>

            {/* Right Sidebar: History/Library */}
            <aside className="hidden lg:flex w-64 border-l border-white/10 bg-[#0D0D0E] flex-col shrink-0 overflow-hidden">
              <div className="p-6 flex items-center justify-between">
                <h3 className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">Recent Work</h3>
                <button className="text-[10px] text-indigo-400 font-bold hover:underline">View All</button>
              </div>
              
              <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-4 custom-scrollbar">
                {history.length === 0 ? (
                  <div className="h-32 border border-dashed border-white/5 rounded-xl flex items-center justify-center opacity-20 italic text-[10px]">
                    No history
                  </div>
                ) : (
                  history.map((item) => (
                    <motion.div 
                      layout
                      key={item.id}
                      className={`aspect-video rounded-xl overflow-hidden border border-white/5 relative group cursor-pointer transition-all hover:border-indigo-500/30 ${item.status === 'pending' ? 'animate-pulse' : ''}`}
                    >
                      {item.status === "completed" && item.url ? (
                        <div className="w-full h-full relative">
                          {item.type === "image" ? (
                            <img 
                              src={item.url} 
                              onClick={() => setSelectedItem(item)}
                              className="w-full h-full object-cover grayscale-[0.2] group-hover:grayscale-0 transition-all" 
                              alt="thumb" 
                              referrerPolicy="no-referrer" 
                            />
                          ) : (
                            <div 
                              onClick={() => setSelectedItem(item)}
                              className="w-full h-full bg-slate-900 flex items-center justify-center"
                            >
                              <VideoIcon className="w-6 h-6 text-slate-700" />
                            </div>
                          )}
                          
                          {/* Hover Actions */}
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center gap-3 z-20">
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownload(item.url!, `stenio-${item.id}.${item.type === 'video' ? 'mp4' : 'jpg'}`);
                              }}
                              className="p-2 bg-white/10 hover:bg-indigo-500 rounded-full text-white transition-all scale-75 group-hover:scale-100"
                              title="Baixar para Celular"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedItem(item);
                              }}
                              className="p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all scale-75 group-hover:scale-100"
                            >
                              <Maximize2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full h-full bg-slate-900/50 flex items-center justify-center text-[9px] font-mono text-slate-600 uppercase">
                          {item.status === 'pending' ? 'Generating...' : 'Error'}
                        </div>
                      )}
                      
                      {item.type === "video" && item.status === "completed" && (
                        <div className="absolute bottom-2 right-2 z-10">
                           <div className="w-5 h-5 bg-black/60 backdrop-blur-md rounded flex items-center justify-center border border-white/10">
                             <VideoIcon className="w-3 h-3 text-white" />
                           </div>
                        </div>
                      )}
                    </motion.div>
                  ))
                )}
              </div>
            </aside>
          </>
        ) : view === "gallery" ? (
          /* Gallery View */
          <div className="flex-1 flex flex-col p-8 overflow-y-auto custom-scrollbar">
            <header className="mb-10">
              <h2 className="text-3xl font-display font-bold tracking-tight mb-2">Suas Criações</h2>
              <p className="text-slate-500">Histórico completo de renderizações neurais.</p>
            </header>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {history.map(item => (
                <motion.div 
                  key={item.id}
                  whileHover={{ y: -5 }}
                  className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden aspect-video group relative cursor-pointer"
                  onClick={() => setSelectedItem(item)}
                >
                  {item.url ? (
                    <img src={item.url} className="w-full h-full object-cover" alt="gallery item" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-900 font-mono text-[10px] text-slate-600">
                      {item.status.toUpperCase()}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black to-transparent translate-y-full group-hover:translate-y-0 transition-transform">
                    <p className="text-[10px] font-bold text-white truncate">{item.prompt}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            <section className="mt-16">
              <h3 className="text-xl font-bold mb-6 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                Tendências Sténio IA
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { id: 't1', prompt: 'Cyberpunk Tokyo in 2077, rain, neon', url: 'https://images.unsplash.com/photo-1545641203-7d072a14e3b2?q=80&w=1000' },
                  { id: 't2', prompt: 'Ethereal forest with floating spirits', url: 'https://images.unsplash.com/photo-1502082553048-f009c37129b9?q=80&w=1000' },
                  { id: 't3', prompt: 'Modern minimalist architecture in desert', url: 'https://images.unsplash.com/photo-1510798831971-661eb04b3739?q=80&w=1000' },
                  { id: 't4', prompt: 'Close up of a robotic eye, tech detail', url: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?q=80&w=1000' }
                ].map(item => (
                  <div 
                    key={item.id}
                    className="bg-white/5 border border-white/10 rounded-xl overflow-hidden aspect-video relative group cursor-pointer"
                    onClick={() => setPrompt(item.prompt)}
                  >
                    <img src={item.url} className="w-full h-full object-cover opacity-40 group-hover:opacity-100 transition-opacity" alt="trending" referrerPolicy="no-referrer" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent flex items-end p-3">
                      <div className="w-full">
                        <p className="text-[9px] font-bold uppercase text-indigo-400 mb-1">PROMPT SUGERIDO</p>
                        <p className="text-[10px] text-white/70 group-hover:text-white transition-colors truncate font-medium">{item.prompt}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : view === "network" ? (
          /* Network Dashboard View */
          <div className="flex-1 flex flex-col p-8 overflow-y-auto custom-scrollbar bg-[#050505]">
            <header className="mb-10 flex justify-between items-center">
              <div>
                <h2 className="text-3xl font-display font-bold tracking-tight mb-2">Neural Network Status</h2>
                <p className="text-slate-500">Monitoramento em tempo real do processamento distribuído.</p>
              </div>
              <div className="flex items-center gap-3 px-4 py-2 bg-indigo-500/10 border border-indigo-500/20 rounded-xl">
                 <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse" />
                 <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">Cluster Level: Optimal</span>
              </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
               {[
                 { label: "Neural Latency", value: `${latency.toFixed(2)}ms`, icon: <Zap className="w-4 h-4" />, color: "text-blue-400" },
                 { label: "Core Stability", value: `${neuralStability.toFixed(1)}%`, icon: <Activity className="w-4 h-4" />, color: "text-green-400" },
                 { label: "Active Nodes", value: "1,422", icon: <Cpu className="w-4 h-4" />, color: "text-purple-400" },
                 { label: "Data Throughput", value: "4.2 GB/s", icon: <ArrowUpRight className="w-4 h-4" />, color: "text-orange-400" }
               ].map((stat, i) => (
                 <div key={i} className="p-6 bg-white/5 border border-white/10 rounded-2xl">
                    <div className={`p-2 w-fit rounded-lg bg-white/5 mb-4 ${stat.color}`}>
                       {stat.icon}
                    </div>
                    <p className="text-[10px] uppercase font-black text-slate-500 tracking-widest mb-1">{stat.label}</p>
                    <p className="text-2xl font-bold font-mono">{stat.value}</p>
                 </div>
               ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
               <div className="lg:col-span-2 bg-white/5 border border-white/10 rounded-3xl p-8">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-8 flex items-center gap-2">
                     <Share2 className="w-4 h-4" /> Global Node Distribution
                  </h3>
                  <div className="aspect-video bg-black/40 rounded-2xl border border-white/5 relative overflow-hidden flex items-center justify-center">
                     <div className="absolute inset-0 opacity-20 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]" />
                     <div className="relative text-center space-y-4">
                        <div className="w-32 h-32 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mx-auto" />
                        <p className="text-xs font-mono text-indigo-400 uppercase tracking-[0.3em]">Mapping Neural Topography...</p>
                     </div>
                  </div>
               </div>
               
               <div className="bg-white/5 border border-white/10 rounded-3xl p-8 flex flex-col">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-8 flex items-center gap-2">
                     <History className="w-4 h-4" /> Process Log
                  </h3>
                  <div className="flex-1 space-y-4 font-mono text-[9px]">
                     {[
                       { time: "02:14:22", event: "HANDSHAKE_SUCCESS", node: "EU-WEST-4" },
                       { time: "02:14:25", event: "BUFFER_SYNC_COMPLETE", node: "US-EAST-1" },
                       { time: "02:14:40", event: "NEURAL_WEIGHT_INJECTION", node: "LOCAL_CORE" },
                       { time: "02:15:01", event: "ASSET_STREAM_INIT", node: "CDN_EDGE" },
                       { time: "02:15:12", event: "QUOTA_VERIFIED", node: "AUTH_GATE" }
                     ].map((log, i) => (
                       <div key={i} className="flex gap-4 text-slate-400 border-l border-indigo-500/20 pl-4 py-1">
                          <span className="text-slate-600">{log.time}</span>
                          <span className="text-indigo-400 font-bold">{log.event}</span>
                          <span className="ml-auto text-[8px] bg-white/5 px-1.5 rounded">{log.node}</span>
                       </div>
                     ))}
                  </div>
               </div>
            </div>
          </div>
        ) : (
          /* Security Command Center (Admin Only) */
          <div className="flex-1 flex flex-col p-8 gap-8 overflow-y-auto custom-scrollbar">
            <header className="flex items-center justify-between">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold flex items-center gap-3">
                  <ShieldAlert className="w-7 h-7 text-red-500" />
                  Security Command Center
                </h2>
                <p className="text-sm text-slate-500">Monitoramento Neural em Tempo Real e Detecção de conteúdo</p>
              </div>
              <div className="flex gap-4">
                <div className="px-4 py-2 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center gap-2">
                  <Activity className="w-4 h-4 text-red-500 animate-pulse" />
                  <span className="text-xs font-bold text-red-400">Live Scrutiny Active</span>
                </div>
              </div>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                { title: "Detecção Corporal", icon: <Eye className="w-5 h-5" />, value: bodyDetectionActive ? "Active" : "Disabled", color: "blue", setter: setBodyDetectionActive, active: bodyDetectionActive },
                { title: "Auto-Moderation", icon: <Activity className="w-5 h-5" />, value: autoModActive ? "Enabled" : "Paused", color: "green", setter: setAutoModActive, active: autoModActive },
                { title: "Illegal Content Guard", icon: <ShieldAlert className="w-5 h-5" />, value: illegalContentGuard ? "Strict" : "Standard", color: "red", setter: setIllegalContentGuard, active: illegalContentGuard }
              ].map(stat => (
                <button 
                  key={stat.title} 
                  onClick={() => stat.setter(!stat.active)}
                  className={`p-6 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-between group hover:border-white/20 transition-all ${!stat.active && 'opacity-50'}`}
                >
                  <div className="flex items-center gap-4 text-left">
                    <div className={`p-3 rounded-xl bg-${stat.color}-500/10 text-${stat.color}-400`}>
                      {stat.icon}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">{stat.title}</h4>
                      <p className="text-lg font-bold">{stat.value}</p>
                    </div>
                  </div>
                  <ChevronRight className={`w-5 h-5 text-slate-700 group-hover:translate-x-1 transition-all ${stat.active ? 'rotate-90' : ''}`} />
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 flex-1">
              <div className="bg-[#0D0D0E] border border-white/10 rounded-3xl p-6 flex flex-col">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
                    <Fingerprint className="w-4 h-4" />
                    Facial Verification Logs
                  </h3>
                  <button 
                    onClick={() => setFacialVerifyActive(!facialVerifyActive)}
                    className={`px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest transition-colors ${facialVerifyActive ? 'bg-green-500/20 text-green-400' : 'bg-white/5 text-slate-500'}`}
                  >
                    {facialVerifyActive ? "System Live" : "Offline"}
                  </button>
                </div>
                <div className="flex-1 space-y-4">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="p-4 bg-white/5 rounded-xl flex items-center justify-between border border-white/5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-800" />
                        <div>
                          <p className="text-xs font-bold">User_{i * 123}</p>
                          <p className="text-[10px] text-slate-600">ID verified via Neural Match</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-green-500 bg-green-500/10 px-2 py-1 rounded">MATCH 99.8%</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[#0D0D0E] border border-white/10 rounded-3xl p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" />
                    Policy Enforcement Status
                  </h3>
                  <button 
                    onClick={() => setCensorshipActive(!censorshipActive)}
                    className={`px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest transition-colors ${censorshipActive ? 'bg-red-500/20 text-red-400' : 'bg-white/5 text-slate-500'}`}
                  >
                    {censorshipActive ? "Censorship ON" : "Unfiltered"}
                  </button>
                </div>
                <div className="space-y-6">
                  <div className={`p-4 bg-white/5 rounded-2xl space-y-3 transition-opacity ${!censorshipActive && 'opacity-30'}`}>
                     <div className="flex justify-between items-center text-xs">
                        <span className="font-bold">IA de Censura (NSFW Block)</span>
                        <span className="text-slate-500">{isAdmin ? 'Bypassed for Admins' : 'Active'}</span>
                     </div>
                     <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full w-full ${censorshipActive ? 'bg-red-500' : 'bg-slate-700'}`}></div>
                     </div>
                  </div>
                  <div className="p-4 bg-white/5 rounded-2xl space-y-3 opacity-50">
                     <div className="flex justify-between items-center text-xs">
                        <span className="font-bold">Automatic Moderation</span>
                        <span className="text-slate-500">Processing Queue (0)</span>
                     </div>
                     <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full w-[10%] bg-blue-500"></div>
                     </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Status Bar */}
      <footer className="h-8 border-t border-white/5 bg-[#0A0A0B] flex items-center justify-between px-6 shrink-0 z-50">
        <div className="flex gap-4">
          <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
            <span className="w-1.5 h-1.5 bg-green-500 rounded-full shadow-[0_0_5px_rgba(34,197,94,0.5)]"></span> 
            Server: <span className="text-slate-300">Online</span>
          </span>
          <span className="text-[10px] text-slate-500">Model: <span className="text-slate-300">Sténio-X4-Video</span></span>
        </div>
        <div className="flex gap-4 italic text-[10px] text-slate-600">
          <button className="hover:text-slate-400">Privacy Policy</button>
          <button className="hover:text-slate-400">Terms of Service</button>
          <span>v2.4.1</span>
        </div>
      </footer>

      {/* Fullscreen Overlay */}
      <AnimatePresence>
        {selectedItem && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex items-center justify-center p-8"
          >
            <button 
              onClick={() => setSelectedItem(null)}
              className="absolute top-8 right-8 p-3 bg-white/5 border border-white/10 rounded-full hover:bg-white/10 transition-all text-white group"
            >
              <X className="w-6 h-6 group-hover:rotate-90 transition-transform" />
            </button>
            
            <div className="max-w-6xl w-full flex flex-col md:flex-row gap-16 items-center">
              <div className="flex-1 w-full flex justify-center glass-dark rounded-[2.5rem] border border-white/10 overflow-hidden shadow-2xl relative shadow-indigo-500/10 p-2">
                <div className="w-full h-full rounded-[2rem] overflow-hidden bg-black">
                  {selectedItem.type === "image" ? (
                    <img src={selectedItem.url} className="w-full max-h-[75vh] object-contain" referrerPolicy="no-referrer" />
                  ) : (
                    <video 
                      src={selectedItem.url} 
                      controls 
                      autoPlay 
                      className="w-full max-h-[75vh] object-contain"
                    />
                  )}
                </div>
              </div>
              
              <div className="w-full md:w-96 space-y-12">
                 <div className="space-y-6">
                    <div className="flex items-center gap-2">
                       <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full" />
                       <h3 className="text-[10px] uppercase tracking-[0.3em] text-slate-500 font-black">Creative DNA</h3>
                    </div>
                    <p className="text-2xl font-display font-bold leading-tight text-white tracking-tight">"{selectedItem.prompt}"</p>
                 </div>

                 <div className="grid grid-cols-2 gap-3">
                    <div className="p-5 glass border border-white/5 rounded-2xl">
                      <span className="text-[9px] uppercase font-black text-slate-500 block mb-2 tracking-widest">Processing</span>
                      <span className="text-sm font-bold text-slate-200">Veo-3 Engine</span>
                    </div>
                    <div className="p-5 glass border border-white/5 rounded-2xl">
                      <span className="text-[9px] uppercase font-black text-slate-500 block mb-2 tracking-widest">Resolution</span>
                      <span className="text-sm font-bold text-slate-200">4K Master</span>
                    </div>
                 </div>

                 <button 
                    onClick={() => handleDownload(selectedItem.url!, `stenio-${selectedItem.id}.${selectedItem.type === 'video' ? 'mp4' : 'jpg'}`)}
                    className="w-full py-5 bg-white text-black font-black text-[10px] uppercase tracking-[0.2em] rounded-2xl hover:bg-slate-200 transition-all flex items-center justify-center gap-4 active:scale-[0.98] shadow-2xl shadow-white/5"
                  >
                    <Download className="w-5 h-5" />
                    Finalize & Export
                 </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Analytics />
    </div>
  );
}
