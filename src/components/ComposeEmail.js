import React, { useState, useRef } from "react";
import { supabase } from "../services/supabase";
import { showNotification } from "../utils/notifications";

const ComposeEmail = ({ onRecordSaved }) => {
  const [formData, setFormData] = useState({
    from: "",
    to: [],
    subject: "",
    content: "",
    pdfFiles: [],
    pdfFileNames: [],
    subjectHindi: "",
    contentHindi: "",
    sentDate: new Date().toISOString().split("T")[0],
  });

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeFolder, setActiveFolder] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [loading, setLoading] = useState(false);

  const fileInputRef = useRef(null);

  const emailOptions = {
    Principal: ["Principal-1@kkwagh.edu.in"],
    HOD: [
      "dkpatil370123@kkwagh.edu.in",
      "dapagar370123@kkwagh.edu.in",
      "dhruveshpatil7777@gmail.com",
      "nakshatrarao48@gmail.com",
      "pmlokwani370123@kkwagh.edu.in",
      "hagavai370123@kkwagh.edu.in",
      "ranjit.pawar5142@gmail.com",
    ],
    Dean: [
      "Dean-1@kkwagh.edu.in",
      "Dean-2@kkwagh.edu.in",
      "Dean-3@kkwagh.edu.in",
      "Dean-4@kkwagh.edu.in",
      "Dean-5@kkwagh.edu.in",
      "Dean-6@kkwagh.edu.in",
      "Dean-7@kkwagh.edu.in",
    ],
  };

  // --- Input Handlers ---
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleManualEmailInput = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const newEmail = e.target.value.trim().replace(",", "");
      if (newEmail && !formData.to.includes(newEmail)) {
        setFormData((prev) => ({ ...prev, to: [...prev.to, newEmail] }));
      }
      e.target.value = "";
    }
  };

  const addEmail = (email) => {
    if (!formData.to.includes(email)) {
      setFormData((prev) => ({ ...prev, to: [...prev.to, email] }));
    }
  };

  const removeEmail = (email) => {
    setFormData((prev) => ({
      ...prev,
      to: prev.to.filter((e) => e !== email),
    }));
  };

  const toggleDropdown = () => {
    setDropdownOpen((prev) => !prev);
    setActiveFolder(null);
  };

  // --- PDF Upload ---
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    for (let file of files) {
      try {
        if (file.size > 40 * 1024 * 1024) {
          showNotification(`${file.name}: exceeds 40MB`, "error");
          continue;
        }

        const fileName = `${Date.now()}-${file.name}`;
        const { error } = await supabase.storage
          .from("pdfs")
          .upload(fileName, file);

        if (error) throw error;

        setFormData((prev) => ({
          ...prev,
          pdfFiles: [...prev.pdfFiles, file],
          pdfFileNames: [...prev.pdfFileNames, fileName],
        }));

        showNotification(`Uploaded: ${file.name}`, "success");
      } catch (err) {
        console.error("PDF upload error:", err);
        showNotification(`Failed to upload: ${file.name}`, "error");
      }
    }
  };

  // --- Translation (Hindi) ---
  const translateToHindi = async () => {
    if (!formData.subject && !formData.content) {
      showNotification("Enter subject or content to translate", "warning");
      return;
    }
    setTranslating(true);
    const combined = `${formData.subject}\n\n${formData.content}`.trim();

    try {
      const resp = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: combined, target: "hi" }),
      });
      if (resp.ok) {
        const data = await resp.json();
        const parts = (data.translatedText || "").split("\n\n");
        setFormData((prev) => ({
          ...prev,
          subjectHindi: parts[0] || "",
          contentHindi: parts.slice(1).join("\n\n") || "",
        }));
        showNotification("Translated to Hindi successfully!", "success");
        return;
      }
    } catch (err) {
      console.warn("Backend translation failed, falling back:", err);
    }

    // fallback transliteration
    setFormData((prev) => ({
      ...prev,
      subjectHindi: simpleTransliteration(formData.subject || ""),
      contentHindi: simpleTransliteration(formData.content || ""),
    }));
    showNotification("Used fallback transliteration", "info");
    setTranslating(false);
  };

  const simpleTransliteration = (text) => {
    if (!text) return "";
    const map = { hello: "नमस्ते", email: "ईमेल", message: "संदेश" };
    let out = text;
    Object.entries(map).forEach(([k, v]) => {
      const re = new RegExp(`\\b${k}\\b`, "gi");
      out = out.replace(re, v);
    });
    return out === text ? `हिंदी अनुवाद: ${text}` : out;
  };

  // --- Save record in Supabase ---
  const saveEmailRecord = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("email_records")
        .insert([
          {
            from_user: formData.from || "demoxiepaulo@gmail.com",
            to_user: formData.to.join(","),
            subject: formData.subject,
            content: formData.content,
            subject_hindi: formData.subjectHindi,
            content_hindi: formData.contentHindi,
            pdf_filename: formData.pdfFileNames.length
              ? formData.pdfFileNames.join(",")
              : null,
            sent_date: formData.sentDate,
          },
        ])
        .select(); // <-- return inserted row

      if (error) throw error;

      const insertedRow = data[0];
      showNotification("Email record saved!", "success");
      if (onRecordSaved) onRecordSaved(insertedRow);
    } catch (err) {
      console.error("Error saving email record:", err);
      showNotification("Failed to save email record", "error");
    } finally {
      setLoading(false);
    }
  };

  // --- Open Gmail AND Save ---
  const openGmailAndSave = async () => {
    const to = encodeURIComponent(formData.to.join(","));
    const subject = encodeURIComponent(formData.subject || "");
    const bodyText =
      (formData.content || "") +
      (formData.pdfFiles.length
        ? `\n\n[Attach PDFs manually: ${formData.pdfFiles
            .map((f) => f.name)
            .join(", ")}]`
        : "");
    const body = encodeURIComponent(bodyText);
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${subject}&body=${body}&authuser=${encodeURIComponent(
      formData.from || "demoxiepaulo@gmail.com"
    )}`;

    window.open(gmailUrl, "_blank");
    await saveEmailRecord();
  };


  return (
    <div className="page active">
      <h2 className="page-title">Compose Professional Email</h2>
      <div className="card">
        {/* From */}
        <div className="form-group">
          <label>From</label>
          <div className="from-row">
            <input
              type="email"
              name="from"
              value={formData.from}
              onChange={handleInputChange}
              placeholder="Sender email (optional)"
            />
            <div className="from-presets">
              <select
                onChange={(e) => setFormData((p) => ({ ...p, from: e.target.value }))}
                value={formData.from}
              >
                <option value="">Choose preset sender</option>
                <option value="demoxiepaulo@gmail.com">demoxiepaulo@gmail.com</option>
                <option value="Principal-1@kkwagh.edu.in">Principal-1@kkwagh.edu.in</option>
              </select>
            </div>
          </div>
        </div>

        {/* To */}
        <div className="form-group">
          <label>To</label>
          <div className="email-input-container">
            <div className="selected-emails">
              {formData.to.map((email) => (
                <span key={email} className="email-chip">
                  {email}
                  <button type="button" onClick={() => removeEmail(email)}>
                    ×
                  </button>
                </span>
              ))}
              <input
                type="text"
                className="email-input"
                placeholder="Type or select recipient and press Enter or comma..."
                onKeyDown={handleManualEmailInput}
              />
              <button type="button" className="dropdown-btn" onClick={toggleDropdown}>
                ▾
              </button>
            </div>

            {dropdownOpen && (
              <div className="dropdown-menu">
                {!activeFolder ? (
                  Object.keys(emailOptions).map((folder) => (
                    <div key={folder} className="dropdown-item folder" onClick={() => setActiveFolder(folder)}>
                      📁 {folder}
                    </div>
                  ))
                ) : (
                  <>
                    {emailOptions[activeFolder].map((email) => (
                      <div key={email} className="dropdown-item" onClick={() => addEmail(email)}>
                        ✉ {email}
                      </div>
                    ))}
                    <button className="back-btn" onClick={() => setActiveFolder(null)}>← Back</button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Subject */}
        <div className="form-group">
          <label>Subject</label>
          <input
            type="text"
            name="subject"
            value={formData.subject}
            onChange={handleInputChange}
          />
        </div>

        {/* Content */}
        <div className="form-group">
          <label>Content</label>
          <textarea
            name="content"
            value={formData.content}
            onChange={handleInputChange}
            rows={6}
          />
        </div>

        {/* Sent Date */}
        <div className="form-group small">
          <label>Sent Date</label>
          <input
            type="date"
            name="sentDate"
            value={formData.sentDate}
            onChange={handleInputChange}
          />
        </div>

        {/* PDFs */}
        <div className="form-group">
          <label>Upload PDFs (Attach manually in Gmail)</label>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            multiple
            onChange={handleFileUpload}
          />
          {formData.pdfFiles.length > 0 && (
            <ul>
              {formData.pdfFiles.map((file, idx) => (
                <li key={idx}>{file.name}</li>
              ))}
            </ul>
          )}
        </div>

        {/* Buttons */}
        <div className="actions">
          <button onClick={translateToHindi} disabled={translating}>
            {translating ? "Translating..." : "Translate to Hindi"}
          </button>
          <button onClick={openGmailAndSave} disabled={loading}>
            Open in Gmail & Save Record
          </button>
          <button onClick={saveEmailRecord} disabled={loading}>
            Save Record Only
          </button>
        </div>

        {/* Hindi display */}
        {(formData.subjectHindi || formData.contentHindi) && (
          <div className="translated-box">
            {formData.subjectHindi && (
              <div>
                <strong>Translated Subject:</strong> {formData.subjectHindi}
              </div>
            )}
            {formData.contentHindi && (
              <div>
                <strong>Translated Content:</strong>
                <div style={{ whiteSpace: "pre-wrap" }}>
                  {formData.contentHindi}
                </div>
              </div>
            )}
          </div>
        )}

        <style>{`
          .card { padding: 1.25rem; border-radius: 12px; background: #fff; box-shadow: 0 8px 25px rgba(0,0,0,0.06); max-width: 1100px; margin: 0 auto; }
          .page-title { margin-bottom: 0.75rem; font-size: 1.375rem; color: #0f172a; }
          .form-group { margin-bottom: 0.9rem; display: flex; flex-direction: column; }
          label { font-weight: 600; margin-bottom: 0.4rem; color: #0f172a; }
          input[type=text], input[type=email], input[type=date], textarea, select { padding: 0.6rem 0.75rem; border: 1px solid #e6eef8; border-radius: 8px; font-size: 0.95rem; width: 100%; box-sizing: border-box; background: #fbfdff; }
          textarea { resize: vertical; min-height: 120px; }
          .email-input-container { position: relative; }
          .selected-emails { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; border: 1px solid #e6eef8; border-radius: 8px; padding: 8px; background: #fff; }
          .email-chip { background: #e8f4ff; color: #075985; padding: 6px 10px; border-radius: 999px; display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
          .email-chip button { border: none; background: none; color: #034f84; cursor: pointer; font-weight: 700; margin-left: 6px; }
          .email-input { border: none; outline: none; flex: 1; min-width: 140px; padding: 6px; }
          .dropdown-btn { border: none; background: #f1f5f9; cursor: pointer; font-size: 16px; padding: 6px 8px; border-radius: 6px; }
          .dropdown-menu { position: absolute; top: calc(100% + 8px); right: 8px; background: white; border: 1px solid #e6eef8; border-radius: 8px; min-width: 220px; z-index: 60; padding: 6px 0; box-shadow: 0 12px 30px rgba(15,23,42,0.08); }
          .dropdown-item { padding: 9px 12px; cursor: pointer; display: flex; align-items: center; gap: 10px; }
          .dropdown-item:hover { background: #f1f8ff; }
          .back-btn { background: #fafafa; border: none; width: 100%; padding: 8px; cursor: pointer; border-top: 1px solid #eee; }
          .pdf-list { margin: 0.4rem 0 0; padding-left: 1.2rem; }
          .actions { display: flex; gap: 0.75rem; margin-top: 1rem; flex-wrap: wrap; }
          .actions button { cursor: pointer; padding: 0.55rem 0.9rem; border-radius: 8px; border: none; color: #fff; font-weight: 600; }
          .actions .translate { background: #475569; }
          .actions .gmail { background: #0ea5a4; }
          .actions .save { background: #2563eb; }
          .translated-box { margin-top: 1rem; padding: 0.75rem; background: #f1f8ff; border-radius: 8px; color: #0f172a; }
          .from-row { display:flex; gap:8px; align-items:center; }
          .from-presets select { padding: 0.4rem; border-radius:8px; border:1px solid #e6eef8; background: #fbfdff; }
          @media (max-width: 920px) { .card { padding: 1rem; } .actions { flex-direction: column; } .from-row { flex-direction: column; align-items: stretch; } .dropdown-menu { right: 4px; left: 4px; min-width: auto; } }
          @media (max-width: 420px) { .email-chip { font-size: 12px; padding: 5px 8px; } .page-title { font-size: 1.15rem; } }
        `}</style>
      </div>
    </div>
  );
};

export default ComposeEmail;
