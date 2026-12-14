import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Upload,
  FileText,
  Trash2,
  Loader2,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { apiPostFormData, apiPostJson } from '../lib/api';
import {
  listUserResumes,
  saveResumeRecord,
  deleteResumeRecord,
  formatFirestoreDate,
} from '../lib/firebase';
import type { ResumeRecord } from '../types';

type ParsedResumeResponse = Omit<ResumeRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt'];
const MAX_BYTES = 10 * 1024 * 1024;

export function ResumeUploadPage() {
  const { user, emailVerified } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [inputMode, setInputMode] = useState<'file' | 'paste'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [pasteName, setPasteName] = useState('My_Resume.txt');
  const [dragActive, setDragActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      setLoadingList(true);
      try {
        const list = await listUserResumes(user.uid);
        if (active) setResumes(list);
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setLoadingList(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const validateFile = (file: File): string | null => {
    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      return 'Unsupported file format. Please select a PDF, DOCX, or TXT file.';
    }
    if (file.size > MAX_BYTES) {
      return 'File exceeds the 10 MB size limit. Please upload a smaller resume file.';
    }
    if (file.size === 0) {
      return 'The selected file is empty.';
    }
    return null;
  };

  const handleFilePick = (file: File | undefined) => {
    setError('');
    if (!file) return;
    const msg = validateFile(file);
    if (msg) {
      setError(msg);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    handleFilePick(e.dataTransfer.files?.[0]);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');

    if (!emailVerified) {
      setError('Please verify your email address (or sign in with Google) before saving analyzed resumes.');
      return;
    }

    if (inputMode === 'file' && !selectedFile) {
      setError('Please choose a PDF, DOCX, or TXT resume file first.');
      return;
    }
    if (inputMode === 'paste' && rawText.trim().length < 40) {
      setError('Please paste at least 40 characters of your resume text.');
      return;
    }

    setAnalyzing(true);
    try {
      let parsed: ParsedResumeResponse;
      if (inputMode === 'file' && selectedFile) {
        const formData = new FormData();
        formData.append('resume', selectedFile);
        parsed = await apiPostFormData<ParsedResumeResponse>('/api/resume/parse', formData);
      } else {
        parsed = await apiPostJson<ParsedResumeResponse>('/api/resume/parse', {
          rawText: rawText.trim(),
          fileName: pasteName.trim() || 'Pasted_Resume.txt',
        });
      }

      const saved = await saveResumeRecord(user.uid, parsed);
      setResumes((prev) => [saved, ...prev]);
      navigate(`/resume/analysis/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resume parsing failed. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (resumeId: string) => {
    if (!user) return;
    setDeletingId(resumeId);
    try {
      await deleteResumeRecord(user.uid, resumeId);
      setResumes((prev) => prev.filter((r) => r.id !== resumeId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete resume.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AppShell title="Resume Upload" breadcrumb="InterviewPilot AI / Resume Intelligence">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Analyze a Resume with AI
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Extract skills, projects, and tailored technical interview questions
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => {
                  setInputMode('file');
                  setError('');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  inputMode === 'file'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Upload File
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('paste');
                  setError('');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  inputMode === 'paste'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Paste Text
              </button>
            </div>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleAnalyze} className="space-y-5">
            {inputMode === 'file' ? (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={(e) => handleFilePick(e.target.files?.[0])}
                  className="hidden"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
                    dragActive
                      ? 'border-indigo-500 bg-indigo-50/40'
                      : selectedFile
                      ? 'border-emerald-300 bg-emerald-50/30'
                      : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'
                  }`}
                >
                  {selectedFile ? (
                    <div className="space-y-2">
                      <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                      <p className="text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {(selectedFile.size / 1024).toFixed(1)} KB · Click to choose a different file
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Upload className="w-9 h-9 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold text-slate-900">
                        Drop your PDF or DOCX resume here, or click to browse
                      </p>
                      <p className="text-xs text-slate-500">
                        Supported formats: PDF, DOCX, TXT · Maximum 10 MB
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="paste-title" className="block text-xs font-medium text-slate-700 mb-1">
                    Label / File Name
                  </label>
                  <input
                    id="paste-title"
                    type="text"
                    value={pasteName}
                    onChange={(e) => setPasteName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="paste-content" className="block text-xs font-medium text-slate-700 mb-1">
                    Resume Text
                  </label>
                  <textarea
                    id="paste-content"
                    rows={10}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Paste your education, technical skills, projects, internships, certifications, and achievements..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Parsed privately for your account only. Raw files are not shared.
              </p>
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Parsing & Analyzing...
                  </>
                ) : (
                  <>
                    Parse & Generate Insights
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Stored Resumes List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
            Your Analyzed Resumes
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Select any resume to inspect extracted intelligence or attach to an interview
          </p>

          {loadingList ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : resumes.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-lg p-6 text-center">
              <FileText className="w-7 h-7 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900">No resumes uploaded yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Upload your resume on the left to extract skills and project-based questions.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {resumes.map((r) => (
                <div key={r.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/resume/analysis/${r.id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-indigo-600 truncate block"
                    >
                      {r.fileName}
                    </Link>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {r.candidateName} · {r.skills?.length || 0} skills · ATS{' '}
                      <span className="font-mono tabular-nums">{r.atsReadinessScore}/100</span> ·{' '}
                      {formatFirestoreDate(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      to={`/resume/analysis/${r.id}`}
                      className="px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                    >
                      View
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete ${r.fileName}`}
                      disabled={deletingId === r.id}
                      onClick={() => handleDelete(r.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors"
                    >
                      {deletingId === r.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
