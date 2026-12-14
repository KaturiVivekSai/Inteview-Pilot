import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase client API key from firebase-applet-config.json for server-side ID token verification
let firebaseApiKey = '';
try {
  const configRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const parsed = JSON.parse(configRaw) as { apiKey?: string };
  firebaseApiKey = parsed.apiKey ?? '';
} catch {
  firebaseApiKey = '';
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const MODEL_TEXT = 'gemini-4-hydrogen';
const MODEL_TRANSCRIBE = 'gemini-3.5-transcribe';
const MODEL_TTS = 'gemini-3.8-flash-lite-tts';

// Brief in-memory cache for verified Firebase ID tokens (5 min TTL)
interface CachedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  expiresAt: number;
}
const tokenCache = new Map<string, CachedAuthUser>();

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
}

async function verifyFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    req.authUser = { uid: cached.uid, email: cached.email, emailVerified: cached.emailVerified };
    next();
    return;
  }

  if (!firebaseApiKey) {
    res.status(500).json({ error: 'Firebase authentication configuration is missing on server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }
    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Unable to verify user identity.' });
      return;
    }

    const entry: CachedAuthUser = {
      uid: user.localId,
      email: user.email ?? '',
      emailVerified: Boolean(user.emailVerified),
      expiresAt: Date.now() + 5 * 60 * 1000,
    };
    tokenCache.set(tokenHash, entry);
    if (tokenCache.size > 500) {
      const oldestKey = tokenCache.keys().next().value;
      if (oldestKey) tokenCache.delete(oldestKey);
    }
    req.authUser = { uid: entry.uid, email: entry.email, emailVerified: entry.emailVerified };
    next();
  } catch (err) {
    console.error('Token verification error:', err);
    res.status(503).json({ error: 'Authentication verification service temporarily unavailable.' });
  }
}

function clampScore(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function safeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function safeStringArray(val: unknown, maxItems: number, maxLen = 300): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => safeString(item, maxLen))
    .filter((item) => item.length > 0)
    .slice(0, maxItems);
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      return fallback;
    }
  }
}

function handleGeminiError(res: Response, err: unknown, fallbackMessage: string) {
  console.error(fallbackMessage, err);
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
    res.status(502).json({
      error: 'Gemini AI API key is invalid or unauthorized. Check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'AI service rate limit reached. Please wait a few seconds and try again.',
    });
    return;
  }
  res.status(500).json({ error: fallbackMessage });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExt = ['.pdf', '.docx', '.txt'];
    const allowedMime = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'application/octet-stream',
    ];
    if (allowedExt.includes(ext) && (allowedMime.includes(file.mimetype) || ext === '.docx' || ext === '.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT resume.'));
    }
  },
});


const app = express();

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type'
    );
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, OPTIONS'
    );
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
});

app.use(express.json({ limit: '15mb' }));


// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

