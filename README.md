# 🏛️ Civic Issue Reporting System

> **AI-Powered Workflow Routing, Human-in-the-Loop Intercept, and Automated Department Dispatch**

The **Civic Issue Reporting System** is a state-of-the-art civic tech solution designed to bridge the gap between citizens and municipal authorities. By leveraging advanced computer vision, state machine orchestration (LangGraph), and generative AI, the system automatically classifies, validates, drafts, and dispatches civic maintenance complaints with human oversight.

---

## 🌟 Key Features

- **📷 AI Computer Vision Classification**: Instantly detects and classifies civic issues (e.g., potholes, garbage heaps, broken streetlights, water leakages) from citizen-uploaded photos using `gemini-2.5-flash`.
- **🔄 Robust State Machine Orchestration**: Powered by a highly-structured **LangGraph** workflow that manages state transitions, ensures quality verification, maps complaints to specific departments, and schedules manual review steps.
- **✍️ Automated Dispatch Drafting**: Generates context-aware, formal complaint emails to the correct municipal division, citing exact coordinates, issue types, and image attachments.
- **🧑‍💻 Human-in-the-Loop (HITL) Intercept**: Provides a review panel for city administrators to inspect, edit, or prompt-regenerate drafts before final delivery.
- **✉️ Native GMail Dispatch**: Integrates directly with Google Workspace GMail APIs using `token.json` and `credentials.json` placed in the root directory to send authorized emails directly to official departments.
- **📊 Live State Visualizer**: An interactive monitoring dashboard that tracks state transitions across active nodes in real-time.

---

## 📐 LangGraph Workflow Architecture

The core of the system is managed by an event-driven state graph consisting of the following nodes:

```
  [START]
     │
     ▼
[IssueClassify] ──► [ImageQuality] ──(Score < 0.55)──► [LowScoreEND] ──► [END]
                         │
                    (Score >= 0.55)
                         │
                         ▼
                  [DepartmentInfo]
                         │
                         ▼
                  [EmailGenerator]
                         │
                         ▼
                  [HumanApproval]  ◄──(Needs Changes)──┐
                         │                             │
                     (Approved)                        │
                         │                             │
                         ▼                             │
              [sendAndSaveEmailNode] ──────────────────┘
                         │
                         ▼
                       [END]
```

### 🔮 State Machine Nodes:
1. **`IssueClassify`**: Uses Gemini's vision capability to determine the category of the hazard and assign a classification confidence score.
2. **`ImageQuality`**: Evaluates the confidence score. If the image is too blurry, dark, or unrelated to civic infrastructure, it routes the workflow to `LowScoreEND`.
3. **`DepartmentInfo`**: Performs a database lookup to find the mapped municipal department and their official email address.
4. **`EmailGenerator`**: Uses Gemini to write a polite, concise, and highly professional dispatch draft using location, citizen, and issue metadata.
5. **`HumanApproval`**: Intercepts execution. It pauses the automated flow and waits for an administrator to approve or provide rewrite suggestions.
6. **`sendAndSaveEmailNode`**: Uploads evidence to secure cloud storage (Cloudinary), dispatches the final draft using GMail API, and logs the incident in the system ledger.

---

## 🛠️ Technology Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, Lucide React, Framer Motion (`motion/react`)
- **Backend API**: Python FastAPI, LangGraph, LangChain, Uvicorn (original backend) / Express.js (full-stack Node proxy)
- **AI Models**: Google Gemini 2.5 (`gemini-2.5-flash` via `@google/genai` / `google-genai` SDK)
- **Email Delivery**: Google GMail API (OAuth2)
- **Storage**: Cloudinary (Image hosting) + MySQL / JSON local store (Ledger database)

---

## 🚀 Getting Started

### 1. Prerequisites
- Node.js (v18+) or Python 3.10+
- Google Gemini API Key
- Cloudinary credentials (optional for image uploading)
- Google Cloud Service Account Credentials (`credentials.json` + `token.json` for GMail dispatch)

### 2. Environment Configuration
Create a `.env` file in the root directory:
```env
GEMINI_API_KEY=your_gemini_api_key
CLOUDINARY_CLOUD_NAME=your_cloudinary_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret

# GMail Authentication (Base64 Encoded for secure deployments)
GOOGLE_CREDS_BASE64=your_base64_credentials_json
GOOGLE_TOKEN_BASE64=your_base64_token_json

# Database Credentials
DB_HOST=localhost
DB_USER=root
DB_PASS=your_password
DB_NAME=civic_shield
```

### 3. Installation & Run (Python backend + Streamlit frontend)
```bash
# Install Python dependencies
pip install -r requirements.txt

# Start the FastAPI Service
uvicorn App.app:app --host 127.0.0.1 --port 8000 --reload

# Start the Streamlit Dashboard
streamlit run app.py
```

### 4. Running the Full-Stack Web App (React + Express Server)
```bash
# Install Node dependencies
npm install

# Start the Dev environment (includes frontend & live dev proxy)
npm run dev
```

---

## 📝 License
This project is open-source and available under the MIT License.
