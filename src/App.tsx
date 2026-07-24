import React, { useState, useEffect } from "react";
import { 
  Activity, 
  History, 
  LayoutDashboard, 
  Upload, 
  Image as ImageIcon, 
  FileText, 
  ChevronRight, 
  ShieldCheck, 
  RefreshCw, 
  Download, 
  Trash2, 
  X, 
  Info,
  ShieldAlert,
  Search,
  ArrowLeft
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell 
} from "recharts";
import { ScanResult, SystemStats, View } from "./types";
import { classifySkinLesion } from "./services/geminiService";
import { compressImage } from "./utils/imageUtils";
import { generatePatientReport } from "./services/reportService";
import { clearHistory as clearHistoryStore, getHistory, getStats, saveScan } from "./services/historyService";
import { cn } from "./lib/utils";
import appLogo from "../image/logo.png";

export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState("Initializing Skin Scanner...");
  const [loadingPhase, setLoadingPhase] = useState<"in" | "out">("in");
  const [currentView, setCurrentView] = useState<View>("home");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState<ScanResult | null>(null);
  const [history, setHistory] = useState<ScanResult[]>([]);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [patientName, setPatientName] = useState<string>("");
  const [patientAge, setPatientAge] = useState<string>("");
  const [patientSex, setPatientSex] = useState<string>("male");
  const [patientLocalization, setPatientLocalization] = useState<string>("back");
  const [error, setError] = useState<string | null>(null);
  const [retryCooldown, setRetryCooldown] = useState<number>(0);

  useEffect(() => {
    let statusInterval: NodeJS.Timeout | undefined;
    let fadeTimeout: NodeJS.Timeout | undefined;
    let isMounted = true;

    const init = async () => {
      const statuses = [
        "Initializing Skin Scanner...",
        "Analyzing Dermoscopic Image..."
      ];
      let i = 0;
      setLoadingStatus(statuses[i]);
      statusInterval = setInterval(() => {
        i = (i + 1) % statuses.length;
        setLoadingStatus(statuses[i]);
      }, 1500);

      const start = Date.now();
      await Promise.allSettled([fetchHistory(), fetchStats()]);
      const elapsed = Date.now() - start;
      const minDelay = 2500;
      if (elapsed < minDelay) {
        await new Promise((resolve) => setTimeout(resolve, minDelay - elapsed));
      }
      if (!isMounted) return;
      setLoadingPhase("out");
      fadeTimeout = setTimeout(() => {
        setIsLoading(false);
      }, 350);
    };

    init();
    return () => {
      isMounted = false;
      if (statusInterval) clearInterval(statusInterval);
      if (fadeTimeout) clearTimeout(fadeTimeout);
    };
  }, []);

  useEffect(() => {
    if (retryCooldown <= 0) return;
    const timer = setInterval(() => {
      setRetryCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCooldown]);

  const getFriendlyError = (message: string) => {
    const text = message || "Something went wrong while analyzing the image.";
    const lower = text.toLowerCase();
    if (lower.includes("quota") || lower.includes("limit")) {
      return "We’re at the service limit right now. Please try again in a moment.";
    }
    if (lower.includes("api key")) {
      return "Your API key is missing or invalid. Please check your .env.local and restart the dev server.";
    }
    if (lower.includes("vite_api_base_url") || lower.includes("api base url") || lower.includes("server.url")) {
      return "Mobile builds need a backend URL. Set VITE_API_BASE_URL (or Capacitor server.url) and rebuild the APK.";
    }
    if (lower.includes("safety")) {
      return "This image was flagged by safety checks. Please upload a clearer dermatological photo.";
    }
    return text;
  };

  const fetchHistory = async () => {
    try {
      const data = await getHistory();
      setHistory(data);
    } catch (err) {
      console.error("Failed to fetch history", err);
    }
  };

  const fetchStats = async () => {
    try {
      const data = await getStats();
      setStats(data);
    } catch (err) {
      console.error("Failed to fetch stats", err);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        try {
          const compressed = await compressImage(base64);
          setSelectedImage(compressed);
          setPrediction(null);
          setError(null);
          setRetryCooldown(0);
        } catch (err) {
          console.error("Compression error:", err);
          setSelectedImage(base64); // Fallback to original
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzeImage = async () => {
    if (!selectedImage) return;
    
        setIsAnalyzing(true);
    
        setError(null);
    
        try {
    
          const result = await classifySkinLesion(selectedImage, {
            age: patientAge ? parseInt(patientAge) : undefined,
            sex: patientSex,
            localization: patientLocalization
          });
      setRetryCooldown(0);
      
      const fullResult: ScanResult = {
        id: `SCAN-${Math.random().toString(36).substr(2, 9).toUpperCase()}`,
        timestamp: new Date().toISOString(),
        image_data: selectedImage,
        disease_name: result.disease_name,
        confidence: result.confidence,
        description: result.description,
        precautions: result.precautions,
        model_used: result.model_used,
        patient_metadata: {
          name: patientName || undefined,
          age: patientAge ? parseInt(patientAge) : undefined,
          sex: patientSex,
          localization: patientLocalization
        }
      };
      
      setPrediction(fullResult);
      
      // Save to storage
      try {
        await saveScan(fullResult);
      } catch (saveErr) {
        console.error("Failed to save scan", saveErr);
      }

      fetchHistory();
      fetchStats();
    } catch (err) {
      console.error("Analysis Error:", err);
      setError(err instanceof Error ? err.message : "Analysis failed. Please try again.");
      setRetryCooldown(10);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const clearHistory = async () => {
    try {
      await clearHistoryStore();
      setHistory([]);
      fetchStats();
      setShowClearModal(false);
    } catch (err) {
      console.error("Failed to clear history", err);
    }
  };

  if (isLoading) {
    return (
      <div className={cn("loading-screen", loadingPhase === "out" ? "loading-fade-out" : "loading-fade-in")}>
        <div className="loading-frame safe-area-top safe-area-bottom safe-area-inline">
          <div className="loading-card">
            <div className="scanner-stack">
              <div className="scanner-ring ring-outer" />
              <div className="scanner-ring ring-inner" />
              <div className="scanner-core">
                <div className="scanner-sweep" />
                <img src={appLogo} alt="SKIN LESION logo" />
              </div>
              <div className="scanner-particles">
                <span className="particle" />
                <span className="particle" />
                <span className="particle" />
                <span className="particle" />
                <span className="particle" />
                <span className="particle" />
              </div>
            </div>

            <div className="pulse-wave">
              <svg viewBox="0 0 200 40" role="img" aria-label="Pulse wave">
                <path d="M0 20 H40 L55 10 L70 30 L85 15 L100 25 L115 20 H200" />
              </svg>
            </div>

            <div className="loading-text">
              <p className="loading-title">SKIN LESION</p>
              <p className="loading-status">{loadingStatus}</p>
            </div>

            <div className="loading-progress">
              <span />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const goBack = () => {
    if (currentView !== "home") {
      setCurrentView("home");
    } else if (prediction) {
      setPrediction(null);
    } else if (selectedImage) {
      setSelectedImage(null);
    }
  };

  const friendlyError = error ? getFriendlyError(error) : null;
  const canRetry = !!selectedImage && !isAnalyzing && retryCooldown === 0;
  const retryLabel = retryCooldown > 0 ? `Try again in ${retryCooldown}s` : "Try again";

  return (
    <div className="min-h-screen min-h-[100dvh] bg-gradient-to-b from-sky-50 via-white to-sky-100 flex items-center justify-center p-6">
      <div className="w-[375px] h-[812px] max-w-[95vw] max-h-[95vh] rounded-[36px] border border-white/70 bg-white/85 backdrop-blur-xl shadow-[0_30px_80px_rgba(10,132,255,0.22)] overflow-hidden">
        <div className="h-full safe-area-top safe-area-bottom safe-area-inline bg-[#F8FAFC] text-slate-900 font-sans selection:bg-sky-100 flex flex-col">
          {/* Navigation */}
          <nav className="sticky top-0 z-50 safe-area-inline bg-white/80 backdrop-blur-md border-b border-slate-200 px-3 py-2">
            <div className="w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {(currentView !== "home" || selectedImage || prediction) && (
              <button 
                onClick={goBack}
                className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-600"
              >
                <X size={18} />
              </button>
            )}
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => setCurrentView("home")}>
              <img
                src={appLogo}
                alt="SKIN LESION logo"
                className="h-6 w-6 object-contain"
              />
              <div className="leading-tight">
                <p className="text-lg font-semibold text-slate-800">SKIN LESION</p>
              </div>
            </div>
          </div>
          
            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-xl">
              {[
                { id: "home", icon: ImageIcon, label: "Scan" },
                { id: "history", icon: History, label: "History" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setCurrentView(item.id as View)}
                  className={cn(
                  "flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-all duration-200 text-[11px] font-bold",
                  currentView === item.id 
                    ? "bg-white text-indigo-600 shadow-sm" 
                    : "text-slate-500 hover:text-slate-700"
                  )}
                >
                <item.icon size={12} />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="flex-1 w-full px-3 py-4 safe-area-inline overflow-y-auto phone-scroll">
        <AnimatePresence mode="wait">
          {currentView === "home" && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-5"
            >
              {/* Upload/Preview Section */}
              <div className="bg-white/85 backdrop-blur-md p-4 sm:p-6 rounded-3xl border border-white/70 shadow-sm overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-sky-500 to-indigo-500" />
                
                <h2 className="text-xl font-bold mb-1">Skin Analysis</h2>
                <p className="text-slate-500 text-sm mb-5">Upload a clear photo.</p>

                {error && (
                  <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3 text-red-600">
                    <ShieldAlert size={20} className="flex-shrink-0 mt-0.5" />
                    <div className="text-xs font-medium leading-relaxed space-y-3">
                      <div>
                        <p className="font-bold mb-1">Analysis Issue</p>
                        <p>{friendlyError}</p>
                      </div>
                      <button
                        onClick={() => {
                          if (canRetry) {
                            analyzeImage();
                          }
                        }}
                        disabled={!canRetry}
                        className="px-3 py-2 rounded-lg border border-red-200 bg-white text-red-600 font-bold text-[11px] uppercase tracking-wide hover:bg-red-50 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {retryLabel}
                      </button>
                    </div>
                  </div>
                )}

                {!selectedImage ? (
                  <div className="space-y-4">
                    <label 
                      className="group block border-2 border-dashed border-slate-200 rounded-3xl p-8 sm:p-12 text-center cursor-pointer hover:border-sky-400 hover:bg-sky-50/40 transition-all duration-300"
                      onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                      onDrop={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const file = e.dataTransfer.files?.[0];
                        if (file && file.type.startsWith('image/')) {
                          const reader = new FileReader();
                          reader.onloadend = async () => {
                            const base64 = reader.result as string;
                            try {
                              const compressed = await compressImage(base64);
                              setSelectedImage(compressed);
                              setPrediction(null);
                              setError(null);
                            } catch (err) {
                              setSelectedImage(base64);
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    >
                      <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                      <div className="bg-sky-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform duration-300 shadow-sm">
                        <Upload className="text-sky-600" size={32} />
                      </div>
                      <p className="text-lg font-bold text-slate-700">Drop your image here</p>
                      <p className="text-sm text-slate-400 mt-1">or click to browse from your device</p>
                      <div className="mt-5 flex items-center justify-center gap-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        <span className="px-2 py-1 bg-slate-100 rounded">JPG</span>
                        <span className="px-2 py-1 bg-slate-100 rounded">PNG</span>
                        <span className="px-2 py-1 bg-slate-100 rounded">WebP</span>
                      </div>
                    </label>
                  </div>
                ) : (
                  <div className="grid md:grid-cols-2 gap-8 items-start">
                    <div className="relative rounded-2xl overflow-hidden aspect-square bg-slate-100 border border-slate-200 group">
                      <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
                      
                      {/* Scanning Effect */}
                      {isAnalyzing && (
                        <motion.div 
                          className="absolute inset-0 z-10 pointer-events-none"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                        >
                          {/* Scanning Line */}
                          <motion.div 
                            className="absolute left-0 right-0 h-0.5 bg-indigo-500 shadow-[0_0_15px_rgba(99,102,241,1)] z-20"
                            animate={{ 
                              top: ["0%", "100%", "0%"] 
                            }}
                            transition={{ 
                              duration: 2, 
                              repeat: Infinity, 
                              ease: "linear" 
                            }}
                          />
                          {/* Scanning Overlay Gradient */}
                          <motion.div 
                            className="absolute inset-0 bg-gradient-to-b from-transparent via-indigo-500/20 to-transparent h-1/4"
                            animate={{ 
                              top: ["-25%", "100%", "-25%"] 
                            }}
                            transition={{ 
                              duration: 2, 
                              repeat: Infinity, 
                              ease: "linear" 
                            }}
                          />
                          {/* Grid Overlay */}
                          <div className="absolute inset-0 bg-[linear-gradient(rgba(99,102,241,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(99,102,241,0.05)_1px,transparent_1px)] bg-[size:20px_20px]" />
                        </motion.div>
                      )}

                      <button 
                        onClick={() => { setSelectedImage(null); setPrediction(null); setError(null); }}
                        className="absolute top-3 right-3 bg-white/90 backdrop-blur p-1.5 rounded-full shadow-lg hover:bg-white transition-colors z-30"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    
                    {!prediction ? (
                      <div className="space-y-6">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Patient Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Alex Johnson"
                            value={patientName}
                            onChange={(e) => setPatientName(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Patient Age</label>
                            <input 
                              type="number" 
                              placeholder="e.g. 45"
                              value={patientAge}
                              onChange={(e) => setPatientAge(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Patient Sex</label>
                            <select 
                              value={patientSex}
                              onChange={(e) => setPatientSex(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                            >
                              <option value="male">Male</option>
                              <option value="female">Female</option>
                              <option value="other">Other</option>
                            </select>
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider ml-1">Lesion Localization</label>
                          <select 
                            value={patientLocalization}
                            onChange={(e) => setPatientLocalization(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all"
                          >
                            <option value="back">Back</option>
                            <option value="lower extremity">Lower Extremity</option>
                            <option value="upper extremity">Upper Extremity</option>
                            <option value="trunk">Trunk</option>
                            <option value="face">Face</option>
                            <option value="scalp">Scalp</option>
                            <option value="neck">Neck</option>
                            <option value="abdomen">Abdomen</option>
                            <option value="chest">Chest</option>
                            <option value="hand">Hand</option>
                            <option value="foot">Foot</option>
                            <option value="genital">Genital</option>
                            <option value="acral">Acral</option>
                          </select>
                        </div>

                        <button 
                          onClick={analyzeImage}
                          disabled={isAnalyzing}
                          className="w-full flex items-center justify-center gap-2 bg-indigo-600 text-white py-4 rounded-2xl font-bold hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-100"
                        >
                          {isAnalyzing ? (
                            <>
                              <RefreshCw className="animate-spin" size={18} />
                              Analyzing...
                            </>
                          ) : (
                            <>
                              <Activity size={18} />
                              Start Analysis
                            </>
                          )}
                        </button>

                      </div>
                    ) : (
                      <motion.div
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="space-y-6"
                      >
                        <div>
                          <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest mb-1 block">Result</span>
                          <h2 className="text-3xl font-bold text-slate-800 leading-tight mb-2">{prediction.disease_name}</h2>
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1.5 bg-indigo-50 px-3 py-1 rounded-full">
                              <div className="w-2 h-2 bg-indigo-600 rounded-full animate-pulse" />
                              <span className="text-xs font-bold text-indigo-700">{(prediction.confidence * 100).toFixed(1)}% Confidence</span>
                            </div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{prediction.id}</span>
                          </div>
                          {prediction.patient_metadata?.name && (
                            <p className="text-xs text-slate-500 mt-2">
                              Patient: <span className="font-semibold text-slate-700">{prediction.patient_metadata.name}</span>
                            </p>
                          )}
                        </div>

                        <div className="space-y-4">
                          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                            <p className="text-sm text-slate-600 leading-relaxed italic">"{prediction.description}"</p>
                          </div>

                          <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100/50">
                            <div className="flex items-center gap-2 mb-2">
                              <ShieldCheck size={14} className="text-indigo-600" />
                              <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">Recommendations</span>
                            </div>
                            <p className="text-sm text-indigo-900/70 leading-relaxed">{prediction.precautions}</p>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-3">
                            <button 
                              onClick={() => generatePatientReport(prediction)}
                              className="w-full flex items-center justify-center gap-2 bg-slate-900 text-white py-4 rounded-xl font-bold hover:bg-slate-800 transition-all text-sm"
                            >
                              <Download size={16} />
                              Download Report
                            </button>
                            <button 
                              onClick={() => { setSelectedImage(null); setPrediction(null); setError(null); }}
                              className="w-full py-4 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50 transition-all text-sm"
                            >
                              New Scan
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                </div>
              )}
            </div>
          </motion.div>
        )}

          {currentView === "history" && (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">Scan History</h2>
                  <p className="text-slate-500 text-sm">Review past dermatological analyses.</p>
                </div>
                {history.length > 0 && (
                  <button 
                    onClick={() => setShowClearModal(true)}
                    className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={20} />
                  </button>
                )}
              </div>

            <div className="grid md:grid-cols-2 gap-4">
              {history.length > 0 ? history.map((scan) => (
                <motion.div 
                  key={scan.id}
                  layoutId={scan.id}
                  className="bg-white/85 backdrop-blur-md p-4 rounded-2xl border border-white/70 shadow-sm flex gap-4 items-center group hover:border-sky-200 transition-all"
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
                    <img src={scan.image_data} alt="Scan" className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <h3 className="font-bold text-slate-800 truncate">{scan.disease_name}</h3>
                      <span className="text-[10px] font-bold text-indigo-600">{(scan.confidence * 100).toFixed(0)}%</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <span>{new Date(scan.timestamp).toLocaleDateString()}</span>
                      <span>•</span>
                      <span>{scan.id}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button 
                      onClick={() => generatePatientReport(scan)}
                      className="p-2 bg-slate-50 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                    >
                      <Download size={16} />
                    </button>
                    <button 
                      onClick={() => { setPrediction(scan); setSelectedImage(scan.image_data); setCurrentView("home"); }}
                      className="p-2 bg-slate-50 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                    >
                      <Activity size={16} />
                    </button>
                  </div>
                </motion.div>
              )) : (
                <div className="col-span-full py-14 sm:py-20 text-center bg-white/80 backdrop-blur-md rounded-3xl border border-dashed border-white/70">
                  <div className="bg-slate-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <History className="text-slate-300" size={32} />
                  </div>
                  <p className="text-slate-400 font-medium">No scan history found.</p>
                </div>
              )}
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Clear History Confirmation Modal */}
      <AnimatePresence>
        {showClearModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-[28px] p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100"
            >
              <div className="bg-red-50 w-16 h-16 rounded-2xl flex items-center justify-center text-red-600 mb-6">
                <ShieldAlert size={32} />
              </div>
              <h3 className="text-2xl font-bold text-slate-800 mb-2">Clear History?</h3>
              <p className="text-slate-500 mb-8 leading-relaxed">
                This will permanently delete all dermatological scan records from the database. This action cannot be reversed.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button 
                  onClick={() => setShowClearModal(false)}
                  className="w-full py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={clearHistory}
                  className="w-full py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-100"
                >
                  Yes, Clear All
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer Info */}
      <footer className="w-full px-3 py-4 text-center safe-area-inline">
      </footer>
        </div>
      </div>
    </div>
  );
}
