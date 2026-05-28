import React, { useEffect, useState } from "react";
import { 
  Brain, Heart, Activity, Terminal, ShieldAlert, Sparkles, 
  Clock, CheckCircle, Info, RefreshCw, Layers, Navigation 
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PatientInfo, FamilyMember, AuraConfig, InteractionLog } from "./types";
import AdminPanel from "./components/AdminPanel";
import AuraEye from "./components/AuraEye";
import FamilyLocationMap from "./components/FamilyLocationMap";
import GeminiSupportChat from "./components/GeminiSupportChat";

// Local Fallback defaults (so UX lights up green immediately on boot)
const initialPatient: PatientInfo = {
  name: "Margaret",
  age: 78,
  condition: "Early-stage Alzheimer's Dementia",
  careHome: "Oak Valley Memory Care, Room 22B",
  coreNotes: "Margaret loves acoustic guitar music, gardening, and peppermint tea. Her brother Chirag visits her often."
};

const initialMembers: FamilyMember[] = [
  {
    id: "f1",
    name: "Chirag",
    relation: "Brother",
    appearanceTags: "glasses, blue flannel, guitar, plaid, mustache",
    description: "Margaret's younger brother. He lives in Chicago, loves playing acoustic guitar, and brought her sweet peppermint tea.",
    fallbackResponse: "Margaret, this is your brother, Chirag! He has his acoustic guitar with him. Remember when you both used to sing on the porch? He has a warm cup of peppermint tea for you."
  },
  {
    id: "f2",
    name: "Anshika",
    relation: "Niece",
    appearanceTags: "ponytail, red sweater, bright smile, phone",
    description: "Anshika is Margaret's niece (Chirag's daughter). She is studying architecture and often shows Margaret photos of flowers.",
    fallbackResponse: "That is your niece, Anshika! She is wearing her red sweater and has a bright smile. She came to show you her latest sketch of the botanical gardens."
  }
];

const initialConfig: AuraConfig = {
  mode: "demo",
  voiceEnabled: true,
  selectedVoiceName: "Google US English",
  speakRate: 0.9,
  scanInterval: 5,
  debugOverlay: true,
};

