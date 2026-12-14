import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save, Loader2, CheckCircle2, AlertCircle, ShieldCheck, LogOut } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';
import { updateUserProfile } from '../lib/firebase';
import { JOB_ROLES, type ExperienceLevel, type InterviewMode } from '../types';

const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  'Student / B.Tech',
  'Fresh Graduate',
  '0-2 Years',
  '2-5 Years',
  '5+ Years',
];

const MODES: InterviewMode[] = ['Text', 'Voice', 'Video'];

export function ProfileSettingsPage() {
  const { user, profile, emailVerified, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.displayName || user?.displayName || '');
  const [targetRole, setTargetRole] = useState(profile?.targetRole || JOB_ROLES[0]);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    profile?.experienceLevel || 'Student / B.Tech'
  );
  const [organization, setOrganization] = useState(profile?.organization || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [preferredMode, setPreferredMode] = useState<InterviewMode>(
    profile?.preferredMode || 'Text'
  );
  const [consentAudioVideo, setConsentAudioVideo] = useState<boolean>(
    Boolean(profile?.consentAudioVideo)
  );

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setTargetRole(profile.targetRole || JOB_ROLES[0]);
      setExperienceLevel(profile.experienceLevel || 'Student / B.Tech');
      setOrganization(profile.organization || '');
      setBio(profile.bio || '');
      setPreferredMode(profile.preferredMode || 'Text');
      setConsentAudioVideo(Boolean(profile.consentAudioVideo));
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError('');
    setSavedMsg('');
    if (!emailVerified) {
      setError('Please verify your email address before saving profile changes.');
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        displayName,
        targetRole,
        experienceLevel,
        organization,
        bio,
        preferredMode,
        consentAudioVideo,
      });
      await refreshProfile();
      setSavedMsg('Profile and interview preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="User Profile & Settings"
      breadcrumb="InterviewPilot AI / Account"
      primaryAction={<span />}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Candidate Profile & Defaults
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize default interview role, difficulty context, and recording consent
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {savedMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Account Email
              </label>
              <input
                id="prof-email"
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                Primary Target Job Role
              </label>
              <select
                id="prof-role"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {JOB_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-exp" className="block text-xs font-medium text-slate-700 mb-1.5">
                Experience Stage
              </label>
              <select
                id="prof-exp"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              >
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-org" className="block text-xs font-medium text-slate-700 mb-1.5">
                College / University or Company
              </label>
              <input
                id="prof-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. NIT Warangal / Acme Corp"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-700 mb-1.5">Preferred Interview Mode</p>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreferredMode(m)}
                    className={`py-2 text-xs font-medium rounded-md transition-colors ${
                      preferredMode === m
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="prof-bio" className="block text-xs font-medium text-slate-700 mb-1.5">
              Career Goals / Focus Notes
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              maxLength={600}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. Preparing for upcoming campus placement SDE rounds focusing on DSA, DBMS, and React projects."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            />
          </div>

          <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={consentAudioVideo}
              onChange={(e) => setConsentAudioVideo(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              <strong className="text-slate-900">Default Transcript Consent:</strong> Pre-select permission to save speech-to-text transcripts for Voice and Video interviews. You can override this per session or delete any transcript from Detailed Analysis.
            </span>
          </label>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Changes
            </button>
          </div>
        </form>

        {/* Privacy & Security Card */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="font-display text-base font-semibold">Privacy & Data Isolation</h3>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <li>• All resumes, interview transcripts, scores, and roadmaps are strictly isolated to your authenticated user ID.</li>
              <li>• Camera and microphone access are requested only for Voice/Video interviews and stopped immediately upon completion.</li>
              <li>• Delete individual spoken transcripts from Detailed AI Analysis or delete entire sessions from Interview History.</li>
              <li>• Verification Status: <strong className="text-slate-900">{emailVerified ? 'Verified Account' : 'Pending Email Verification'}</strong></li>
            </ul>
            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out of Account
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
