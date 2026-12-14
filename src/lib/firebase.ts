import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  UserProfile,
  ResumeRecord,
  InterviewSession,
  InterviewTurn,
  LearningRoadmap,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function makeDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

export function formatFirestoreDate(value: unknown): string {
  if (!value) return 'Just now';
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds: number }).seconds);
    return new Date(secs * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Just now';
}

export function firestoreTimeToMs(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    return Number((value as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

// --- User Profile ---
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<UserProfile> {
  const path = `users/${profile.uid}`;
  try {
    const payload = {
      uid: profile.uid,
      displayName: profile.displayName.trim().slice(0, 120) || 'Candidate',
      email: profile.email.trim().slice(0, 200),
      targetRole: profile.targetRole.trim().slice(0, 80) || 'Software Engineer',
      experienceLevel: profile.experienceLevel,
      organization: (profile.organization ?? '').trim().slice(0, 120),
      bio: (profile.bio ?? '').trim().slice(0, 600),
      consentAudioVideo: Boolean(profile.consentAudioVideo),
      preferredMode: profile.preferredMode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', profile.uid), payload);
    return { ...profile };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'displayName' | 'targetRole' | 'experienceLevel' | 'organization' | 'bio' | 'consentAudioVideo' | 'preferredMode'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) payload.displayName = updates.displayName.trim().slice(0, 120) || 'Candidate';
    if (updates.targetRole !== undefined) payload.targetRole = updates.targetRole.trim().slice(0, 80);
    if (updates.experienceLevel !== undefined) payload.experienceLevel = updates.experienceLevel;
    if (updates.organization !== undefined) payload.organization = updates.organization.trim().slice(0, 120);
    if (updates.bio !== undefined) payload.bio = updates.bio.trim().slice(0, 600);
    if (updates.consentAudioVideo !== undefined) payload.consentAudioVideo = Boolean(updates.consentAudioVideo);
    if (updates.preferredMode !== undefined) payload.preferredMode = updates.preferredMode;
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Resumes ---
export async function listUserResumes(uid: string): Promise<ResumeRecord[]> {
  const path = `users/${uid}/resumes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'resumes'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ResumeRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getResumeById(uid: string, resumeId: string): Promise<ResumeRecord | null> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'resumes', resumeId));
    return snap.exists() ? (snap.data() as ResumeRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveResumeRecord(
  uid: string,
  record: Omit<ResumeRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<ResumeRecord> {
  const id = makeDocId('res');
  const path = `users/${uid}/resumes/${id}`;
  try {
    const payload = {
      id,
      userId: uid,
      fileName: record.fileName.trim().slice(0, 180) || 'resume.pdf',
      fileType: record.fileType,
      candidateName: record.candidateName.trim().slice(0, 120) || 'Candidate',
      summary: record.summary.trim().slice(0, 2000),
      education: record.education.slice(0, 15),
      skills: record.skills.slice(0, 60),
      programmingLanguages: record.programmingLanguages.slice(0, 30),
      frameworks: record.frameworks.slice(0, 30),
      projects: record.projects.slice(0, 15),
      internships: record.internships.slice(0, 15),
      certifications: record.certifications.slice(0, 25),
      achievements: record.achievements.slice(0, 25),
      technicalQuestions: record.technicalQuestions.slice(0, 15),
      projectQuestions: record.projectQuestions.slice(0, 15),
      skillQuestions: record.skillQuestions.slice(0, 15),
      recommendations: record.recommendations.slice(0, 15),
      atsReadinessScore: Math.max(0, Math.min(100, Math.round(record.atsReadinessScore))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'resumes', id), payload);
    return { ...record, id, userId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResumeRecord(uid: string, resumeId: string): Promise<void> {
  const path = `users/${uid}/resumes/${resumeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'resumes', resumeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Interview Sessions ---
export async function listUserInterviews(uid: string): Promise<InterviewSession[]> {
  const path = `users/${uid}/interviews`;
  try {
    const q = query(
      collection(db, 'users', uid, 'interviews'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as InterviewSession);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getInterviewSession(uid: string, interviewId: string): Promise<InterviewSession | null> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'interviews', interviewId));
    return snap.exists() ? (snap.data() as InterviewSession) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createInterviewSession(
  uid: string,
  session: Omit<InterviewSession, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<InterviewSession> {
  const id = makeDocId('int');
  const path = `users/${uid}/interviews/${id}`;
  try {
    const payload = {
      id,
      userId: uid,
      jobRole: session.jobRole.trim().slice(0, 80),
      interviewType: session.interviewType,
      difficulty: session.difficulty,
      durationMinutes: session.durationMinutes,
      mode: session.mode,
      topics: session.topics.slice(0, 20),
      resumeId: (session.resumeId ?? '').slice(0, 128),
      resumeSummary: (session.resumeSummary ?? '').slice(0, 2000),
      status: 'in_progress' as const,
      consentToSaveTranscript: Boolean(session.consentToSaveTranscript),
      totalQuestions: Math.max(1, Math.min(25, Math.round(session.totalQuestions))),
      answeredCount: 0,
      correctCount: 0,
      partialCount: 0,
      overallScore: 0,
      technicalScore: 0,
      problemSolvingScore: 0,
      communicationScore: 0,
      structureScore: 0,
      relevanceScore: 0,
      elapsedSeconds: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'interviews', id), payload);
    return { ...session, id, userId: uid, status: 'in_progress' };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInterviewProgress(
  uid: string,
  interviewId: string,
  progress: {
    answeredCount: number;
    correctCount: number;
    partialCount: number;
    difficulty: InterviewSession['difficulty'];
    overallScore: number;
    technicalScore: number;
    problemSolvingScore: number;
    communicationScore: number;
    structureScore: number;
    relevanceScore: number;
    elapsedSeconds: number;
  }
): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'interviews', interviewId), {
      answeredCount: Math.round(progress.answeredCount),
      correctCount: Math.round(progress.correctCount),
      partialCount: Math.round(progress.partialCount),
      difficulty: progress.difficulty,
      overallScore: Math.max(0, Math.min(100, Math.round(progress.overallScore))),
      technicalScore: Math.max(0, Math.min(100, Math.round(progress.technicalScore))),
      problemSolvingScore: Math.max(0, Math.min(100, Math.round(progress.problemSolvingScore))),
      communicationScore: Math.max(0, Math.min(100, Math.round(progress.communicationScore))),
      structureScore: Math.max(0, Math.min(100, Math.round(progress.structureScore))),
      relevanceScore: Math.max(0, Math.min(100, Math.round(progress.relevanceScore))),
      elapsedSeconds: Math.max(0, Math.min(14400, Math.round(progress.elapsedSeconds))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finalizeInterviewSession(
  uid: string,
  interviewId: string,
  finalData: {
    answeredCount: number;
    correctCount: number;
    partialCount: number;
    overallScore: number;
    technicalScore: number;
    problemSolvingScore: number;
    communicationScore: number;
    structureScore: number;
    relevanceScore: number;
    strongestAreas: string[];
    weakestAreas: string[];
    recommendations: string[];
    executiveSummary: string;
    elapsedSeconds: number;
    speechSummary?: InterviewSession['speechSummary'];
  }
): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    const payload: Record<string, unknown> = {
      status: 'completed',
      answeredCount: Math.round(finalData.answeredCount),
      correctCount: Math.round(finalData.correctCount),
      partialCount: Math.round(finalData.partialCount),
      overallScore: Math.max(0, Math.min(100, Math.round(finalData.overallScore))),
      technicalScore: Math.max(0, Math.min(100, Math.round(finalData.technicalScore))),
      problemSolvingScore: Math.max(0, Math.min(100, Math.round(finalData.problemSolvingScore))),
      communicationScore: Math.max(0, Math.min(100, Math.round(finalData.communicationScore))),
      structureScore: Math.max(0, Math.min(100, Math.round(finalData.structureScore))),
      relevanceScore: Math.max(0, Math.min(100, Math.round(finalData.relevanceScore))),
      strongestAreas: finalData.strongestAreas.slice(0, 10),
      weakestAreas: finalData.weakestAreas.slice(0, 10),
      recommendations: finalData.recommendations.slice(0, 12),
      executiveSummary: finalData.executiveSummary.slice(0, 2000),
      elapsedSeconds: Math.max(0, Math.min(14400, Math.round(finalData.elapsedSeconds))),
      updatedAt: serverTimestamp(),
    };
    if (finalData.speechSummary) {
      payload.speechSummary = finalData.speechSummary;
    }
    await updateDoc(doc(db, 'users', uid, 'interviews', interviewId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInterviewSession(uid: string, interviewId: string): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}`;
  try {
    // Delete child turns first for clean data removal
    const turns = await listInterviewTurns(uid, interviewId);
    for (const turn of turns) {
      await deleteDoc(doc(db, 'users', uid, 'interviews', interviewId, 'turns', turn.id));
    }
    await deleteDoc(doc(db, 'users', uid, 'interviews', interviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Interview Turns ---
export async function listInterviewTurns(uid: string, interviewId: string): Promise<InterviewTurn[]> {
  const path = `users/${uid}/interviews/${interviewId}/turns`;
  try {
    const q = query(
      collection(db, 'users', uid, 'interviews', interviewId, 'turns'),
      where('userId', '==', uid),
      orderBy('turnIndex', 'asc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as InterviewTurn);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveInterviewTurn(
  uid: string,
  interviewId: string,
  turn: Omit<InterviewTurn, 'id' | 'userId' | 'interviewId' | 'createdAt' | 'updatedAt'>
): Promise<InterviewTurn> {
  const id = makeDocId(`turn_${turn.turnIndex}`);
  const path = `users/${uid}/interviews/${interviewId}/turns/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      userId: uid,
      interviewId,
      turnIndex: Math.round(turn.turnIndex),
      question: turn.question.slice(0, 2000),
      questionCategory: turn.questionCategory.slice(0, 80) || 'General',
      questionType: turn.questionType,
      difficultyAtTurn: turn.difficultyAtTurn,
      candidateAnswer: turn.candidateAnswer.slice(0, 8000),
      overallScore: Math.max(0, Math.min(100, Math.round(turn.overallScore))),
      technicalKnowledge: Math.max(0, Math.min(100, Math.round(turn.technicalKnowledge))),
      problemSolving: Math.max(0, Math.min(100, Math.round(turn.problemSolving))),
      communication: Math.max(0, Math.min(100, Math.round(turn.communication))),
      answerStructure: Math.max(0, Math.min(100, Math.round(turn.answerStructure))),
      questionRelevance: Math.max(0, Math.min(100, Math.round(turn.questionRelevance))),
      verdict: turn.verdict,
      explanation: turn.explanation.slice(0, 2000),
      strengths: turn.strengths.slice(0, 10),
      weaknesses: turn.weaknesses.slice(0, 10),
      missingConcepts: turn.missingConcepts.slice(0, 10),
      suggestedAnswer: turn.suggestedAnswer.slice(0, 3500),
      recommendedTopic: turn.recommendedTopic.slice(0, 120) || 'Core Fundamentals',
      transcriptDeleted: Boolean(turn.transcriptDeleted),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (turn.codeSubmission) payload.codeSubmission = turn.codeSubmission.slice(0, 12000);
    if (turn.codeLanguage) payload.codeLanguage = turn.codeLanguage.slice(0, 40);
    if (turn.codeReviewFeedback) payload.codeReviewFeedback = turn.codeReviewFeedback.slice(0, 3000);
    if (turn.timeComplexity) payload.timeComplexity = turn.timeComplexity.slice(0, 120);
    if (turn.spaceComplexity) payload.spaceComplexity = turn.spaceComplexity.slice(0, 120);
    if (turn.audioTranscript !== undefined) payload.audioTranscript = turn.audioTranscript.slice(0, 8000);
    if (turn.speechMetrics) payload.speechMetrics = turn.speechMetrics;

    await setDoc(doc(db, 'users', uid, 'interviews', interviewId, 'turns', id), payload);
    return { ...turn, id, userId: uid, interviewId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearTurnTranscript(uid: string, interviewId: string, turnId: string): Promise<void> {
  const path = `users/${uid}/interviews/${interviewId}/turns/${turnId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'interviews', interviewId, 'turns', turnId), {
      audioTranscript: '',
      transcriptDeleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Learning Roadmaps ---
export async function listUserRoadmaps(uid: string): Promise<LearningRoadmap[]> {
  const path = `users/${uid}/roadmaps`;
  try {
    const q = query(
      collection(db, 'users', uid, 'roadmaps'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LearningRoadmap);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveLearningRoadmap(
  uid: string,
  roadmap: Omit<LearningRoadmap, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<LearningRoadmap> {
  const id = makeDocId('map');
  const path = `users/${uid}/roadmaps/${id}`;
  try {
    const payload = {
      id,
      userId: uid,
      targetRole: roadmap.targetRole.slice(0, 80),
      weakSubjects: roadmap.weakSubjects.slice(0, 15),
      dailyGoals: roadmap.dailyGoals.slice(0, 30),
      recommendedConcepts: roadmap.recommendedConcepts.slice(0, 25),
      practiceQuestions: roadmap.practiceQuestions.slice(0, 25),
      codingChallenges: roadmap.codingChallenges.slice(0, 20),
      revisionSchedule: roadmap.revisionSchedule.slice(0, 21),
      completedGoalIds: roadmap.completedGoalIds.slice(0, 60),
      basedOnInterviewCount: Math.max(0, Math.round(roadmap.basedOnInterviewCount)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'roadmaps', id), payload);
    return { ...roadmap, id, userId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRoadmapProgress(
  uid: string,
  roadmapId: string,
  completedGoalIds: string[]
): Promise<void> {
  const path = `users/${uid}/roadmaps/${roadmapId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'roadmaps', roadmapId), {
      completedGoalIds: completedGoalIds.slice(0, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
