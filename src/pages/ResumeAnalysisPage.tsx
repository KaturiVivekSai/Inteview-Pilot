import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileUp, Play, CheckCircle2, AlertCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { listUserResumes, formatFirestoreDate } from '../lib/firebase';
import type { ResumeRecord } from '../types';

export function ResumeAnalysisPage() {
  const { resumeId } = useParams();
  const { user, setPendingConfig, profile } = useAuth();
  const navigate = useNavigate();

  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>(resumeId || '');
  const [questionTab, setQuestionTab] = useState<'technical' | 'projects' | 'skills'>('technical');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      setLoading(true);
      try {
        const list = await listUserResumes(user.uid);
        if (!active) return;
        setResumes(list);
        if (resumeId && list.some((r) => r.id === resumeId)) {
          setSelectedId(resumeId);
        } else if (list.length > 0) {
          setSelectedId(list[0].id);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load resume analysis.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user, resumeId]);

  const activeResume = resumes.find((r) => r.id === selectedId) || resumes[0] || null;

  const handlePracticeWithResume = () => {
    if (!activeResume) return;
    const digest = [
      `Candidate: ${activeResume.candidateName}`,
      `Skills: ${activeResume.skills.slice(0, 18).join(', ')}`,
      `Languages: ${activeResume.programmingLanguages.join(', ')}`,
      `Frameworks: ${activeResume.frameworks.join(', ')}`,
      `Projects: ${activeResume.projects.map((p) => `${p.name} (${p.techStack})`).join('; ')}`,
    ]
      .join(' | ')
      .slice(0, 1800);

    setPendingConfig({
      jobRole: profile?.targetRole || 'Software Engineer',
      interviewType: 'Mixed',
      difficulty: 'Intermediate',
      durationMinutes: 30,
      mode: profile?.preferredMode || 'Text',
      topics: ['Resume Projects', 'Data Structures & Algorithms', 'System Design'],
      resumeId: activeResume.id,
      resumeSummary: digest,
      consentToSaveTranscript: Boolean(profile?.consentAudioVideo),
    });
    navigate('/interview/configure');
  };

  const activeQuestions =
    questionTab === 'technical'
      ? activeResume?.technicalQuestions ?? []
      : questionTab === 'projects'
      ? activeResume?.projectQuestions ?? []
      : activeResume?.skillQuestions ?? [];

  return (
    <AppShell
      title="Resume Analysis"
      breadcrumb="InterviewPilot AI / Resume Intelligence"
      primaryAction={
        activeResume ? (
          <button
            type="button"
            onClick={handlePracticeWithResume}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            Interview From This Resume
          </button>
        ) : undefined
      }
    >
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : !activeResume ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <FileUp className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-slate-900 mb-1.5">
            No analyzed resume found
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
            Upload your PDF or DOCX resume to inspect extracted technical skills, project breakdowns, ATS recommendations, and personalized mock interview questions.
          </p>
          <Link
            to="/resume/upload"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
          >
            Upload Your Resume
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Header Card with Selector */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                <span>{activeResume.fileName}</span>
                <span aria-hidden="true">·</span>
                <span>Parsed {formatFirestoreDate(activeResume.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span>{activeResume.fileType.toUpperCase()}</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                {activeResume.candidateName}
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
                {activeResume.summary}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end gap-3 shrink-0">
              <div className="text-left md:text-right">
                <p className="text-xs text-slate-500">ATS & Interview Readiness</p>
                <p className="font-mono text-3xl font-bold text-indigo-700 tabular-nums">
                  {activeResume.atsReadinessScore}/100
                </p>
              </div>
              {resumes.length > 1 && (
                <select
                  aria-label="Select analyzed resume"
                  value={activeResume.id}
                  onChange={(e) => {
                    setSelectedId(e.target.value);
                    navigate(`/resume/analysis/${e.target.value}`, { replace: true });
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fileName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Extracted Technical Inventory */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Programming Languages
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeResume.programmingLanguages.length > 0
                  ? activeResume.programmingLanguages.join(' · ')
                  : 'None explicitly listed'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Frameworks & Libraries
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeResume.frameworks.length > 0
                  ? activeResume.frameworks.join(' · ')
                  : 'None explicitly listed'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
                Core Technical Skills
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed">
                {activeResume.skills.length > 0
                  ? activeResume.skills.join(' · ')
                  : 'None explicitly listed'}
              </p>
            </div>
          </div>

          {/* Education, Projects & Internships */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                  Extracted Projects
                </h3>
                {activeResume.projects.length === 0 ? (
                  <p className="text-sm text-slate-500">No projects extracted from this resume.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeResume.projects.map((p, idx) => (
                      <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">{p.name}</h4>
                          <span className="text-xs font-mono text-indigo-700">{p.techStack}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{p.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                  Internship & Work Experience
                </h3>
                {activeResume.internships.length === 0 ? (
                  <p className="text-sm text-slate-500">No internships or work roles extracted.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeResume.internships.map((item, idx) => (
                      <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">
                            {item.role} — {item.company}
                          </h4>
                          <span className="text-xs text-slate-500">{item.duration}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.highlights}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                  Education
                </h3>
                {activeResume.education.length === 0 ? (
                  <p className="text-sm text-slate-500">No education entries detected.</p>
                ) : (
                  <div className="space-y-3">
                    {activeResume.education.map((edu, idx) => (
                      <div key={idx} className="pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                        <p className="text-sm font-semibold text-slate-900">{edu.degree}</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {edu.institution} {edu.year ? `· ${edu.year}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                  Certifications & Achievements
                </h3>
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-1.5">Certifications</p>
                    {activeResume.certifications.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {activeResume.certifications.map((c, idx) => (
                          <li key={idx}>• {c}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">None listed</p>
                    )}
                  </div>
                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-1.5">Achievements</p>
                    {activeResume.achievements.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-slate-700">
                        {activeResume.achievements.map((a, idx) => (
                          <li key={idx}>• {a}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-slate-500">None listed</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Generated Interview Questions + Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Generated Practice Questions
                </h3>
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
                  {(
                    [
                      ['technical', 'Technical'],
                      ['projects', 'Projects'],
                      ['skills', 'Skills'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setQuestionTab(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        questionTab === key
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <ol className="space-y-3.5">
                {activeQuestions.map((q, idx) => (
                  <li key={idx} className="pb-3.5 border-b border-slate-100 last:border-0 last:pb-0 flex gap-3">
                    <span className="font-mono text-xs font-semibold text-indigo-600 mt-0.5 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <p className="text-sm text-slate-800 leading-relaxed">{q}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Resume Improvement Recommendations
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Concrete edits to strengthen technical clarity and recruiter impact
              </p>
              <ul className="space-y-3">
                {activeResume.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