export default function App() {
  const [patient, setPatient] = useState<PatientInfo>(initialPatient);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(initialMembers);
  const [config, setConfig] = useState<AuraConfig>(initialConfig);
  const [logs, setLogs] = useState<InteractionLog[]>([
    {
      id: "init",
      timestamp: new Date().toLocaleTimeString(),
      type: "system",
      speaker: "Aura",
      text: "Aura Memory Companion initialized. System status: safe and online."
    }
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [triggerId, setTriggerId] = useState<string | null>(null);
  const [forceSpeak, setForceSpeak] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<"dashboard" | "radar">("dashboard");

  // Synchronize state with backend on mount
  const syncWithBackend = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/patient");
      const data = await res.json();
      if (data.patientProfile) setPatient(data.patientProfile);
      if (data.familyMembers) setFamilyMembers(data.familyMembers);
      if (data.config) setConfig(data.config);
    } catch (e) {
      console.warn("Backend poll failed, using offline default state", e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    syncWithBackend();
  }, []);

  const handleSavePatient = async (updatedPatient: PatientInfo) => {
    setPatient(updatedPatient);
    try {
      await fetch("/api/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: updatedPatient }),
      });
    } catch (e) {
      console.warn("Could not sync patient update:", e);
    }
  };

  const handleSaveFamily = async (updatedMembers: FamilyMember[]) => {
    setFamilyMembers(updatedMembers);
    try {
      await fetch("/api/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ members: updatedMembers }),
      });
    } catch (e) {
      console.warn("Could not sync family DB update:", e);
    }
  };

  const handleSaveConfig = async (updatedConfig: AuraConfig) => {
    setConfig(updatedConfig);
    try {
      const res = await fetch("/api/patient", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: updatedConfig }),
      });
      const data = await res.json();
      if (data.success) {
        addLog({
          id: `conf-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          type: "system",
          speaker: "Aura",
          text: `Mode updated successfully: [${updatedConfig.mode.toUpperCase()}]`
        });
      }
    } catch (e) {
      console.warn("Could not sync config update:", e);
    }
  };

  const addLog = (newLog: InteractionLog) => {
    setLogs(prev => [newLog, ...prev.slice(0, 39)]);
  };

  // Triggered manually by caregiver simulation dashboard
  const handleTriggerSim = (id: string) => {
    setTriggerId(id);
  };

  // Direct verbal broadcast command
  const handleDirectSpeak = (text: string) => {
    setForceSpeak(text);
  };

  return (
    <div className="min-h-screen bg-[#f1f3f9] text-slate-805 flex flex-col font-sans relative antialiased selection:bg-blue-600/10 selection:text-blue-900">
      
      {/* Soft atmospheric blurred circles to mimic the screenshot's color depth */}
      <div className="absolute top-[8%] left-[15%] w-[450px] h-[450px] bg-blue-400/15 rounded-full blur-[110px] pointer-events-none -z-10" />
      <div className="absolute top-[35%] right-[10%] w-[550px] h-[550px] bg-violet-400/10 rounded-full blur-[130px] pointer-events-none -z-10" />
      <div className="absolute bottom-[10%] left-[25%] w-[400px] h-[400px] bg-sky-300/15 rounded-full blur-[100px] pointer-events-none -z-10" />

      {/* Top Navigation Bar styled like design screenshot */}
      <header className="border-b border-slate-200/50 bg-[#f8fafc]/80 backdrop-blur-md px-6 py-4 z-40 sticky top-0 shadow-[0_2px_20px_rgba(0,0,0,0.02)]" id="main-header">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full border border-blue-500/20 flex items-center justify-center bg-blue-50 shadow-sm">
              <Brain className="w-5 h-5 text-blue-600 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-display font-medium tracking-tight text-slate-500 uppercase">AURA</span>
                <span className="text-base font-display font-bold text-slate-900 tracking-tight uppercase">Companion</span>
                <span className="text-[9px] bg-emerald-500/10 text-emerald-700 font-mono font-bold px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  CO-DRIVE ACTIVE
                </span>
              </div>
            </div>
          </div>

          {/* Screenshot-like Header Navigation Links */}
          <div className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-500">
            <button onClick={() => setActiveView("dashboard")} className={`transition-colors uppercase tracking-wider ${activeView === "dashboard" ? "text-blue-600 border-b-2 border-blue-600 font-bold" : "hover:text-blue-600"}`}>DASHBOARD</button>
            <button onClick={() => setActiveView("radar")} className={`flex items-center gap-1.5 transition-colors uppercase tracking-wider ${activeView === "radar" ? "text-blue-600 border-b-2 border-blue-600 font-bold" : "hover:text-blue-600"}`}>
              <Navigation className="w-3.5 h-3.5" /> LOCATION RADAR
            </button>
          </div>

          <div className="flex items-center gap-3">
            {/* Live clock with design-matched pill frame */}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-full text-xs text-slate-600 font-mono">
              <Clock className="w-3.5 h-3.5 text-blue-500" />
              <span>UTC: {new Date().toISOString().substring(11, 16)}</span>
            </div>

            {/* Config Mode Badge */}
            <div className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-900 text-white rounded-full text-xs font-semibold shadow-premium">
              <span className={`w-1.5 h-1.5 rounded-full ${config.mode === "live" ? "bg-emerald-400 animate-ping" : "bg-blue-400"}`} />
              <span className="uppercase text-[10px] font-bold tracking-wider">
                {config.mode === "live" ? "API LIVE" : "DEMO FAILSAFE"}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Headings styled exactly like the screenshot layout */}
      <section className="max-w-7xl mx-auto w-full px-6 pt-10 pb-2 text-center select-none" id="aura-hero-lead">
        <h2 className="text-3xl sm:text-[2.65rem] font-display font-bold tracking-tight text-slate-900 leading-none">
          Neolithic and Comprehensive Assist
        </h2>
        <p className="mt-3 text-sm text-slate-500 max-w-xl mx-auto font-medium">
          Dementia status tracker, Geolocation proximity boundaries, custom spoken reminders with automatic camera-lens walk-in analyzer.
        </p>
        <div className="mt-5 flex justify-center">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 bg-slate-900 text-white font-mono text-[10px] uppercase font-bold tracking-widest rounded-full shadow-premium">
            <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
            Active Medical-grade companion context resolved
          </span>
        </div>
      </section>

      {/* Main Container Layout */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 md:p-6 pt-4 flex flex-col">
        {activeView === "dashboard" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Left Column - Caregiver Command Control Tab Panel (Cols 5) */}
            <div className="lg:col-span-5 flex flex-col h-full">
              <AdminPanel
                patient={patient}
                familyMembers={familyMembers}
                config={config}
                onSavePatient={handleSavePatient}
                onSaveFamily={handleSaveFamily}
                onSaveConfig={handleSaveConfig}
                onTriggerSim={handleTriggerSim}
                onSpeakCommand={handleDirectSpeak}
                isLoading={isLoading}
              />
            </div>

            {/* Right Column - Immersion Patient Scan Screen View (Cols 7) */}
            <div className="lg:col-span-7 flex flex-col gap-8">
              
              {/* Patient Overview HUD Card redesigned matching the screenshot cards layout */}
              <div className="glass-premium shadow-premium rounded-[2.25rem] p-6 flex flex-col gap-4 relative overflow-hidden" id="patient-hud">
                {/* Design circle bubble internally */}
                <div className="absolute -top-10 -right-10 w-28 h-28 bg-violet-400/10 rounded-full blur-2xl pointer-events-none" />
                
                <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center">
                      <Heart className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
                    </div>
                    <h3 className="text-slate-800 font-sans font-bold text-xs uppercase tracking-wider">Patient Care Index</h3>
                  </div>
                  <span className="text-[10px] font-mono bg-blue-50 text-blue-700 px-3 py-1 border border-blue-100/50 rounded-full font-bold uppercase">
                    {patient.careHome}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 py-1 select-none">
                  <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl">
                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Patient Name</span>
                    <span className="text-sm font-semibold text-slate-800">{patient.name}</span>
                  </div>
                  <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl">
                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Resident Age</span>
                    <span className="text-sm font-semibold text-slate-800">{patient.age} Yrs</span>
                  </div>
                  <div className="bg-slate-50 border border-slate-100 p-3 rounded-2xl">
                    <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-wider">Resident Code</span>
                    <span className="text-sm font-semibold text-slate-800">#MV-78D</span>
                  </div>
                </div>

                <div className="text-xs text-slate-600 bg-slate-50/50 p-4 rounded-2xl border border-slate-200/40 leading-relaxed font-medium italic">
                  "{patient.name} is diagnosed with {patient.condition}. {patient.coreNotes || "Gentle acoustic audio reminders or visual triggers lower distress instantly; keep voice parameters softly paced and clear."}"
                </div>
              </div>

              {/* Aura Lens Screen */}
              <div className="flex-1 flex flex-col">
                <AuraEye
                  config={config}
                  patient={patient}
                  familyMembers={familyMembers}
                  onNewLog={addLog}
                  triggerId={triggerId}
                  clearTrigger={() => setTriggerId(null)}
                  forceSpeakText={forceSpeak}
                  clearForceSpeak={() => setForceSpeak(null)}
                />
              </div>

            </div>
          </div>
        ) : (
          <div className="w-full flex-1 flex flex-col gap-6 animate-fade-in relative z-10">
            <div className="flex items-center justify-between bg-white/70 p-5 rounded-[2rem] border border-slate-200/60 shadow-sm backdrop-blur-sm">
              <div>
                <h1 className="text-2xl font-display font-bold text-slate-900 tracking-tight">Active Proximity Tracker & SafeHaven Sync</h1>
                <p className="text-sm text-slate-500 font-medium mt-1">Live safe haven coordination and family radar monitoring across regions.</p>
              </div>
              <button 
                onClick={() => setActiveView("dashboard")} 
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full text-xs font-bold transition-all shadow-premium"
              >
                Back to Dashboard
              </button>
            </div>
            
            {/* Family Tracker Presence Map Full Screen Mode */}
            <FamilyLocationMap patient={patient} familyMembers={familyMembers} onTriggerSim={(id) => { handleTriggerSim(id); setActiveView("dashboard"); }} />
          </div>
        )}
      </main>

      {/* Terminal Visual Log Bar (Bottom) */}
      <footer className="border-t border-slate-200/60 bg-white/90 px-6 py-5 z-10 shadow-inner backdrop-blur-md">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-blue-600" />
              <h4 className="text-xs font-display font-semibold uppercase tracking-wider text-slate-700">AURA TELEMETRY LOG RECORD SYSTEM</h4>
            </div>
            <div className="flex items-center gap-2 font-mono text-[9px]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
              <span className="text-slate-505 font-bold">LIVE TELEMETRY ACTIVE</span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 h-28 overflow-y-auto font-mono text-[11px] leading-relaxed space-y-1.5 shadow-inner select-all text-blue-100">
            {logs.length === 0 ? (
              <div className="text-slate-400 italic">No telemetry data scanned yet. Initiate the lens to start tracking...</div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="flex gap-2.5 text-blue-200/70 select-all">
                  <span className="text-blue-400/50">[{log.timestamp}]</span>
                  <span className={`font-bold uppercase tracking-wider text-[10px] ${
                    log.type === 'trigger' ? 'text-amber-300' : 
                    log.type === 'vision' ? 'text-fuchsia-300' : 'text-slate-400'
                  }`}>
                    {log.type}
                  </span>
                  <span className="text-slate-400">[{log.speaker}]:</span>
                  <span className={log.type === 'trigger' ? 'text-yellow-101/90 font-semibold' : 'text-slate-100'}>
                    {log.text}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-center text-[10px] text-slate-450 font-mono gap-1 pt-1">
            <span>✓ BUFFER LOCK: ACTIVE • Anti-collision memory synchronization verified.</span>
            <span>Aura Companion Assist Platform | Patient Presence Tracker v1.0</span>
          </div>
        </div>
      </footer>

      {/* Floating Gemini Mental Support Assistant Chatbot */}
      <GeminiSupportChat />
    </div>
  );
}
