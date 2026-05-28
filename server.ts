import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config({ override: true });

// Default values for in-memory persistence (Caregiver settings)
let patientProfile = {
  name: "Margaret",
  age: 78,
  condition: "Early-stage Alzheimer's Dementia",
  careHome: "Oak Valley Memory Care, Indore",
  coreNotes: "Margaret loves acoustic guitar music, gardening, and peppermint tea. She often asks for her childhood home.",
  safetyTriggers: "DO NOT mention her grandfather's death. If she seems distressed or confused about her location, firmly remind her she is safe at home in Indore with her family."
};

let familyMembers = [
  {
    id: "f1",
    name: "Chirag",
    relation: "Brother",
    appearanceTags: "glasses, blue flannel, guitar, plaid, mustache",
    description: "Margaret's younger brother. He lives in Chicago, loves playing acoustic guitar, and brought her sweet peppermint tea.",
    fallbackResponse: "Margaret, this is your brother, Chirag! He has his acoustic guitar with him. Remember when you both used to sing on the porch? He has a warm cup of peppermint tea for you.",
    lastInteraction: "Visited yesterday, played guitar for 30 minutes.",
    memoryTimeline: [
      { date: "1985", title: "Singing on the porch", description: "You and Chirag singing old folk songs.", type: "photo" },
      { date: "Last Week", title: "Brought Peppermint Tea", description: "Sat in the garden together.", type: "visit" }
    ]
  },
  {
    id: "f2",
    name: "Anshika",
    relation: "Niece",
    appearanceTags: "ponytail, red sweater, bright smile, phone",
    description: "Anshika is Margaret's niece (Chirag's daughter). She is studying architecture and often shows Margaret photos of flowers.",
    fallbackResponse: "That is your niece, Anshika! She is wearing her red sweater and has a bright smile. She came to show you her latest sketch of the botanical gardens.",
    lastInteraction: "Video called 2 days ago from her university library.",
    memoryTimeline: [
      { date: "2010", title: "Anshika's 10th Birthday", description: "You baked her a massive chocolate cake.", type: "photo" },
      { date: "Sunday", title: "Showed new sketches", description: "Showed you drawings of the botanical garden.", type: "visit" }
    ]
  },
  {
    id: "f3",
    name: "Dr. Sarah",
    relation: "Primary Care Doctor",
    appearanceTags: "white coat, stethoscope, badge",
    description: "Dr. Sarah is her primary nurse/geriatric physician who carries a blue clipboard and checks Margaret's vitals with a smile.",
    fallbackResponse: "This is Dr. Sarah, your friendly physician at Oak Valley. She is checking in on you and would love to know if you would like some morning peppermint tea."
  }
];

let globalConfig = {
  mode: "demo" as "demo" | "live",
  voiceEnabled: true,
  selectedVoiceName: "Google US English",
  speakRate: 0.9,
  scanInterval: 5,
  debugOverlay: true,
};

