import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Video, Mic, MessageSquare, ShieldCheck, FileUp } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { listUserResumes } from '../lib/firebase';
import {
  JOB_ROLES,
  TECHNICAL_TOPICS,
  type InterviewType,
  type DifficultyLevel,
  type DurationOption,
  type InterviewMode,
  type ResumeRecord,
} from '../types';

const DURATIONS: DurationOption[] = [15, 30, 45, 60];
const TYPES: InterviewType[] = ['Technical', 'HR', 'Mixed'];
const DIFFICULTIES: DifficultyLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

export function InterviewConfigurePage() {
  const { user, profile, pendingConfig, setPendingConfig } = useAuth();
  const navigate = useNavigate();

  const [jobRole, setJobRole] = useState<string>(
    pendingConfig?.jobRole || profile?.targetRole || JOB_ROLES[0]
  );
  const [interviewType, setInterviewType] = useState<InterviewType>(
    pendingConfig?.interviewType || 'Technical'
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    pendingConfig?.difficulty || 'Intermediate'
  );
  const [durationMinutes, setDurationMinutes] = useState<DurationOption>(
    pendingConfig?.durationMinutes || 30
  );
  const [mode, setMode] = useState<InterviewMode>(
    pendingConfig?.mode || profile?.preferredMode || 'Text'
  );
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    pendingConfig?.topics?.length
      ? pendingConfig.topics
      : ['Data Structures & Algorithms', 'System Design', 'Resume Projects']
  );
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>(pendingConfig?.resumeId || '');
  const [consentToSaveTranscript, setConsentToSaveTranscript] = useState<boolean>(
    pendingConfig?.consentToSaveTranscript ?? Boolean(profile?.consentAudioVideo)
  );

  useEffect(() => {
    let active = true;
    async function loadResumes() {
      if (!user) return;
      try {
        const list = await listUserResumes(user.uid);
        if (!active) return;
        setResumes(list);
        if (!selectedResumeId && list.length > 0 && !pendingConfig) {
          setSelectedResumeId(list[0].id);
        }
      } catch (err) {
        console.error(err);
      }
    }
    void loadResumes();
    return () => {
      active = false;
    };
  }, [user, pendingConfig, selectedResumeId]);

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenResume = resumes.find((r) => r.id === selectedResumeId);
    const resumeSummary = chosenResume
      ? [
          `Candidate: ${chosenResume.candidateName}`,
          `Languages: ${chosenResume.programmingLanguages.join(', ')}`,
          `Frameworks: ${chosenResume.frameworks.join(', ')}`,
          `Skills: ${chosenResume.skills.slice(0, 15).join(', ')}`,
          `Projects: ${chosenResume.projects.map((p) => `${p.name} (${p.techStack}) - ${p.description}`).join('; ')}`,
          `Internships: ${chosenResume.internships.map((i) => `${i.role} at ${i.company}`).join('; ')}`,
        ]
          .join('\n')
          .slice(0, 1900)
      : '';

    const config = {
      jobRole,
      interviewType,
      difficulty,
      durationMinutes,
      mode,
      topics:
        selectedTopics.length > 0
          ? selectedTopics
          : interviewType === 'HR'
          ? ['Behavioral & STAR']
          : ['Data Structures & Algorithms', 'Object-Oriented Programming'],
      resumeId: chosenResume?.id || '',
      resumeSummary,
      consentToSaveTranscript,
    };

    setPendingConfig(config);
    if (mode === 'Text') {
      navigate('/interview/room');
    } else {
      navigate('/interview/device-check');
    }
  };

  const questionEstimate =
    durationMinutes === 15 ? 4 : durationMinutes === 30 ? 6 : durationMinutes === 45 ? 8 : 10;

  return (
    <AppShell
      title="Interview Configuration"
      breadcrumb="InterviewPilot AI / Configure Session"
      primaryAction={<span />}
    >
      <form onSubmit={handleContinue} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          {/* Core Parameters */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Role & Interview Format
            </h2>

            <div>
              <label htmlFor="cfg-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Job Role
              </label>
              <select
                id="cfg-role"
                value={jobRole}
                onChange={(e) => setJobRole(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {JOB_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">Interview Type</p>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setInterviewType(t)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors ${
                        interviewType === t
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">Starting Difficulty</p>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors ${
                        difficulty === d
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {d.slice(0, 3) === 'Int' ? 'Mid' : d.slice(0, 3) === 'Beg' ? 'Beg' : 'Adv'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">Duration</p>
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {DURATIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`py-2 text-xs font-mono font-medium rounded-md transition-colors tabular-nums ${
                        durationMinutes === mins
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Interview Mode Selection */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
              Interview Mode
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Text mode runs immediately without camera or microphone permissions
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    value: 'Text' as const,
                    title: 'Text Interview',
                    desc: 'Fast written responses + code editor. No mic or camera needed.',
                    icon: MessageSquare,
                  },
                  {
                    value: 'Voice' as const,
                    title: 'Voice Interview',
                    desc: 'Spoken answers with live speech-to-text, WPM, and filler analysis.',
                    icon: Mic,
                  },
                  {
                    value: 'Video' as const,
                    title: 'Video Interview',
                    desc: 'Live camera preview + voice transcription + framing guidance.',
                    icon: Video,
                  },
                ]
              ).map((item) => {
                const Icon = item.icon;
                const active = mode === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setMode(item.value)}
                    className={`text-left p-4 rounded-xl border transition-colors ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 mb-2.5 ${active ? 'text-indigo-600' : 'text-slate-400'}`}
                    />
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            {mode !== 'Text' && (
              <label className="mt-4 flex items-start gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentToSaveTranscript}
                  onChange={(e) => setConsentToSaveTranscript(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">Explicit Transcript Storage Consent:</strong> Save my speech-to-text transcript alongside this session report so I can review wording and communication metrics later. You can delete stored transcripts anytime.
                </span>
              </label>
            )}
          </div>

          {/* Topic Selection */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
              Focus Topics
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Select topics the AI interviewer should prioritize (dynamic follow-ups adapt automatically)
            </p>
            <div className="flex flex-wrap gap-2">
              {TECHNICAL_TOPICS.map((topic) => {
                const active = selectedTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Summary & Resume Column */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-1">
              Attach Resume (Optional)
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Grounds questions in your listed projects, internships, and languages
            </p>

            {resumes.length > 0 ? (
              <select
                aria-label="Choose resume for interview"
                value={selectedResumeId}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 mb-3"
              >
                <option value="">No resume attached</option>
                {resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fileName} ({r.candidateName})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-slate-600 mb-3">
                No analyzed resume found yet. You can start without one or upload first.
              </p>
            )}

            <Link
              to="/resume/upload"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <FileUp className="w-3.5 h-3.5" />
              Upload a new PDF / DOCX resume
            </Link>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Session Summary
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Job Role</dt>
                <dd className="font-medium text-slate-900">{jobRole}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Type & Difficulty</dt>
                <dd className="font-medium text-slate-900">
                  {interviewType} · {difficulty}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Duration</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {durationMinutes} min (~{questionEstimate} turns)
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Mode</dt>
                <dd className="font-medium text-slate-900">{mode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Topics</dt>
                <dd className="font-mono font-medium text-slate-900 tabular-nums">
                  {selectedTopics.length} selected
                </dd>
              </div>
            </dl>

            <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                {mode === 'Text'
                  ? 'No camera or microphone permissions required.'
                  : 'Next step verifies your browser audio/video hardware before starting.'}
              </span>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              {mode === 'Text' ? 'Enter Interview Room' : 'Continue to Device Check'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