// 1. Resume Parsing & AI Intelligence
app.post(
  '/api/resume/parse',
  verifyFirebaseAuth,
  (req: Request, res: Response, next: NextFunction) => {
    const contentType = req.headers['content-type'] ?? '';
    if (contentType.includes('multipart/form-data')) {
      upload.single('resume')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed.' });
          return;
        }
        next();
      });
    } else {
      next();
    }
  },
  async (req: AuthenticatedRequest, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    try {
      let fileName = 'pasted-resume.txt';
      let fileType: 'pdf' | 'docx' | 'txt' = 'txt';
      const contentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

      if (req.file) {
        fileName = safeString(req.file.originalname, 160) || 'resume.pdf';
        const ext = path.extname(fileName).toLowerCase();
        if (ext === '.pdf') {
          fileType = 'pdf';
          contentParts.push({
            inlineData: {
              mimeType: 'application/pdf',
              data: req.file.buffer.toString('base64'),
            },
          });
        } else if (ext === '.docx') {
          fileType = 'docx';
          const extracted = await mammoth.extractRawText({ buffer: req.file.buffer });
          const text = extracted.value.trim();
          if (!text || text.length < 30) {
            res.status(400).json({ error: 'Could not extract readable text from this DOCX file.' });
            return;
          }
          contentParts.push({ text: `RESUME CONTENT:\n${text.slice(0, 30000)}` });
        } else {
          fileType = 'txt';
          const text = req.file.buffer.toString('utf8').trim();
          if (!text || text.length < 30) {
            res.status(400).json({ error: 'Resume text appears empty or too short.' });
            return;
          }
          contentParts.push({ text: `RESUME CONTENT:\n${text.slice(0, 30000)}` });
        }
      } else {
        const rawText = safeString((req.body as { rawText?: string })?.rawText, 30000);
        fileName = safeString((req.body as { fileName?: string })?.fileName, 160) || 'resume-text.txt';
        if (!rawText || rawText.length < 40) {
          res.status(400).json({ error: 'Please upload a PDF/DOCX resume or paste at least 40 characters of resume text.' });
          return;
        }
        contentParts.push({ text: `RESUME CONTENT:\n${rawText}` });
      }

      contentParts.push({
        text: `Analyze this candidate resume thoroughly as a senior technical recruiter and engineering hiring manager.
Extract all factual information accurately without fabricating unlisted credentials.
Generate:
1. Structured profile: candidateName, concise executive summary, education entries, all skills, programmingLanguages, frameworks, projects, internships, certifications, achievements.
2. Targeted interview prep:
   - 5 technicalQuestions tailored specifically to their background & computer science fundamentals.
   - 5 projectQuestions probing architectural choices, trade-offs, and debugging in their specific listed projects.
   - 5 skillQuestions testing depth in their listed languages and frameworks.
3. 5 concrete, high-impact resume improvement recommendations (quantifying impact, ATS clarity, technical specificity).
4. An objective atsReadinessScore (0-100) reflecting clarity, quantified metrics, structure, and keyword completeness.`,
      });

      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: { parts: contentParts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              candidateName: { type: Type.STRING },
              summary: { type: Type.STRING },
              education: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    institution: { type: Type.STRING },
                    degree: { type: Type.STRING },
                    year: { type: Type.STRING },
                  },
                },
              },
              skills: { type: Type.ARRAY, items: { type: Type.STRING } },
              programmingLanguages: { type: Type.ARRAY, items: { type: Type.STRING } },
              frameworks: { type: Type.ARRAY, items: { type: Type.STRING } },
              projects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    techStack: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                },
              },
              internships: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    company: { type: Type.STRING },
                    role: { type: Type.STRING },
                    duration: { type: Type.STRING },
                    highlights: { type: Type.STRING },
                  },
                },
              },
              certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
              achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
              technicalQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              projectQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              skillQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              atsReadinessScore: { type: Type.NUMBER },
            },
          },
        },
      });

      const parsed = parseJsonSafe<Record<string, unknown>>(response.text, {});

      const sanitizeObjList = <T extends Record<string, string>>(
        arr: unknown,
        keys: Array<keyof T>,
        maxItems: number
      ): T[] => {
        if (!Array.isArray(arr)) return [];
        return arr.slice(0, maxItems).map((item) => {
          const obj = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
          const out = {} as T;
          for (const key of keys) {
            out[key] = safeString(obj[String(key)], 400) as T[keyof T];
          }
          return out;
        });
      };

      res.json({
        fileName,
        fileType,
        candidateName: safeString(parsed.candidateName, 120) || 'Candidate',
        summary: safeString(parsed.summary, 1900) || 'Resume analyzed successfully.',
        education: sanitizeObjList(parsed.education, ['institution', 'degree', 'year'], 12),
        skills: safeStringArray(parsed.skills, 50, 80),
        programmingLanguages: safeStringArray(parsed.programmingLanguages, 25, 60),
        frameworks: safeStringArray(parsed.frameworks, 25, 60),
        projects: sanitizeObjList(parsed.projects, ['name', 'techStack', 'description'], 12),
        internships: sanitizeObjList(parsed.internships, ['company', 'role', 'duration', 'highlights'], 12),
        certifications: safeStringArray(parsed.certifications, 20, 180),
        achievements: safeStringArray(parsed.achievements, 20, 220),
        technicalQuestions: safeStringArray(parsed.technicalQuestions, 10, 350),
        projectQuestions: safeStringArray(parsed.projectQuestions, 10, 350),
        skillQuestions: safeStringArray(parsed.skillQuestions, 10, 350),
        recommendations: safeStringArray(parsed.recommendations, 10, 350),
        atsReadinessScore: clampScore(parsed.atsReadinessScore ?? 72),
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to parse and analyze resume with AI.');
    }
  }
);

