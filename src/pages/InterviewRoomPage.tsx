import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Camera,
  CameraOff,
  Square,
  Send,
  Volume2,
  VolumeX,
  Code2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Flag,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiPostJson } from '../lib/api';
import {
  createInterviewSession,
  saveInterviewTurn,
  updateInterviewProgress,
  finalizeInterviewSession,
} from '../lib/firebase';
import {
  analyzeSpeechTranscript,
  speakInterviewerText,
  stopInterviewerSpeech,
  createBrowserSpeechRecognition,
  blobToBase64,
  type SpeechRecognitionLike,
} from '../lib/speech';
import {
  INTERVIEWER_AVATAR_PATH,
  type ActiveQuestionState,
  type DifficultyLevel,
  type InterviewTurn,
  type SpeechMetrics,
  type QuestionType,
} from '../types';

interface StartInterviewResponse {
  greeting: string;
  question: string;
  questionCategory: string;
  questionType: QuestionType;
  isCodingQuestion: boolean;
  codingPromptStarter?: string;
  recommendedLanguage?: string;
  codingTestCases?: { input: string; expectedOutput: string }[];
}

interface TurnEvaluationResponse {
  evaluation: {
    overallScore: number;
    technicalKnowledge: number;
    problemSolving: number;
    communication: number;
    answerStructure: number;
    questionRelevance: number;
    verdict: 'Correct' | 'Partially Correct' | 'Needs Improvement';
    explanation: string;
    strengths: string[];
    weaknesses: string[];
    missingConcepts: string[];
    suggestedAnswer: string;
    recommendedTopic: string;
    codeReviewFeedback: string;
    timeComplexity: string;
    spaceComplexity: string;
    speechClarityNote: string;
    speechStructureNote: string;
  };
  isComplete: boolean;
  interviewerTransition: string;
  nextDifficulty: DifficultyLevel;
  nextQuestion: string;
  nextQuestionCategory: string;
  nextQuestionType: QuestionType;
  isCodingQuestion: boolean;
  codingPromptStarter?: string;
  recommendedLanguage?: string;
  codingTestCases?: { input: string; expectedOutput: string }[];
}

interface FinalReportResponse {
  executiveSummary: string;
  strongestAreas: string[];
  weakestAreas: string[];
  recommendations: string[];
  pronunciationAndClarityNote: string;
  sentenceStructureNote: string;
}

