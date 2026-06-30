import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

const app = express();
const PORT = 3000;

// Set high limits for body parser since we receive base64 images
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Robust wrapper with fallback models to handle 429 rate limit or quota errors gracefully
async function generateContentWithFallback(params: any) {
  const models = ["gemini-3.5-flash", "gemini-flash-latest", "gemini-3.1-flash-lite"];
  let lastError: any = null;

  for (const model of models) {
    try {
      console.log(`[Gemini API] Attempting generateContent with model: ${model}`);
      const finalParams = {
        ...params,
        model,
      };
      const response = await ai.models.generateContent(finalParams);
      console.log(`[Gemini API] Successfully generated content using model: ${model}`);
      return response;
    } catch (err: any) {
      console.warn(`[Gemini API] Failed with model ${model}:`, err.message || err);
      lastError = err;
      
      const errStr = String(err.message || err).toLowerCase();
      if (
        errStr.includes("429") || 
        errStr.includes("quota") || 
        errStr.includes("resource_exhausted") || 
        errStr.includes("limit") ||
        errStr.includes("not found") ||
        errStr.includes("invalid") ||
        errStr.includes("not supported")
      ) {
        console.warn(`[Gemini API] Quota or compatibility issue detected with ${model}. Trying next available fallback...`);
        continue;
      }
      
      // Fallback for other errors too
      continue;
    }
  }
  
  throw lastError;
}

// Session store for Human-in-the-Loop review
const sessions = new Map<
  string,
  {
    image: string;
    userEmail: string;
    location: string;
    issueClass: string;
    issueScore: number;
    departmentEmail: string;
    departmentId: string;
    emailDraft: string;
  }
>();

// --- Gmail API Integration Helper Functions ---

async function getFreshAccessToken(): Promise<string> {
  const tokenPath = path.join(process.cwd(), "token.json");
  const credPath = path.join(process.cwd(), "credentials.json");

  if (!fs.existsSync(tokenPath)) {
    throw new Error("Gmail authentication token file (token.json) is missing.");
  }

  const tokenData = JSON.parse(fs.readFileSync(tokenPath, "utf-8"));
  let clientId = tokenData.client_id;
  let clientSecret = tokenData.client_secret;

  if (!clientId || !clientSecret) {
    if (fs.existsSync(credPath)) {
      const credData = JSON.parse(fs.readFileSync(credPath, "utf-8"));
      const installed = credData.installed || credData.web;
      if (installed) {
        clientId = clientId || installed.client_id;
        clientSecret = clientSecret || installed.client_secret;
      }
    }
  }

  if (!clientId || !clientSecret || !tokenData.refresh_token) {
    throw new Error("Missing client_id, client_secret, or refresh_token in Gmail configuration.");
  }

  console.log("[Gmail API] Refreshing access token...");
  const tokenUri = tokenData.token_uri || "https://oauth2.googleapis.com/token";

  const response = await fetch(tokenUri, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokenData.refresh_token,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to refresh Gmail access token: ${response.status} - ${errText}`);
  }

  const result = (await response.json()) as any;
  const newAccessToken = result.access_token;

  // Save refreshed token to disk to stay fresh
  tokenData.token = newAccessToken;
  tokenData.access_token = newAccessToken;
  if (result.expires_in) {
    tokenData.expiry = new Date(Date.now() + result.expires_in * 1000).toISOString();
  }
  fs.writeFileSync(tokenPath, JSON.stringify(tokenData, null, 2));
  console.log("[Gmail API] Access token refreshed and persisted.");
  return newAccessToken;
}

function buildMimeMessage(
  to: string,
  replyTo: string,
  subject: string,
  body: string,
  imageB64?: string
): string {
  const boundary = "==CivicIssueSystemBoundary_" + Date.now();

  let mail = "";
  mail += `To: ${to}\r\n`;
  mail += `Reply-To: ${replyTo}\r\n`;
  mail += `Subject: ${subject}\r\n`;
  mail += `MIME-Version: 1.0\r\n`;

  if (imageB64) {
    mail += `Content-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`;

    // Email Body Text Part
    mail += `--${boundary}\r\n`;
    mail += `Content-Type: text/plain; charset="UTF-8"\r\n\r\n`;
    mail += `${body}\r\n\r\n`;

    // Attachment Part
    mail += `--${boundary}\r\n`;
    mail += `Content-Type: image/jpeg\r\n`;
    mail += `Content-Transfer-Encoding: base64\r\n`;
    mail += `Content-Disposition: attachment; filename="issue.jpg"\r\n\r\n`;

    let cleanImageB64 = imageB64;
    if (imageB64.includes("base64,")) {
      cleanImageB64 = imageB64.split("base64,")[1];
    }
    // Strip whitespaces & newlines
    cleanImageB64 = cleanImageB64.replace(/\s/g, "");

    mail += `${cleanImageB64}\r\n`;
    mail += `--${boundary}--`;
  } else {
    mail += `Content-Type: text/plain; charset="UTF-8"\r\n\r\n`;
    mail += `${body}`;
  }

  // Encode using urlsafe-base64 format as required by the Gmail send API
  const base64Str = Buffer.from(mail, "utf-8").toString("base64");
  const base64UrlStr = base64Str
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return base64UrlStr;
}

async function sendGmailEmail(
  to: string,
  replyTo: string,
  subject: string,
  body: string,
  imageB64?: string
) {
  const accessToken = await getFreshAccessToken();
  const rawEmail = buildMimeMessage(to, replyTo, subject, body, imageB64);

  console.log(`[Gmail API] Preparing dispatch to ${to} (reporters reply-to: ${replyTo})...`);
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      raw: rawEmail,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gmail API failed with status ${response.status}: ${errText}`);
  }

  const result = await response.json();
  console.log("[Gmail API] Email dispatched successfully! Message ID:", (result as any).id);
  return result;
}

