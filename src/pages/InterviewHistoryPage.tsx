import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Search, Trash2, Loader2, AlertCircle, Play } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import {
  listUserInterviews,
  deleteInterviewSession,
  formatFirestoreDate,
} from '../lib/firebase';
import type { InterviewSession } from '../types';

export function InterviewHistoryPage() {
  const { user } = useAuth();
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | 'Technical' | 'HR' | 'Mixed'>('All');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user) return;
      setLoading(true);
      try {
        const list = await listUserInterviews(user.uid);
        if (!active) return;
        setInterviews(list);
        const done = list.filter((i) => i.status === 'completed');
        if (done.length >= 2) {
          setCompareA(done[1].id);
          setCompareB(done[0].id);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load interview history.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [user]);

  const handleDelete = async (id: string) => {
    if (!user) return;
    setDeletingId(id);
    setError('');
    try {
      await deleteInterviewSession(user.uid, id);
      setInterviews((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete session.');
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = interviews.filter((item) => {
    const matchesType = typeFilter === 'All' || item.interviewType === typeFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.jobRole.toLowerCase().includes(q) ||
      item.difficulty.toLowerCase().includes(q) ||
      item.mode.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  const completed = interviews.filter((i) => i.status === 'completed');
  const sessionA = completed.find((s) => s.id === compareA);
  const sessionB = completed.find((s) => s.id === compareB);

  const compareChartData =
    sessionA && sessionB
      ? [
          { metric: 'Overall', first: sessionA.overallScore, second: sessionB.overallScore },
          { metric: 'Technical', first: sessionA.technicalScore ?? 0, second: sessionB.technicalScore ?? 0 },
          { metric: 'Problem Solving', first: sessionA.problemSolvingScore ?? 0, second: sessionB.problemSolvingScore ?? 0 },
          { metric: 'Communication', first: sessionA.communicationScore ?? 0, second: sessionB.communicationScore ?? 0 },
          { metric: 'Structure', first: sessionA.structureScore ?? 0, second: sessionB.structureScore ?? 0 },
          { metric: 'Relevance', first: sessionA.relevanceScore ?? 0, second: sessionB.relevanceScore ?? 0 },
        ]
      : [];

  return (
    <AppShell title="Interview History" breadcrumb="InterviewPilot AI / Past Sessions">
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Side-by-side comparison when >= 2 completed sessions exist */}
      {completed.length >= 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Compare Two Interviews
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Track skill delta across any two completed sessions
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Select first interview to compare"
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {completed.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.jobRole} ({formatFirestoreDate(s.createdAt)} · {s.overallScore})
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-400">vs</span>
              <select
                aria-label="Select second interview to compare"
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
              >
                {completed.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.jobRole} ({formatFirestoreDate(s.createdAt)} · {s.overallScore})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compareChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="first"
                  name={sessionA ? `${sessionA.jobRole} (${formatFirestoreDate(sessionA.createdAt)})` : 'Session A'}
                  fill="#94A3B8"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="second"
                  name={sessionB ? `${sessionB.jobRole} (${formatFirestoreDate(sessionB.createdAt)})` : 'Session B'}
                  fill="#4F46E5"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search & Filter Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by role, difficulty, or mode..."
              className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
            {(['All', 'Technical', 'HR', 'Mixed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  typeFilter === tab
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-900 mb-1">
              {interviews.length === 0 ? 'No interview sessions yet' : 'No sessions match your filters'}
            </p>
            <p className="text-xs text-slate-500 mb-5">
              {interviews.length === 0
                ? 'Start your first AI mock interview to save transcripts, rubric evaluations, and charts.'
                : 'Clear your search query or switch the filter tab to see all sessions.'}
            </p>
            {interviews.length === 0 && (
              <Link
                to="/interview/configure"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                <Play className="w-3.5 h-3.5" />
                Start First Interview
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Job Role</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4 text-right">Overall Score</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5 text-xs text-slate-600 whitespace-nowrap">
                      {formatFirestoreDate(item.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{item.jobRole}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {item.interviewType} · {item.difficulty} · {item.mode}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {item.durationMinutes} min
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {item.status === 'completed' ? `${item.overallScore}/100` : 'Incomplete'}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {item.status === 'completed' && (
                          <>
                            <Link
                              to={`/interview/summary/${item.id}`}
                              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                            >
                              Summary
                            </Link>
                            <Link
                              to={`/interview/analysis/${item.id}`}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900"
                            >
                              Details
                            </Link>
                          </>
                        )}
                        <button
                          type="button"
                          aria-label="Delete interview session"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item.id)}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                        >
                          {deletingId === item.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
