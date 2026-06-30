import React, { useState, useEffect, useRef } from "react";
import { 
  Building, 
  MapPin, 
  Mail, 
  Upload, 
  Trash2, 
  Sparkles, 
  CheckCircle, 
  AlertCircle, 
  Database, 
  Inbox, 
  RefreshCw,
  Send,
  Loader2,
  Clock,
  ChevronRight,
  Check,
  XCircle,
  Activity,
  FileText,
  ArrowRight
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface Issue {
  issue_id: string;
  email: string;
  issue_type: string;
  location: string;
  department_id: string;
  department_email: string;
  image_url: string;
  status: string;
  timestamp: string;
}

// Nodes matching the original Python LangGraph workflow exactly
interface GraphNode {
  id: string;
  label: string;
  description: string;
  role: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<"submit" | "ledger">("submit");
  
  // Form state
  const [userEmail, setUserEmail] = useState("");
  const [location, setLocation] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  // API loading states
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState("");
  const [activeNodeId, setActiveNodeId] = useState<string>("START");
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [failedNodeId, setFailedNodeId] = useState<string | null>(null);

  const [isDispatching, setIsDispatching] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Workflow states
  const [threadId, setThreadId] = useState<string | null>(null);
  const [recognizedIssue, setRecognizedIssue] = useState("");
  const [emailDraft, setEmailDraft] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showBalloons, setShowBalloons] = useState(false);
  
  // Feedback input
  const [feedback, setFeedback] = useState("");

  // Ledger state
  const [issuesList, setIssuesList] = useState<Issue[]>([]);
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);
  const [gmailConfig, setGmailConfig] = useState<{ configured: boolean; hasToken: boolean; hasCreds: boolean } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Define graph nodes matching Python Agent/Graph.py
  const workflowNodes: GraphNode[] = [
    { id: "START", label: "START", description: "Report initiated", role: "system" },
    { id: "IssueClassify", label: "IssueClassify", description: "Gemini Image Analysis", role: "ai" },
    { id: "ImageQuality", label: "ImageQuality", description: "Confidence Thresholding", role: "guard" },
    { id: "DepartmentInfo", label: "DepartmentInfo", description: "Agency Directory Router", role: "database" },
    { id: "EmailGenerator", label: "EmailGenerator", description: "Gemini Drafting Node", role: "ai" },
    { id: "HumanApproval", label: "HumanApproval", description: "Review Intercept Pause", role: "human" },
    { id: "sendAndSaveEmailNode", label: "sendAndSaveEmail", description: "Dispatch & Registry Log", role: "output" },
    { id: "END", label: "END", description: "Incident Closed", role: "system" },
  ];

  // Fetch Gmail status config
  const fetchGmailStatus = async () => {
    try {
      const response = await fetch("/api/gmail/status");
      if (response.ok) {
        const data = await response.json();
        setGmailConfig(data);
      }
    } catch (err) {
      console.error("Failed to load Gmail integration status:", err);
    }
  };

  // Fetch Ledger issues
  const fetchIssues = async () => {
    setIsLedgerLoading(true);
    try {
      const response = await fetch("/api/issues");
      if (response.ok) {
        const data = await response.json();
        setIssuesList(data);
      }
    } catch (err) {
      console.error("Failed to load issues ledger:", err);
    } finally {
      setIsLedgerLoading(false);
    }
  };

  useEffect(() => {
    fetchGmailStatus();
  }, []);

  useEffect(() => {
    if (activeTab === "ledger") {
      fetchIssues();
    }
  }, [activeTab]);

  // Handle drag over/leave/drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleImageSelection(files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleImageSelection(files[0]);
    }
  };

  const handleImageSelection = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("Please upload an image file (PNG, JPG, JPEG).");
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Submit report to start Gemini workflow with interactive LangGraph node animation
  const handleProcessAndRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userEmail) {
      alert("Please enter a citizen email address.");
      return;
    }
    if (!location) {
      alert("Please enter an incident location.");
      return;
    }
    if (!imagePreview) {
      alert("Please upload an infrastructure evidence image.");
      return;
    }

    setIsProcessing(true);
    setErrorMessage("");
    setSuccessMessage("");
    setThreadId(null);
    setFailedNodeId(null);
    
    // Step 1: Start Node
    setActiveNodeId("START");
    setCompletedNodes(["START"]);
    setProcessingStep("Initializing workflow state...");
    await new Promise((r) => setTimeout(r, 600));

    // Step 2: Issue Classify Node
    setActiveNodeId("IssueClassify");
    setCompletedNodes(["START"]);
    setProcessingStep("Contacting Gemini for vision classification...");
    await new Promise((r) => setTimeout(r, 700));

    try {
      // Step 3: Image Quality check
      setActiveNodeId("ImageQuality");
      setCompletedNodes(["START", "IssueClassify"]);
      setProcessingStep("Analyzing image quality & confidence thresholds...");
      
      const response = await fetch("/api/start_issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: imagePreview,
          userEmail,
          location,
        }),
      });

      if (!response.ok) {
        throw new Error("Server error while processing civic issue complaint");
      }

      const data = await response.json();

      if (data.status === "IMAGE_TOO_UNCLEAR") {
        setFailedNodeId("ImageQuality");
        setErrorMessage(data.message || "Please upload a clearer image. Civic issue could not be identified.");
        setActiveNodeId("ImageQuality");
      } else if (data.status === "WAITING_FOR_APPROVAL") {
        // Step 4: Department Match
        setActiveNodeId("DepartmentInfo");
        setCompletedNodes(["START", "IssueClassify", "ImageQuality"]);
        setProcessingStep("Locating matched civic maintenance department...");
        await new Promise((r) => setTimeout(r, 600));

        // Step 5: Email Generator
        setActiveNodeId("EmailGenerator");
        setCompletedNodes(["START", "IssueClassify", "ImageQuality", "DepartmentInfo"]);
        setProcessingStep("Drafting formal department dispatch payload with Gemini...");
        await new Promise((r) => setTimeout(r, 650));

        // Step 6: Human Approval Pause
        setThreadId(data.thread_id);
        setRecognizedIssue(data.issue);
        setEmailDraft(data.emailDraft);
        
        setActiveNodeId("HumanApproval");
        setCompletedNodes(["START", "IssueClassify", "ImageQuality", "DepartmentInfo", "EmailGenerator"]);
        setProcessingStep("Halted at HumanApproval. Awaiting dispatch clearance.");
      } else {
        setFailedNodeId("IssueClassify");
        setErrorMessage(data.message || "An unexpected error occurred during classification.");
      }
    } catch (err: any) {
      setFailedNodeId("IssueClassify");
      setErrorMessage(err.message || "Failed to communicate with system cluster backend.");
    } finally {
      setIsProcessing(false);
    }
  };

  // Dispatch Email
  const handleApproveAndDispatch = async () => {
    if (!threadId) return;

    setIsDispatching(true);
    setErrorMessage("");
    setSuccessMessage("");
    
    // Node: Dispatch active
    setActiveNodeId("sendAndSaveEmailNode");

    try {
      const response = await fetch("/api/human_action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          thread_id: threadId,
          approval: true,
          draft: emailDraft,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to dispatch final graph approval sequence");
      }

      const data = await response.json();

      if (data.emailSent) {
        // Successful end of workflow!
        setActiveNodeId("END");
        setCompletedNodes([
          "START", 
          "IssueClassify", 
          "ImageQuality", 
          "DepartmentInfo", 
          "EmailGenerator", 
          "HumanApproval", 
          "sendAndSaveEmailNode",
          "END"
        ]);

        // Trigger balloon party!
        setShowBalloons(true);
        setTimeout(() => setShowBalloons(false), 6000);

        setSuccessMessage(
          data.simulated
            ? "✔ Dispatch simulation complete! The issue has been registered in our database, and GMail dispatch logs were generated in the sandbox."
            : "🎉 Transaction Completed! Email sent and database logs updated successfully."
        );
        // Clear workflow state on success
        setThreadId(null);
        removeImage();
        setLocation("");
        setFeedback("");
      } else {
        setFailedNodeId("sendAndSaveEmailNode");
        setErrorMessage("Server indicated issue could not be saved or email failed to send.");
      }
    } catch (err: any) {
      setFailedNodeId("sendAndSaveEmailNode");
      setErrorMessage(err.message || "Connection timed out. Check system logs.");
    } finally {
      setIsDispatching(false);
    }
  };

  // Suggest modifications & Regenerate email draft with Gemini
  const handleRequestRegeneration = async () => {
    if (!threadId || !feedback) return;

    setIsRegenerating(true);
    setErrorMessage("");

    // Indicate that we went back to the generator node
    setActiveNodeId("EmailGenerator");
    setCompletedNodes(["START", "IssueClassify", "ImageQuality", "DepartmentInfo"]);

    try {
      const response = await fetch("/api/human_action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          thread_id: threadId,
          approval: false,
          suggestion: feedback,
        }),
      });

      if (!response.ok) {
        throw new Error("Server failed to execute email draft regeneration");
      }

      const data = await response.json();

      if (data.status === "REGENERATED") {
        setEmailDraft(data.emailDraft);
        setFeedback("");
        setSuccessMessage("");
        
        // Return active state to Human Approval intercept
        setActiveNodeId("HumanApproval");
        setCompletedNodes(["START", "IssueClassify", "ImageQuality", "DepartmentInfo", "EmailGenerator"]);
      } else {
        setFailedNodeId("EmailGenerator");
        setErrorMessage(data.error || "Failed to rewrite email draft.");
      }
    } catch (err: any) {
      setFailedNodeId("EmailGenerator");
      setErrorMessage(err.message || "Failed to connect to rewrite services.");
    } finally {
      setIsRegenerating(false);
    }
  };

  // Reset database ledger records
  const handleResetLedger = async () => {
    if (confirm("Are you sure you want to clear all logged complaints from the ledger? This is irreversible.")) {
      try {
        const response = await fetch("/api/issues/reset", { method: "POST" });
        if (response.ok) {
          fetchIssues();
        }
      } catch (err) {
        console.error("Failed to clear issues logs:", err);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      
      {/* Floating balloons celebratory effect */}
      {showBalloons && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          {Array.from({ length: 32 }).map((_, i) => {
            const delay = Math.random() * 2.2;
            const left = Math.random() * 100;
            const duration = 4 + Math.random() * 3;
            const size = 24 + Math.random() * 28;
            return (
              <motion.div
                key={i}
                initial={{ y: "105vh", opacity: 1, x: `${left}vw` }}
                animate={{ y: "-15vh", opacity: 0 }}
                transition={{ duration, delay, ease: "easeOut" }}
                style={{ position: "absolute", fontSize: `${size}px` }}
              >
                🎈
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Header section mirroring their streamlit design but polished */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="bg-indigo-600 text-white p-3 rounded-xl shadow-md transform hover:scale-105 transition-transform">
              <Building className="h-6 w-6" id="app-logo" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-slate-950 flex items-center gap-1.5 font-sans">
                🏛️ Civic Issue Reporting System
              </h1>
              <p className="text-xs text-slate-500 font-semibold tracking-wide uppercase">
                AI-Powered Workflow Routing & Automated Dispatch
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {/* Gmail integration status badge */}
            {gmailConfig && (
              <div className="hidden lg:flex items-center space-x-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
                <span className="relative flex h-2 w-2">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${gmailConfig.configured ? "bg-emerald-400" : "bg-indigo-400"}`}></span>
                  <span className={`relative inline-flex rounded-full h-2 w-2 ${gmailConfig.configured ? "bg-emerald-500" : "bg-indigo-500"}`}></span>
                </span>
                <span className="text-slate-600 font-medium flex items-center gap-1">
                  Gmail Status: 
                  {gmailConfig.configured ? (
                    <strong className="text-emerald-700">Connected</strong>
                  ) : (
                    <strong className="text-indigo-700" title="Missing token.json or credentials.json. Using sandbox simulator fallback.">Simulator Active</strong>
                  )}
                </span>
              </div>
            )}

            {/* Navigation toggles */}
            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={() => setActiveTab("submit")}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === "submit"
                  ? "bg-white text-indigo-600 shadow-xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
              id="tab-submit"
            >
              <Inbox className="h-4 w-4" />
              <span>Report Incident</span>
            </button>
            <button
              onClick={() => setActiveTab("ledger")}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                activeTab === "ledger"
                  ? "bg-white text-indigo-600 shadow-xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
              id="tab-ledger"
            >
              <Database className="h-4 w-4" />
              <span>Complaint Ledger</span>
              {issuesList.length > 0 && (
                <span className="bg-indigo-100 text-indigo-700 text-[10px] px-2 py-0.5 rounded-full font-extrabold">
                  {issuesList.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <AnimatePresence mode="wait">
          {activeTab === "submit" ? (
            <motion.div
              key="submit-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              {/* Info alert when Gmail is not configured or deleted - removed on request */}

              {/* Left Column: Form payload mirroring app.py */}
              <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-indigo-600"></div>
                <div className="flex items-center space-x-2.5 mb-6">
                  <span className="flex items-center justify-center bg-indigo-100 text-indigo-700 h-7 w-7 rounded-full text-xs font-black">
                    📝
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Step 1: File Incident Report</h2>
                </div>

                <form onSubmit={handleProcessAndRoute} className="space-y-6">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Citizen Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={userEmail}
                        onChange={(e) => setUserEmail(e.target.value)}
                        placeholder="e.g., citizen@email.com"
                        className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm transition-all text-slate-900 placeholder-slate-400 font-medium shadow-2xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Incident Location / Landmark
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="e.g., Sector 12 Main Road, SKIT Campus"
                        className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-sm transition-all text-slate-900 placeholder-slate-400 font-medium shadow-2xs"
                      />
                    </div>
                  </div>

                  {/* Upload Infrastructure Evidence (Image) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Upload Infrastructure Evidence (Image)
                    </label>
                    
                    {!imagePreview ? (
                      <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={triggerFileSelect}
                        className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                          isDragging
                            ? "border-indigo-500 bg-indigo-50/50 scale-[0.99]"
                            : "border-slate-300 bg-slate-50 hover:bg-slate-100/50 hover:border-indigo-400"
                        }`}
                      >
                        <input
                          type="file"
                          ref={fileInputRef}
                          onChange={handleFileChange}
                          accept="image/*"
                          className="hidden"
                        />
                        <div className="p-3 bg-white rounded-xl shadow-xs text-slate-400 mb-3.5 border border-slate-150">
                          <Upload className="h-6 w-6 text-indigo-500" />
                        </div>
                        <p className="text-sm font-bold text-slate-950 mb-0.5">
                          Drag and drop your image here
                        </p>
                        <p className="text-xs text-slate-400 font-medium">
                          or click to browse your files (JPEG, PNG)
                        </p>
                      </div>
                    ) : (
                      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 group aspect-video flex items-center justify-center shadow-md">
                        <img
                          src={imagePreview}
                          alt="Incident evidence"
                          className="max-h-full max-w-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-200">
                          <button
                            type="button"
                            onClick={removeImage}
                            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl flex items-center space-x-2 text-xs font-bold transition-all shadow-lg transform hover:scale-105 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Remove Image</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Process Button with identical Streamlit rocket icon */}
                  <button
                    type="submit"
                    disabled={isProcessing || !userEmail || !location || !imagePreview}
                    className={`w-full py-3.5 px-4 rounded-xl text-white font-bold text-sm shadow-md flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                      isProcessing
                        ? "bg-slate-400 cursor-not-allowed"
                        : "bg-indigo-600 hover:bg-indigo-700 active:scale-98"
                    }`}
                    id="submit-process-btn"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Processing workflow...</span>
                      </>
                    ) : (
                      <>
                        <span>🚀</span>
                        <span>Process & Route Issue</span>
                      </>
                    )}
                  </button>

                  {/* Progressive loading step feedback */}
                  {isProcessing && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-indigo-50 border border-indigo-100 p-4 rounded-xl flex items-start space-x-3"
                    >
                      <Loader2 className="h-5 w-5 text-indigo-600 animate-spin shrink-none mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-indigo-950 uppercase tracking-wider">AI Pipeline Active</p>
                        <p className="text-xs text-indigo-700 font-medium mt-1">{processingStep}</p>
                      </div>
                    </motion.div>
                  )}
                </form>
              </div>

              {/* Right Column: Processing monitor & review panel */}
              <div className="lg:col-span-7 space-y-6">
                
                {/* Visualizer: Graph Workflow Processing Monitor */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-indigo-600"></div>
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
                    <div className="flex items-center space-x-2.5">
                      <span className="flex items-center justify-center bg-indigo-100 text-indigo-700 h-7 w-7 rounded-full text-xs font-black">
                        📊
                      </span>
                      <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Graph Workflow Processing Monitor</h2>
                    </div>
                    <span className="text-[10px] uppercase font-black bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full tracking-wider flex items-center gap-1.5">
                      <Activity className="h-3 w-3 text-indigo-500 animate-pulse" />
                      LangGraph Engine
                    </span>
                  </div>

                  {/* Visual flowchart schema of their actual Nodes.py */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                    {workflowNodes.map((node) => {
                      const isActive = activeNodeId === node.id;
                      const isCompleted = completedNodes.includes(node.id);
                      const isFailed = failedNodeId === node.id;

                      let borderStyle = "border-slate-200 bg-white text-slate-600";
                      let indicatorColor = "bg-slate-300";

                      if (isActive) {
                        borderStyle = "border-indigo-500 bg-indigo-50/50 text-indigo-950 ring-2 ring-indigo-500/20";
                        indicatorColor = "bg-indigo-600 animate-ping";
                      } else if (isCompleted) {
                        borderStyle = "border-emerald-200 bg-emerald-50/30 text-slate-700";
                        indicatorColor = "bg-emerald-500";
                      } else if (isFailed) {
                        borderStyle = "border-red-200 bg-red-50/40 text-red-950";
                        indicatorColor = "bg-red-500";
                      }

                      return (
                        <div
                          key={node.id}
                          className={`p-3 rounded-xl border text-left transition-all relative ${borderStyle}`}
                        >
                          <div className="flex items-center justify-between gap-1.5 mb-1.5">
                            <span className="font-mono text-[11px] font-bold tracking-tight truncate">
                              {node.label}
                            </span>
                            <div className="h-2.5 w-2.5 rounded-full flex items-center justify-center relative">
                              <span className={`absolute h-2 w-2 rounded-full ${indicatorColor}`}></span>
                              {isCompleted && !isActive && <Check className="h-2.5 w-2.5 text-white bg-emerald-500 rounded-full" />}
                              {isFailed && <XCircle className="h-2.5 w-2.5 text-white bg-red-500 rounded-full" />}
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-400 font-medium leading-tight truncate">
                            {node.description}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Core reject banners / Success notifications */}
                  {errorMessage && (
                    <motion.div 
                      initial={{ scale: 0.98, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl flex items-start space-x-3"
                    >
                      <AlertCircle className="h-5 w-5 text-red-500 shrink-none mt-0.5" />
                      <div>
                        <p className="font-extrabold text-sm text-red-950 flex items-center gap-1">
                          <span>❌</span> Core Reject Node
                        </p>
                        <p className="text-xs text-red-700 mt-1 font-semibold">{errorMessage}</p>
                      </div>
                    </motion.div>
                  )}

                  {recognizedIssue && (
                    <motion.div 
                      initial={{ scale: 0.98, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="bg-indigo-50/60 border border-indigo-100 p-4 rounded-xl flex items-start space-x-3"
                    >
                      <Sparkles className="h-5 w-5 text-indigo-600 shrink-none mt-0.5" />
                      <div>
                        <p className="font-extrabold text-sm text-indigo-950 flex items-center gap-1">
                          <span>🏢</span> Classification Success
                        </p>
                        <p className="text-xs text-indigo-800 mt-1 font-semibold leading-relaxed">
                          Classification complete: Recognized <strong className="text-indigo-900 bg-indigo-100 px-1.5 py-0.5 rounded">'{recognizedIssue}'</strong> layout context.
                        </p>
                      </div>
                    </motion.div>
                  )}

                  {successMessage && (
                    <motion.div 
                      initial={{ scale: 0.98, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-xl flex items-start space-x-3"
                    >
                      <CheckCircle className="h-5 w-5 text-emerald-600 shrink-none mt-0.5" />
                      <div>
                        <p className="font-extrabold text-sm text-emerald-950 flex items-center gap-1">
                          <span>🎉</span> Transaction Completed!
                        </p>
                        <p className="text-xs text-emerald-800 mt-1 font-bold leading-relaxed">{successMessage}</p>
                      </div>
                    </motion.div>
                  )}

                  {/* Empty state monitor */}
                  {!threadId && !isProcessing && !successMessage && !errorMessage && (
                    <div className="py-8 flex flex-col items-center justify-center text-center text-slate-400">
                      <div className="p-3 bg-slate-50 rounded-full mb-3 border border-slate-100">
                        <Activity className="h-6 w-6 text-slate-400" />
                      </div>
                      <p className="text-xs font-bold text-slate-600">Waiting to trace agent graph stream</p>
                      <p className="text-[11px] text-slate-400 max-w-xs mt-1">
                        Submit your report on the left, and watch the state machine traverse nodes in real-time.
                      </p>
                    </div>
                  )}
                </div>

                {/* Review Panel Intercept */}
                {threadId && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden"
                  >
                    <div className="absolute top-0 left-0 right-0 h-1.5 bg-indigo-500"></div>
                    <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
                      <div className="flex items-center space-x-2.5">
                        <span className="flex items-center justify-center bg-indigo-100 text-indigo-700 h-7 w-7 rounded-full text-xs font-black">
                          📝
                        </span>
                        <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Step 2: Human-in-the-Loop Review Panel</h2>
                      </div>
                      <span className="bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full animate-pulse">
                        Interrupted / Awaiting approval
                      </span>
                    </div>

                    {/* Email draft text field */}
                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2">
                          Review / Tweak Department Email Payload
                        </label>
                        <textarea
                          value={emailDraft}
                          onChange={(e) => setEmailDraft(e.target.value)}
                          className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs font-mono leading-relaxed resize-y min-h-[220px] text-slate-800 focus:bg-white transition-colors shadow-inner"
                        />
                      </div>

                      {/* Action options side-by-side */}
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-3 border-t border-slate-100 items-end">
                        
                        {/* Suggest edits and regenerate */}
                        <div className="md:col-span-7 space-y-2">
                          <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                            Enter rewrite suggestions for the AI:
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={feedback}
                              onChange={(e) => setFeedback(e.target.value)}
                              placeholder="e.g., Make it more urgent / add landmark references"
                              disabled={isRegenerating || isDispatching}
                              className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 text-xs text-slate-900 font-medium"
                            />
                            <button
                              type="button"
                              onClick={handleRequestRegeneration}
                              disabled={isRegenerating || isDispatching || !feedback}
                              className={`px-3.5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center space-x-1 transition-all cursor-pointer ${
                                !feedback || isRegenerating || isDispatching
                                  ? "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
                                  : "bg-slate-900 hover:bg-slate-950 text-white shadow-xs"
                              }`}
                            >
                              {isRegenerating ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <span>🔄</span>
                              )}
                              <span>Request Regeneration</span>
                            </button>
                          </div>
                          {isRegenerating && (
                            <p className="text-[10px] text-indigo-600 font-semibold animate-pulse mt-1">
                              🔄 Suggestion applied! (Note: Refreshing graph stream to pull updated model output text layout)
                            </p>
                          )}
                        </div>

                        {/* Dispatch Button */}
                        <div className="md:col-span-5">
                          <button
                            type="button"
                            onClick={handleApproveAndDispatch}
                            disabled={isDispatching || isRegenerating}
                            className={`w-full py-2.5 px-4 rounded-xl text-white font-black text-xs uppercase tracking-wider shadow-md flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                              isDispatching
                                ? "bg-slate-400 cursor-not-allowed"
                                : "bg-emerald-600 hover:bg-emerald-700 active:scale-98"
                            }`}
                            id="approve-dispatch-btn"
                          >
                            {isDispatching ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                <span>Dispatching...</span>
                              </>
                            ) : (
                              <>
                                <span>✔️</span>
                                <span>Approve & Dispatch Email</span>
                              </>
                            )}
                          </button>
                        </div>

                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="ledger-view"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-indigo-600"></div>
              
              {/* Ledger Header */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-slate-100 mb-6 gap-4">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900 flex items-center space-x-2">
                    <Database className="h-5 w-5 text-indigo-600 animate-pulse" />
                    <span>Complaint Dispatch Ledger</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 font-semibold">
                    System record of authorized, routed, and simulated citizen complaints
                  </p>
                </div>
                
                <div className="flex items-center space-x-3 shrink-none">
                  <button
                    onClick={fetchIssues}
                    disabled={isLedgerLoading}
                    className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors cursor-pointer border border-slate-200"
                    title="Refresh list"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLedgerLoading ? "animate-spin" : ""}`} />
                  </button>
                  {issuesList.length > 0 && (
                    <button
                      onClick={handleResetLedger}
                      className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      Reset Ledger Data
                    </button>
                  )}
                </div>
              </div>

              {/* Table list */}
              {isLedgerLoading && issuesList.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center">
                  <Loader2 className="h-8 w-8 text-indigo-600 animate-spin" />
                  <p className="text-sm text-slate-500 mt-3 font-semibold">Retrieving dispatcher registers...</p>
                </div>
              ) : issuesList.length === 0 ? (
                <div className="py-20 flex flex-col items-center justify-center text-center">
                  <div className="p-4 bg-slate-50 rounded-full mb-4 border border-slate-100">
                    <Inbox className="h-10 w-10 text-slate-400" />
                  </div>
                  <h3 className="text-base font-bold text-slate-700">No Complaints Logged</h3>
                  <p className="text-xs text-slate-400 mt-1 font-medium max-w-xs">
                    File an incident on the Submit tab to trigger the automatic department dispatch graph.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/50 text-slate-500 text-xs font-bold uppercase tracking-wider">
                        <th className="py-4 px-4 rounded-l-lg">Incident details</th>
                        <th className="py-4 px-4">Category</th>
                        <th className="py-4 px-4">Location</th>
                        <th className="py-4 px-4">Assigned division</th>
                        <th className="py-4 px-4">Timestamp</th>
                        <th className="py-4 px-4 rounded-r-lg">Pipeline status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm font-semibold text-slate-700">
                      {issuesList.map((issue) => (
                        <tr key={issue.issue_id} className="hover:bg-slate-50/40 transition-colors">
                          <td className="py-4 px-4">
                            <div className="flex items-center space-x-3.5">
                              {/* Photo Thumbnail */}
                              <div className="h-12 w-12 rounded-lg bg-slate-950 overflow-hidden border border-slate-200 flex items-center justify-center shrink-none shadow-xs">
                                <img
                                  src={issue.image_url}
                                  alt={issue.issue_type}
                                  className="h-full w-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div>
                                <p className="font-extrabold text-slate-950 text-xs max-w-[160px] truncate">{issue.issue_id}</p>
                                <p className="text-xs text-slate-400 font-medium mt-0.5 max-w-[160px] truncate">{issue.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <span className="bg-slate-100 text-slate-800 text-[11px] px-2.5 py-0.5 rounded-md font-bold uppercase tracking-wide border border-slate-200">
                              {issue.issue_type}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-slate-600 text-xs max-w-[180px] truncate">
                            {issue.location}
                          </td>
                          <td className="py-4 px-4">
                            <div>
                              <p className="text-slate-900 text-xs font-bold">{issue.department_id}</p>
                              <p className="text-[10px] text-slate-400 font-medium mt-0.5">{issue.department_email}</p>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-slate-500 text-xs">
                            <div className="flex items-center space-x-1.5 font-medium">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              <span>{new Date(issue.timestamp).toLocaleDateString()}</span>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <span
                              className={`inline-flex items-center space-x-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                                issue.status === "DISPATCHED"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                                  : "bg-blue-50 text-blue-700 border-blue-100"
                              }`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${issue.status === "DISPATCHED" ? "bg-emerald-500 animate-pulse" : "bg-blue-500"}`}></span>
                              <span>{issue.status}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