// 2. Start AI Interview (Greeting + First Tailored Question)
app.post('/api/interview/start', verifyFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  try {
    const body = req.body as {
      jobRole?: string;
      interviewType?: string;
      difficulty?: string;
      durationMinutes?: number;
      mode?: string;
      topics?: string[];
      resumeContext?: string;
      candidateName?: string;
    };

    const jobRole = safeString(body.jobRole, 80) || 'Software Engineer';
    const interviewType = safeString(body.interviewType, 30) || 'Technical';
    const difficulty = safeString(body.difficulty, 30) || 'Intermediate';
    const durationMinutes = Number(body.durationMinutes) || 30;
    const mode = safeString(body.mode, 20) || 'Text';
    const topics = safeStringArray(body.topics, 15, 80);
    const resumeContext = safeString(body.resumeContext, 4000);
    const candidateName = safeString(body.candidateName, 80) || 'there';

    const prompt = `You are a professional, realistic, encouraging senior hiring manager conducting a live ${interviewType} mock interview for the role of "${jobRole}".
Candidate Name: ${candidateName}
Difficulty Level: ${difficulty}
Planned Duration: ${durationMinutes} minutes
Interview Mode: ${mode}
Selected Topics: ${topics.length > 0 ? topics.join(', ') : 'Core role fundamentals'}
Candidate Resume Summary:
${resumeContext || 'No resume provided — focus on role-aligned fundamentals and practical scenarios.'}

Instructions:
1. Write a warm, concise, human-sounding opening greeting (2-3 sentences) welcoming ${candidateName} to this ${jobRole} interview.
2. Ask Question 1 dynamically tailored to their role, topics, difficulty, and resume (if provided).
   - If Interview Type is HR: ask a crisp opening behavioral/background question (e.g. tailored intro or STAR situational question).
   - If Technical or Mixed: start with a clear, thought-provoking technical or resume-project question matching the difficulty level.
   - Only mark isCodingQuestion=true when explicitly asking them to write a concrete algorithm/function/SQL query.
3. Return valid JSON matching the schema.`;

    const response = await ai.models.generateContent({
      model: MODEL_TEXT,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            greeting: { type: Type.STRING },
            question: { type: Type.STRING },
            questionCategory: { type: Type.STRING },
            questionType: { type: Type.STRING, enum: ['Technical', 'Coding', 'HR', 'Follow-up'] },
            isCodingQuestion: { type: Type.BOOLEAN },
            codingPromptStarter: { type: Type.STRING },
            recommendedLanguage: { type: Type.STRING },
            codingTestCases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  input: { type: Type.STRING },
                  expectedOutput: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(response.text, {});
    const qType = ['Technical', 'Coding', 'HR', 'Follow-up'].includes(String(data.questionType))
      ? String(data.questionType)
      : interviewType === 'HR'
      ? 'HR'
      : 'Technical';

    res.json({
      greeting: safeString(data.greeting, 600) || `Welcome ${candidateName}. Thanks for joining this ${jobRole} interview session.`,
      question: safeString(data.question, 1800) || `Walk me through a technical project or engineering challenge that best demonstrates your readiness for a ${jobRole} role.`,
      questionCategory: safeString(data.questionCategory, 80) || (topics[0] ?? jobRole),
      questionType: qType,
      isCodingQuestion: Boolean(data.isCodingQuestion),
      codingPromptStarter: safeString(data.codingPromptStarter, 2000),
      recommendedLanguage: safeString(data.recommendedLanguage, 30) || 'JavaScript',
      codingTestCases: Array.isArray(data.codingTestCases) ? data.codingTestCases.slice(0, 5) : [],
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to start AI interview session.');
  }
});

// 3. Evaluate Candidate Answer + Generate Adaptive Follow-up / Next Question
app.post('/api/interview/turn', verifyFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  try {
    const body = req.body as {
      config?: {
        jobRole?: string;
        interviewType?: string;
        difficulty?: string;
        mode?: string;
        topics?: string[];
      };
      resumeContext?: string;
      history?: Array<{ question: string; answer: string; score: number; category: string }>;
      currentQuestion?: string;
      currentQuestionCategory?: string;
      currentQuestionType?: string;
      currentDifficulty?: string;
      candidateAnswer?: string;
      codeSubmission?: string;
      codeLanguage?: string;
      speechMetrics?: {
        durationSeconds?: number;
        wordCount?: number;
        wordsPerMinute?: number;
        fillerWordCount?: number;
        fillerWordsFound?: string[];
        pauseCount?: number;
      };
      turnIndex?: number;
      totalQuestions?: number;
    };

    const jobRole = safeString(body.config?.jobRole, 80) || 'Software Engineer';
    const interviewType = safeString(body.config?.interviewType, 30) || 'Technical';
    const mode = safeString(body.config?.mode, 20) || 'Text';
    const topics = safeStringArray(body.config?.topics, 15, 80);
    const resumeContext = safeString(body.resumeContext, 3500);
    const currentQuestion = safeString(body.currentQuestion, 1800);
    const currentQuestionCategory = safeString(body.currentQuestionCategory, 80) || jobRole;
    const currentQuestionType = safeString(body.currentQuestionType, 30) || 'Technical';
    const currentDifficulty = safeString(body.currentDifficulty, 30) || 'Intermediate';
    const candidateAnswer = safeString(body.candidateAnswer, 7500);
    const codeSubmission = safeString(body.codeSubmission, 11000);
    const codeLanguage = safeString(body.codeLanguage, 40) || 'JavaScript';
    const turnIndex = Math.max(1, Math.min(25, Number(body.turnIndex) || 1));
    const totalQuestions = Math.max(1, Math.min(25, Number(body.totalQuestions) || 6));
    const isFinalTurn = turnIndex >= totalQuestions;

    if (!currentQuestion) {
      res.status(400).json({ error: 'Missing active interview question.' });
      return;
    }

    const historyText = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .map(
            (h, idx) =>
              `Q${idx + 1} [${safeString(h.category, 60)}]: ${safeString(h.question, 400)}\nA${idx + 1} (Score ${clampScore(h.score)}): ${safeString(h.answer, 500)}`
          )
          .join('\n\n')
      : 'None yet.';

    const speechText = body.speechMetrics
      ? `Speech Telemetry: duration=${body.speechMetrics.durationSeconds ?? 0}s, words=${body.speechMetrics.wordCount ?? 0}, WPM=${body.speechMetrics.wordsPerMinute ?? 0}, fillerWords=${body.speechMetrics.fillerWordCount ?? 0} (${(body.speechMetrics.fillerWordsFound ?? []).join(', ')}), pauses=${body.speechMetrics.pauseCount ?? 0}.`
      : 'Text mode (no speech audio).';

    const prompt = `You are an expert technical and behavioral interviewer evaluating a candidate's response in a ${interviewType} interview for ${jobRole}.
IMPORTANT ETHICAL RULE: Never infer personality traits, honesty, intelligence, or emotional confidence from voice tone, speech speed, or facial appearance. Restrict communication feedback strictly to observable transcript clarity, structure, pacing (WPM), filler words, and STAR/logical organization.

INTERVIEW CONTEXT:
- Role: ${jobRole}
- Type: ${interviewType}
- Current Difficulty: ${currentDifficulty}
- Mode: ${mode}
- Selected Topics: ${topics.join(', ') || 'Role fundamentals'}
- Progress: Question ${turnIndex} of ${totalQuestions}
- Resume Context: ${resumeContext || 'Not provided'}

PREVIOUS INTERVIEW HISTORY:
${historyText}

CURRENT QUESTION (${currentQuestionCategory} | ${currentQuestionType}):
${currentQuestion}

CANDIDATE'S ANSWER:
${candidateAnswer || '(No spoken/written text answer submitted)'}

${codeSubmission ? `CANDIDATE CODE SUBMISSION (${codeLanguage}):\n${codeSubmission}\n(Perform a thorough, clearly-labeled AI Static Code Review: verify logic, edge cases, walkthrough against inputs, and report Big-O Time and Space complexity. Do NOT claim the code was executed in a live runtime sandbox.)` : 'No code submitted for this turn.'}

${speechText}

EVALUATION RUBRIC (score each dimension objectively from 0 to 100 based strictly on the candidate's actual answer; if the answer is empty, vague, or off-topic, score low accurately):
- technicalKnowledge (weight 30%): factual accuracy, depth, correctness (for HR questions, evaluate domain/role competence & concrete behavioral specifics).
- problemSolving (weight 25%): reasoning process, trade-offs, edge cases, debugging/decision logic.
- communication (weight 20%): clarity, conciseness, vocabulary precision.
- answerStructure (weight 15%): logical flow, STAR structure for HR, clear step-by-step decomposition for technical answers.
- questionRelevance (weight 10%): directly addressing what was asked without rambling off-topic.

ADAPTIVE NEXT STEP (${isFinalTurn ? 'THIS IS THE FINAL QUESTION — set isComplete=true and write a polite closingRemark' : 'Generate the next dynamic question'}):
${
  isFinalTurn
    ? '- Do not ask another question. Provide a professional closingRemark thanking the candidate and summarizing that their full performance report is ready.'
    : `- Decide whether to ask a probing follow-up on the candidate's previous answer (if they missed a key concept or mentioned an interesting architectural detail) OR transition to an uncovered selected topic or resume project.
- Adjust nextDifficulty: if overall quality >= 82, consider stepping up (Beginner->Intermediate->Advanced); if <= 45, step down to build fundamentals; otherwise hold steady.
- For Technical or Mixed interviews, include at least one Coding question during the session (set isCodingQuestion=true, provide codingPromptStarter, recommendedLanguage, and 2-3 clear codingTestCases) if none has been asked yet around turn 2 or 3.
- For HR interviews, evaluate STAR structure and ask non-repeating behavioral/situational questions.`
}

Return strict JSON matching the schema.`;

    const response = await ai.models.generateContent({
      model: MODEL_TEXT,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            evaluation: {
              type: Type.OBJECT,
              properties: {
                technicalKnowledge: { type: Type.NUMBER },
                problemSolving: { type: Type.NUMBER },
                communication: { type: Type.NUMBER },
                answerStructure: { type: Type.NUMBER },
                questionRelevance: { type: Type.NUMBER },
                verdict: { type: Type.STRING, enum: ['Correct', 'Partially Correct', 'Needs Improvement'] },
                explanation: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                missingConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggestedAnswer: { type: Type.STRING },
                recommendedTopic: { type: Type.STRING },
                codeReviewFeedback: { type: Type.STRING },
                timeComplexity: { type: Type.STRING },
                spaceComplexity: { type: Type.STRING },
                speechClarityNote: { type: Type.STRING },
                speechStructureNote: { type: Type.STRING },
              },
            },
            isComplete: { type: Type.BOOLEAN },
            interviewerTransition: { type: Type.STRING },
            nextDifficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
            nextQuestion: { type: Type.STRING },
            nextQuestionCategory: { type: Type.STRING },
            nextQuestionType: { type: Type.STRING, enum: ['Technical', 'Coding', 'HR', 'Follow-up'] },
            isCodingQuestion: { type: Type.BOOLEAN },
            codingPromptStarter: { type: Type.STRING },
            recommendedLanguage: { type: Type.STRING },
            codingTestCases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  input: { type: Type.STRING },
                  expectedOutput: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = parseJsonSafe<Record<string, unknown>>(response.text, {});
    const ev = (typeof parsed.evaluation === 'object' && parsed.evaluation !== null
      ? parsed.evaluation
      : {}) as Record<string, unknown>;

    const technicalKnowledge = clampScore(ev.technicalKnowledge);
    const problemSolving = clampScore(ev.problemSolving);
    const communication = clampScore(ev.communication);
    const answerStructure = clampScore(ev.answerStructure);
    const questionRelevance = clampScore(ev.questionRelevance);

    // Deterministic weighted scoring formula per specification:
    // Technical Knowledge 30%, Problem Solving 25%, Communication 20%, Answer Structure 15%, Question Relevance 10%
    const overallScore = Math.round(
      technicalKnowledge * 0.3 +
        problemSolving * 0.25 +
        communication * 0.2 +
        answerStructure * 0.15 +
        questionRelevance * 0.1
    );

    const verdict: 'Correct' | 'Partially Correct' | 'Needs Improvement' =
      overallScore >= 75 ? 'Correct' : overallScore >= 48 ? 'Partially Correct' : 'Needs Improvement';

    const nextDifficulty = ['Beginner', 'Intermediate', 'Advanced'].includes(String(parsed.nextDifficulty))
      ? String(parsed.nextDifficulty)
      : currentDifficulty;

    const nextQuestionType = ['Technical', 'Coding', 'HR', 'Follow-up'].includes(String(parsed.nextQuestionType))
      ? String(parsed.nextQuestionType)
      : interviewType === 'HR'
      ? 'HR'
      : 'Technical';

    res.json({
      evaluation: {
        overallScore,
        technicalKnowledge,
        problemSolving,
        communication,
        answerStructure,
        questionRelevance,
        verdict,
        explanation: safeString(ev.explanation, 1900) || 'Evaluated based on technical depth, problem solving, structure, and relevance.',
        strengths: safeStringArray(ev.strengths, 6, 260),
        weaknesses: safeStringArray(ev.weaknesses, 6, 260),
        missingConcepts: safeStringArray(ev.missingConcepts, 6, 200),
        suggestedAnswer: safeString(ev.suggestedAnswer, 3200) || 'Structure your answer with a clear definition, concrete example, and trade-offs.',
        recommendedTopic: safeString(ev.recommendedTopic, 110) || currentQuestionCategory,
        codeReviewFeedback: codeSubmission ? safeString(ev.codeReviewFeedback, 2800) : '',
        timeComplexity: codeSubmission ? safeString(ev.timeComplexity, 100) : '',
        spaceComplexity: codeSubmission ? safeString(ev.spaceComplexity, 100) : '',
        speechClarityNote: safeString(ev.speechClarityNote, 300),
        speechStructureNote: safeString(ev.speechStructureNote, 300),
      },
      isComplete: isFinalTurn || Boolean(parsed.isComplete),
      interviewerTransition:
        safeString(parsed.interviewerTransition, 600) ||
        (isFinalTurn
          ? 'Thank you for completing all the questions. Let us wrap up and review your detailed performance analysis.'
          : 'Thank you for walking through that. Let us move to the next question.'),
      nextDifficulty,
      nextQuestion: isFinalTurn ? '' : safeString(parsed.nextQuestion, 1800),
      nextQuestionCategory: safeString(parsed.nextQuestionCategory, 80) || (topics[turnIndex % Math.max(1, topics.length)] ?? jobRole),
      nextQuestionType,
      isCodingQuestion: !isFinalTurn && Boolean(parsed.isCodingQuestion),
      codingPromptStarter: safeString(parsed.codingPromptStarter, 2000),
      recommendedLanguage: safeString(parsed.recommendedLanguage, 30) || codeLanguage,
      codingTestCases: Array.isArray(parsed.codingTestCases) ? parsed.codingTestCases.slice(0, 5) : [],
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to evaluate answer and generate next question.');
  }
});

// 4. Post-Interview Executive Performance Summary
app.post('/api/interview/report', verifyFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  try {
    const body = req.body as {
      jobRole?: string;
      interviewType?: string;
      difficulty?: string;
      mode?: string;
      turns?: Array<{
        question: string;
        questionCategory: string;
        overallScore: number;
        verdict: string;
        strengths?: string[];
        weaknesses?: string[];
        recommendedTopic?: string;
      }>;
      speechSummary?: {
        avgWordsPerMinute?: number;
        totalFillerWords?: number;
        avgAnswerDurationSec?: number;
        totalPauses?: number;
      };
    };

    const jobRole = safeString(body.jobRole, 80) || 'Software Engineer';
    const interviewType = safeString(body.interviewType, 30) || 'Technical';
    const difficulty = safeString(body.difficulty, 30) || 'Intermediate';
    const mode = safeString(body.mode, 20) || 'Text';
    const turns = Array.isArray(body.turns) ? body.turns.slice(0, 25) : [];

    const turnDigest = turns
      .map(
        (t, idx) =>
          `Q${idx + 1} [${safeString(t.questionCategory, 60)}] Score ${clampScore(t.overallScore)} (${safeString(t.verdict, 30)}): Strengths=${(t.strengths ?? []).join('; ')} | Weaknesses=${(t.weaknesses ?? []).join('; ')} | Recommended Topic=${safeString(t.recommendedTopic, 80)}`
      )
      .join('\n');

    const prompt = `Synthesize a clear, objective post-interview performance report for a ${difficulty} ${interviewType} interview for ${jobRole} (Mode: ${mode}).
Base every observation strictly on these question-level evaluations:
${turnDigest || 'Single-turn brief session.'}
${
  body.speechSummary
    ? `Speech Metrics Summary: Avg WPM=${body.speechSummary.avgWordsPerMinute ?? 0}, Total Fillers=${body.speechSummary.totalFillerWords ?? 0}, Avg Answer Duration=${body.speechSummary.avgAnswerDurationSec ?? 0}s, Pauses=${body.speechSummary.totalPauses ?? 0}. (Do NOT infer personality, intelligence, honesty, or emotional confidence.)`
    : ''
}

Provide:
- executiveSummary (3-4 crisp, specific sentences)
- strongestAreas (3-5 concrete strengths observed)
- weakestAreas (3-5 specific gaps observed)
- recommendations (5 concrete, prioritized next practice actions)
- pronunciationAndClarityNote (short objective pacing/clarity feedback if voice/video, else empty string)
- sentenceStructureNote (short objective sentence/STAR structure feedback)`;

    const response = await ai.models.generateContent({
      model: MODEL_TEXT,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            strongestAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
            weakestAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            pronunciationAndClarityNote: { type: Type.STRING },
            sentenceStructureNote: { type: Type.STRING },
          },
        },
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(response.text, {});
    res.json({
      executiveSummary: safeString(data.executiveSummary, 1800) || 'Interview completed. Review each question breakdown below for targeted improvements.',
      strongestAreas: safeStringArray(data.strongestAreas, 8, 220),
      weakestAreas: safeStringArray(data.weakestAreas, 8, 220),
      recommendations: safeStringArray(data.recommendations, 10, 320),
      pronunciationAndClarityNote: safeString(data.pronunciationAndClarityNote, 320),
      sentenceStructureNote: safeString(data.sentenceStructureNote, 320),
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate post-interview performance summary.');
  }
});

// 5. Personalized Improvement Roadmap Generator (Historical Weakness Synthesis)
app.post('/api/roadmap/generate', verifyFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  try {
    const body = req.body as {
      targetRole?: string;
      interviews?: Array<{
        jobRole: string;
        overallScore: number;
        technicalScore?: number;
        problemSolvingScore?: number;
        communicationScore?: number;
        weakestAreas?: string[];
        topics?: string[];
      }>;
      weakTopics?: Array<{ topic: string; avgScore: number; occurrences: number }>;
      resumeSkills?: string[];
    };

    const targetRole = safeString(body.targetRole, 80) || 'Software Engineer';
    const interviews = Array.isArray(body.interviews) ? body.interviews.slice(0, 15) : [];
    const weakTopics = Array.isArray(body.weakTopics) ? body.weakTopics.slice(0, 15) : [];
    const resumeSkills = safeStringArray(body.resumeSkills, 25, 60);

    const prompt = `Build a personalized 7-day engineering interview improvement roadmap for a candidate targeting "${targetRole}".
Historical Performance Data (${interviews.length} interviews):
${interviews
  .map(
    (s, i) =>
      `Session ${i + 1} (${safeString(s.jobRole, 60)}): Overall=${clampScore(s.overallScore)}, Tech=${clampScore(s.technicalScore ?? 0)}, ProblemSolving=${clampScore(s.problemSolvingScore ?? 0)}, Comm=${clampScore(s.communicationScore ?? 0)}, WeakAreas=${(s.weakestAreas ?? []).join(', ')}`
  )
  .join('\n') || 'No past interviews yet — build a high-leverage foundational roadmap for the target role.'}

Recurring Weak Subjects Detected:
${weakTopics.map((w) => `- ${safeString(w.topic, 80)}: avg ${clampScore(w.avgScore)}/100 across ${Number(w.occurrences) || 1} turns`).join('\n') || 'General core CS & role fundamentals.'}

Candidate Resume Skills: ${resumeSkills.join(', ') || 'Not specified'}

Return a rich, actionable JSON roadmap with:
- weakSubjects (3-5 items with subject, averageScore, priority High/Medium/Low, diagnosis, and 4 keyTopics)
- dailyGoals (7 daily items with id like "day-1", dayLabel "Day 1", title, subject, estimatedMinutes, actionDetail)
- recommendedConcepts (4-6 subject groups with concepts array)
- practiceQuestions (6 targeted practice questions with topic, question, hint)
- codingChallenges (4 relevant coding/SQL/design challenges with id, title, topic, difficulty Beginner/Intermediate/Advanced, prompt, targetComplexity)
- revisionSchedule (7 days with day, focusArea, activity)`;

    const response = await ai.models.generateContent({
      model: MODEL_TEXT,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            weakSubjects: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  averageScore: { type: Type.NUMBER },
                  priority: { type: Type.STRING, enum: ['High', 'Medium', 'Low'] },
                  diagnosis: { type: Type.STRING },
                  keyTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            dailyGoals: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  dayLabel: { type: Type.STRING },
                  title: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  estimatedMinutes: { type: Type.NUMBER },
                  actionDetail: { type: Type.STRING },
                },
              },
            },
            recommendedConcepts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  subject: { type: Type.STRING },
                  concepts: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
            practiceQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  question: { type: Type.STRING },
                  hint: { type: Type.STRING },
                },
              },
            },
            codingChallenges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
                  prompt: { type: Type.STRING },
                  targetComplexity: { type: Type.STRING },
                },
              },
            },
            revisionSchedule: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  day: { type: Type.STRING },
                  focusArea: { type: Type.STRING },
                  activity: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(response.text, {});
    res.json({
      targetRole,
      weakSubjects: Array.isArray(data.weakSubjects) ? data.weakSubjects.slice(0, 10) : [],
      dailyGoals: Array.isArray(data.dailyGoals) ? data.dailyGoals.slice(0, 14) : [],
      recommendedConcepts: Array.isArray(data.recommendedConcepts) ? data.recommendedConcepts.slice(0, 12) : [],
      practiceQuestions: Array.isArray(data.practiceQuestions) ? data.practiceQuestions.slice(0, 12) : [],
      codingChallenges: Array.isArray(data.codingChallenges) ? data.codingChallenges.slice(0, 10) : [],
      revisionSchedule: Array.isArray(data.revisionSchedule) ? data.revisionSchedule.slice(0, 14) : [],
      basedOnInterviewCount: interviews.length,
    });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to generate personalized learning roadmap.');
  }
});

