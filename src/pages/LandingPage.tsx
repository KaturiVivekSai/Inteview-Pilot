import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { HERO_IMAGE_PATH, WORKSPACE_IMAGE_PATH } from '../types';

export function LandingPage() {
  const { user, authReady } = useAuth();

  if (authReady && user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F172A] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            InterviewPilot <span className="text-indigo-600">AI</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#scoring" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Scoring Model
            </a>
            <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link to="/login" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Sign In
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to="/register"
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Get Started Free
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-indigo-600 mb-3">
                Practice Smarter. Interview Better. Get Hired.
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] mb-5">
                Mock interviews calibrated to your actual resume and target role
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed mb-8 max-w-xl">
                Upload your PDF or DOCX resume, rehearse technical, coding, and HR rounds across text, voice, or video, and receive rubric-scored feedback with a concrete 7-day study roadmap.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Start Your First Mock Interview
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center px-5 py-3 text-sm font-medium text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 bg-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In to Workspace
                </Link>
              </div>
              <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Built for B.Tech students</span>
                <span aria-hidden="true">·</span>
                <span>Campus placements</span>
                <span aria-hidden="true">·</span>
                <span>Experienced engineers</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Candidate practicing a technical engineering interview at a modern desk workspace"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-Column Structural Strip */}
          <div className="mt-14 pt-10 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">9 Roles</p>
              <p className="text-sm text-slate-600 mt-1">SWE, Full Stack, Java, Python, Data & ML</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">3 Modes</p>
              <p className="text-sm text-slate-600 mt-1">Text chat, live Voice, and Video camera check</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">5-Axis Rubric</p>
              <p className="text-sm text-slate-600 mt-1">Weighted 100-point scoring on every answer</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">Adaptive AI</p>
              <p className="text-sm text-slate-600 mt-1">Context-aware follow-ups & dynamic difficulty</p>
            </div>
          </div>
        </section>

        {/* Core Capabilities Asymmetric Grid */}
        <section id="capabilities" className="bg-[#F8FAFC] border-y border-slate-200 py-20">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-medium text-indigo-600 mb-2">Platform Capabilities</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                Every stage of interview preparation in one structured workspace
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-7">
                <p className="text-xs font-medium text-slate-500 mb-2">01. Resume Intelligence</p>
                <h3 className="font-display text-xl font-semibold text-slate-900 mb-3">
                  Deep PDF & DOCX parsing tied directly to your interview questions
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-5 max-w-2xl">
                  Extract education, programming languages, frameworks, internships, and projects automatically. InterviewPilot AI generates architecture deep-dives on your listed projects and pinpoints concrete ATS improvements before you apply.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">Project Deep-Dives</p>
                    <p className="text-xs text-slate-500 mt-1">Trade-off & scaling questions from your actual repositories</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Skill Verification</p>
                    <p className="text-xs text-slate-500 mt-1">Probing questions on languages and frameworks you list</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Resume Audit</p>
                    <p className="text-xs text-slate-500 mt-1">Actionable edits to quantify technical outcomes</p>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 mb-2">02. Adaptive Interview Engine</p>
                  <h3 className="font-display text-xl font-semibold text-slate-900 mb-3">
                    No static question banks
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Every follow-up responds to what you just said. Demonstrate strong mastery and the difficulty escalates; miss an edge case and the interviewer probes deeper before moving on.
                  </p>
                </div>
                <p className="text-xs text-slate-500 pt-5 mt-5 border-t border-slate-100">
                  Technical · Coding Review · HR STAR Behavioral
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-7">
                <p className="text-xs font-medium text-slate-500 mb-2">03. Coding & Complexity Review</p>
                <h3 className="font-display text-xl font-semibold text-slate-900 mb-3">
                  Integrated code editor with Big-O feedback
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Write solutions in JavaScript, Python, Java, C++, or SQL alongside visible test cases. Receive transparent AI static code review covering edge cases, time complexity, and space complexity.
                </p>
              </div>

              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-7">
                <p className="text-xs font-medium text-slate-500 mb-2">04. Voice, Video & Speech Telemetry</p>
                <h3 className="font-display text-xl font-semibold text-slate-900 mb-3">
                  Objective speech metrics without pseudoscientific guesswork
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed mb-4 max-w-2xl">
                  Test your camera and microphone before entering the room. Measure speaking speed (WPM), filler words, pause count, and transcript clarity—while strictly avoiding unfair personality or emotion inference.
                </p>
                <p className="text-xs text-slate-500">
                  Explicit consent before saving transcripts · Delete any transcript or session anytime
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Transparent Scoring Model Section */}
        <section id="scoring" className="max-w-[1200px] mx-auto px-6 py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5">
              <p className="text-sm font-medium text-indigo-600 mb-2">Structured Evaluation</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 mb-4">
                Every answer scored on a transparent 100-point rubric
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
                Scores are calculated directly from your submitted responses—never randomized. Each question returns strengths, missing concepts, a model suggested answer, and a recommended practice topic.
              </p>
              <ul className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <span>Question-by-question breakdown with side-by-side improved answers</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <span>Category bar charts, radar skill profile, and historical session comparison</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                  <span>Automated 7-day learning roadmap targeting recurring weak subjects</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-7">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-5">
                Answer Evaluation Weighting
              </h3>
              <div className="space-y-5">
                {[
                  { label: 'Technical Knowledge', weight: 30, desc: 'Accuracy, conceptual depth, and role-specific correctness' },
                  { label: 'Problem Solving', weight: 25, desc: 'Reasoning clarity, trade-off analysis, and edge case coverage' },
                  { label: 'Communication Clarity', weight: 20, desc: 'Conciseness, precision, and pacing without filler clutter' },
                  { label: 'Answer Structure', weight: 15, desc: 'Logical decomposition or STAR framing for behavioral questions' },
                  { label: 'Question Relevance', weight: 10, desc: 'Staying focused on what the interviewer actually asked' },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex items-baseline justify-between mb-1.5">
                      <span className="text-sm font-semibold text-slate-900">{item.label}</span>
                      <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums">
                        {item.weight}%
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 rounded-full"
                        style={{ width: `${item.weight * 3}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section id="workflow" className="bg-[#F8FAFC] border-t border-slate-200 py-20">
          <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={WORKSPACE_IMAGE_PATH}
                  alt="Engineering candidate study desk with notebook and laptop"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-indigo-600 mb-2">End-to-End Preparation Loop</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 mb-8">
                From resume upload to measurable interview improvement
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[
                  {
                    step: '01. Upload & Analyze Resume',
                    detail: 'Parse PDF or DOCX resumes to surface skills, projects, and likely technical questions.',
                  },
                  {
                    step: '02. Configure & Check Devices',
                    detail: 'Pick role, difficulty, duration, topics, and verify camera/mic for voice or video mode.',
                  },
                  {
                    step: '03. Run Adaptive Mock Session',
                    detail: 'Answer dynamic technical, coding, and HR questions with real-time follow-ups.',
                  },
                  {
                    step: '04. Review & Follow Roadmap',
                    detail: 'Inspect detailed score breakdowns, compare past sessions, and check off daily goals.',
                  },
                ].map((item) => (
                  <div key={item.step} className="bg-white border border-slate-200 rounded-xl p-5">
                    <h3 className="text-sm font-semibold text-slate-900 mb-1.5">{item.step}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
              <div className="mt-8">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                >
                  Create Free Account
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-display font-semibold text-slate-900">
            InterviewPilot <span className="text-indigo-600">AI</span>
          </div>
          <p>Practice Smarter. Interview Better. Get Hired.</p>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-slate-900">Sign In</Link>
            <Link to="/register" className="hover:text-slate-900">Create Account</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
