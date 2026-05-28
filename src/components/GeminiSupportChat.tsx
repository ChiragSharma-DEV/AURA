import React, { useState, useEffect, useRef } from "react";
import { 
  X, MessageSquare, Send, Sparkles, AlertCircle, Heart,
  Volume2, VolumeX, RefreshCw, Smile, ArrowRight, User
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Message {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}

const CONVERSATION_STARTERS = [
  { text: "💆 I feel stressed / caregiver burnout", label: "Burnout Support" },
  { text: "🫁 Guide me through a 4-7-8 breathing break", label: "Breathing Exercise" },
  { text: "🌱 Tips for patient agitation", label: "Dementia Tips" },
  { text: "🎵 Reassuring Margaret's favorite things", label: "Patient Comfort" }
];

export default function GeminiSupportChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hello, I am **AURA Serene**, your mental support and mindfulness guide. Whether you are a caregiver feeling exhausted/stressed, or a family member needing patient-care tips, I am here to support you. How are you holding up emotionally today?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [currentUtterance, setCurrentUtterance] = useState<SpeechSynthesisUtterance | null>(null);
  
  const [geminiStatus, setGeminiStatus] = useState<{
    hasKey: boolean;
    isProbablyFake: boolean;
    hint: string;
    mode: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  // Fetch API diagnostics on mount and on open
  const fetchGeminiStatus = async () => {
    try {
      const res = await fetch("/api/chat/status");
      const data = await res.json();
      if (data.success) {
        setGeminiStatus({
          hasKey: data.hasKey,
          isProbablyFake: data.isProbablyFake,
          hint: data.hint,
          mode: data.mode
        });
      }
    } catch (e) {
      console.warn("Could not load Gemini status", e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchGeminiStatus();
    }
  }, [isOpen]);

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Clean speaking on closing
  useEffect(() => {
    if (!isOpen) {
      window.speechSynthesis?.cancel();
    }
  }, [isOpen]);

  const speakText = (text: string) => {
    if (!speechEnabled || !window.speechSynthesis) return;

    window.speechSynthesis.cancel(); // Stop current speech
    
    // Clean markdown characters from synthesis
    const cleanText = text
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .replace(/###/g, "")
      .replace(/\[Offline Support Assistant\]/gi, "");

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = 0.95;
    
    // Attempt to find a warm female / comforting voice if possible
    const voices = window.speechSynthesis.getVoices();
    const premiumVoice = voices.find(v => v.name.includes("Google US English") || v.name.includes("Natural") || v.name.includes("Zira"));
    if (premiumVoice) utterance.voice = premiumVoice;

    setCurrentUtterance(utterance);
    window.speechSynthesis.speak(utterance);
  };

  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim()) return;

    setError(null);
    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: "user",
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    try {
      const chatHistory = [...messages, userMsg].map(m => ({
        role: m.role,
        text: m.text
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: chatHistory }),
      });

      if (!res.ok) {
        throw new Error("Unable to contact the server. Please check your network.");
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "The AI encounter experienced an issue.");
      }

      if (data.source === "offline_fallback") {
        setGeminiStatus(prev => prev ? {
          ...prev,
          hasKey: false,
          hint: `Your Gemini API Key returned an error: "${data.apiError || "Invalid Key token or API authentication issue"}". Ensure you configuration is correct, otherwise AURA continues supporting you gracefully offline.`
        } : {
          hasKey: false,
          isProbablyFake: true,
          mode: "demo",
          hint: `Your Gemini API Key returned an error: "${data.apiError || "Invalid Key token or API authentication issue"}". Ensure you configuration is correct, otherwise AURA continues supporting you gracefully offline.`
        });
      } else {
        // Successful message returned from actual Gemini API
        setGeminiStatus(prev => prev ? {
          ...prev,
          hasKey: true,
          isProbablyFake: false,
          hint: "Gemini API key is configured and primed. AURA is engaging the live model."
        } : null);
      }

      const assistantMsg: Message = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: data.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, assistantMsg]);
      speakText(data.text);

    } catch (err: any) {
      console.error("Chat error:", err);
      setError(err.message || "An unexpected issue occurred.");
    } finally {
      setIsTyping(false);
    }
  };

  const handleStarterClick = (starterText: string) => {
    handleSend(starterText);
  };

  const toggleSpeech = () => {
    if (speechEnabled) {
      window.speechSynthesis?.cancel();
      setSpeechEnabled(false);
    } else {
      setSpeechEnabled(true);
      // Speak the last assistant message if available
      const lastAssistant = [...messages].reverse().find(m => m.role === "assistant");
      if (lastAssistant) {
        setTimeout(() => speakText(lastAssistant.text), 100);
      }
    }
  };

  const clearChat = () => {
    window.speechSynthesis?.cancel();
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        text: "Chat record refreshed. I am **AURA Serene**, ready to offer mental support or guided micro-pauses. How can I help you care for yourself today?",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setError(null);
  };

  // Safe styling helper to parse basic markdown bold/bullets
  const renderMessageContent = (text: string) => {
    return text.split("\n").map((line, idx) => {
      let content: React.ReactNode = line;

      // Handle simple list items
      const isListItem = line.trim().startsWith("*") || line.trim().startsWith("-");
      if (isListItem) {
        const cleaned = line.replace(/^[\s*-]+/, "").trim();
        content = (
          <li className="ml-4 list-disc pl-1 text-[13px] leading-relaxed mt-1" key={idx}>
            {parseBold(cleaned)}
          </li>
        );
      } else {
        content = (
          <p className="text-[13px] leading-relaxed mt-1" key={idx}>
            {parseBold(line)}
          </p>
        );
      }

      return content;
    });
  };

  const parseBold = (text: string) => {
    const regex = /\*\*(.*?)\*\*/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      parts.push(<strong key={match.index} className="font-bold text-slate-900">{match[1]}</strong>);
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  return (
    <div id="aura-serene-chat-system" className="relative">
      
      {/* Absolute floating helper toggle button */}
      <div className="fixed bottom-6 right-6 z-50">
        <motion.button
          onClick={() => setIsOpen(!isOpen)}
          className={`flex items-center gap-2 px-4 py-3.5 rounded-full shadow-lg ${
            isOpen 
              ? "bg-rose-500 text-white hover:bg-rose-600" 
              : "bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700"
          } font-semibold text-xs tracking-wider uppercase transition-all duration-300 pointer-events-auto cursor-pointer flex-shrink-0`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          id="toggle-chat-btn"
          title="Click to seek immediate mental support or caregiver mindfulness chat"
        >
          {isOpen ? (
            <>
              <X className="w-4 h-4" />
              <span>Dismiss Assistant</span>
            </>
          ) : (
            <>
              <MessageSquare className="w-4 h-4 animate-bounce" />
              <span className="relative">
                AURA Serene AI
                <span className="absolute -top-1 -right-2 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
              </span>
            </>
          )}
        </motion.button>
      </div>

      {/* Sliding Side Panel Drawer */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop cover to prevent double tapping logic */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-900 z-40 cursor-default"
            />

            <motion.div
              initial={{ x: "100%", opacity: 0.9 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0.9 }}
              transition={{ type: "spring", damping: 25, stiffness: 180 }}
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[460px] md:w-[500px] bg-slate-50 shadow-2xl border-l border-slate-200 z-40 flex flex-col overflow-hidden"
              id="aura-serene-chat-panel"
            >
              
              {/* Header section */}
              <div className="p-4 bg-gradient-to-r from-[#eceff7] to-[#f4f6fc] border-b border-slate-200/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center shadow-md relative">
                    <Heart className="w-5 h-5 text-white animate-pulse" />
                    <div className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 bg-emerald-500 rounded-full border-2 border-slate-100" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display font-bold text-sm text-slate-800">AURA Serene</h3>
                      <span className="text-[9px] font-bold font-mono bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded uppercase">SUPPORT AI</span>
                    </div>
                    <p className="text-[10px] text-slate-500 font-medium">Caregiver Support & Guided Mindfulness</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Speech Toggle Button */}
                  <button
                    onClick={toggleSpeech}
                    className={`p-2 rounded-xl border transition-all ${
                      speechEnabled
                        ? "bg-indigo-50 border-indigo-200 text-indigo-600 shadow-sm"
                        : "bg-white border-slate-200 hover:bg-slate-50 text-slate-400"
                    }`}
                    title={speechEnabled ? "Voice output enabled (click to mute)" : "Click to speak replies dynamically"}
                  >
                    {speechEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>

                  {/* Refresh/Clear button */}
                  <button
                    onClick={clearChat}
                    className="p-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-400 hover:text-slate-600 rounded-xl transition-all"
                    title="Refresh Chat Thread"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>

                  {/* Close button Drawer */}
                  <button
                    onClick={() => setIsOpen(false)}
                    className="p-2 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-400 hover:text-rose-600 rounded-xl transition-all"
                    title="Dismiss pane"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>
              </div>

              {/* Patient Banner Context Warning & API Diagnostics */}
              <div className="px-4 py-2.5 bg-white border-b border-slate-200/60 flex flex-col gap-1.5 select-none animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-500 animate-pulse" />
                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-tight">
                      AURA COMPANION CORE SYSTEM
                    </span>
                  </div>
                  {geminiStatus ? (
                    <span className={`text-[9.5px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-full ${
                      geminiStatus.hasKey && !geminiStatus.isProbablyFake
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "bg-rose-500 text-white animate-pulse shadow-sm"
                    }`}>
                      {geminiStatus.hasKey && !geminiStatus.isProbablyFake ? "Live Gemini AI Active" : "Offline Safe Fallback"}
                    </span>
                  ) : (
                    <span className="text-[9px] font-mono text-slate-400">CONNECTING...</span>
                  )}
                </div>
                {geminiStatus && (
                  <div className="mt-1">
                    <p className={`text-[10.5px] leading-relaxed font-semibold ${
                      geminiStatus.hasKey && !geminiStatus.isProbablyFake ? "text-indigo-600/90" : "text-amber-700 bg-amber-50/60 px-2.5 py-2 rounded-xl border border-amber-100/50"
                    }`}>
                      {geminiStatus.hasKey && !geminiStatus.isProbablyFake ? (
                        <span>✨ <strong>Fully Connected</strong>. Engaging Google Gemini live model to generate adaptive mental support responses.</span>
                      ) : (
                        <span>⚙️ <strong>Offline Re-route active:</strong> {geminiStatus.hint}</span>
                      )}
                    </p>

                    {/* Highly descriptive Google Cloud project access error troubleshoot tool */}
                    {!geminiStatus.hasKey && (geminiStatus.hint.toLowerCase().includes("denied access") || geminiStatus.hint.toLowerCase().includes("permission_denied") || geminiStatus.hint.toLowerCase().includes("403")) && (
                      <div className="mt-2.5 p-3.5 bg-rose-50 border border-rose-100 rounded-2xl space-y-2 text-rose-950 font-sans text-xs animate-fade-in animate-duration-300">
                        <div className="flex items-center gap-1.5 text-rose-800 font-bold">
                          <AlertCircle className="w-4.5 h-4.5 text-rose-600 flex-shrink-0" />
                          <span>Google Cloud Account Setup Troubleshooting:</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-rose-900 font-medium">
                          Google's API Gateway is returning a <strong className="font-semibold text-rose-950">403 Permission Denied (Project Access Denied)</strong> constraint. Even if your key is from a personal non-academic account, this is highly common and easily resolved:
                        </p>
                        <ul className="space-y-2.5 pl-2 text-[11px] leading-relaxed text-rose-800 list-none font-medium">
                          <li className="flex items-start gap-1.5">
                            <span className="text-rose-600 font-bold mt-0.5">•</span>
                            <span>
                              <strong className="text-rose-950">Free Tier Cloud Hosting Filter:</strong> Google AI Studio occasionally restricts standard free-tier keys when called from public cloud servers (like our Cloud Run deployment) to mitigate automated bot exploitation. To instantly resolve this:
                              <div className="mt-1.5 p-2 bg-rose-100/55 rounded-xl border border-rose-200/50 font-semibold text-rose-950">
                                👉 Go to <a href="https://aistudio.google.com/app/billing" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:text-indigo-800 underline inline-flex items-center gap-0.5 font-bold">AI Studio Plan &amp; Billing <ArrowRight className="w-3 h-3 inline-block" /></a>, click <strong className="text-indigo-700">"Set up billing"</strong> or upgrade to <strong className="text-indigo-750 font-bold">Pay-as-you-go</strong>. This inherits the massive free daily usage quotas while validating your server-side requests from cloud container environments.
                              </div>
                            </span>
                          </li>
                          <li className="flex items-start gap-1.5">
                            <span className="text-rose-600 font-bold mt-0.5">•</span>
                            <span>
                              <strong className="text-rose-950">Enable Generative Language API:</strong> If your key was created via the standard Google Cloud Platform (GCP) Console instead of Google AI Studio, navigate to your Cloud API Library, search for <strong className="text-rose-950">"Generative Language API"</strong>, and make sure it is toggled to <strong className="text-rose-950 font-bold">Enabled</strong>.
                            </span>
                          </li>
                          <li className="flex items-start gap-1.5">
                            <span className="text-rose-600 font-bold mt-0.5">•</span>
                            <span>
                              <strong className="text-rose-950">School/Workspace Enterprise Policy:</strong> Academic or school accounts like <code className="bg-rose-150 px-1 py-0.5 rounded font-mono text-[10px] text-rose-950">@dharpolytechnic.in</code> completely prohibit API gateway access. To ensure optimal performance, verify your key has been generated under a standard personal <strong className="text-rose-950">@gmail.com</strong> identity.
                            </span>
                          </li>
                        </ul>
                        <div className="pt-2 text-[9.5px] italic text-rose-700/80 font-mono select-all font-semibold border-t border-rose-200/40">
                          AURA continues to operate dynamically in safe Offline Resilience mode. You can chat and play with our comforting exercises perfectly while updating your key!
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Messages Container Area */}
              <div 
                ref={chatContainerRef}
                className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#f8fafc]/65"
                style={{ scrollbarWidth: "thin" }}
              >
                
                {messages.map((msg) => {
                  const isAssistant = msg.role === "assistant";
                  return (
                    <div 
                      key={msg.id}
                      className={`flex gap-3 max-w-[85%] ${isAssistant ? "mr-auto" : "ml-auto flex-row-reverse"}`}
                    >
                      {/* Avatar Bubble */}
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-semibold ${
                        isAssistant 
                          ? "bg-indigo-100 text-indigo-700 border border-indigo-200" 
                          : "bg-slate-800 text-slate-200"
                      }`}>
                        {isAssistant ? "A" : <User className="w-3.5 h-3.5" />}
                      </div>

                      {/* Chat text panel bubble */}
                      <div className="space-y-1">
                        <div className={`p-3.5 rounded-2xl ${
                          isAssistant
                            ? "bg-white border border-slate-100 text-slate-800 rounded-tl-none shadow-[0_2px_10px_rgba(0,0,0,0.01)]"
                            : "bg-indigo-600 text-white rounded-tr-none shadow-[0_2px_15px_rgba(79,70,229,0.15)]"
                        }`}>
                          {isAssistant ? (
                            <div className="space-y-1.5 font-medium">
                              {renderMessageContent(msg.text)}
                            </div>
                          ) : (
                            <p className="text-[13px] leading-relaxed font-semibold">{msg.text}</p>
                          )}
                        </div>
                        <span className={`text-[9px] block text-slate-400 font-mono tracking-wider ${isAssistant ? "text-left" : "text-right"}`}>
                          {msg.timestamp}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* Animated Typing Indicator */}
                {isTyping && (
                  <div className="flex gap-3 max-w-[85%] mr-auto">
                    <div className="h-8 w-8 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-500 flex items-center justify-center text-xs animate-pulse">
                      A
                    </div>
                    <div className="p-3 bg-white border border-slate-100 text-slate-800 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-1.5">
                      <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                      <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                      <span className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce" />
                    </div>
                  </div>
                )}

                {/* Error Banner */}
                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-100 rounded-2xl flex items-start gap-2.5 text-rose-800">
                    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-rose-500" />
                    <div className="flex-1 text-xs font-semibold leading-relaxed">
                      {error}
                      <button 
                        onClick={() => handleSend(messages[messages.length - 1]?.text)} 
                        className="block mt-1.5 text-[10px] text-rose-600 underline font-bold"
                      >
                        Retry Query
                      </button>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Suggested conversation starters wrapper */}
              <div className="p-3 bg-slate-100/75 border-t border-slate-200/50 space-y-1.5">
                <span className="text-[9px] font-bold text-slate-400/90 tracking-widest uppercase block mb-1">Empathetic Suggestions:</span>
                <div className="flex flex-wrap gap-1.5">
                  {CONVERSATION_STARTERS.map((st, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleStarterClick(st.text)}
                      className="px-2.5 py-1.5 bg-white hover:bg-indigo-50 hover:border-indigo-200 border border-slate-200 text-slate-700 hover:text-indigo-700 rounded-full text-[11px] font-semibold transition-all shadow-[0_1px_3px_rgba(0,0,0,0.01)] text-left"
                      id={`starter-${idx}`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Chat Send Input Form Area */}
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend(input);
                }}
                className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type support query or discuss burnout..."
                    className="w-full text-xs font-medium bg-slate-50 border border-slate-200 focus:border-indigo-400 focus:bg-white rounded-2xl px-3.5 py-3 pr-10 outline-none text-slate-800 transition-all placeholder:text-slate-400"
                    id="chat-input-text"
                    disabled={isTyping}
                  />
                  <div className="absolute right-3.5 top-3.5 flex items-center gap-1 text-slate-350">
                    <Smile className="w-4 h-4 hover:text-slate-500 cursor-pointer hidden sm:block" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!input.trim() || isTyping}
                  className="p-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 text-white disabled:text-slate-400 rounded-2xl transition-all shadow-md focus:outline-none pointer-events-auto cursor-pointer"
                  id="chat-send-submit"
                  title="Send input query"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              {/* Safe compliance footer banner */}
              <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 text-[9px] text-center text-slate-400 font-mono tracking-wide">
                ⚠️ AURA Serene AI provides supportive stress assistance. Not a medical replacement.
              </div>

            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
