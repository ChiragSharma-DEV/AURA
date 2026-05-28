export interface MemoryEvent {
  date: string;
  title: string;
  description?: string;
  type?: "photo" | "visit" | "milestone";
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  appearanceTags: string; // e.g., "glasses, blue plaid shirt, beard"
  description: string;   // e.g., "Your brother Chirag, who plays guitar and is currently working as a software developer."
  fallbackResponse: string; // What Aura says when they walk in
  profileUrl?: string; // photo URL
  lastInteraction?: string;
  memoryTimeline?: MemoryEvent[];
}

export interface PatientInfo {
  name: string;
  age: number;
  condition: string;
  careHome: string;
  coreNotes: string;
  safetyTriggers?: string; // e.g. "Don't mention grandfather's death"
}

export interface AuraConfig {
  mode: 'demo' | 'live';
  voiceEnabled: boolean;
  selectedVoiceName: string;
  speakRate: number;
  scanInterval: number; // in seconds
  debugOverlay: boolean;
}

export interface InteractionLog {
  id: string;
  timestamp: string;
  type: 'vision' | 'audio' | 'trigger' | 'system';
  speaker: 'Aura' | 'Patient' | 'Visitor';
  text: string;
}
