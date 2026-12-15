# Synth-Law 🏛️

**"Leveling the Legal Playing Field"**

The World's First Agentic Legal Assistant for the 15 Million Indian Freelancers.

## 🎯 What is Synth-Law?

Synth-Law is an AI-powered legal assistant that helps Indian freelancers:
- **DETECT** risky contract clauses with visual risk heatmaps
- **DECIPHER** legal jargon into plain language (+ Hindi, Telugu translations)
- **DEFEND** automatically by drafting professional negotiation emails

## 🚀 Quick Start

### Prerequisites
- Node.js 18+

### Installation

1. **Install dependencies**
   ```bash
   cd synthlaw
   npm install
   ```

2. **Start the app**
   ```bash
   npm run dev
   ```

   - UI: `http://localhost:5173`
   - API: `http://localhost:4000`

3. *(Optional)* configure a different API base in `.env`
   ```env
   VITE_API_URL=http://localhost:4000
   ```

4. *(Optional but recommended)* enable NVIDIA Nemotron for AI-generated negotiation and language suggestions
   ```env
   NVIDIA_API_KEY=your-nvidia-api-key
   ```
   - Get a key at https://build.nvidia.com/settings
   - Keep this key in the backend environment only; do not prefix it with `VITE_`
   - Restart `npm run dev` after setting it
   - Without the key, the app falls back to rule-based outputs

5. *(Optional)* enable Firebase Auth (Google sign-in)
   ```env
   VITE_FIREBASE_API_KEY=your-firebase-api-key
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project-id
   VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
   VITE_FIREBASE_APP_ID=your-app-id
   VITE_FIREBASE_MEASUREMENT_ID=your-measurement-id
   ```
   - In this repo’s `.env.example`, sample values are filled from your Firebase project.

## 🚀 Production Deployment

The frontend and Express API must both be deployed. Deploy the frontend as a Vite static site and deploy the API as a Node.js service using `npm start`. The API listens on the hosting platform's `PORT` (or `GENKIT_PORT` for local/legacy setups).

Set these environment variables in the appropriate service:
- **Frontend build:** `VITE_API_URL` must be the public origin of the API (for example, `https://your-api.example.com`), then rebuild/redeploy the frontend.
- **API service:** `NVIDIA_API_KEY` for NVIDIA Nemotron features. The hosting platform provides `PORT`; otherwise the API defaults to `4000`.

Verify the API is reachable at `https://your-api.example.com/api/health` before testing contract uploads. A successful response contains `{"status":"ok"}`. Configure the API host's CORS allowlist if it restricts cross-origin requests from your frontend domain.

When enabled, the backend sends a masked contract excerpt and detected risks to NVIDIA NIM for negotiation and language suggestions. Masking covers Aadhaar-like numbers, phone numbers, and email addresses, but other confidential contract details may remain. AI-generated statutory citations and case references are suppressed; references shown with risk flags come from rule-based patterns and should be independently verified. NVIDIA calls run in parallel, time out after 30 seconds, and retry once on transient errors; the browser retries the analysis request once for transient network errors or HTTP 502/503/504. Review NVIDIA's API trial terms before processing real contracts.

## 📖 How to Use

1. **Upload a contract** (PDF, Word, or Image)
2. **Click "Analyze Contract"** - AI will process it
3. **View Results** in three tabs:
   - 🛡️ **DETECT**: See risky clauses with rule-based legal references
   - 🌐 **DECIPHER**: Plain language + regional translations
   - ✉️ **DEFEND**: AI-drafted negotiation email

**Try a sample:** [SynthLaw_Test_Unfair_Freelancer_Contract_Sample.docx](/SynthLaw_Test_Unfair_Freelancer_Contract_Sample.docx) (served from `public/`)

## 🏗️ Tech Stack

- **Frontend**: React + TypeScript + Tailwind-styled design
- **Backend**: Express + TypeScript heuristics engine
- **Document Processing**: pdf-parse, mammoth, tesseract.js
- **Analysis**: Rule-based risk flags, summaries, and Hindi/Telugu translations; NVIDIA Nemotron negotiation email with a rule-based fallback

## 📊 The Problem We're Solving

- **72%** of freelancers sign contracts they don't understand
- **9.2%** annual revenue lost to unfavorable terms
- **₹15,000** average cost for simple contract review

## ✨ Features

### Core Features
- ✅ Multimodal input (PDF, Word, Images with OCR)
- ✅ Risk heatmap scoring (Red/Orange/Green)
- ✅ Red-flag detection (IP, liability, payment terms)
- ✅ Plain-English translation
- ✅ Multilingual support (Hindi, Telugu)
- ✅ Agentic negotiation email drafting
- ✅ Rule-based statutory references for detected risks
- ✅ AI-generated legal citations are suppressed

### Coming Soon
- 🔄 Official legal-source registry and citation validation
- 📧 Gmail integration for auto-send
- 📅 Google Calendar reminders
- 🎯 Predictive risk scoring
- 💰 Auto-invoicing

## 🛠️ Project Structure

```
synthlaw/
├── src/
│   ├── ai/
│   │   ├── analyzer.ts          # Heuristic contract brain
│   │   ├── index.ts             # Express API server
│   │   └── utils/
│   │       └── document-processor.ts
│   ├── components/              # React components
│   │   ├── Header.tsx
│   │   ├── Hero.tsx
│   │   ├── Features.tsx
│   │   ├── ContractAnalyzer.tsx
│   │   ├── ContractUpload.tsx
│   │   └── AnalysisResults.tsx
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── package.json
└── README.md
```

## 🔐 Privacy & Security

- Automatic PII masking (Aadhaar, bank details)
- Local processing - documents never stored permanently
- Enterprise-grade data handling

## 📝 License

Built for GDG (Google Developer Groups) - Educational purposes

## 🤝 Contributing

This is a hackathon project. Feel free to fork and enhance!

## 📞 Support

For issues or questions, please open a GitHub issue.

---

**Built with ❤️ for the 15 Million Indian Freelancers**
