import React, { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Sparkles, AlertCircle, Volume2, VolumeX, RefreshCw, Play, Pause, Brain, Clock } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PatientInfo, FamilyMember, AuraConfig, InteractionLog } from "../types";

interface AuraEyeProps {
  config: AuraConfig;
  patient: PatientInfo;
  familyMembers: FamilyMember[];
  onNewLog: (log: InteractionLog) => void;
  triggerId: string | null;
  clearTrigger: () => void;
  forceSpeakText: string | null;
  clearForceSpeak: () => void;
}

export default function AuraEye({
  config,
  patient,
  familyMembers,
  onNewLog,
  triggerId,
  clearTrigger,
  forceSpeakText,
  clearForceSpeak
}: AuraEyeProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [streamActive, setStreamActive] = useState<boolean>(false);
  const [isScanningActive, setIsScanningActive] = useState<boolean>(false);
  const [isSpeechMuted, setIsSpeechMuted] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [activeAnalysisText, setActiveAnalysisText] = useState<string>("Aura lens is active. Standing by...");
  const [largeOverlayText, setLargeOverlayText] = useState<string>("");
  const [detectedPerson, setDetectedPerson] = useState<{ name: string; relation: string; confidence: number } | null>(null);
  const [neuralPulse, setNeuralPulse] = useState<number>(0);
  const canvasAnimRef = useRef<number | null>(null);

  // Text to Speech Synth
  const speakResponse = (text: string) => {
    if (isSpeechMuted || !config.voiceEnabled || typeof window === "undefined" || !window.speechSynthesis) {
      console.warn("TTS Not activated, muted, or supported");
      return;
    }

    try {
      // 1. Immediately cancel any currently speaking utterance
      window.speechSynthesis.cancel();

      // Create new utterance
      const textToSpeak = text.startsWith("[Offline Safe Mode]") 
        ? text.replace("[Offline Safe Mode]", "").trim() 
        : text;

      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.rate = config.speakRate;

      // Select customizable voice if available
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice = voices.find(v => v.name.includes(config.selectedVoiceName) || v.lang.startsWith("en-"));
      if (preferredVoice) {
        utterance.voice = preferredVoice;
      }

      utterance.onstart = () => {
        onNewLog({
          id: `tts-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          type: 'system',
          speaker: 'Aura',
          text: `Voice playback started: "${textToSpeak.substring(0, 40)}..."`
        });
      };

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.error("SpeechSynthesis error:", e);
    }
  };

  // Start the Camera with graceful fallback
  const startCamera = async () => {
    setCameraError(null);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        // REQUEST ONLY VIDEO - Explicitly disable audio to prevent Windows mic device locks
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user"
          },
          audio: false
        });
        
        setStreamActive(true);
        
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          videoRef.current.play().catch(e => console.warn("Video play interrupted:", e));
        } else {
          // Double safety if browser takes a render split-second to paint the unconditional node
          setTimeout(() => {
            if (videoRef.current) {
              videoRef.current.srcObject = mediaStream;
              videoRef.current.play().catch(e => console.warn("Video play retry success:", e));
            }
          }, 150);
        }

        onNewLog({
          id: `sys-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          type: 'system',
          speaker: 'Aura',
          text: "Video stream initialized successfully. (Audio capturing disabled to prevent conflicts)"
        });
      } else {
        throw new Error("WebRTC capture interfaces unsupported in this browser.");
      }
    } catch (err: any) {
      console.warn("Camera init failed:", err);
      setCameraError(err.message || "Permissions denied or hardware in exclusive use by another app.");
      setStreamActive(false);
      onNewLog({
        id: `sys-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        type: 'system',
        speaker: 'Aura',
        text: "Using digital backup mesh pattern due to hardware exclusive lock."
      });
    }
  };

  // Stop Camera stream
  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
  };

  // Triggered externally by the admin panels
  useEffect(() => {
    if (triggerId) {
      console.log(`[AURA EYE] Externally triggered scan override for: ${triggerId}`);
      performAnalysis(null, triggerId);
      clearTrigger();
    }
  }, [triggerId]);

  // Handle programmatic speech commands
  useEffect(() => {
    if (forceSpeakText) {
      setLargeOverlayText(forceSpeakText);
      setActiveAnalysisText(forceSpeakText);
      speakResponse(forceSpeakText);
      clearForceSpeak();
    }
  }, [forceSpeakText]);

  // Maintain latest values of state hooks inside mutable references to prevent interval stuttering/resets
  const isAnalyzingRef = useRef(isAnalyzing);
  const performAnalysisRef = useRef<any>(null);

  useEffect(() => {
    isAnalyzingRef.current = isAnalyzing;
  }, [isAnalyzing]);

  useEffect(() => {
    performAnalysisRef.current = performAnalysis;
  }, [performAnalysis]);

  // Auto scanning loop (Interval defined in Caregiver settings)
  useEffect(() => {
    let interval: any = null;
    if (isScanningActive) {
      interval = setInterval(() => {
        if (!isAnalyzingRef.current && performAnalysisRef.current) {
          performAnalysisRef.current();
        }
      }, config.scanInterval * 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isScanningActive, config.scanInterval]);

  // Clean-up and camera safety if switching between live and offline
  useEffect(() => {
    if (config.mode !== 'live') {
      stopCamera();
      setIsScanningActive(false);
    }
  }, [config.mode]);

  // Neural Plexus fallback renderer - when camera is blocked or offline
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let points: { x: number; y: number; vx: number; vy: number; radius: number }[] = [];
    const count = 35;
    const width = canvas.width = 400;
    const height = canvas.height = 300;

    for (let i = 0; i < count; i++) {
      points.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 1.2,
        vy: (Math.random() - 0.5) * 1.2,
        radius: Math.random() * 3 + 1
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      
      // Draw ambient background
      ctx.fillStyle = "rgba(10, 10, 20, 0.95)";
      ctx.fillRect(0, 0, width, height);

      // Draw subtle pulsing grid
      ctx.strokeStyle = "rgba(99, 102, 241, 0.05)";
      ctx.lineWidth = 1;
      const step = 40;
      for (let x = 0; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Draw connections
      ctx.strokeStyle = "rgba(129, 140, 248, 0.15)";
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const dist = Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y);
          if (dist < 80) {
            ctx.beginPath();
            ctx.moveTo(points[i].x, points[i].y);
            ctx.lineTo(points[j].x, points[j].y);
            ctx.stroke();
          }
        }
      }

      // Draw and update node coordinates
      points.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        ctx.beginPath();
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 2);
        grad.addColorStop(0, "rgba(251, 191, 36, 0.9)"); // Gold glowing
        grad.addColorStop(1, "rgba(99, 102, 241, 0)");
        ctx.fillStyle = grad;
        ctx.arc(p.x, p.y, p.radius * 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Draw concentric radar lines
      ctx.strokeStyle = "rgba(251, 191, 36, 0.18)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 70 + Math.sin(Date.now() * 0.003) * 12, 0, Math.PI * 2);
      ctx.stroke();

      canvasAnimRef.current = requestAnimationFrame(render);
    };

    render();
    return () => {
      if (canvasAnimRef.current) cancelAnimationFrame(canvasAnimRef.current);
    };
  }, [streamActive, cameraError]);

  // Clean trigger states on mount/unmount
  useEffect(() => {
    // Rely on explicit user-action to start camera to prevent immediate hardware lock or continuous speech patterns on load.
    return () => {
      stopCamera();
    };
  }, []);

  async function performAnalysis(customText: string | null = null, triggerIdOverride: string | null = null) {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setNeuralPulse(1);

    onNewLog({
      id: `sys-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'vision',
      speaker: 'Aura',
      text: triggerIdOverride 
        ? "External trigger event injected. Recognizing family notes..." 
        : `Analyzing environment frame... Mode: [${config.mode.toUpperCase()}]`
    });

    try {
      let base64Image: string | null = null;

      // Extract webcam screenshot if media is active
      if (streamActive && videoRef.current) {
        const snapCanvas = document.createElement("canvas");
        snapCanvas.width = 320;
        snapCanvas.height = 240;
        const ctx = snapCanvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(videoRef.current, 0, 0, 320, 240);
          base64Image = snapCanvas.toDataURL("image/jpeg", 0.6); // lightweight target size
        }
      }

      const payload = {
        image: base64Image,
        triggerOverrideId: triggerIdOverride || null,
        textInput: customText || null,
      };

      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      
      if (data.success) {
        const textToDisplay = data.text;
        setActiveAnalysisText(textToDisplay);
        setLargeOverlayText(textToDisplay);

        if (data.detection.recognized) {
          setDetectedPerson({
            name: data.detection.name,
            relation: data.detection.relation,
            confidence: data.detection.confidence,
          });
          onNewLog({
            id: `det-${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            type: 'trigger',
            speaker: 'Visitor',
            text: `Detected: ${data.detection.name} (${data.detection.relation})`
          });
        } else {
          setDetectedPerson(null);
        }

        // Voice TTS trigger - only trigger spoken audio if they explicitly tab / simulate a person
        if (triggerIdOverride) {
          speakResponse(textToDisplay);
        }
      }
    } catch (error: any) {
      console.error("Analysis failure:", error);
      setActiveAnalysisText(`Aura encountered a connection blip. Staying on standby to support you ${patient.name}.`);
    } finally {
      setIsAnalyzing(false);
      setTimeout(() => setNeuralPulse(0), 1000);
    }
  };

  return (
    <div className="glass-premium shadow-premium rounded-[2.25rem] overflow-hidden p-6 w-full animate-fade-in text-slate-700" id="aura-eye-card">
      
      {/* Header title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full mb-5 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${streamActive ? 'bg-emerald-400' : 'bg-blue-400'}`}></span>
            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${streamActive ? 'bg-emerald-500' : 'bg-blue-600'}`}></span>
          </span>
          <h2 className="text-slate-800 font-sans tracking-wide font-bold text-xs uppercase">AURA'S COGNITIVE LENS</h2>
        </div>
        
        <div className="flex items-center gap-2.5">
          <span className="text-[9px] uppercase tracking-wider font-mono px-3 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
            {config.mode === 'live' ? '⚡ LIVE GEMINI' : '💻 CO-DRIVER ACTIVE'}
          </span>
          {config.mode === 'live' && (
            <button 
              onClick={() => performAnalysis()}
              disabled={isAnalyzing}
              className="flex items-center gap-1.5 p-1.5 px-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-xs font-bold border border-blue-550 rounded-full text-white shadow-glow-blue transition-all cursor-pointer active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              Scan Frame
            </button>
          )}
        </div>
      </div>

      {/* Aura Interactive Power & Control Center */}
      <div className={`w-full grid gap-3 mb-4 ${config.mode === 'live' ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1'}`}>
        {config.mode === 'live' && (
          <>
            {/* Toggle 1: Camera Feed */}
            <button
              onClick={() => {
                if (streamActive) {
                  stopCamera();
                  setIsScanningActive(false);
                } else {
                  startCamera();
                }
              }}
              className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer text-left ${
                streamActive 
                  ? "bg-emerald-50/60 border-emerald-205 text-emerald-800 hover:bg-emerald-50" 
                  : "bg-slate-50/70 border-slate-200 text-slate-500 hover:bg-slate-100/50"
              }`}
              title="Turn the live physical webcam stream on or off"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-1.5 rounded-xl shrink-0 ${streamActive ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-240 text-slate-400"}`}>
                  {streamActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate">Lens Feed</div>
                  <div className="text-[9px] opacity-70 font-mono truncate">{streamActive ? "STREAMING ACTIVE" : "STANDBY"}</div>
                </div>
              </div>
              <span className={`text-[8px] font-bold font-mono uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                streamActive ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"
              }`}>
                {streamActive ? "LIVE" : "OFF"}
              </span>
            </button>

            {/* Toggle 2: Auto-Monitoring Scan Loop */}
            <button
              onClick={() => {
                if (isScanningActive) {
                  setIsScanningActive(false);
                } else {
                  if (!streamActive) {
                    startCamera();
                  }
                  setIsScanningActive(true);
                }
              }}
              className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer text-left ${
                isScanningActive 
                  ? "bg-blue-50/60 border-blue-200 text-blue-900 hover:bg-blue-50" 
                  : "bg-slate-50/70 border-slate-200 text-slate-500 hover:bg-slate-100/50"
              }`}
              title="Turn the automatic recurring guest checking loop on or off"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-1.5 rounded-xl shrink-0 ${isScanningActive ? "bg-blue-500/10 text-blue-605 animate-pulse" : "bg-slate-240 text-slate-400"}`}>
                  {isScanningActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800 truncate">Auto-Scanner</div>
                  <div className="text-[9px] opacity-70 font-mono truncate">{isScanningActive ? `EVERY ${config.scanInterval}s` : "PAUSED"}</div>
                </div>
              </div>
              <span className={`text-[8px] font-bold font-mono uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                isScanningActive ? "bg-red-500 text-white animate-pulse" : "bg-slate-200 text-slate-500"
              }`}>
                {isScanningActive ? "STOP" : "START"}
              </span>
            </button>
          </>
        )}

        {/* Toggle 3: Aura Audio Voice Mute */}
        <button
          onClick={() => {
            setIsSpeechMuted(!isSpeechMuted);
            if (!isSpeechMuted && typeof window !== "undefined" && window.speechSynthesis) {
              window.speechSynthesis.cancel();
            }
          }}
          className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all cursor-pointer text-left ${
            !isSpeechMuted 
              ? "bg-violet-50/60 border-violet-200 text-violet-800 hover:bg-violet-50" 
              : "bg-red-50/30 border-red-200 text-red-700 hover:bg-red-50"
          }`}
          title="Mute or Unmute the computerized spoken responses"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`p-1.5 rounded-xl shrink-0 ${!isSpeechMuted ? "bg-violet-500/10 text-violet-600" : "bg-red-500/10 text-red-500"}`}>
              {!isSpeechMuted ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 truncate">Vocalizer</div>
              <div className="text-[9px] opacity-70 font-mono truncate">{!isSpeechMuted ? "ACTIVE PLAY" : "MUTED"}</div>
            </div>
          </div>
          <span className={`text-[8px] font-bold font-mono uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
            !isSpeechMuted ? "bg-violet-600 text-white" : "bg-red-500 text-white"
          }`}>
            {!isSpeechMuted ? "VOICE" : "MUTE"}
          </span>
        </button>
      </div>

      {/* Visual Capture Area */}
      <div className="relative w-full aspect-video rounded-[1.85rem] border border-slate-200 overflow-hidden bg-slate-950 flex items-center justify-center shadow-inner">
        
        {/* Animated grid filter overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(59,130,246,0.1),transparent_75%)] pointer-events-none z-10" />
        
        {/* concentric target circles */}
        <div className="absolute inset-x-0 inset-y-0 flex items-center justify-center pointer-events-none z-20">
          <div className={`border rounded-full border-blue-500/20 w-44 h-44 flex items-center justify-center transition-all duration-700 ${isAnalyzing ? 'scale-110 border-blue-400/30' : ''}`}>
            <div className={`border rounded-full border-blue-400/30 w-20 h-20 flex items-center justify-center transition-all duration-700 ${isAnalyzing ? 'scale-90 border-blue-300/40' : ''}`}>
              <div className={`w-3.5 h-3.5 rounded-full ${isAnalyzing ? 'bg-blue-400 animate-pulse' : 'bg-blue-500/30'}`} />
            </div>
          </div>
        </div>

        {/* Live Video Element */}
        <video 
          ref={videoRef}
          className={`w-full h-full object-cover select-none ${streamActive && !cameraError ? "block" : "hidden"}`}
          playsInline
          muted
        />

        {(!streamActive || cameraError) && (
          /* Animated fallbacks canvas if mic/cam has direct Windows conflicts */
          <div className="w-full h-full relative">
            <canvas ref={canvasRef} className="w-full h-full object-cover" />
            
            {/* Center Play Button Overlay if just standby */}
            {!cameraError && !streamActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/60 backdrop-blur-md gap-3.5 p-6 z-20">
                {config.mode === 'live' ? (
                  <>
                    <button
                      onClick={() => {
                        startCamera();
                      }}
                      className="w-16 h-16 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-glow-blue border border-blue-400 transition-all hover:scale-105 active:scale-95 cursor-pointer animate-pulse"
                      title="Activate camera feed"
                    >
                      <Play className="w-5 h-5 fill-white ml-0.5" />
                    </button>
                    <div className="text-center space-y-1">
                      <p className="text-xs font-bold text-white select-none drop-shadow">Webcam Standby</p>
                      <p className="text-[9px] text-blue-100 font-mono select-none drop-shadow uppercase">CLICK TO START REAL-TIME SENSORY LENS</p>
                    </div>
                  </>
                ) : (
                  <div className="text-center space-y-3.5 max-w-sm">
                    <div className="inline-flex p-3 bg-blue-500/10 border border-blue-500/20 rounded-full text-blue-400">
                      <Brain className="w-6 h-6 animate-pulse" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-white tracking-wide select-none">Offline Failsafe Active</p>
                      <p className="text-[10px] text-slate-300 leading-relaxed font-sans font-medium select-none">
                        Cognitive visual companion is standing by safely. Click a family card in <strong>Trigger Macros</strong> on the left to simulate active camera walkthrough matches!
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-x-4 bottom-4 flex flex-col justify-end pointer-events-none z-20">
                <span className="text-[10px] font-mono text-slate-800 bg-white/95 p-3 rounded-2xl border border-slate-20 shadow-premium leading-relaxed backdrop-blur-md">
                  ⚠️ Webcam busy or permissions blocked: {cameraError}. Ensure no other application (Zoom, Teams, other tabs) is holding your camera, then click "Scan Frame" or use the Active Caregiver controls.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Active Face / Object Frame Display */}
        {detectedPerson && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute top-4 right-4 bg-slate-900 text-white font-sans text-[10px] px-3 py-1.5 rounded-full flex items-center gap-2 shadow-premium border border-slate-700 font-bold uppercase tracking-wider z-20"
          >
            <Sparkles className="w-3 h-3 text-amber-400 animate-pulse" />
            <span>Target Recognized: {detectedPerson.name} ({detectedPerson.relation})</span>
          </motion.div>
        )}

        {/* Scanning active bar animation */}
        {isAnalyzing && (
          <motion.div 
            initial={{ top: "0%" }}
            animate={{ top: "100%" }}
            transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }}
            className="absolute left-0 right-0 h-0.5 bg-blue-400 shadow-[0_0_12px_#3b82f6] z-30"
          />
        )}
      </div>

      {/* Simulation triggers directly inside the camera lens module for review/testing ease */}
      {config.mode === 'live' && (
        <div className="w-full mt-5 bg-slate-50 border border-slate-200/60 rounded-2xl p-4 flex flex-col gap-2.5 relative">
          <div className="flex items-center justify-between border-b border-slate-200/50 pb-2">
            <span className="text-[10px] text-slate-705 font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 animate-pulse" />
              Webcam walk-in Simulator (Simulation triggers)
            </span>
            <span className="text-[9px] text-slate-400 font-mono">
              {streamActive ? "In Front Of Webcam" : "Canvas plexus fallback mode"}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {familyMembers.map((m) => (
              <button
                key={m.id}
                onClick={() => performAnalysis(null, m.id)}
                disabled={isAnalyzing}
                className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-left transition-all cursor-pointer active:scale-95 disabled:opacity-40"
                title={`Simulate ${m.name} appearing in front of the camera`}
              >
                <div className="font-bold text-slate-800 text-xs truncate">{m.name}</div>
                <div className="text-[9px] text-slate-450 truncate font-semibold">{m.relation}</div>
              </button>
            ))}
            <button
              onClick={() => performAnalysis("A friendly visitor entered the room")}
              disabled={isAnalyzing}
              className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/80 text-left transition-all cursor-pointer active:scale-95 disabled:opacity-40"
              title="Simulate general friendly caregiver walking in"
            >
              <div className="font-bold text-blue-600 text-xs truncate">New Guest</div>
              <div className="text-[9px] text-blue-550 truncate font-semibold">Stranger match</div>
            </button>
          </div>
        </div>
      )}

      {/* Large Text Remind bubble overlay matching screenshot design */}
      <div 
        id="aura-text-overlay" 
        className="w-full mt-6 bg-gradient-to-r from-blue-50/40 via-white to-blue-50/20 border border-slate-200 shadow-premium rounded-[2rem] p-7 flex flex-col gap-3 transition-colors duration-500 relative"
      >
        <div className="absolute -top-3 left-8 bg-blue-600 px-4 py-1 rounded-full text-[9px] font-bold uppercase tracking-widest text-white shadow-premium">
          Aura Says
        </div>

        <p className="text-slate-900 font-sans font-medium text-xl lg:text-2xl leading-normal tracking-tight text-center py-5 select-all antialiased mb-1">
          "{largeOverlayText || `Good afternoon, ${patient.name}. Aura here. Rest assured, everything is perfectly quiet and safe.`}"
        </p>

        {detectedPerson && (
          <div className="flex flex-col gap-3 mt-4">
            <div className="flex items-center gap-1.5 justify-center bg-blue-50/60 py-2 px-4 rounded-xl border border-blue-100">
              <span className="text-[10px] text-blue-800 font-mono font-bold tracking-wide uppercase">
                RECOGNIZED DATABASE PATTERN: {detectedPerson.name} ({detectedPerson.relation})
              </span>
            </div>
            
            {(() => {
              const matchedMember = familyMembers.find(f => f.name === detectedPerson.name);
              if (matchedMember) {
                return (
                  <div className="bg-white border border-slate-200/70 rounded-2xl p-4 shadow-sm animate-fade-in text-left">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 mb-3 border-b border-slate-100 pb-2">
                      <Clock className="w-3.5 h-3.5 text-blue-500" />
                      {matchedMember.name}'s Memory Context
                    </h4>
                    
                    {matchedMember.lastInteraction && (
                      <div className="mb-4">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">Last Interaction</span>
                        <div className="bg-slate-50 text-slate-700 text-xs font-medium px-3 py-2 rounded-xl border border-slate-100 leading-relaxed">
                          {matchedMember.lastInteraction}
                        </div>
                      </div>
                    )}

                    {matchedMember.memoryTimeline && matchedMember.memoryTimeline.length > 0 && (
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-2">Important Events</span>
                        <div className="relative pl-3 border-l-2 border-slate-100 space-y-3">
                          {matchedMember.memoryTimeline.map((mem, idx) => (
                            <div key={idx} className="relative pl-3">
                              <div className="absolute -left-[23px] top-1 w-2.5 h-2.5 rounded-full border-2 border-white bg-blue-400 shadow-sm" />
                              <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{mem.date}</div>
                              <div className="text-xs font-semibold text-slate-800">{mem.title}</div>
                              {mem.description && <div className="text-[11px] text-slate-500 leading-snug font-medium mt-0.5">{mem.description}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }
              return null;
            })()}
          </div>
        )}

        {/* Speaking Audio sound wave indicator */}
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-4 w-full">
          <div className="flex items-center space-x-3">
            <div className="flex items-end space-x-1 h-5 select-none">
              <div className="w-1 h-2.5 bg-blue-400 rounded-full animate-bounce"></div>
              <div className="w-1 h-5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0.15s' }}></div>
              <div className="w-1 h-3.5 bg-blue-400 rounded-full animate-bounce" style={{ animationDelay: '0.3s' }}></div>
              <div className="w-1 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{ animationDelay: '0.05s' }}></div>
              <div className="w-1 h-4 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
            </div>
            <span className="text-[9px] font-bold text-blue-600 uppercase tracking-wider">
              {isAnalyzing ? "ANAYLZING FRAME CORRELATION..." : "Broadcasting Speech synthesizers..."}
            </span>
          </div>
          <span className="text-[9px] text-slate-400 font-mono font-semibold uppercase">
            COGNITIVE EYE • ACTIVE
          </span>
        </div>
      </div>

      {/* Toggle visual helper */}
      <div className="w-full mt-4 flex justify-between items-center text-[10px] text-slate-400 font-semibold font-mono px-1">
        <span>Webcam: {streamActive ? "CAPTURE OK" : "DIGITAL STANDBY"}</span>
        <span>Interval Scan: {config.scanInterval}s</span>
      </div>
    </div>
  );
}