const LANGUAGES = ['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'SQL'];

export function InterviewRoomPage() {
  const { user, profile, pendingConfig, emailVerified } = useAuth();
  const navigate = useNavigate();

  const config = pendingConfig;
  const totalQuestions =
    config?.durationMinutes === 15
      ? 4
      : config?.durationMinutes === 30
      ? 6
      : config?.durationMinutes === 45
      ? 8
      : 10;

  const [sessionId, setSessionId] = useState<string>('');
  const [initializing, setInitializing] = useState(true);
  const [error, setError] = useState('');
  const [greeting, setGreeting] = useState('');
  const [interviewerNote, setInterviewerNote] = useState('');
  const [currentDifficulty, setCurrentDifficulty] = useState<DifficultyLevel>(
    config?.difficulty || 'Intermediate'
  );
  const [activeQuestion, setActiveQuestion] = useState<ActiveQuestionState | null>(null);
  const [turns, setTurns] = useState<InterviewTurn[]>([]);

  // Answer & Coding State
  const [answerText, setAnswerText] = useState('');
  const [showCodeEditor, setShowCodeEditor] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState('JavaScript');
  const [codeText, setCodeText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  // Timer & TTS
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [ttsEnabled, setTtsEnabled] = useState(config?.mode !== 'Text');

  // Camera & Microphone / Speech State
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const speechStartRef = useRef<number>(0);
  const lastTranscriptTimeRef = useRef<number>(0);
  const pauseCountRef = useRef<number>(0);

  const [cameraOn, setCameraOn] = useState(config?.mode === 'Video');
  const [micMuted, setMicMuted] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const [lastSpeechMetrics, setLastSpeechMetrics] = useState<SpeechMetrics | null>(null);

  const cleanupMedia = () => {
    stopInterviewerSpeech();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  // Start interview session & media streams on mount
  useEffect(() => {
    if (!config || !user) {
      navigate('/interview/configure', { replace: true });
      return;
    }

    let cancelled = false;

    async function boot() {
      if (!config || !user) return;
      setInitializing(true);
      setError('');

      try {
        // Only request camera/mic when mode requires them
        if (config.mode === 'Voice' || config.mode === 'Video') {
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: config.mode === 'Video' ? { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' } : false,
            });
            if (cancelled) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            mediaStreamRef.current = stream;
            if (config.mode === 'Video' && videoRef.current) {
              videoRef.current.srcObject = stream;
            }
          } catch {
            // Allow continuing even if hardware fails mid-transition
            setError('Camera or microphone stream unavailable. You can still type answers directly below.');
          }
        }

        // Create Firestore interview session record if email verified
        let createdSessionId = `local_${Date.now()}`;
        if (emailVerified) {
          const created = await createInterviewSession(user.uid, {
            jobRole: config.jobRole,
            interviewType: config.interviewType,
            difficulty: config.difficulty,
            durationMinutes: config.durationMinutes,
            mode: config.mode,
            topics: config.topics,
            resumeId: config.resumeId || '',
            resumeSummary: config.resumeSummary || '',
            status: 'in_progress',
            consentToSaveTranscript: config.consentToSaveTranscript,
            totalQuestions,
            answeredCount: 0,
            overallScore: 0,
          });
          createdSessionId = created.id;
        }

        const startRes = await apiPostJson<StartInterviewResponse>('/api/interview/start', {
          jobRole: config.jobRole,
          interviewType: config.interviewType,
          difficulty: config.difficulty,
          durationMinutes: config.durationMinutes,
          mode: config.mode,
          topics: config.topics,
          resumeContext: config.resumeSummary,
          candidateName: profile?.displayName || user.displayName || 'Candidate',
        });

        if (cancelled) return;
        setSessionId(createdSessionId);
        setGreeting(startRes.greeting);
        setActiveQuestion({
          question: startRes.question,
          questionCategory: startRes.questionCategory,
          questionType: startRes.questionType,
          difficulty: config.difficulty,
          isCodingQuestion: startRes.isCodingQuestion,
          codingPromptStarter: startRes.codingPromptStarter,
          codingTestCases: startRes.codingTestCases,
          recommendedLanguage: startRes.recommendedLanguage,
        });

        if (startRes.isCodingQuestion) {
          setShowCodeEditor(true);
          if (startRes.recommendedLanguage && LANGUAGES.includes(startRes.recommendedLanguage)) {
            setCodeLanguage(startRes.recommendedLanguage);
          }
          if (startRes.codingPromptStarter) {
            setCodeText(startRes.codingPromptStarter);
          }
        }

        if (config.mode !== 'Text') {
          void speakInterviewerText(`${startRes.greeting} ${startRes.question}`, true);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to initialize AI interview.');
        }
      } finally {
        if (!cancelled) setInitializing(false);
      }
    }

    void boot();
    return () => {
      cancelled = true;
      cleanupMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach video element when initializing completes
  useEffect(() => {
    if (!initializing && config?.mode === 'Video' && videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [initializing, config?.mode]);

  // Live session timer
  useEffect(() => {
    if (initializing || finalizing) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [initializing, finalizing]);

  const toggleCamera = () => {
    const next = !cameraOn;
    setCameraOn(next);
    mediaStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleMicMute = () => {
    const next = !micMuted;
    setMicMuted(next);
    mediaStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const startVoiceRecording = () => {
    stopInterviewerSpeech();
    setError('');
    speechStartRef.current = Date.now();
    lastTranscriptTimeRef.current = Date.now();
    pauseCountRef.current = 0;
    setLastSpeechMetrics(null);

    const recognition = createBrowserSpeechRecognition();
    if (recognition) {
      const baseText = answerText.trim() ? `${answerText.trim()} ` : '';
      recognition.onresult = (ev) => {
        const now = Date.now();
        if (now - lastTranscriptTimeRef.current > 2600) {
          pauseCountRef.current += 1;
        }
        lastTranscriptTimeRef.current = now;
        let combined = '';
        for (let i = 0; i < ev.results.length; i++) {
          combined += ev.results[i][0].transcript;
        }
        setAnswerText((baseText + combined).trim());
      };
      recognition.onerror = () => {
        // Fall through smoothly if browser speech API stops
      };
      recognition.onend = () => {
        setIsRecording(false);
      };
      recognitionRef.current = recognition;
      try {
        recognition.start();
        setIsRecording(true);
        return;
      } catch {
        // Fall back to MediaRecorder + Gemini Transcribe
      }
    }

    // Fallback: record audio via MediaRecorder and transcribe via /api/speech/transcribe
    if (mediaStreamRef.current) {
      try {
        const audioStream = new MediaStream(mediaStreamRef.current.getAudioTracks());
        const recorder = new MediaRecorder(audioStream);
        recordedChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const durationSec = Math.max(1, (Date.now() - speechStartRef.current) / 1000);
          if (blob.size > 200) {
            setTranscribingAudio(true);
            try {
              const base64 = await blobToBase64(blob);
              const res = await apiPostJson<{ transcript: string }>('/api/speech/transcribe', {
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
              });
              if (res.transcript) {
                const updated = answerText.trim()
                  ? `${answerText.trim()} ${res.transcript}`
                  : res.transcript;
                setAnswerText(updated);
                setLastSpeechMetrics(analyzeSpeechTranscript(updated, durationSec, pauseCountRef.current));
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Audio transcription failed.');
            } finally {
              setTranscribingAudio(false);
            }
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsRecording(true);
      } catch {
        setError('Unable to start audio recording in this browser. You can type your response below.');
      }
    }
  };

  const stopVoiceRecording = () => {
    setIsRecording(false);
    const durationSec = Math.max(1, (Date.now() - speechStartRef.current) / 1000);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setLastSpeechMetrics(analyzeSpeechTranscript(answerText, durationSec, pauseCountRef.current));
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const completeAndSaveInterview = async (completedTurns: InterviewTurn[]) => {
    if (!user || !config) return;
    setFinalizing(true);
    cleanupMedia();

    try {
      const count = completedTurns.length;
      const avg = (fn: (t: InterviewTurn) => number) =>
        count > 0 ? Math.round(completedTurns.reduce((s, t) => s + fn(t), 0) / count) : 0;

      const overallScore = avg((t) => t.overallScore);
      const technicalScore = avg((t) => t.technicalKnowledge);
      const problemSolvingScore = avg((t) => t.problemSolving);
      const communicationScore = avg((t) => t.communication);
      const structureScore = avg((t) => t.answerStructure);
      const relevanceScore = avg((t) => t.questionRelevance);
      const correctCount = completedTurns.filter((t) => t.verdict === 'Correct').length;
      const partialCount = completedTurns.filter((t) => t.verdict === 'Partially Correct').length;

      const speechTurns = completedTurns.filter((t) => t.speechMetrics && t.speechMetrics.wordCount > 0);
      const computedSpeechSummary =
        speechTurns.length > 0
          ? {
              avgWordsPerMinute: Math.round(
                speechTurns.reduce((s, t) => s + (t.speechMetrics?.wordsPerMinute ?? 0), 0) / speechTurns.length
              ),
              totalFillerWords: speechTurns.reduce((s, t) => s + (t.speechMetrics?.fillerWordCount ?? 0), 0),
              avgAnswerDurationSec: Math.round(
                speechTurns.reduce((s, t) => s + (t.speechMetrics?.durationSeconds ?? 0), 0) / speechTurns.length
              ),
              totalPauses: speechTurns.reduce((s, t) => s + (t.speechMetrics?.pauseCount ?? 0), 0),
            }
          : undefined;

      const report = await apiPostJson<FinalReportResponse>('/api/interview/report', {
        jobRole: config.jobRole,
        interviewType: config.interviewType,
        difficulty: currentDifficulty,
        mode: config.mode,
        turns: completedTurns.map((t) => ({
          question: t.question,
          questionCategory: t.questionCategory,
          overallScore: t.overallScore,
          verdict: t.verdict,
          strengths: t.strengths,
          weaknesses: t.weaknesses,
          recommendedTopic: t.recommendedTopic,
        })),
        speechSummary: computedSpeechSummary,
      });

      if (emailVerified && sessionId && !sessionId.startsWith('local_')) {
        await finalizeInterviewSession(user.uid, sessionId, {
          answeredCount: count,
          correctCount,
          partialCount,
          overallScore,
          technicalScore,
          problemSolvingScore,
          communicationScore,
          structureScore,
          relevanceScore,
          strongestAreas: report.strongestAreas,
          weakestAreas: report.weakestAreas,
          recommendations: report.recommendations,
          executiveSummary: report.executiveSummary,
          elapsedSeconds,
          speechSummary: computedSpeechSummary
            ? {
                ...computedSpeechSummary,
                pronunciationAndClarityNote: report.pronunciationAndClarityNote,
                sentenceStructureNote: report.sentenceStructureNote,
                videoEnvironmentNote:
                  config.mode === 'Video'
                    ? 'Keep camera centered at eye level with balanced front lighting for clear visibility.'
                    : '',
              }
            : undefined,
        });
        navigate(`/interview/summary/${sessionId}`);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to finalize interview report.');
      setFinalizing(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!config || !user || !activeQuestion) return;
    if (isRecording) {
      stopVoiceRecording();
    }
    const finalAnswer = answerText.trim();
    const finalCode = showCodeEditor ? codeText.trim() : '';

    if (!finalAnswer && !finalCode) {
      setError('Please enter your answer or submit code before continuing.');
      return;
    }

    setSubmitting(true);
    setError('');
    stopInterviewerSpeech();

    const turnNumber = turns.length + 1;
    const speechTelemetry: SpeechMetrics | undefined =
      config.mode !== 'Text'
        ? lastSpeechMetrics ||
          analyzeSpeechTranscript(
            finalAnswer,
            Math.max(10, Math.round(finalAnswer.split(/\s+/).length / 2.2)),
            0
          )
        : undefined;

    try {
      const res = await apiPostJson<TurnEvaluationResponse>('/api/interview/turn', {
        config: {
          jobRole: config.jobRole,
          interviewType: config.interviewType,
          difficulty: currentDifficulty,
          mode: config.mode,
          topics: config.topics,
        },
        resumeContext: config.resumeSummary,
        history: turns.map((t) => ({
          question: t.question,
          answer: t.candidateAnswer,
          score: t.overallScore,
          category: t.questionCategory,
        })),
        currentQuestion: activeQuestion.question,
        currentQuestionCategory: activeQuestion.questionCategory,
        currentQuestionType: activeQuestion.questionType,
        currentDifficulty: activeQuestion.difficulty,
        candidateAnswer: finalAnswer || '(Code submission provided)',
        codeSubmission: finalCode,
        codeLanguage,
        speechMetrics: speechTelemetry,
        turnIndex: turnNumber,
        totalQuestions,
      });

      const ev = res.evaluation;
      const mergedSpeechMetrics: SpeechMetrics | undefined = speechTelemetry
        ? {
            ...speechTelemetry,
            clarityNote: ev.speechClarityNote || speechTelemetry.clarityNote,
            structureNote: ev.speechStructureNote || '',
          }
        : undefined;

      const turnPayload: Omit<InterviewTurn, 'id' | 'userId' | 'interviewId' | 'createdAt' | 'updatedAt'> = {
        turnIndex: turnNumber,
        question: activeQuestion.question,
        questionCategory: activeQuestion.questionCategory,
        questionType: activeQuestion.questionType,
        difficultyAtTurn: activeQuestion.difficulty,
        candidateAnswer: finalAnswer || '(Code submission provided)',
        codeSubmission: finalCode || undefined,
        codeLanguage: finalCode ? codeLanguage : undefined,
        codeReviewFeedback: ev.codeReviewFeedback || undefined,
        timeComplexity: ev.timeComplexity || undefined,
        spaceComplexity: ev.spaceComplexity || undefined,
        audioTranscript: config.mode !== 'Text' && config.consentToSaveTranscript ? finalAnswer : '',
        transcriptDeleted: config.mode !== 'Text' && !config.consentToSaveTranscript,
        speechMetrics: mergedSpeechMetrics,
        overallScore: ev.overallScore,
        technicalKnowledge: ev.technicalKnowledge,
        problemSolving: ev.problemSolving,
        communication: ev.communication,
        answerStructure: ev.answerStructure,
        questionRelevance: ev.questionRelevance,
        verdict: ev.verdict,
        explanation: ev.explanation,
        strengths: ev.strengths,
        weaknesses: ev.weaknesses,
        missingConcepts: ev.missingConcepts,
        suggestedAnswer: ev.suggestedAnswer,
        recommendedTopic: ev.recommendedTopic,
      };

      let savedTurn: InterviewTurn;
      if (emailVerified && sessionId && !sessionId.startsWith('local_')) {
        savedTurn = await saveInterviewTurn(user.uid, sessionId, turnPayload);
      } else {
        savedTurn = { ...turnPayload, id: `local_t_${turnNumber}`, userId: user.uid, interviewId: sessionId };
      }

      const nextTurns = [...turns, savedTurn];
      setTurns(nextTurns);

      // Update running session stats in Firestore
      if (emailVerified && sessionId && !sessionId.startsWith('local_')) {
        const avg = (fn: (t: InterviewTurn) => number) =>
          Math.round(nextTurns.reduce((s, t) => s + fn(t), 0) / nextTurns.length);
        await updateInterviewProgress(user.uid, sessionId, {
          answeredCount: nextTurns.length,
          correctCount: nextTurns.filter((t) => t.verdict === 'Correct').length,
          partialCount: nextTurns.filter((t) => t.verdict === 'Partially Correct').length,
          difficulty: res.nextDifficulty,
          overallScore: avg((t) => t.overallScore),
          technicalScore: avg((t) => t.technicalKnowledge),
          problemSolvingScore: avg((t) => t.problemSolving),
          communicationScore: avg((t) => t.communication),
          structureScore: avg((t) => t.answerStructure),
          relevanceScore: avg((t) => t.questionRelevance),
          elapsedSeconds,
        });
      }

      setAnswerText('');
      setCodeText('');
      setLastSpeechMetrics(null);
      setCurrentDifficulty(res.nextDifficulty);
      setInterviewerNote(res.interviewerTransition);

      if (res.isComplete || !res.nextQuestion) {
        await completeAndSaveInterview(nextTurns);
        return;
      }

      setActiveQuestion({
        question: res.nextQuestion,
        questionCategory: res.nextQuestionCategory,
        questionType: res.nextQuestionType,
        difficulty: res.nextDifficulty,
        isCodingQuestion: res.isCodingQuestion,
        codingPromptStarter: res.codingPromptStarter,
        codingTestCases: res.codingTestCases,
        recommendedLanguage: res.recommendedLanguage,
        interviewerLeadIn: res.interviewerTransition,
      });

      if (res.isCodingQuestion) {
        setShowCodeEditor(true);
        if (res.recommendedLanguage && LANGUAGES.includes(res.recommendedLanguage)) {
          setCodeLanguage(res.recommendedLanguage);
        }
        setCodeText(res.codingPromptStarter || '');
      } else {
        setShowCodeEditor(false);
      }

      if (ttsEnabled) {
        void speakInterviewerText(`${res.interviewerTransition} ${res.nextQuestion}`, true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate your answer. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  if (!config) return null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Focused Interview Room Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            InterviewPilot <span className="text-indigo-600">AI</span>
          </span>
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 truncate">
            <span className="font-medium text-slate-800">{config.jobRole}</span>
            <span aria-hidden="true">·</span>
            <span>{config.interviewType}</span>
            <span aria-hidden="true">·</span>
            <span>{currentDifficulty}</span>
            <span aria-hidden="true">·</span>
            <span>{config.mode} Mode</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
            Q {Math.min(turns.length + 1, totalQuestions)}/{totalQuestions}
          </span>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {formatTimer(elapsedSeconds)} / {config.durationMinutes}:00
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) stopInterviewerSpeech();
            }}
            aria-label={ttsEnabled ? 'Mute AI voice' : 'Enable AI voice'}
            className="p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4 text-indigo-600" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            disabled={finalizing || submitting}
            onClick={() => {
              if (turns.length === 0) {
                cleanupMedia();
                navigate('/dashboard');
              } else {
                void completeAndSaveInterview(turns);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg whitespace-nowrap"
          >
            <Flag className="w-3.5 h-3.5" />
            {turns.length === 0 ? 'Exit' : 'Finish & Report'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto p-4 sm:p-6">
        {initializing ? (
          <div className="max-w-xl mx-auto mt-20 bg-white border border-slate-200 rounded-xl p-10 text-center">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-4" />
            <h2 className="font-display text-lg font-semibold text-slate-900 mb-1">
              Preparing your AI interviewer
            </h2>
            <p className="text-sm text-slate-600">
              Reviewing your configuration{config.resumeId ? ' and uploaded resume' : ''} to tailor your opening question...
            </p>
          </div>
        ) : finalizing ? (
          <div className="max-w-xl mx-auto mt-20 bg-white border border-slate-200 rounded-xl p-10 text-center">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-4" />
            <h2 className="font-display text-lg font-semibold text-slate-900 mb-1">
              Generating your performance report
            </h2>
            <p className="text-sm text-slate-600">
              Synthesizing rubric scores, strengths, weaknesses, and personalized recommendations...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Stage: Interviewer + Active Question + Answer Input + Code Editor */}
            <div className="lg:col-span-8 space-y-5">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* AI Interviewer Question Card */}
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex items-start gap-4">
                  <img
                    src={INTERVIEWER_AVATAR_PATH}
                    alt="AI Senior Technical Interviewer"
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <p className="text-sm font-semibold text-slate-900">
                        InterviewPilot AI Interviewer
                      </p>
                      <span className="text-xs text-slate-500">
                        {activeQuestion?.questionCategory} · {activeQuestion?.questionType} ·{' '}
                        {activeQuestion?.difficulty}
                      </span>
                    </div>
                    {(turns.length === 0 ? greeting : interviewerNote) && (
                      <p className="text-xs text-slate-600 mb-3 leading-relaxed">
                        {turns.length === 0 ? greeting : interviewerNote}
                      </p>
                    )}
                    <div className="pt-3 border-t border-slate-100">
                      <p className="font-display text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                        {activeQuestion?.question}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Candidate Answer Composer */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="candidate-answer" className="text-sm font-semibold text-slate-900">
                    Your Response
                  </label>
                  <div className="flex items-center gap-2">
                    {config.interviewType !== 'HR' && (
                      <button
                        type="button"
                        onClick={() => setShowCodeEditor((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          showCodeEditor
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        {showCodeEditor ? 'Hide Code Editor' : 'Open Code Editor'}
                      </button>
                    )}

                    {config.mode !== 'Text' && (
                      <button
                        type="button"
                        disabled={transcribingAudio || submitting}
                        onClick={isRecording ? stopVoiceRecording : startVoiceRecording}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                          isRecording
                            ? 'bg-red-600 text-white hover:bg-red-700'
                            : 'bg-indigo-600 text-white hover:bg-indigo-700'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            Stop Recording
                          </>
                        ) : (
                          <>
                            <Mic className="w-3.5 h-3.5" />
                            Record Spoken Answer
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isRecording && (
                  <div className="px-3.5 py-2 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-800">
                    <span className="font-semibold">Recording Active — Speak clearly into your microphone</span>
                    <button
                      type="button"
                      onClick={stopVoiceRecording}
                      className="underline font-semibold"
                    >
                      Stop Recording
                    </button>
                  </div>
                )}

                {transcribingAudio && (
                  <div className="px-3.5 py-2 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center gap-2 text-xs text-indigo-800">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Transcribing your spoken response with Gemini...</span>
                  </div>
                )}

                <textarea
                  id="candidate-answer"
                  rows={6}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  disabled={submitting}
                  placeholder={
                    config.mode === 'Text'
                      ? 'Structure your answer clearly: state your core approach, concrete trade-offs or STAR example, and key edge cases...'
                      : 'Click "Record Spoken Answer" to transcribe automatically, or type/edit your response here...'
                  }
                  className="w-full px-4 py-3 text-sm border border-slate-300 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 leading-relaxed"
                />

                {lastSpeechMetrics && (
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 font-mono tabular-nums pt-1">
                    <span>Duration: {lastSpeechMetrics.durationSeconds}s</span>
                    <span>Pace: {lastSpeechMetrics.wordsPerMinute} WPM</span>
                    <span>Fillers: {lastSpeechMetrics.fillerWordCount}</span>
                    <span>Pauses: {lastSpeechMetrics.pauseCount}</span>
                  </div>
                )}

                {/* Coding Workspace */}
                {showCodeEditor && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Coding Workspace</p>
                        <p className="text-xs text-slate-500">
                          AI Static Code Review & Big-O Complexity Analysis (no external sandbox execution)
                        </p>
                      </div>
                      <select
                        aria-label="Select programming language"
                        value={codeLanguage}
                        onChange={(e) => setCodeLanguage(e.target.value)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
                      >
                        {LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeQuestion?.codingTestCases && activeQuestion.codingTestCases.length > 0 && (
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                        <p className="text-xs font-semibold text-slate-700">Sample Test Cases</p>
                        {activeQuestion.codingTestCases.map((tc, i) => (
                          <p key={i} className="font-mono text-xs text-slate-700">
                            Case {i + 1}: Input <span className="text-indigo-700">{tc.input}</span> → Expected{' '}
                            <span className="text-emerald-700">{tc.expectedOutput}</span>
                          </p>
                        ))}
                      </div>
                    )}

                    <textarea
                      rows={10}
                      spellCheck={false}
                      value={codeText}
                      onChange={(e) => setCodeText(e.target.value)}
                      placeholder={`// Write your ${codeLanguage} solution here...`}
                      className="w-full px-4 py-3 font-mono text-xs sm:text-sm bg-[#0F172A] text-slate-100 rounded-xl border border-slate-700 focus:border-indigo-400 leading-relaxed"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {answerText.trim() ? `${answerText.trim().split(/\s+/).length} words` : '0 words'}
                  </span>
                  <button
                    type="button"
                    disabled={submitting || transcribingAudio}
                    onClick={handleSubmitAnswer}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Evaluating Answer...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        {turns.length + 1 >= totalQuestions ? 'Submit Final Answer' : 'Submit & Next Question'}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Right Sidebar: Video Preview (Video Mode) + Live Turn Evaluations */}
            <div className="lg:col-span-4 space-y-5">
              {config.mode === 'Video' && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-900">Your Camera Feed</p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleCamera}
                        aria-label="Toggle camera"
                        className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        {cameraOn ? <Camera className="w-3.5 h-3.5 text-indigo-600" /> : <CameraOff className="w-3.5 h-3.5 text-slate-400" />}
                      </button>
                      <button
                        type="button"
                        onClick={toggleMicMute}
                        aria-label="Toggle microphone"
                        className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50"
                      >
                        {micMuted ? <MicOff className="w-3.5 h-3.5 text-red-600" /> : <Mic className="w-3.5 h-3.5 text-indigo-600" />}
                      </button>
                    </div>
                  </div>
                  <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-900">
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`w-full h-full object-cover ${cameraOn ? 'opacity-100' : 'opacity-0'}`}
                    />
                    {!cameraOn && (
                      <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                        Camera Off
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-1">
                  Completed Turns ({turns.length}/{totalQuestions})
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Real-time rubric evaluations update after each response
                </p>

                {turns.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    Submit your first answer to view live evaluation scores and adaptive follow-up progression.
                  </p>
                ) : (
                  <div className="space-y-3.5 max-h-[460px] overflow-y-auto pr-1">
                    {[...turns].reverse().map((t) => (
                      <div key={t.id} className="pb-3.5 border-b border-slate-100 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-semibold text-slate-800">
                            Q{t.turnIndex} · {t.questionCategory}
                          </span>
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              t.overallScore >= 75
                                ? 'text-emerald-700'
                                : t.overallScore >= 48
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {t.overallScore}/100
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2 mb-1.5">{t.explanation}</p>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <CheckCircle2 className="w-3 h-3 text-indigo-600 shrink-0" />
                          <span>{t.verdict}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">Focus: {t.recommendedTopic}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
