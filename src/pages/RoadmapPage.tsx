import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, CheckSquare, Square, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { apiPostJson } from '../lib/api';
import {
  listUserRoadmaps,
  listUserInterviews,
  listInterviewTurns,
  listUserResumes,
  saveLearningRoadmap,
  updateRoadmapProgress,
  formatFirestoreDate,
} from '../lib/firebase';
import type { LearningRoadmap } from '../types';

type GeneratedRoadmapPayload = Omit<
  LearningRoadmap,
  'id' | 'userId' | 'completedGoalIds' | 'createdAt' | 'updatedAt'
>;

export function RoadmapPage() {
  const { user, profile, emailVerified } = useAuth();

  const [roadmap, setRoadmap] = useState<LearningRoadmap | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [revealedHints, setRevealedHints] = useState<Record<number, boolean>>({});
  const [interviewCount, setInterviewCount] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      setLoading(true);
      try {
        const [maps, sessions] = await Promise.all([
          listUserRoadmaps(user.uid),
          listUserInterviews(user.uid),
        ]);
        if (!active) return;
        setRoadmap(maps[0] || null);
        setInterviewCount(sessions.filter((s) => s.status === 'completed').length);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load learning roadmap.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const handleGenerate = async () => {
    if (!user) return;
    if (!emailVerified) {
      setError('Verify your email (or sign in with Google) to generate and save a personalized roadmap.');
      return;
    }

    setGenerating(true);
    setError('');
    try {
      const [sessions, resumes] = await Promise.all([
        listUserInterviews(user.uid),
        listUserResumes(user.uid),
      ]);
      const completed = sessions.filter((s) => s.status === 'completed');

      // Gather actual topic-level weaknesses from up to 5 most recent completed interviews
      const topicAgg = new Map<string, { total: number; count: number }>();
      const recentSubset = completed.slice(0, 5);
      for (const sess of recentSubset) {
        const turns = await listInterviewTurns(user.uid, sess.id);
        for (const t of turns) {
          const key = t.recommendedTopic || t.questionCategory;
          const prev = topicAgg.get(key) || { total: 0, count: 0 };
          topicAgg.set(key, { total: prev.total + t.overallScore, count: prev.count + 1 });
        }
      }

      const weakTopics = [...topicAgg.entries()]
        .map(([topic, stats]) => ({
          topic,
          avgScore: Math.round(stats.total / stats.count),
          occurrences: stats.count,
        }))
        .sort((a, b) => a.avgScore - b.avgScore)
        .slice(0, 8);

      const generated = await apiPostJson<GeneratedRoadmapPayload>('/api/roadmap/generate', {
        targetRole: profile?.targetRole || completed[0]?.jobRole || 'Software Engineer',
        interviews: completed.slice(0, 10).map((s) => ({
          jobRole: s.jobRole,
          overallScore: s.overallScore,
          technicalScore: s.technicalScore,
          problemSolvingScore: s.problemSolvingScore,
          communicationScore: s.communicationScore,
          weakestAreas: s.weakestAreas,
          topics: s.topics,
        })),
        weakTopics,
        resumeSkills: resumes[0]?.skills?.slice(0, 20) ?? [],
      });

      const saved = await saveLearningRoadmap(user.uid, {
        ...generated,
        completedGoalIds: [],
      });
      setRoadmap(saved);
      setInterviewCount(completed.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate roadmap right now.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleGoal = async (goalId: string) => {
    if (!user || !roadmap || !emailVerified) return;
    const exists = roadmap.completedGoalIds.includes(goalId);
    const updated = exists
      ? roadmap.completedGoalIds.filter((id) => id !== goalId)
      : [...roadmap.completedGoalIds, goalId];

    setRoadmap({ ...roadmap, completedGoalIds: updated });
    try {
      await updateRoadmapProgress(user.uid, roadmap.id, updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save progress.');
    }
  };

  const totalGoals = roadmap?.dailyGoals.length || 0;
  const completedCount = roadmap?.completedGoalIds.length || 0;
  const progressPct = totalGoals > 0 ? Math.round((completedCount / totalGoals) * 100) : 0;

  return (
    <AppShell
      title="Personalized Improvement Roadmap"
      breadcrumb="InterviewPilot AI / Learning Plan"
      primaryAction={
        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {roadmap ? 'Regenerate Roadmap' : 'Generate Roadmap'}
        </button>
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
          <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      ) : !roadmap ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
            Build your personalized 7-day study roadmap
          </h2>
          <p className="text-sm text-slate-600 max-w-lg mx-auto mb-6">
            {interviewCount > 0
              ? `Analyze recurring weaknesses across your ${interviewCount} completed interview${interviewCount === 1 ? '' : 's'} to create targeted daily goals, practice questions, and coding challenges.`
              : 'Generate a foundational roadmap for your target role right now, then refresh it after completing mock interviews to lock onto your real weak areas.'}
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-60"
          >
            {generating && <Loader2 className="w-4 h-4 animate-spin" />}
            Generate Personalized Roadmap
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Progress Header */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs text-slate-500 mb-1">
                Target Role: {roadmap.targetRole} · Based on {roadmap.basedOnInterviewCount} interview
                {roadmap.basedOnInterviewCount === 1 ? '' : 's'} · Updated {formatFirestoreDate(roadmap.createdAt)}
              </p>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                7-Day Targeted Preparation Plan
              </h2>
            </div>
            <div className="w-full md:w-64">
              <div className="flex items-baseline justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">Goal Completion</span>
                <span className="font-mono font-semibold text-indigo-700 tabular-nums">
                  {completedCount}/{totalGoals} ({progressPct}%)
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Weak Subject Identification */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
              Weak Subject Identification
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Recurring areas prioritized by impact on upcoming interviews
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {roadmap.weakSubjects.map((ws, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{ws.subject}</h4>
                    <span
                      className={`text-xs font-semibold ${
                        ws.priority === 'High'
                          ? 'text-red-700'
                          : ws.priority === 'Medium'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {ws.priority} Priority
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{ws.diagnosis}</p>
                  <p className="text-xs text-slate-700 pt-1">
                    <strong className="text-slate-900">Focus:</strong> {ws.keyTopics.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Daily Goals Checklist & Revision Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
                Daily Learning Goals
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Check off goals as you complete them—your progress saves automatically
              </p>
              <div className="divide-y divide-slate-100">
                {roadmap.dailyGoals.map((goal) => {
                  const done = roadmap.completedGoalIds.includes(goal.id);
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => toggleGoal(goal.id)}
                      className="w-full text-left py-3.5 first:pt-0 last:pb-0 flex items-start gap-3 hover:bg-slate-50/70 rounded-lg px-2 -mx-2 transition-colors"
                    >
                      {done ? (
                        <CheckSquare className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              done ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {goal.dayLabel}: {goal.title}
                          </span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {goal.subject} · {goal.estimatedMinutes} min
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{goal.actionDetail}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                  Recommended Concepts to Master
                </h3>
                <div className="space-y-4">
                  {roadmap.recommendedConcepts.map((group, idx) => (
                    <div key={idx} className="pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                      <p className="text-sm font-semibold text-slate-900">{group.subject}</p>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {group.concepts.join(' · ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                  Revision Schedule
                </h3>
                <div className="space-y-3">
                  {roadmap.revisionSchedule.map((slot, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-3 text-xs pb-2.5 border-b border-slate-100 last:border-0 last:pb-0">
                      <span className="font-mono font-semibold text-indigo-700 shrink-0">{slot.day}</span>
                      <div className="text-right">
                        <p className="font-semibold text-slate-900">{slot.focusArea}</p>
                        <p className="text-slate-500 mt-0.5">{slot.activity}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Practice Questions & Coding Challenges */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                Targeted Practice Questions
              </h3>
              <div className="divide-y divide-slate-100">
                {roadmap.practiceQuestions.map((pq, idx) => {
                  const open = Boolean(revealedHints[idx]);
                  return (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                      <p className="text-xs text-indigo-700 font-medium mb-1">{pq.topic}</p>
                      <p className="text-sm font-medium text-slate-900 leading-relaxed">{pq.question}</p>
                      <button
                        type="button"
                        onClick={() => setRevealedHints((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-700"
                      >
                        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        {open ? 'Hide Approach Hint' : 'Show Approach Hint'}
                      </button>
                      {open && (
                        <p className="mt-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed">
                          {pq.hint}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                Recommended Coding Challenges
              </h3>
              <div className="divide-y divide-slate-100">
                {roadmap.codingChallenges.map((cc) => (
                  <div key={cc.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                      <h4 className="text-sm font-semibold text-slate-900">{cc.title}</h4>
                      <span className="text-xs text-slate-500">
                        {cc.topic} · {cc.difficulty}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed mb-1.5">{cc.prompt}</p>
                    <p className="font-mono text-xs text-indigo-700">
                      Target Complexity: {cc.targetComplexity}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
