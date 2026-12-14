import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
} from 'recharts';
import { FileSearch, Map, AlertCircle, CheckCircle2, ArrowRight } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import {
  getInterviewSession,
  listInterviewTurns,
  listUserInterviews,
  formatFirestoreDate,
  firestoreTimeToMs,
} from '../lib/firebase';
import type { InterviewSession, InterviewTurn } from '../types';

export function InterviewSummaryPage() {
  const { interviewId } = useParams();
  const { user } = useAuth();

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [allInterviews, setAllInterviews] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user || !interviewId) return;
      setLoading(true);
      setError('');
      try {
        const [sess, turnList, historyList] = await Promise.all([
          getInterviewSession(user.uid, interviewId),
          listInterviewTurns(user.uid, interviewId),
          listUserInterviews(user.uid),
        ]);
        if (!active) return;
        setSession(sess);
        setTurns(turnList);
        setAllInterviews(historyList.filter((i) => i.status === 'completed'));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load interview report.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user, interviewId]);

  const categoryData = session
    ? [
        { category: 'Technical', score: session.technicalScore ?? 0 },
        { category: 'Problem Solving', score: session.problemSolvingScore ?? 0 },
        { category: 'Communication', score: session.communicationScore ?? 0 },
        { category: 'Structure', score: session.structureScore ?? 0 },
        { category: 'Relevance', score: session.relevanceScore ?? 0 },
      ]
    : [];

  const questionTrendData = turns.map((t) => ({
    label: `Q${t.turnIndex}`,
    score: t.overallScore,
    technical: t.technicalKnowledge,
    communication: t.communication,
  }));

  const radarData = categoryData.map((c) => ({
    subject: c.category,
    score: c.score,
    fullMark: 100,
  }));

  const comparisonData = [...allInterviews]
    .sort((a, b) => firestoreTimeToMs(a.createdAt) - firestoreTimeToMs(b.createdAt))
    .slice(-5)
    .map((item, idx) => ({
      name: item.id === session?.id ? 'This Session' : `Prev #${idx + 1}`,
      overall: item.overallScore,
      technical: item.technicalScore ?? 0,
      communication: item.communicationScore ?? 0,
    }));

  return (
    <AppShell
      title="Interview Summary Report"
      breadcrumb={`InterviewPilot AI / Reports / ${session?.jobRole || 'Session'}`}
      primaryAction={
        session ? (
          <Link
            to={`/interview/analysis/${session.id}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap"
          >
            <FileSearch className="w-4 h-4" />
            Detailed Question Analysis
          </Link>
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
          <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          </div>
        </div>
      ) : !session ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-slate-900 mb-2">Interview report not found</p>
          <Link to="/history" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
            Return to Interview History
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Executive Overview */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
              <div className="max-w-3xl">
                <p className="text-xs text-slate-500 mb-1">
                  {session.jobRole} · {session.interviewType} · {session.difficulty} · {session.mode} Mode ·{' '}
                  {formatFirestoreDate(session.createdAt)}
                </p>
                <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
                  Overall Performance Report
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {session.executiveSummary || 'Interview completed and scored across all rubric dimensions.'}
                </p>
              </div>
              <div className="md:text-right shrink-0">
                <p className="text-xs text-slate-500">Overall Score</p>
                <p className="font-mono text-4xl font-bold text-indigo-700 tabular-nums mt-1">
                  {session.overallScore}
                  <span className="text-lg text-slate-400 font-normal">/100</span>
                </p>
                <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                  {session.answeredCount} answered · {session.correctCount ?? 0} strong · {session.partialCount ?? 0} partial
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-6 pt-5 border-t border-slate-100">
              {categoryData.map((c) => (
                <div key={c.category}>
                  <p className="text-xs text-slate-500">{c.category}</p>
                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                    {c.score}/100
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 4 Required Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1. Category-wise Score Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Category-Wise Score Breakdown
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Weighted rubric dimensions for this interview
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Bar dataKey="score" name="Score" fill="#4F46E5" radius={[4, 4, 0, 0]} barSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 2. Question-by-Question Interview Performance Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Interview Performance Trajectory
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Score per question across the session
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={questionTrendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="score" name="Overall" stroke="#4F46E5" strokeWidth={2} />
                    <Line type="monotone" dataKey="technical" name="Technical" stroke="#0EA5E9" strokeWidth={1.5} />
                    <Line type="monotone" dataKey="communication" name="Communication" stroke="#7C3AED" strokeWidth={1.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 3. Skills Radar Chart */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Skills Radar Profile
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Balance across technical depth, reasoning, and delivery
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#CBD5E1" />
                    <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11, fill: '#334155' }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                    <Radar name="Candidate" dataKey="score" stroke="#4F46E5" fill="#4F46E5" fillOpacity={0.22} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* 4. Previous Interview Comparison */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Previous Interview Comparison
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Comparing your recent completed interviews side-by-side
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="overall" name="Overall" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="technical" name="Technical" fill="#0EA5E9" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Speech & Communication Panel (Voice/Video Sessions) */}
          {session.speechSummary && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Voice & Communication Telemetry
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Objective metrics derived from your spoken answers (no personality or emotional inference)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Avg Speaking Speed</p>
                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                    {session.speechSummary.avgWordsPerMinute} WPM
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total Filler Words</p>
                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                    {session.speechSummary.totalFillerWords}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Avg Answer Duration</p>
                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                    {session.speechSummary.avgAnswerDurationSec}s
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Notable Pauses</p>
                  <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums mt-0.5">
                    {session.speechSummary.totalPauses}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 text-xs text-slate-700 leading-relaxed">
                {session.speechSummary.pronunciationAndClarityNote && (
                  <p>
                    <strong className="text-slate-900">Clarity & Pacing:</strong>{' '}
                    {session.speechSummary.pronunciationAndClarityNote}
                  </p>
                )}
                {session.speechSummary.sentenceStructureNote && (
                  <p>
                    <strong className="text-slate-900">Sentence Structure:</strong>{' '}
                    {session.speechSummary.sentenceStructureNote}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Strengths, Weaknesses, Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                Strongest Areas
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {(session.strongestAreas ?? []).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                Weakest Areas
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-700">
                {(session.weakestAreas ?? []).map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                  Actionable Recommendations
                </h3>
                <ol className="space-y-2.5 text-sm text-slate-700">
                  {(session.recommendations ?? []).map((rec, idx) => (
                    <li key={idx} className="flex gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-600 mt-0.5">
                        0{idx + 1}.
                      </span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="pt-5 mt-5 border-t border-slate-100 flex flex-col gap-2">
                <Link
                  to={`/interview/analysis/${session.id}`}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                >
                  Inspect Every Question & Model Answer
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/roadmap"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg"
                >
                  <Map className="w-3.5 h-3.5" />
                  Build Personalized Roadmap
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
