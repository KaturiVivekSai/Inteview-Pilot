import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../contexts/AuthContext';

export function DeviceCheckPage() {
  const { pendingConfig, setPendingConfig } = useAuth();
  const navigate = useNavigate();

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const isVideoMode = pendingConfig?.mode === 'Video';
  const [cameraEnabled, setCameraEnabled] = useState(isVideoMode);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'ready' | 'error'>('idle');
  const [micStatus, setMicStatus] = useState<'idle' | 'ready' | 'error'>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [peakDetected, setPeakDetected] = useState(false);
  const [permissionError, setPermissionError] = useState('');

  const stopDevices = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const requestDevices = async () => {
    stopDevices();
    setPermissionError('');
    setPeakDetected(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionError('This browser does not support camera/microphone access. Switch to Text Mode below.');
      setMicStatus('error');
      if (isVideoMode) setCameraStatus('error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: isVideoMode ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
      });
      streamRef.current = stream;

      const audioTracks = stream.getAudioTracks();
      setMicStatus(audioTracks.length > 0 ? 'ready' : 'error');

      if (isVideoMode) {
        const videoTracks = stream.getVideoTracks();
        setCameraStatus(videoTracks.length > 0 ? 'ready' : 'error');
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }

      // Live audio level meter via Web Audio API AnalyserNode
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const poll = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 90) * 100));
        setAudioLevel(normalized);
        if (normalized > 14) {
          setPeakDetected(true);
        }
        rafRef.current = requestAnimationFrame(poll);
      };
      poll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setPermissionError(
        msg.includes('Permission') || msg.includes('NotAllowed')
          ? 'Browser permission was denied. Allow microphone/camera access in your address bar or continue in Text Mode.'
          : 'Could not detect an active microphone or camera device. You can retry or switch to Text Mode.'
      );
      setMicStatus('error');
      if (isVideoMode) setCameraStatus('error');
    }
  };

  useEffect(() => {
    if (!pendingConfig) {
      navigate('/interview/configure', { replace: true });
      return;
    }
    if (pendingConfig.mode === 'Text') {
      navigate('/interview/room', { replace: true });
      return;
    }
    void requestDevices();
    return () => {
      stopDevices();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleCamera = () => {
    const next = !cameraEnabled;
    setCameraEnabled(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const handleEnterRoom = () => {
    stopDevices();
    navigate('/interview/room');
  };

  const handleSwitchToText = () => {
    stopDevices();
    if (pendingConfig) {
      setPendingConfig({ ...pendingConfig, mode: 'Text' });
    }
    navigate('/interview/room');
  };

  return (
    <AppShell
      title="Camera & Microphone Check"
      breadcrumb={`InterviewPilot AI / ${pendingConfig?.mode || 'Audio'} Device Setup`}
      primaryAction={<span />}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Preview Column */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isVideoMode ? 'Live Camera & Audio Preview' : 'Microphone Input Test'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Verify your hardware before entering the AI interview room
              </p>
            </div>
            <button
              type="button"
              onClick={() => void requestDevices()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Re-test Devices
            </button>
          </div>

          {permissionError && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>{permissionError}</span>
            </div>
          )}

          {isVideoMode && (
            <div className="relative aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${cameraEnabled && cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'}`}
              />
              {(!cameraEnabled || cameraStatus !== 'ready') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300">
                  <CameraOff className="w-8 h-8 mb-2" />
                  <p className="text-xs">
                    {cameraStatus === 'error' ? 'Camera unavailable' : 'Camera paused'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Audio Input Meter */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">Microphone Input Activity</span>
              <span className="font-mono text-slate-600 tabular-nums">
                {micEnabled && micStatus === 'ready' ? `${audioLevel}%` : 'Muted / Inactive'}
              </span>
            </div>
            <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-75 rounded-full"
                style={{ width: `${micEnabled && micStatus === 'ready' ? audioLevel : 0}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              {peakDetected
                ? 'Voice signal detected clearly. Your microphone is ready.'
                : 'Speak a test sentence aloud (e.g. "Testing my microphone for InterviewPilot AI") to verify input.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isVideoMode && (
              <button
                type="button"
                onClick={toggleCamera}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                {cameraEnabled ? <Camera className="w-4 h-4 text-indigo-600" /> : <CameraOff className="w-4 h-4 text-slate-400" />}
                {cameraEnabled ? 'Turn Camera Off' : 'Turn Camera On'}
              </button>
            )}
            <button
              type="button"
              onClick={toggleMic}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              {micEnabled ? <Mic className="w-4 h-4 text-indigo-600" /> : <MicOff className="w-4 h-4 text-slate-400" />}
              {micEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
            </button>
          </div>
        </div>

        {/* Checklist & Launch */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Connection & Environment Checklist
            </h3>

            <ul className="space-y-3 text-sm">
              <li className="flex items-center justify-between py-2 border-b border-slate-100">
                <span className="text-slate-700">Microphone Permission</span>
                <span
                  className={`text-xs font-semibold ${
                    micStatus === 'ready' ? 'text-emerald-700' : micStatus === 'error' ? 'text-red-700' : 'text-slate-500'
                  }`}
                >
                  {micStatus === 'ready' ? 'Connected' : micStatus === 'error' ? 'Unavailable' : 'Checking...'}
                </span>
              </li>

              {isVideoMode && (
                <li className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-slate-700">Camera Connection</span>
                  <span
                    className={`text-xs font-semibold ${
                      cameraStatus === 'ready' ? 'text-emerald-700' : cameraStatus === 'error' ? 'text-red-700' : 'text-slate-500'
                    }`}
                  >
                    {cameraStatus === 'ready' ? 'Connected' : cameraStatus === 'error' ? 'Unavailable' : 'Checking...'}
                  </span>
                </li>
              )}

              <li className="flex items-center justify-between py-2">
                <span className="text-slate-700">Audio Signal Detected</span>
                <span className={`text-xs font-semibold ${peakDetected ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {peakDetected ? 'Verified' : 'Speak to test'}
                </span>
              </li>
            </ul>

            {isVideoMode && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs text-slate-600">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                  Framing & Lighting Tips
                </p>
                <p>• Position your camera at eye level with your face and shoulders centered.</p>
                <p>• Keep your primary light source in front of you rather than behind your chair.</p>
                <p>• InterviewPilot AI never evaluates personality, honesty, or emotions from facial appearance.</p>
              </div>
            )}

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                disabled={micStatus !== 'ready'}
                onClick={handleEnterRoom}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50"
              >
                Enter {pendingConfig?.mode} Interview Room
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleSwitchToText}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Switch to Text Mode Instead
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
