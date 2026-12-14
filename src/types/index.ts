export type ExperienceLevel =
  | 'Student / B.Tech'
  | 'Fresh Graduate'
  | '0-2 Years'
  | '2-5 Years'
  | '5+ Years';

export type InterviewType = 'Technical' | 'HR' | 'Mixed';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type InterviewMode = 'Text' | 'Voice' | 'Video';
export type DurationOption = 15 | 30 | 45 | 60;
export type QuestionType = 'Technical' | 'Coding' | 'HR' | 'Follow-up';
export type AnswerVerdict = 'Correct' | 'Partially Correct' | 'Needs Improvement';

export const JOB_ROLES = [
  'Software Engineer',
  'Java Developer',
  'Python Developer',
  'Full Stack Developer',
  'Data Analyst',
  'Data Scientist',
  'Machine Learning Engineer',
  'Frontend Developer',
  'Backend Developer',
] as const;

export const TECHNICAL_TOPICS = [
  'Data Structures & Algorithms',
  'Java',
  'Python',
  'JavaScript',
  'React',
  'DBMS',
  'Operating Systems',
  'Computer Networks',
  'Object-Oriented Programming',
  'SQL',
  'System Design',
  'Resume Projects',
  'Behavioral & STAR',
] as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  targetRole: string;
  experienceLevel: ExperienceLevel;
  organization?: string;
  bio?: string;
  consentAudioVideo: boolean;
  preferredMode: InterviewMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EducationEntry {
  institution: string;
  degree: string;
  year: string;
}

export interface ProjectEntry {
  name: string;
  techStack: string;
  description: string;
}

export interface InternshipEntry {
  company: string;
  role: string;
  duration: string;
  highlights: string;
}

export interface ResumeRecord {
  id: string;
  userId: string;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt';
  candidateName: string;
  summary: string;
  education: EducationEntry[];
  skills: string[];
  programmingLanguages: string[];
  frameworks: string[];
  projects: ProjectEntry[];
  internships: InternshipEntry[];
  certifications: string[];
  achievements: string[];
  technicalQuestions: string[];
  projectQuestions: string[];
  skillQuestions: string[];
  recommendations: string[];
  atsReadinessScore: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpeechMetrics {
  durationSeconds: number;
  wordCount: number;
  wordsPerMinute: number;
  fillerWordCount: number;
  fillerWordsFound: string[];
  pauseCount: number;
  clarityNote?: string;
  structureNote?: string;
  framingNote?: string;
}

export interface SpeechSummary {
  avgWordsPerMinute: number;
  totalFillerWords: number;
  avgAnswerDurationSec: number;
  totalPauses: number;
  pronunciationAndClarityNote: string;
  sentenceStructureNote: string;
  videoEnvironmentNote?: string;
}

export interface InterviewConfig {
  jobRole: string;
  interviewType: InterviewType;
  difficulty: DifficultyLevel;
  durationMinutes: DurationOption;
  mode: InterviewMode;
  topics: string[];
  resumeId?: string;
  resumeSummary?: string;
  consentToSaveTranscript: boolean;
}

export interface InterviewSession {
  id: string;
  userId: string;
  jobRole: string;
  interviewType: InterviewType;
  difficulty: DifficultyLevel;
  durationMinutes: DurationOption;
  mode: InterviewMode;
  topics: string[];
  resumeId?: string;
  resumeSummary?: string;
  status: 'in_progress' | 'completed';
  consentToSaveTranscript: boolean;
  totalQuestions: number;
  answeredCount: number;
  correctCount?: number;
  partialCount?: number;
  overallScore: number;
  technicalScore?: number;
  problemSolvingScore?: number;
  communicationScore?: number;
  structureScore?: number;
  relevanceScore?: number;
  strongestAreas?: string[];
  weakestAreas?: string[];
  recommendations?: string[];
  executiveSummary?: string;
  elapsedSeconds?: number;
  speechSummary?: SpeechSummary;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InterviewTurn {
  id: string;
  userId: string;
  interviewId: string;
  turnIndex: number;
  question: string;
  questionCategory: string;
  questionType: QuestionType;
  difficultyAtTurn: DifficultyLevel;
  candidateAnswer: string;
  codeSubmission?: string;
  codeLanguage?: string;
  codeReviewFeedback?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
  audioTranscript?: string;
  transcriptDeleted?: boolean;
  speechMetrics?: SpeechMetrics;
  overallScore: number;
  technicalKnowledge: number;
  problemSolving: number;
  communication: number;
  answerStructure: number;
  questionRelevance: number;
  verdict: AnswerVerdict;
  explanation: string;
  strengths: string[];
  weaknesses: string[];
  missingConcepts: string[];
  suggestedAnswer: string;
  recommendedTopic: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeakSubjectItem {
  subject: string;
  averageScore: number;
  priority: 'High' | 'Medium' | 'Low';
  diagnosis: string;
  keyTopics: string[];
}

export interface DailyGoalItem {
  id: string;
  dayLabel: string;
  title: string;
  subject: string;
  estimatedMinutes: number;
  actionDetail: string;
}

export interface CodingChallengeItem {
  id: string;
  title: string;
  topic: string;
  difficulty: DifficultyLevel;
  prompt: string;
  targetComplexity: string;
}

export interface RevisionSlotItem {
  day: string;
  focusArea: string;
  activity: string;
}

export interface LearningRoadmap {
  id: string;
  userId: string;
  targetRole: string;
  weakSubjects: WeakSubjectItem[];
  dailyGoals: DailyGoalItem[];
  recommendedConcepts: { subject: string; concepts: string[] }[];
  practiceQuestions: { topic: string; question: string; hint: string }[];
  codingChallenges: CodingChallengeItem[];
  revisionSchedule: RevisionSlotItem[];
  completedGoalIds: string[];
  basedOnInterviewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActiveQuestionState {
  question: string;
  questionCategory: string;
  questionType: QuestionType;
  difficulty: DifficultyLevel;
  isCodingQuestion: boolean;
  codingPromptStarter?: string;
  codingTestCases?: { input: string; expectedOutput: string }[];
  recommendedLanguage?: string;
  interviewerLeadIn?: string;
}

export const HERO_IMAGE_PATH = '/src/assets/images/hero_interview_studio_1796813523763.jpg';
export const INTERVIEWER_AVATAR_PATH = '/src/assets/images/interviewer_avatar_ai_1796813523397.jpg';
export const WORKSPACE_IMAGE_PATH = '/src/assets/images/career_workspace_split_1796813524583.jpg';
