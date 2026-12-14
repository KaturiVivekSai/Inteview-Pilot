import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import { ArrowRight, FileUp, Play, Map as MapIcon, AlertCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import {
  listUserInterviews,
  listUserResumes,
  formatFirestoreDate,
  firestoreTimeToMs,
} from '../lib/firebase';
import type { InterviewSession, ResumeRecord } from '../types';

export function DashboardPage() {
  const { user, profile } = useAuth();
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [resumes, setResumes] = useState<ResumeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      setLoading(true);
      setError('');
      try {
        const [sessionList, resumeList] = await Promise.all([
          listUserInterviews(user.uid),
          listUserResumes(user.uid),
        ]);
        if (!active) return;
        setInterviews(sessionList);
        setResumes(resumeList);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard records.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const completed = interviews.filter((i) => i.status === 'completed');
  const totalInterviews = completed.length;
  const averageScore =
    totalInterviews > 0
      ? Math.round(completed.reduce((sum, s) => sum + (s.overallScore || 0), 0) / totalInterviews)
      : 0;
  const highestScore =
    totalInterviews > 0
      ? Math.max(...completed.map((s) => s.overallScore || 0))
      : 0;
  const avgTechnical =
    totalInterviews > 0
      ? Math.round(completed.reduce((sum, s) => sum + (s.technicalScore || 0), 0) / totalInterviews)
      : 0;
  const avgCommunication =
    totalInterviews > 0
      ? Math.round(completed.reduce((sum, s) => sum + (s.communicationScore || 0), 0) / totalInterviews)
      : 0;
  const avgProblemSolving =
    totalInterviews > 0
      ? Math.round(completed.reduce((sum, s) => sum + (s.problemSolvingScore || 0), 0) / totalInterviews)
      : 0;

  const trendData = [...completed]
    .sort((a, b) => firestoreTimeToMs(a.createdAt) - firestoreTimeToMs(b.createdAt))
    .slice(-10)
    .map((s, idx) => ({
      session: `#${idx + 1}`,
      date: formatFirestoreDate(s.createdAt),
      overall: s.overallScore,
      technical: s.technicalScore ?? 0,
      communication: s.communicationScore ?? 0,
    }));

  const categoryData = [
    { name: 'Technical', score: avgTechnical },
    { name: 'Problem Solving', score: avgProblemSolving },
    { name: 'Communication', score: avgCommunication },
    {
      name: 'Structure',
      score:
        totalInterviews > 0
          ? Math.round(completed.reduce((sum, s) => sum + (s.structureScore || 0), 0) / totalInterviews)
          : 0,
    },
    {
      name: 'Relevance',
      score:
        totalInterviews > 0
          ? Math.round(completed.reduce((sum, s) => sum + (s.relevanceScore || 0), 0) / totalInterviews)
          : 0,
    },
  ];

  // Aggregate recurring weak areas from real stored sessions
  const weakAreaCounts = new Map<string, number>();
  for (const session of completed) {
    for (const area of session.weakestAreas ?? []) {
      weakAreaCounts.set(area, (weakAreaCounts.get(area) ?? 0) + 1);
    }
  }
  const topWeakAreas = [...weakAreaCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([area]) => area);

  const displayName = profile?.displayName || user?.displayName || 'Candidate';

  return (
    <AppShell title="Dashboard" breadcrumb="InterviewPilot AI / Overview">
      {/* Welcome Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Welcome back, {displayName}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Target Role: <span className="font-medium text-slate-900">{profile?.targetRole || 'Software Engineer'}</span>
            {' · '}
            {resumes.length > 0
              ? `${resumes.length} resume${resumes.length === 1 ? '' : 's'} analyzed`
              : 'Upload a resume to personalize questions'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/resume/upload"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileUp className="w-4 h-4 text-slate-500" />
            Upload Resume
          </Link>
          <Link
            to="/interview/configure"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Start New Interview
          </Link>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Metric Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
              <div className="h-3.5 w-24 bg-slate-200 rounded mb-3" />
              <div className="h-8 w-16 bg-slate-200 rounded" />
            </div>
          ))
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Total Interviews</p>
              <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums mt-2">
                {totalInterviews}
              </p>
              <p className="text-xs text-slate-500 mt-1">Completed mock sessions</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Average Score</p>
              <p className="font-mono text-3xl font-semibold text-indigo-700 tabular-nums mt-2">
                {totalInterviews > 0 ? `${averageScore}/100` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">Weighted 5-axis rubric</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Highest Score</p>
              <p className="font-mono text-3xl font-semibold text-emerald-700 tabular-nums mt-2">
                {totalInterviews > 0 ? `${highestScore}/100` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">Personal best session</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">Technical vs Comm</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
                {totalInterviews > 0 ? `${avgTechnical} / ${avgCommunication}` : '—'}
              </p>
              <p className="text-xs text-slate-500 mt-1">Average Tech / Comm score</p>
            </div>
          </>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Improvement Trends
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Overall score progression across completed interviews
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-60 bg-slate-100 rounded-lg animate-pulse" />
          ) : trendData.length === 0 ? (
            <div className="h-60 border border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-medium text-slate-900 mb-1">No completed interviews yet</p>
              <p className="text-xs text-slate-500 max-w-sm mb-4">
                Complete your first AI mock interview to track your score progression across technical and HR rounds.
              </p>
              <Link
                to="/interview/configure"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                Configure First Interview
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="session" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="overall"
                    name="Overall Score"
                    stroke="#4F46E5"
                    strokeWidth={2}
                    fill="url(#scoreFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="technical"
                    name="Technical"
                    stroke="#0EA5E9"
                    strokeWidth={1.5}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Skill Category Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Average performance across rubric dimensions
            </p>
          </div>
          {loading ? (
            <div className="h-60 bg-slate-100 rounded-lg animate-pulse" />
          ) : totalInterviews === 0 ? (
            <div className="h-60 border border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center text-center p-6">
              <p className="text-sm font-medium text-slate-900 mb-1">Awaiting rubric data</p>
              <p className="text-xs text-slate-500">
                Your 5-axis rubric breakdown populates automatically after your first interview.
              </p>
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="score" name="Average Score" fill="#4F46E5" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Recent Activity + Recommended Next Practice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Recent Interview Activity
            </h3>
            <Link to="/history" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              View All History
            </Link>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : interviews.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900 mb-1">No interviews recorded yet</p>
              <p className="text-xs text-slate-500 mb-4">
                Start with a 15-minute Technical or HR practice session to build your baseline.
              </p>
              <Link
                to="/interview/configure"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                Start First Session
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-3 px-6">Role & Type</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4 text-right">Score</th>
                    <th className="py-3 px-6 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {interviews.slice(0, 6).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-6">
                        <p className="font-medium text-slate-900">{item.jobRole}</p>
                        <p className="text-xs text-slate-500">
                          {item.interviewType} · {item.difficulty}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {formatFirestoreDate(item.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {item.mode} · {item.durationMinutes}m
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {item.status === 'completed' ? `${item.overallScore}/100` : 'In Progress'}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        {item.status === 'completed' ? (
                          <Link
                            to={`/interview/summary/${item.id}`}
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                          >
                            View Report
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">Incomplete</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
              Recommended Next Practice
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Based on your stored interview evaluations and resume profile
            </p>

            {topWeakAreas.length > 0 ? (
              <div className="space-y-3 mb-5">
                {topWeakAreas.map((area, idx) => (
                  <div key={area} className="pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                    <p className="text-xs text-slate-500">Priority {idx + 1}</p>
                    <p className="text-sm font-medium text-slate-900 mt-0.5">{area}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3 mb-5 text-sm text-slate-600">
                <p>
                  {resumes.length === 0
                    ? '1. Upload your PDF or DOCX resume to unlock project-specific interview questions.'
                    : `1. Resume "${resumes[0].fileName}" is ready for personalized questioning.`}
                </p>
                <p>2. Run a 15-minute Mixed or Technical baseline interview to identify focus areas.</p>
                <p>3. Generate a 7-day learning roadmap tailored to your weakest topics.</p>
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <Link
              to="/roadmap"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
            >
              <MapIcon className="w-4 h-4" />
              Open Improvement Roadmap
            </Link>
            <Link
              to="/interview/configure"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              Practice Weak Areas Now
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
