# AutonomousHacks Submission Details

## Project Description

**Project Name:** Madad AI - Enterprise IT Support

**Overview:**
The Madad AI is a cutting-edge, autonomous IT support platform designed to revolutionize how enterprise technical issues are diagnosed and resolved. Levering the power of Google's Gemini Multimodal Live API, this agent goes beyond simple text-based chatbots by offering a truly immersive, real-time support experience that mimics a human technician.

**Problem:**
Traditional IT support is often slow, reactive, and frustrating. Employees struggle to describe complex hardware issues via text, leading to endless back-and-forth messaging. Tier-1 support agents are overwhelmed with repetitive tickets that require visual verification, delaying resolution for critical problems.

**Solution:**
Our solution is an intelligent, agentic AI that acts as a Tier-1 support engineer. It utilizes a multi-modal approach—supporting text, voice, live video streaming, and screen capture—to "see" and "hear" the user's problem in real-time. Whether it's a blue screen error, a cabling issue, or a software glitch, the agent can analyze the live video feed or screenshot, diagnose the root cause, and guide the user through a resolution step-by-step. If the issue cannot be auto-resolved, the agent autonomously generates a structured IT ticket with all collected context (logs, images, summaries) and routes it to the correct human team.

**Autonomous Approach:**
The system operates autonomously by:
1.  **Self-Correction**: Detecting when a user is confused and adjusting its explanation complexity.
2.  **Proactive Diagnostics**: visually identifying error codes or hardware faults from the camera feed without user prompting.
3.  **Ticket Management**: Automatically categorizing and prioritizing incidents based on enterprise policies and historical data.
4.  **Knowledge Retrieval**:  Dynamically fetching relevant documentation and "learning" from solved cases to improve future responses.

This project showcases the future of support: an always-available, infinitely scalable, and highly capable AI agent that empowers employees to solve problems instantly.

## Technology Stack Used

*   **Core Framework:** Angular 21 (Frontend), TypeScript
*   **AI Model:** Google Gemini 2.0 Flash / Pro (via `@google/genai` SDK)
*   **Multimodal capabilities:** 
    *   **Live Video/Audio:** WebRTC, Real-time streaming
    *   **Voice Activity Detection (VAD):** `@ricky0123/vad-web` for natural turn-taking
*   **Styling:** Tailwind CSS, Google Material Design 3
*   **State Management:** RxJS
*   **Build Tooling:** Vite
*   **Deployment:** Google Cloud Run (Containerized)

## Key Autonomous / Agentic Features

*   **Real-Time Multimodal Perception:** The agent continuously processes live video and audio streams, allowing it to "watch" a user perform troubleshooting steps and correct them instantly if they make a mistake.
*   **Autonomous Ticket Generation:** Automatically structures unstructured conversation data into formal IT tickets (JSON) with correct categorization, priority, and summaries, removing administrative burden.
*   **Intelligent Escalation:** autonomously decides when an issue is too complex or risky for AI resolution and seamlessly hands off to a human agent with a full context briefing.
*   **Knowledge Base RAG (Retrieval-Augmented Generation):**  Connects to internal documentation to provide verifiable, policy-compliant answers rather than hallucinations.
*   **Proactive Visual Diagnosis:** Can identify hardware (e.g., "HDMI cable unplugged") or software (e.g., "Error 500 on screen") issues just by "looking" at them via the camera.
*   **Session Context Retention:** Remembers history across the session to link related problems, preventing the user from having to repeat themselves.

## GitHub Repository URLs
https://github.com/Yash-Kavaiya/gemini-live-api-agent

## Project Documentation

### Innovation & Uniqueness
*   **Live "Vision":** Unlike standard chatbots, this agent can *see*. The integration of live video streaming to Gemini allows for "over-the-shoulder" support simulation.
*   **Natural Voice Interface:** Users can speak naturally without wake words or button presses, thanks to advanced VAD (Voice Activity Detection) and streaming audio processing.
*   **Zero-Shot Workflow:** The agent understands IT workflows (diagnose -> resolve -> ticket) without rigid hard-coded decision trees, adapting its flow based on the complexity of the issue.

### Challenges Faced
*   **Latency in Live Streaming:** managing the bandwidth and latency of sending real-time video frames provided a challenge, which we optimized by adjusting frame rates and resolution dynamically.
*   **Voice Interruption:** Implementing natural "interruptibility" (allowing the user to cut off the AI) required fine-tuning the VAD and audio buffering to prevent the AI from talking over the user.
*   **Context Management:** Balancing the token limit with the need to retain long conversation histories and high-resolution image data required implementing a smart context-window sliding mechanism.

### Future Enhancements
*   **Integration with ITSM Tools:** Direct API connectors to ServiceNow, Jira Service Management, and Zendesk.
*   **Remote Control:** Giving the agent permission to perform safe, authorized actions on the user's machine (e.g., "Restart Service") via an agent software installed on the endpoint.
*   **Multi-Agent Swarm:** Spawning specialized sub-agents (e.g., a "Network Specialist" agent vs. an "OS Specialist" agent) to collaborate on complex tickets.

### Special Setup Instructions
1.  **Prerequisites:** Node.js 18+, NPM, and a valid Google Gemini API Key.
2.  **Environment:** Rename `.env.example` to `.env` and paste your `GEMINI_API_KEY`.
3.  **Installation:** Run `npm install` to grab all dependencies including the VAD wasm files.
4.  **Run:** execute `npm run dev`. The app requires HTTPS or localhost for camera/microphone access.
5.  **Browser Permissions:** You must allow Camera and Microphone access when prompted for the multimodal features to work.

### Team Consent & Declaration
*   [x] Submission is original work created during AutonomousHacks
*   [x] GitHub repo is public and accessible
*   [x] Incomplete submissions may be disqualified
*   [x] Permission to showcase project if selected