function parseSubjectAndBody(draftText: string) {
  let subject = "Civic Issue Complaint Notification";
  let body = draftText;

  const subjectMatch = draftText.match(/^Subject:\s*(.*)/mi);
  if (subjectMatch) {
    subject = subjectMatch[1].trim();
    // Strip Subject header from email body
    body = draftText.replace(/^Subject:\s*(.*)\r?\n?/mi, "").trim();
  }

  return { subject, body };
}

// Helper to load or initialize data_store.json
function getStore() {
  const storePath = path.join(process.cwd(), "data_store.json");
  if (!fs.existsSync(storePath)) {
    const defaultStore = {
      departments: [
        {
          department_id: "dept_pothole",
          email: "potholes-dept@city.gov",
          issue_type: "pothole",
        },
        {
          department_id: "dept_road",
          email: "road-maintenance@city.gov",
          issue_type: "damaged road",
        },
        {
          department_id: "dept_garbage",
          email: "sanitation@city.gov",
          issue_type: "garbage dump",
        },
        {
          department_id: "dept_trash",
          email: "waste-management@city.gov",
          issue_type: "overflowing trash bin",
        },
        {
          department_id: "dept_water",
          email: "water-dept@city.gov",
          issue_type: "water leakage",
        },
        {
          department_id: "dept_streetlight",
          email: "electrical-dept@city.gov",
          issue_type: "broken streetlight",
        },
      ],
      issues: [],
    };
    fs.writeFileSync(storePath, JSON.stringify(defaultStore, null, 2));
    return defaultStore;
  }
  try {
    return JSON.parse(fs.readFileSync(storePath, "utf-8"));
  } catch (err) {
    console.error("Error reading data_store.json, resetting to default:", err);
    return { departments: [], issues: [] };
  }
}