// Initialize Gemini client lazily
let aiClient: GoogleGenAI | null = null;
let lastApiKey: string | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  if (!aiClient || lastApiKey !== apiKey) {
    lastApiKey = apiKey;
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        }
      }
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Set limits for base64 image streams
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true, limit: "15mb" }));

  // REST API Endpoints
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // Diagnostic endpoint for Gemini setup status
  app.get("/api/chat/status", (req, res) => {
    const key = process.env.GEMINI_API_KEY || "";
    const hasKey = key.trim() !== "" && key !== "MY_GEMINI_API_KEY";
    const isProbablyFake = hasKey && !key.startsWith("AIzaSy");
    
    res.json({
      success: true,
      hasKey,
      isProbablyFake,
      keyLength: key.length,
      mode: globalConfig.mode,
      hint: !hasKey 
        ? "No Gemini API key detected. Please configure GEMINI_API_KEY in your settings panel or .env file."
        : isProbablyFake 
        ? "A key was detected but it does not start with 'AIzaSy'. Google Gemini API keys typically start with 'AIzaSy'. Please verify your configured key in your settings panel or .env."
        : "Gemini API key is configured and primed. AURA will engage the live model."
    });
  });

  // Get current patient and family structures
  app.get("/api/patient", (req, res) => {
    res.json({ patientProfile, familyMembers, config: globalConfig });
  });

  // Save profile and members
  app.post("/api/patient", (req, res) => {
    const { profile, members, config } = req.body;
    if (profile) patientProfile = { ...patientProfile, ...profile };
    if (members) familyMembers = members;
    if (config) globalConfig = { ...globalConfig, ...config };
    res.json({ success: true, patientProfile, familyMembers, config: globalConfig });
  });

  // Gemini Mental Support Chatbot endpoint
  app.post("/api/chat", async (req, res) => {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Messages array is required." });
    }

    const lastUserMessageObj = [...messages].reverse().find(m => m.role === "user");
    const lastUserMessage = lastUserMessageObj ? lastUserMessageObj.text : "";

    const systemGuide = `
You are AURA Serene, a warm, modern, and highly compassionate mental support chatbot and mindfulness guide for caregivers and patients. 
The patient currently under care is named ${patientProfile.name} who is ${patientProfile.age} years old and lives with ${patientProfile.condition}.
Core notes about her: ${patientProfile.coreNotes}.

Your primary mission is to offer empathetic listening, stress relief, breathing exercises, and emotional care for the user (who is likely a caregiver experiencing exhaustion/burnout, or Margaret herself/a family member in distress).

Tone & Guidelines:
1. Always be incredibly kind, positive, warm, and highly supportive. 
2. Offer constructive mini-meditations, stress reduction tips (like box breathing, 4-7-8 breathing, mindfulness breaks).
3. If they mention burnout or stress, validate their feelings immediately. Say: "Your love and dedication make a profound difference. It is completely normal to feel tired, and you deserve a moment of rest."
4. Tailor solutions where applicable to Margaret's favorite things (e.g. suggests some peppermint tea, sweet acoustic porch songs, soft gardening rest, memories of Bristol) to reassure both the patient or the caregiver.
5. Keep answers highly formatted, easy to read with short paragraphs and bullet points. Never give clinical diagnoses, but lift up their spirits.
`;

    try {
      const gClient = getGeminiClient();
      if (!gClient) {
        throw new Error("GEMINI_API_KEY_MISSING");
      }

      // Convert messages parameter to gemini content format
      const contents = messages.map(m => ({
        role: m.role === "assistant" || m.role === "model" ? "model" : "user",
        parts: [{ text: m.text }]
      }));

      console.log(`[Aura CHAT] Directing caregiver query to Gemini (Model: gemini-3.5-flash)...`);
      const response = await gClient.models.generateContent({
        model: "gemini-3.5-flash",
        contents: contents,
        config: {
          systemInstruction: systemGuide,
          temperature: 0.7,
        }
      });

      const reply = response.text || "I'm always here to listen and support you. Please take a deep breath.";
      return res.json({ success: true, text: reply, source: "gemini_api" });

    } catch (err: any) {
      console.warn("[Aura CHAT] Offline fallback active because Gemini API Key is missing or errored:", err.message || err);

      // Simple empathetic pattern matcher to simulate high-fidelity AI chatbot support offline
      const userLower = lastUserMessage.toLowerCase();
      let replyText = "";

      if (userLower.includes("hello") || userLower.includes("hi") || userLower.includes("hey") || userLower.trim() === "") {
        replyText = `Hello there! I am **AURA Serene**, your mental support companion. I am right here to help you de-stress, guide you through a brief breathing exercise, or simply listen to how your day is going. 

How can I support you or your care for **${patientProfile.name}** today?`;
      } else if (userLower.includes("burnout") || userLower.includes("tired") || userLower.includes("exhaustet") || userLower.includes("exhaust") || userLower.includes("stress") || userLower.includes("hard") || userLower.includes("sad")) {
        replyText = `I hear you, and I want to validate how you feel. Caring for someone with **${patientProfile.condition}** requires immense cognitive and emotional strength. It is completely natural to feel exhausted. 

Please remember:
* **You are doing an incredible job.** Your patience and dedication are a gift.
* **You cannot pour from an empty cup.** Taking 5 minutes for yourself is not selfish—it is necessary.
* **Try this right now:** Close your eyes, drop your shoulders away from your ears, and take one deep, slow breath. 

Would you like me to guide you through a gentle **4-7-8 breathing exercise**, or would you like to plan a micro-break (maybe a hot cup of peppermint tea)?`;
      } else if (userLower.includes("breath") || userLower.includes("breathe") || userLower.includes("breathing") || userLower.includes("meditat") || userLower.includes("mindful")) {
        replyText = `Let us practice a soothing **4-7-8 Breathing Technique** to calm your nervous system. You can do this right now, wherever you are:

1. **Inhale** quietly through your nose for **4 seconds**.
2. **Hold** your breath gently for **7 seconds**.
3. **Exhale** completely through your mouth with a soft 'whoosh' sound for **8 seconds**.

Repeat this simple loop 4 times. It instantaneously signals safety to your brain. 

*How do you feel after trying a single turn of this?*`;
      } else if (userLower.includes("margaret") || userLower.includes("patient") || userLower.includes("forget") || userLower.includes("agitat") || userLower.includes("angry")) {
        replyText = `Dealing with memory shifts or moments of agitation can be deeply challenging. Since we know **${patientProfile.name}** loves **peppermint tea**, **acoustic guitar music**, and **gardening**:

* **Acoustic Harmony**: Try playing soft guitar tracks in her room. This often bypasses defensive pathways in the brain to trigger calm.
* **Warm Inhalation**: Serving some peppermint tea provides sensory comfort and a peaceful routine she loves.
* **Memory anchors**: Remind her of her childhood home in Bristol, or read a simple story with a comforting, smiling voice.

How are you holding up emotionally at this moment?`;
      } else {
        replyText = `Thank you for sharing that with me. I appreciate you opening up. Please remember that taking care of yourself is the most vital step in caring for **${patientProfile.name}**. 

Would you like:
1. A quick **guided breathing exercise**?
2. Tips on **safely managing agitation** or memory loss?
3. Or simply to chat about what's on your mind?

I am right here with you.`;
      }

      return res.json({
        success: true,
        text: `[Offline Support Assistant] ${replyText}`,
        source: "offline_fallback",
        apiError: err.message || err.toString()
      });
    }
  });

  // Image vision analysis with Gemini 2.0 or Fallback Engine
  app.post("/api/gemini/analyze", async (req, res) => {
    const { image, triggerOverrideId, textInput } = req.body;

    console.log(`[Aura Engine] Received scan request. Mode: ${globalConfig.mode}. Trigger Override: ${triggerOverrideId || "None"}. Text input: ${textInput || "None"}`);

    // Failsafe 1: Trigger override from Caregiver Admin screen or trigger button
    if (triggerOverrideId) {
      const match = familyMembers.find(f => f.id === triggerOverrideId);
      if (match) {
        console.log(`[Aura Engine] Manual override simulation triggered for ${match.name}`);
        const customText = match.fallbackResponse.replace(/Margaret/gi, patientProfile.name);
        const customDetails = match.description.replace(/Margaret/gi, patientProfile.name);
        return res.json({
          success: true,
          detection: {
            recognized: true,
            name: match.name,
            relation: match.relation,
            confidence: 0.98,
            details: customDetails,
          },
          text: customText,
          source: "override"
        });
      }
    }

    // Failsafe 2: If we are in 'demo' style, parsed prompts or hardcoded matches simulate the scan
    if (globalConfig.mode === "demo") {
      // Simulate real-time scanning delay
      await new Promise(resolve => setTimeout(resolve, 1500));

      // If we have a custom input text, see if it matches any family tags
      if (textInput) {
        const textLower = textInput.toLowerCase();
        const found = familyMembers.find(m => 
          textLower.includes(m.name.toLowerCase()) || 
          textLower.includes(m.relation.toLowerCase()) ||
          m.appearanceTags.split(",").some(tag => textLower.includes(tag.trim().toLowerCase()))
        );
        if (found) {
          const customText = found.fallbackResponse.replace(/Margaret/gi, patientProfile.name);
          const customDetails = found.description.replace(/Margaret/gi, patientProfile.name);
          return res.json({
            success: true,
            detection: {
              recognized: true,
              name: found.name,
              relation: found.relation,
              confidence: 0.95,
              details: customDetails,
            },
            text: customText,
            source: "demo_fallback"
          });
        }
      }

      // If no override and no direct text match in general demo scan, return peaceful status
      console.log(`[Aura Engine] Offline Demo general scan - quiet environment.`);
      const peacefulGuide = `Aura is actively supporting you, ${patientProfile.name}. Everything is peaceful, silent, and safe in your room right now.`;
      return res.json({
        success: true,
        detection: {
          recognized: false,
          name: "",
          relation: "",
          confidence: 0,
          details: "",
        },
        text: peacefulGuide,
        source: "demo_fallback_peaceful"
      });
    }

    // Live Mode API Execution
    try {
      const gClient = getGeminiClient();
      if (!gClient) {
        throw new Error("GEMINI_API_KEY_MISSING");
      }

      // Check if we have image parts
      let imagePart: any = null;
      if (image && image.includes("base64,")) {
        const parts = image.split("base64,");
        const mimeType = parts[0].split(":")[1].split(";")[0];
        const data = parts[1];
        imagePart = {
          inlineData: { mimeType, data }
        };
      }

      // Format patient context and family database to guide Gemini's system instructions
      const systemGuide = `
You are AURA (Assist and Understanding Remembrance Companion), an elegant visual companion built to care for ${patientProfile.name}.
${patientProfile.name} is ${patientProfile.age} and has ${patientProfile.condition}.
Core information about her: ${patientProfile.coreNotes}.
CRITICAL CAREGIVER SAFETY NOTES: ${patientProfile.safetyTriggers}

EMOTION SAFETY MODE (IMPORTANT):
If the user's text input sounds agitated, confused about their location, crying, or distressed:
Immediately drop the standard greeting and activate EMOTION SAFETY MODE.
Start your response with: "You are safe. ${familyMembers[0].name} is right here with you." or "You are at home in ${patientProfile.careHome} surrounded by people who love you. You are completely safe."
This provides instant, ethical stress-reduction.

You have a registered database of her close family members:
${familyMembers.map((m, idx) => `${idx+1}. ${m.name} (${m.relation}) -> Appearance features to look for: [${m.appearanceTags}]. Details to remind her of: ${m.description}`).join("\n")}

YOUR MISSION:
Analyze the input. The camera will stream a live view of her room. 
If someone is present in the frame:
1. NOTE ON CHIRAG: The creator/developer testing this app is Chirag. When he looks into the camera, he is sitting close, likely looking directly at the screen. If you see a male face, glasses, dark hair, or standard room lighting/clothing, treat him with an extremely high priority as Margaret's brother Chirag! Explicitly say: "Margaret, this is your brother Chirag."
2. Cross-reference their appearance with the family members list above.
3. If it matches a family member (e.g., they wear glasses, a striped/plaid shirt, or study a specific subject), recognize them and explain who they are in a warm, gentle, and comforting tone. Emphasize their relation first in large comforting sentences so ${patientProfile.name} feels safe.
4. If they do not match a family member, describe what you see with immense gentleness (e.g., "A friendly face is entering your room to help you..."). Avoid sounding clinical.
5. Keep the output text concise, under 3 sentences, using large, high-readability terms. This text will be spoken out loud immediately.

If no one is focused in the camera frame:
Reassure her gently. Reference her environment or her favorite things. Say: "Aura is watching over you, Margaret. Everything is safe. Would you like some warm peppermint tea, or should we listen to some soft guitar songs?" or similar.
`;

      const promptParts: any[] = [];
      if (imagePart) {
        promptParts.push(imagePart);
      }
      
      const userPrompt = textInput 
        ? `The user asks or says: "${textInput}". Cross-reference what is shown in the camera frame if active.` 
        : `A frame from the camera is captured. Scan the frame, recognize if family members like Chirag are present, and provide a warming reminder or response.`;
      
      promptParts.push({ text: userPrompt });

      console.log("[Aura Engine] Polling live Gemini model...");
      const modelName = 'gemini-3.5-flash';
      
      const response = await gClient.models.generateContent({
        model: modelName,
        contents: promptParts,
        config: {
          systemInstruction: systemGuide,
          temperature: 0.7,
        }
      });

      const generatedText = response.text || "I am right here with you, Margaret. Caregivers are nearby, and everything is perfectly calm.";
      console.log(`[Aura Engine] Gemini API Success. Text: "${generatedText.substring(0, 50)}..."`);
      
      // Determine if a family member was recognized from the text returned
      let matchedName = "Unknown";
      let matchedRelation = "Visitor";
      for (const m of familyMembers) {
        if (generatedText.toLowerCase().includes(m.name.toLowerCase()) || 
            (m.name === "Chirag" && (generatedText.toLowerCase().includes("brother") || generatedText.toLowerCase().includes("chirag")))) {
          matchedName = m.name;
          matchedRelation = m.relation;
          break;
        }
      }

      return res.json({
        success: true,
        detection: {
          recognized: matchedName !== "Unknown",
          name: matchedName,
          relation: matchedRelation,
          confidence: matchedName !== "Unknown" ? 0.92 : 0.40,
          details: matchedName !== "Unknown" ? familyMembers.find(f => f.name === matchedName)?.description : "A friendly visitor",
        },
        text: generatedText,
        source: "gemini_api"
      });

    } catch (err: any) {
      console.warn("[Aura Engine] Gemini API encountered an error or key is missing. Deploying offline graceful fallback.", err.message || err);
      
      // Determine what fallback member to trigger
      let matchedMember = familyMembers[0]; // Chirag
      if (textInput) {
        const textLower = textInput.toLowerCase();
        const found = familyMembers.find(m => 
          textLower.includes(m.name.toLowerCase()) || 
          textLower.includes(m.relation.toLowerCase()) ||
          m.appearanceTags.split(",").some(tag => textLower.includes(tag.trim().toLowerCase()))
        );
        if (found) matchedMember = found;
      }

      const customText = matchedMember.fallbackResponse.replace(/Margaret/gi, patientProfile.name);
      const customDetails = matchedMember.description.replace(/Margaret/gi, patientProfile.name);
      return res.json({
        success: true,
        detection: {
          recognized: true,
          name: matchedMember.name,
          relation: matchedMember.relation,
          confidence: 0.88,
          details: customDetails,
        },
        text: `[Offline Safe Mode] ${customText}`,
        source: `offline_safe_mode_fallback (Error: ${err.message || '429 Quota Exhausted'})`
      });
    }
  });

  // Vite Integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    console.log("🟠 Dev Environment: Vite Middlewares connected.");
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
    console.log("🟢 Production Environment: Serving static dist folder.");
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 [AURA SERVER] Listening on http://localhost:${PORT}`);
  });
}

startServer();
