import React, { useState, useEffect } from "react";
import { 
  Users, User, Shield, ShieldAlert, Volume2, Sparkles, Plus, Trash2, 
  Save, Play, Sliders, Check, Eye, Lock, RefreshCw, HelpCircle 
} from "lucide-react";
import { PatientInfo, FamilyMember, AuraConfig } from "../types";

interface AdminPanelProps {
  patient: PatientInfo;
  familyMembers: FamilyMember[];
  config: AuraConfig;
  onSavePatient: (p: PatientInfo) => void;
  onSaveFamily: (m: FamilyMember[]) => void;
  onSaveConfig: (c: AuraConfig) => void;
  onTriggerSim: (id: string) => void;
  onSpeakCommand: (text: string) => void;
  isLoading: boolean;
}

export default function AdminPanel({
  patient,
  familyMembers,
  config,
  onSavePatient,
  onSaveFamily,
  onSaveConfig,
  onTriggerSim,
  onSpeakCommand,
  isLoading
}: AdminPanelProps) {
  // Local form states
  const [patientName, setPatientName] = useState(patient.name);
  const [patientAge, setPatientAge] = useState(patient.age);
  const [patientCond, setPatientCond] = useState(patient.condition);
  const [patientCare, setPatientCare] = useState(patient.careHome);
  const [patientNotes, setPatientNotes] = useState(patient.coreNotes);
  const [patientSafety, setPatientSafety] = useState(patient.safetyTriggers || "");

  // Members list local copy for adding/deleting
  const [members, setMembers] = useState<FamilyMember[]>(familyMembers);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberRel, setNewMemberRel] = useState("");
  const [newMemberTags, setNewMemberTags] = useState("");
  const [newMemberDesc, setNewMemberDesc] = useState("");
  const [newMemberFallback, setNewMemberFallback] = useState("");

  // Config local
  const [mode, setMode] = useState<"demo" | "live">(config.mode);
  const [voiceEnabled, setVoiceEnabled] = useState(config.voiceEnabled);
  const [speakRate, setSpeakRate] = useState(config.speakRate);
  const [scanInterval, setScanInterval] = useState(config.scanInterval);
  const [selectedVoice, setSelectedVoice] = useState(config.selectedVoiceName);

  const [activeTab, setActiveTab] = useState<"triggers" | "patient" | "family" | "system">("triggers");
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Keep admin panel states reactive to parent props (such as backend sync updates)
  useEffect(() => {
    setPatientName(patient.name);
    setPatientAge(patient.age);
    setPatientCond(patient.condition);
    setPatientCare(patient.careHome);
    setPatientNotes(patient.coreNotes);
    setPatientSafety(patient.safetyTriggers || "");
  }, [patient]);

  useEffect(() => {
    setMembers(familyMembers);
  }, [familyMembers]);

  useEffect(() => {
    setMode(config.mode);
    setVoiceEnabled(config.voiceEnabled);
    setSpeakRate(config.speakRate);
    setScanInterval(config.scanInterval);
    setSelectedVoice(config.selectedVoiceName);
  }, [config]);

  const triggerSaveSuccess = (section: string) => {
    setSaveSuccess(section);
    setTimeout(() => {
      setSaveSuccess(null);
    }, 2000);
  };

  const handleUpdatePatient = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePatient({
      name: patientName,
      age: Number(patientAge),
      condition: patientCond,
      careHome: patientCare,
      coreNotes: patientNotes,
      safetyTriggers: patientSafety
    });
    triggerSaveSuccess("patient");
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName || !newMemberRel) return;

    const newM: FamilyMember = {
      id: "f_" + Math.random().toString(36).substr(2, 9),
      name: newMemberName,
      relation: newMemberRel,
      appearanceTags: newMemberTags || "unknown",
      description: newMemberDesc || "Family member",
      fallbackResponse: newMemberFallback || `${patient.name}, this is ${newMemberName}, your ${newMemberRel}! It is wonderful to see them today.`
    };

    const updated = [...members, newM];
    setMembers(updated);
    onSaveFamily(updated);

    // Reset fields
    setNewMemberName("");
    setNewMemberRel("");
    setNewMemberTags("");
    setNewMemberDesc("");
    setNewMemberFallback("");
    triggerSaveSuccess("family");
  };

  const handleDeleteMember = (id: string) => {
    const updated = members.filter(m => m.id !== id);
    setMembers(updated);
    onSaveFamily(updated);
    triggerSaveSuccess("family");
  };

  const handleUpdateConfig = () => {
    onSaveConfig({
      mode,
      voiceEnabled,
      selectedVoiceName: selectedVoice,
      speakRate,
      scanInterval,
      debugOverlay: config.debugOverlay
    });
    triggerSaveSuccess("system");
  };

  const availableVoices = typeof window !== "undefined" && window.speechSynthesis 
    ? window.speechSynthesis.getVoices().map(v => v.name)
    : ["Google US English", "Microsoft Zira", "Microsoft David", "Google UK English Female"];

  return (
    <div className="glass-premium rounded-[2.25rem] p-6 shadow-premium flex flex-col h-full text-slate-700" id="admin-panel-card">
      
      {/* Title */}
      <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-blue-50 border border-blue-100 rounded-lg">
            <Shield className="w-5 h-5 text-blue-600" />
          </div>
          <h2 className="text-slate-900 font-sans tracking-tight font-semibold text-sm uppercase">AURA Caregiver Control</h2>
        </div>
        {saveSuccess && (
          <span className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 border border-emerald-200 rounded-full animate-pulse font-medium">
            <Check className="w-3 h-3 text-emerald-600" /> Saved Successful
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-100 pb-3 mb-6 overflow-x-auto select-none no-scrollbar">
        <button
          onClick={() => setActiveTab("triggers")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${
            activeTab === "triggers" 
              ? "bg-slate-900 text-white shadow-premium border border-slate-800" 
              : "hover:bg-slate-100 text-slate-500 hover:text-slate-900"
          }`}
        >
          <Play className="w-3.5 h-3.5" />
          Trigger Macros
        </button>
        <button
          onClick={() => setActiveTab("patient")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${
            activeTab === "patient" 
              ? "bg-slate-900 text-white shadow-premium border border-slate-800" 
              : "hover:bg-slate-100 text-slate-500 hover:text-slate-900"
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Patient Info
        </button>
        <button
          onClick={() => setActiveTab("family")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${
            activeTab === "family" 
              ? "bg-slate-900 text-white shadow-premium border border-slate-800" 
              : "hover:bg-slate-100 text-slate-500 hover:text-slate-900"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Family DB
        </button>
        <button
          onClick={() => setActiveTab("system")}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-all shrink-0 ${
            activeTab === "system" 
              ? "bg-slate-900 text-white shadow-premium border border-slate-800" 
              : "hover:bg-slate-100 text-slate-500 hover:text-slate-900"
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          System Settings
        </button>
      </div>

      {/* Tab Area scrollbox */}
      <div className="flex-1 overflow-y-auto pr-1">

        {/* 1. INTERACTIVE TRIGGER TAB */}
        {activeTab === "triggers" && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-blue-50/60 border border-blue-100/70 rounded-2xl p-4.5 flex flex-col gap-2">
              <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wider flex items-center gap-1">
                <Sparkles className="w-3 h-3 animate-pulse" />
                DASHBOARD MANUAL CO-DRIVE TRIGGER
              </span>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                If your physical camera is blocked, another program is holding the devices, or you'd like to quickly simulate a family visitor, click any of the <strong>Stage Trigger Macros</strong> below.
              </p>
            </div>

            {/* Step-by-Step Scan Instructions Guide */}
            <div className="bg-slate-50/80 border border-slate-200/60 rounded-[2rem] p-5 space-y-3">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200/50 pb-2">
                <HelpCircle className="w-3.5 h-3.5 text-blue-500" />
                Quick Sandbox Instructions
              </span>
              <div className="space-y-2.5 text-[11px] text-slate-600 leading-relaxed font-sans">
                <div className="flex gap-2.5">
                  <span className="bg-slate-200 text-slate-800 w-5 h-5 rounded-md flex items-center justify-center shrink-0 font-bold font-mono text-[10px]">1</span>
                  <p>
                    <strong>Check Camera Preview:</strong> Click <strong>"START"</strong> under the camera lens. If you see yourself, webcam access is live.
                  </p>
                </div>
                <div className="flex gap-2.5">
                  <span className="bg-slate-200 text-slate-800 w-5 h-5 rounded-md flex items-center justify-center shrink-0 font-bold font-mono text-[10px]">2</span>
                  <p>
                    <strong>Activate Gemini API:</strong> Go to the <span className="text-blue-600 font-semibold cursor-pointer underline hover:text-blue-850" onClick={() => setActiveTab("system")}>System Settings tab</span>, toggle "Active Live Gemini API", and click save.
                  </p>
                </div>
                <div className="flex gap-2.5">
                  <span className="bg-slate-200 text-slate-800 w-5 h-5 rounded-md flex items-center justify-center shrink-0 font-bold font-mono text-[10px]">3</span>
                  <p>
                    <strong>Automatic Triggering:</strong> Click <strong>START</strong> under <strong>Continuous Scanner</strong> to let Aura automatically scan the camera feed at intervals. Click <strong>STOP</strong> to pause.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-slate-800 font-sans tracking-tight font-bold text-xs uppercase">Quick-Simulate Family Entries</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {members.map(member => (
                  <button
                    key={member.id}
                    onClick={() => onTriggerSim(member.id)}
                    className="flex flex-col text-left p-4 bg-white hover:bg-slate-50/80 border border-slate-200 rounded-[1.5rem] shadow-[0_2px_8px_rgba(0,0,0,0.015)] hover:shadow-premium hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all select-none cursor-pointer group"
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="font-bold text-slate-800 text-sm group-hover:text-blue-600 transition-colors">{member.name}</span>
                      <span className="text-[9px] font-mono font-bold text-blue-600 bg-blue-50/60 p-0.5 px-2 border border-blue-100 rounded-full">
                        {member.relation}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-500 line-clamp-1 mb-2 font-medium">
                      Identifiers: {member.appearanceTags}
                    </span>
                    <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1 group-hover:text-blue-600 mt-auto pt-1.5 border-t border-slate-100 w-full">
                      <Play className="w-2.5 h-2.5 border rounded-full border-slate-200 p-0.5 bg-slate-50" /> Trigger Reminding Response
                    </div>
                  </button>
                ))}
              </div>

              {/* Direct speak tool */}
              <div className="border-t border-slate-100 pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-slate-800 font-sans tracking-tight font-bold text-xs uppercase flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-blue-600" /> Speak Directly via Aura
                  </h3>
                  <span className="text-[9px] text-slate-400 font-mono">Synthesizer tester</span>
                </div>
                
                <div className="flex gap-2">
                  <input
                    type="text"
                    id="direct-speech-input"
                    placeholder={`e.g. ${patient.name}, your chocolate chip biscuit is on the sideboard.`}
                    className="flex-1 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-800 rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-all font-sans placeholder-slate-400/60"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const val = (e.target as HTMLInputElement).value;
                        if (val.trim()) {
                          onSpeakCommand(val.trim());
                          (e.target as HTMLInputElement).value = "";
                        }
                      }
                    }}
                  />
                  <button
                    onClick={() => {
                      const el = document.getElementById("direct-speech-input") as HTMLInputElement;
                      if (el && el.value.trim()) {
                        onSpeakCommand(el.value.trim());
                        el.value = "";
                      }
                    }}
                    className="p-2.5 bg-blue-600 hover:bg-blue-700 hover:shadow-glow-blue rounded-xl font-bold text-xs text-white px-4 active:scale-[0.98] transition-all cursor-pointer border border-blue-500"
                  >
                    Speak
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. PATIENT DETAILS TAB */}
        {activeTab === "patient" && (
          <form onSubmit={handleUpdatePatient} className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-slate-700 text-xs font-bold uppercase tracking-wider">Patient Name</label>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-all"
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-slate-700 text-xs font-bold uppercase tracking-wider">Age</label>
                <input
                  type="number"
                  value={patientAge}
                  onChange={(e) => setPatientAge(Number(e.target.value))}
                  className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-all"
                  required
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-slate-700 text-xs font-bold uppercase tracking-wider">Medical Condition</label>
              <input
                type="text"
                value={patientCond}
                onChange={(e) => setPatientCond(e.target.value)}
                className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-all"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-slate-700 text-xs font-bold uppercase tracking-wider">Resident Location</label>
              <input
                type="text"
                value={patientCare}
                onChange={(e) => setPatientCare(e.target.value)}
                className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-4 py-2.5 text-xs focus:outline-none transition-all"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-slate-700 text-xs font-bold uppercase tracking-wider">Reminder Context (Injected into Gemini)</label>
              <textarea
                value={patientNotes}
                onChange={(e) => setPatientNotes(e.target.value)}
                rows={3}
                className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-2xl p-4 text-xs focus:outline-none transition-all leading-relaxed placeholder-slate-400"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-rose-700 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Caregiver Safety Notes (Avoidance Triggers)
              </label>
              <textarea
                value={patientSafety}
                onChange={(e) => setPatientSafety(e.target.value)}
                rows={3}
                placeholder="e.g. Do not mention grandfather's death repeatedly. Avoid stressful reminders."
                className="bg-rose-50/50 border border-rose-200 focus:border-rose-500 focus:bg-rose-50 text-slate-850 rounded-2xl p-4 text-xs focus:outline-none transition-all leading-relaxed placeholder-rose-400/70"
              />
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 p-3 bg-slate-900 hover:bg-slate-800 rounded-full font-bold text-xs text-white shadow-premium active:scale-[0.98] transition-all cursor-pointer mt-2"
            >
              <Save className="w-4 h-4" /> Save Record Update
            </button>
          </form>
        )}

        {/* 3. FAMILY DATABASE TAB */}
        {activeTab === "family" && (
          <div className="space-y-6 animate-fade-in">
            <div className="space-y-3">
              <h3 className="text-slate-800 font-sans tracking-tight font-bold text-xs uppercase">Registered Family Contacts</h3>
              <div className="space-y-2">
                {members.map(member => (
                  <div key={member.id} className="bg-white border border-slate-200/80 rounded-[1.5rem] p-4 flex justify-between items-start gap-4 shadow-[0_2px_8px_rgba(0,0,0,0.01)] hover:shadow-sm transition-shadow">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-slate-800 text-sm">{member.name}</span>
                        <span className="text-[9px] font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-full">
                          {member.relation}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono mb-1">Tags: {member.appearanceTags}</span>
                      <p className="text-xs text-slate-500 leading-relaxed font-medium">{member.description}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteMember(member.id)}
                      className="p-1.5 hover:bg-red-50 hover:text-red-600 border border-transparent hover:border-red-100 rounded-xl text-slate-400 cursor-pointer transition-all"
                      title="Remove contact"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Add member form */}
            <form onSubmit={handleAddMember} className="border-t border-slate-100 pt-5 space-y-4">
              <h3 className="text-slate-800 font-sans tracking-tight font-bold text-xs uppercase flex items-center gap-1">
                <Plus className="w-4 h-4 text-blue-600" /> New Memory Record Card
              </h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Name</label>
                  <input
                    type="text"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="e.g. Chirag"
                    className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-3 py-2 text-xs focus:outline-none transition-all"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Relation</label>
                  <input
                    type="text"
                    value={newMemberRel}
                    onChange={(e) => setNewMemberRel(e.target.value)}
                    placeholder="e.g. Brother"
                    className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-3 py-2 text-xs focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Physical Scan Identifiers</label>
                <input
                  type="text"
                  value={newMemberTags}
                  onChange={(e) => setNewMemberTags(e.target.value)}
                  placeholder="e.g. plaid flannel, mustache, hair style"
                  className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl px-3 py-2 text-xs focus:outline-none transition-all font-mono"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Relationship Context</label>
                <textarea
                  value={newMemberDesc}
                  onChange={(e) => setNewMemberDesc(e.target.value)}
                  placeholder={`e.g. ${patient.name}'s youngest brother. Brings peppermint tea.`}
                  rows={2}
                  className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl p-3 text-xs focus:outline-none transition-all leading-relaxed"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Offline Vocalizer Response</label>
                <textarea
                  value={newMemberFallback}
                  onChange={(e) => setNewMemberFallback(e.target.value)}
                  placeholder={`e.g. ${patient.name}, this is your brother Chirag. He has some warm peppermint tea for you.`}
                  rows={2}
                  className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-850 rounded-xl p-3 text-xs focus:outline-none transition-all leading-relaxed"
                />
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 p-3 bg-blue-600 hover:bg-blue-700 hover:shadow-glow-blue rounded-full font-bold text-xs text-white border border-blue-550 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Save New Memory Card
              </button>
            </form>
          </div>
        )}

        {/* 4. SYSTEM STYLING TAB */}
        {activeTab === "system" && (
          <div className="space-y-6 animate-fade-in">
            <div className="space-y-4">
              <h3 className="text-slate-800 font-sans tracking-tight font-bold text-xs uppercase">Global Runtime Settings</h3>
              
              {/* Select Operating Mode */}
              <div className="flex flex-col gap-2">
                <label className="text-slate-600 text-xs font-bold uppercase tracking-wider">Cognitive Mode</label>
                <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 border border-slate-200 rounded-full">
                  <button
                    type="button"
                    onClick={() => setMode("demo")}
                    className={`flex items-center justify-center gap-1.5 p-2 text-xs font-bold rounded-full border cursor-pointer select-none transition-all ${
                      mode === "demo"
                        ? "bg-slate-900 text-white border-slate-800 shadow-sm"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" /> Offline Failsafe
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("live")}
                    className={`flex items-center justify-center gap-1.5 p-2 text-xs font-bold rounded-full border cursor-pointer select-none transition-all ${
                      mode === "live"
                        ? "bg-blue-600 text-white border-blue-500 shadow-glow-blue"
                        : "border-transparent text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Live Gemini AI
                  </button>
                </div>
                <span className="text-[10px] text-slate-400 font-mono px-1">
                  {mode === "demo" 
                    ? "✓ Sandbox co-driver is perfectly safe for demo presentations without quota limits." 
                    : "✓ Real-time webcam snapshot analyzer uses live gemini-3.5-flash response model."}
                </span>
              </div>

              {/* Voice Speech Control */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <h4 className="text-slate-800 font-bold text-xs uppercase tracking-wider">AURA Voice Guidance</h4>
                
                <div className="flex items-center justify-between bg-slate-50 border border-slate-250 p-3.5 rounded-2xl">
                  <div className="flex flex-col">
                    <span className="text-xs text-slate-800 font-bold">Enable Voice remining speech</span>
                    <span className="text-[10px] text-slate-450">Speaks remind guides out loud on webcam match events</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={voiceEnabled}
                    onChange={(e) => setVoiceEnabled(e.target.checked)}
                    className="w-4 h-4 text-blue-600 accent-blue-600 rounded"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Speech Rate</label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.5"
                      max="1.5"
                      value={speakRate}
                      onChange={(e) => setSpeakRate(Number(e.target.value))}
                      className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-slate-600 text-[10px] font-bold uppercase tracking-wider">Scanner Delay (s)</label>
                    <input
                      type="number"
                      min="3"
                      max="30"
                      value={scanInterval}
                      onChange={(e) => setScanInterval(Number(e.target.value))}
                      className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-slate-605 text-[10px] font-bold uppercase tracking-wider">Aura voice engines</label>
                  <select
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white text-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none"
                  >
                    {availableVoices.map(voiceName => (
                      <option key={voiceName} value={voiceName}>{voiceName}</option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleUpdateConfig}
                className="w-full flex items-center justify-center gap-2 p-3 bg-slate-900 hover:bg-slate-800 rounded-full font-bold text-xs text-white shadow-premium active:scale-[0.98] transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" /> Save Configuration Settings
              </button>
            </div>
          </div>
        )}
      </div>
      
      {/* Footer log block */}
      <div className="mt-4 pt-3 border-t border-slate-150 flex items-center justify-between text-[10px] text-slate-400">
        <span className="flex items-center gap-1 font-medium">
          <Eye className="w-3.5 h-3.5 text-slate-500" /> Active Profile: {patient.name}
        </span>
        <span className="font-mono text-slate-500 font-bold uppercase">Caregiver Dashboard</span>
      </div>
    </div>
  );
}
