import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2, Code2, AlertCircle, Loader2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import {
  getInterviewSession,
  listInterviewTurns,
  clearTurnTranscript,
} from '../lib/firebase';
import type { InterviewSession, InterviewTurn } from '../types';

export function DetailedAnalysisPage() {
  const { interviewId } = useParams();
  const { user } = useAuth();

  const [session, setSession] = useState<InterviewSession | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingTranscriptId, setDeletingTranscriptId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user || !interviewId) return;
      setLoading(true);
      try {
        const [sess, turnList] = await Promise.all([
          getInterviewSession(user.uid, interviewId),
          listInterviewTurns(user.uid, interviewId),
        ]);
        if (!active) return;
        setSession(sess);
        setTurns(turnList);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load detailed analysis.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user, interviewId]);

  const handleDeleteTranscript = async (turnId: string) => {
    if (!user || !interviewId) return;
    setDeletingTranscriptId(turnId);
    try {
      await clearTurnTranscript(user.uid, interviewId, turnId);
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId ? { ...t, audioTranscript: '', transcriptDeleted: true } : t
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete transcript.');
    } finally {
      setDeletingTranscriptId(null);
    }
  };

  return (
    <AppShell
      title="Detailed AI Analysis"
      breadcrumb={`InterviewPilot AI / Question-by-Question Review / ${session?.jobRole || ''}`}
      primaryAction={
        interviewId ? (
          <Link
            to={`/interview/summary/${interviewId}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Summary Charts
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
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : turns.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-slate-900 mb-2">No question evaluations found</p>
          <Link to="/history" className="text-sm font-semibold text-indigo-600">
            Return to Interview History
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {turns.map((turn) => (
            <article key={turn.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              {/* Question Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    Question {turn.turnIndex} · {turn.questionCategory} · {turn.questionType} · {turn.difficultyAtTurn}
                  </p>
                  <h2 className="font-display text-lg font-semibold text-slate-900 leading-snug">
                    {turn.question}
                  </h2>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="font-mono text-2xl font-bold text-indigo-700 tabular-nums">
                    {turn.overallScore}/100
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      turn.verdict === 'Correct'
                        ? 'text-emerald-700'
                        : turn.verdict === 'Partially Correct'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {turn.verdict}
                  </p>
                </div>
              </div>

              {/* 5-Axis Weighted Rubric Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                {[
                  { label: 'Technical (30%)', val: turn.technicalKnowledge },
                  { label: 'Problem Solving (25%)', val: turn.problemSolving },
                  { label: 'Communication (20%)', val: turn.communication },
                  { label: 'Structure (15%)', val: turn.answerStructure },
                  { label: 'Relevance (10%)', val: turn.questionRelevance },
                ].map((axis) => (
                  <div key={axis.label}>
                    <p className="text-[11px] text-slate-500">{axis.label}</p>
                    <p className="font-mono text-base font-semibold text-slate-900 tabular-nums mt-0.5">
                      {axis.val}/100
                    </p>
                  </div>
                ))}
              </div>

              {/* Candidate Answer & Evaluation Explanation */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Your Submitted Answer</h3>
                  <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50/70 p-4 rounded-lg border border-slate-100">
                    {turn.candidateAnswer}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-1.5">AI Evaluation Explanation</h3>
                  <p className="text-sm text-slate-700 leading-relaxed mb-3">{turn.explanation}</p>
                  <p className="text-xs text-slate-600">
                    <strong className="text-slate-900">Recommended Practice Topic:</strong> {turn.recommendedTopic}
                  </p>
                </div>
              </div>

              {/* Code Review Block (If Submitted) */}
              {turn.codeSubmission && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-indigo-600" />
                      AI Static Code Review ({turn.codeLanguage || 'Code'})
                    </h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-700">
                      {turn.timeComplexity && <span>Time: {turn.timeComplexity}</span>}
                      {turn.spaceComplexity && <span>Space: {turn.spaceComplexity}</span>}
                    </div>
                  </div>
                  <pre className="p-4 rounded-lg bg-[#0F172A] text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
                    {turn.codeSubmission}
                  </pre>
                  {turn.codeReviewFeedback && (
                    <p className="text-sm text-slate-700 leading-relaxed">{turn.codeReviewFeedback}</p>
                  )}
                </div>
              )}

              {/* Speech Transcript & Privacy Controls */}
              {(turn.speechMetrics || turn.audioTranscript) && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-700">Voice Telemetry & Transcript</h3>
                    {turn.audioTranscript && !turn.transcriptDeleted && (
                      <button
                        type="button"
                        disabled={deletingTranscriptId === turn.id}
                        onClick={() => handleDeleteTranscript(turn.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800"
                      >
                        {deletingTranscriptId === turn.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete Stored Transcript
                      </button>
                    )}
                  </div>
                  {turn.speechMetrics && (
                    <p className="text-xs font-mono text-slate-600 tabular-nums">
                      Pace: {turn.speechMetrics.wordsPerMinute} WPM · Duration: {turn.speechMetrics.durationSeconds}s · Fillers:{' '}
                      {turn.speechMetrics.fillerWordCount} · Pauses: {turn.speechMetrics.pauseCount}
                    </p>
                  )}
                  {turn.transcriptDeleted ? (
                    <p className="text-xs text-slate-500 italic">Audio transcript removed per user privacy control.</p>
                  ) : turn.audioTranscript ? (
                    <p className="text-xs text-slate-600 leading-relaxed">{turn.audioTranscript}</p>
                  ) : null}
                </div>
              )}

              {/* Strengths / Weaknesses / Missing Concepts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-100 text-xs">
                <div>
                  <h4 className="font-semibold text-emerald-800 mb-2">Strengths</h4>
                  <ul className="space-y-1.5 text-slate-700">
                    {turn.strengths.length > 0 ? (
                      turn.strengths.map((s, i) => <li key={i}>• {s}</li>)
                    ) : (
                      <li className="text-slate-400">None highlighted</li>
                    )}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-amber-800 mb-2">Weaknesses</h4>
                  <ul className="space-y-1.5 text-slate-700">
                    {turn.weaknesses.length > 0 ? (
                      turn.weaknesses.map((w, i) => <li key={i}>• {w}</li>)
                    ) : (
                      <li className="text-slate-400">None flagged</li>
                    )}
                  </ul>
                </div>
                <div>
                  <h4 className="font-semibold text-red-800 mb-2">Missing Concepts</h4>
                  <ul className="space-y-1.5 text-slate-700">
                    {turn.missingConcepts.length > 0 ? (
                      turn.missingConcepts.map((m, i) => <li key={i}>• {m}</li>)
                    ) : (
                      <li className="text-slate-400">Key concepts covered</li>
                    )}
                  </ul>
                </div>
              </div>

              {/* Suggested Improved Answer */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-indigo-700 mb-1.5">
                  Suggested Improved Answer
                </h4>
                <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {turn.suggestedAnswer}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