// 6. Gemini Text-to-Speech for AI Interviewer Voice
app.post('/api/speech/tts', verifyFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  try {
    const text = safeString((req.body as { text?: string })?.text, 1200);
    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const response = await ttsAi.models.generateContent({
      model: MODEL_TTS,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: 'Calm, articulate senior engineering interviewer',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'No audio returned from TTS service.' });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to synthesize interviewer voice.');
  }
});

// 7. Gemini Audio Transcription (Fallback/Enhancement for Voice & Video Interviews)
app.post('/api/speech/transcribe', verifyFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }

  try {
    const body = req.body as { audioBase64?: string; mimeType?: string };
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    const mimeType = ['audio/webm', 'audio/wav', 'audio/mp3', 'audio/ogg', 'audio/mp4'].includes(String(body.mimeType))
      ? String(body.mimeType)
      : 'audio/webm';

    if (!audioBase64 || audioBase64.length > 14 * 1024 * 1024) {
      res.status(400).json({ error: 'Valid audio payload is required.' });
      return;
    }

    const response = await ai.models.generateContent({
      model: MODEL_TRANSCRIBE,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          { text: 'Transcribe the candidate speech accurately verbatim, including filler words like um, uh, like, you know if spoken.' },
        ],
      },
    });

    res.json({ transcript: (response.text ?? '').trim() });
  } catch (err) {
    handleGeminiError(res, err, 'Failed to transcribe recorded audio.');
  }
});

// Mount Vite dev middleware or static dist bundle
async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InterviewPilot AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start InterviewPilot AI server:', err);
  process.exit(1);
});