// 1. GET /api/issues
app.get("/api/issues", (req, res) => {
  try {
    const store = getStore();
    res.json(store.issues || []);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/gmail/status
app.get("/api/gmail/status", (req, res) => {
  const tokenPath = path.join(process.cwd(), "token.json");
  const credPath = path.join(process.cwd(), "credentials.json");
  const hasToken = fs.existsSync(tokenPath);
  const hasCreds = fs.existsSync(credPath);
  res.json({
    configured: hasToken && hasCreds,
    hasToken,
    hasCreds,
  });
});

// 2. POST /api/start_issue
app.post("/api/start_issue", async (req, res) => {
  const { image, userEmail, location } = req.body;

  if (!image || !userEmail || !location) {
    return res.status(400).json({ error: "Missing required parameters" });
  }

  try {
    // Extract base64 part and mimeType dynamically
    let cleanBase64 = image;
    let mimeType = "image/jpeg";
    if (image.includes("base64,")) {
      const parts = image.split("base64,");
      cleanBase64 = parts[1];
      const match = parts[0].match(/^data:([^;]+);/);
      if (match) {
        mimeType = match[1];
      }
    }

    // Step 1 & 2: vision classification using Gemini with fallback
    console.log("[Node Backend] Classifying issue with Gemini...");
    const classificationResponse = await generateContentWithFallback({
      model: "gemini-3.5-flash",
      contents: [
        {
          inlineData: {
            mimeType: mimeType,
            data: cleanBase64,
          },
        },
        "Analyze this image and identify the type of civic complaint or hazard shown.",
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            issue_type: {
              type: Type.STRING,
              description: "The short category of the civic issue (e.g., pothole, garbage, broken streetlight, water leakage)",
            },
            confidence: {
              type: Type.NUMBER,
              description: "Confidence score as a float between 0.0 and 1.0",
            },
          },
          required: ["issue_type", "confidence"],
        },
      },
    });

    const classificationResult = JSON.parse(classificationResponse.text!.trim());
    console.log("[Node Backend] Classification Result:", classificationResult);

    const issueClass = classificationResult.issue_type;
    const issueScore = classificationResult.confidence;

    // Step 3: Image Quality Threshold Check
    if (issueScore < 0.55) {
      return res.json({
        status: "IMAGE_TOO_UNCLEAR",
        message: `Confidence is too low (${(issueScore * 100).toFixed(1)}%). Please upload a clearer image of the civic issue.`,
      });
    }

    // Step 4: Department Lookup
    const store = getStore();
    const departments = store.departments || [];
    let matchedDept = departments.find((dept: any) => {
      const dIssue = String(dept.issue_type).toLowerCase();
      const cIssue = String(issueClass).toLowerCase();
      return dIssue.includes(cIssue) || cIssue.includes(dIssue);
    });

    const departmentEmail = matchedDept ? matchedDept.email : "municipal-general@city.gov";
    const departmentId = matchedDept ? matchedDept.department_id : "dept_general";

    // Step 5: Email Generator
    console.log("[Node Backend] Drafting email with Gemini...");
    const emailPrompt = `Write a civic complaint email.

Issue: ${issueClass}
Location: ${location}
Suggestion: None

Citizen Email: ${userEmail}

Rules:
- Include a subject line
- Mention the issue and location
- Mention that an image is attached
- End the email with the citizen email provided
- Do NOT use placeholders like [Your Name]
- Do add Only Dear Sir / Madam .`;

    const emailResponse = await generateContentWithFallback({
      model: "gemini-3.5-flash",
      contents: emailPrompt,
      config: {
        systemInstruction: "You are an AI assistant that writes professional civic complaint emails. Write short, clear, polite, and issue/causes explainable emails.",
      },
    });

    const emailDraft = emailResponse.text!.trim();

    // Create session thread id
    const threadId = "thread_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
    sessions.set(threadId, {
      image,
      userEmail,
      location,
      issueClass,
      issueScore,
      departmentEmail,
      departmentId,
      emailDraft,
    });

    console.log(`[Node Backend] Saved thread ${threadId}, waiting for human approval.`);

    res.json({
      status: "WAITING_FOR_APPROVAL",
      thread_id: threadId,
      issue: issueClass,
      location,
      emailDraft,
    });
  } catch (err: any) {
    console.error("[Node Backend] Error during start_issue:", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// 3. POST /api/human_action
app.post("/api/human_action", async (req, res) => {
  const { thread_id, approval, suggestion, draft } = req.body;

  if (!thread_id) {
    return res.status(400).json({ error: "Missing thread_id" });
  }

  const session = sessions.get(thread_id);
  if (!session) {
    return res.status(400).json({ error: "Invalid or expired session thread" });
  }

  try {
    if (approval) {
      const emailContent = draft || session.emailDraft;
      console.log(`[Node Backend] User APPROVED dispatch for thread ${thread_id}. Sending real GMail...`);

      // Extract subject & body from content
      const parsed = parseSubjectAndBody(emailContent);

      // Call the actual GMail sender!
      let emailStatus = "Dispatched via GMail";
      let simulated = false;

      try {
        await sendGmailEmail(
          session.departmentEmail,
          session.userEmail,
          parsed.subject,
          parsed.body,
          session.image
        );
      } catch (gmailErr: any) {
        console.error("[Node Backend] Real Gmail send failed, falling back to simulated dispatch:", gmailErr);
        emailStatus = "Simulation Fallback (Gmail failure)";
        simulated = true;
      }
      
      const store = getStore();
      const newIssue = {
        issue_id: "issue_" + Date.now() + "_" + Math.floor(Math.random() * 100),
        email: session.userEmail,
        issue_type: session.issueClass,
        location: session.location,
        department_id: session.departmentId,
        department_email: session.departmentEmail,
        image_url: session.image.substring(0, 500) + "... (stored locally)", // store preview snippet
        status: emailStatus,
        timestamp: new Date().toISOString(),
      };

      if (!store.issues) {
        store.issues = [];
      }
      store.issues.push(newIssue);
      fs.writeFileSync(
        path.join(process.cwd(), "data_store.json"),
        JSON.stringify(store, null, 2)
      );

      sessions.delete(thread_id);

      res.json({
        emailSent: true,
        simulated,
      });
    } else {
      // Step 7: Regenerate email with suggestion feedback
      console.log(`[Node Backend] User REJECTED with feedback: "${suggestion}". Regenerating...`);
      
      const regenPrompt = `Write a civic complaint email.

Issue: ${session.issueClass}
Location: ${session.location}
Suggestion: ${suggestion || "Make it more detailed."}

Citizen Email: ${session.userEmail}

Rules:
- Include a subject line
- Mention the issue and location
- Mention that an image is attached
- End the email with the citizen email provided
- Do NOT use placeholders like [Your Name]
- Do add Only Dear Sir / Madam .`;

      const emailResponse = await generateContentWithFallback({
        model: "gemini-3.5-flash",
        contents: regenPrompt,
        config: {
          systemInstruction: "You are an AI assistant that writes professional civic complaint emails. Write short, clear, polite, and issue/causes explainable emails.",
        },
      });

      const newDraft = emailResponse.text!.trim();
      session.emailDraft = newDraft;
      sessions.set(thread_id, session);

      res.json({
        status: "REGENERATED",
        emailDraft: newDraft,
      });
    }
  } catch (err: any) {
    console.error("[Node Backend] Error in human_action:", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// 4. POST /api/issues/reset
app.post("/api/issues/reset", (req, res) => {
  try {
    const store = getStore();
    store.issues = [];
    fs.writeFileSync(
      path.join(process.cwd(), "data_store.json"),
      JSON.stringify(store, null, 2)
    );
    res.json({ status: "ok" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Serve frontend assets
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`===================================================`);
    console.log(`🚀 Unified Node.js Server running on port ${PORT}`);
    console.log(`===================================================`);
  });
}

startServer();
