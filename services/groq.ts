import { TestQuestion } from '@/features/assignments';
import { apiClient } from '@/services/api';

export type QuestionDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface GenerateMcqParams {
  topic: string;
  subject?: string;
  difficulty: QuestionDifficulty;
  classGrade?: string;
}

export interface GeneratedMcqResult {
  questions: TestQuestion[];
  topic: string;
  difficulty: QuestionDifficulty;
  source: 'GROQ_AI' | 'CURRICULUM_ENGINE';
}

/**
 * Requests 10 institutional MCQs from the authenticated backend AI proxy.
 * Groq credentials remain strictly on the server, with offline curriculum fallback.
 */
export async function generate10McqsWithGroq(
  params: GenerateMcqParams
): Promise<GeneratedMcqResult> {
  try {
    const res = await apiClient.post<{
      success?: boolean;
      questions?: TestQuestion[];
      topic?: string;
      difficulty?: QuestionDifficulty;
      source?: 'GROQ_AI';
    }>('/api/teacher/assignments/generate-mcq', params, { timeout: 30000 });

    if (res.data?.success && Array.isArray(res.data.questions) && res.data.questions.length > 0) {
      return {
        questions: res.data.questions,
        topic: res.data.topic || params.topic,
        difficulty: res.data.difficulty || params.difficulty,
        source: 'GROQ_AI',
      };
    }
  } catch (err) {
    console.warn('Backend MCQ generator fallback triggered:', err);
  }

  return {
    questions: generateCurriculumFallbackMcqs(params.topic, params.difficulty, params.subject),
    topic: params.topic,
    difficulty: params.difficulty,
    source: 'CURRICULUM_ENGINE',
  };
}

/**
 * Intelligent institutional fallback generator that creates 10 structured MCQs for any given topic
 * when offline or before a Groq API key is configured.
 */
function generateCurriculumFallbackMcqs(
  topic: string,
  difficulty: QuestionDifficulty,
  subject?: string
): TestQuestion[] {
  const cleanTopic = topic.trim() || 'Core Fundamentals';
  const cleanSubject = subject?.trim() || 'this subject';

  const templates = [
    {
      q: `Which foundational concept is central to understanding ${cleanTopic} in ${cleanSubject}?`,
      opts: [
        `Core principles and defining relationships of ${cleanTopic}`,
        `Unrelated memorization without conceptual context`,
        `Arbitrary assumptions lacking supporting evidence`,
        `Isolated exceptions that contradict standard rules`,
      ],
      correct: 0,
      exp: `In ${cleanSubject}, mastering ${cleanTopic} begins with its core definitions and foundational relationships.`,
    },
    {
      q: `When studying ${cleanTopic} at a ${difficulty.toLowerCase()} level, what should be verified first?`,
      opts: [
        `Key definitions, scope, and primary conditions of ${cleanTopic}`,
        `Skipping foundational terms to guess the final conclusion`,
        `Ignoring context and boundary constraints`,
        `Treating every case as identical without analysis`,
      ],
      correct: 0,
      exp: `Checking definitions, scope, and conditions ensures accurate reasoning across ${cleanSubject}.`,
    },
    {
      q: `Which approach best demonstrates applied understanding of ${cleanTopic}?`,
      opts: [
        `Connecting ${cleanTopic} concepts to real examples and structured reasoning`,
        `Repeating keywords without explaining how they relate`,
        `Relying solely on unverified assumptions`,
        `Ignoring cause-and-effect or structural patterns`,
      ],
      correct: 0,
      exp: `Applying ${cleanTopic} through structured examples and reasoning demonstrates true comprehension.`,
    },
    {
      q: `In ${cleanSubject}, how does ${cleanTopic} relate to broader unit objectives?`,
      opts: [
        `It builds a structured bridge to advanced concepts in ${cleanSubject}`,
        `It is completely disconnected from the rest of the syllabus`,
        `It replaces all prior foundational knowledge`,
        `It only applies outside standard curriculum assessments`,
      ],
      correct: 0,
      exp: `${cleanTopic} connects directly to subsequent topics and assessments in ${cleanSubject}.`,
    },
    {
      q: `Which common mistake should students avoid when answering questions on ${cleanTopic}?`,
      opts: [
        `Misinterpreting key terms or overlooking qualifying details`,
        `Reading the prompt carefully before selecting an answer`,
        `Checking consistency with ${cleanSubject} principles`,
        `Comparing multiple candidate explanations systematically`,
      ],
      correct: 0,
      exp: `Carefully checking qualifying details and terminology prevents common errors in ${cleanTopic}.`,
    },
    {
      q: `What distinguishes a ${difficulty.toLowerCase()}-level problem on ${cleanTopic} from basic recall?`,
      opts: [
        `Multi-step analysis combining ${cleanTopic} concepts with context`,
        `Zero connection to ${cleanSubject} terminology`,
        `Requiring random guessing instead of reasoning`,
        `Omitting all supporting rationale`,
      ],
      correct: 0,
      exp: `Higher-order questions in ${cleanSubject} evaluate multi-step reasoning and contextual application.`,
    },
    {
      q: `When comparing two explanations of ${cleanTopic}, which criterion identifies the strongest answer?`,
      opts: [
        `Logical consistency with established ${cleanSubject} principles and evidence`,
        `Using the longest sentence regardless of accuracy`,
        `Ignoring counterexamples or edge cases`,
        `Relying on informal opinion over curriculum concepts`,
      ],
      correct: 0,
      exp: `Strong answers in ${cleanSubject} are grounded in established principles and supporting evidence.`,
    },
    {
      q: `How can ${cleanTopic} be effectively reviewed before an examination in ${cleanSubject}?`,
      opts: [
        `Practicing concept application, key distinctions, and worked examples`,
        `Memorizing option letters without reading the questions`,
        `Skipping practice problems on unfamiliar subtopics`,
        `Avoiding self-testing until after the exam`,
      ],
      correct: 0,
      exp: `Active recall and worked examples reinforce retention of ${cleanTopic} in ${cleanSubject}.`,
    },
    {
      q: `What role does evidence or structured justification play in ${cleanTopic}?`,
      opts: [
        `It validates conclusions and clarifies why alternative claims fail`,
        `It is unnecessary if the conclusion sounds familiar`,
        `It contradicts standard ${cleanSubject} methodology`,
        `It only matters for unrelated subjects`,
      ],
      correct: 0,
      exp: `Structured justification is essential in ${cleanSubject} to distinguish valid conclusions from distractors.`,
    },
    {
      q: `Which takeaway best summarizes the importance of ${cleanTopic} in ${cleanSubject}?`,
      opts: [
        `It provides essential conceptual clarity for mastering ${cleanSubject}`,
        `It is obsolete and excluded from modern ${cleanSubject} curricula`,
        `It has no practical or analytical value`,
        `It cannot be tested through structured questions`,
      ],
      correct: 0,
      exp: `A solid grasp of ${cleanTopic} supports long-term mastery across ${cleanSubject}.`,
    },
  ];

  return templates.map((t, i) => ({
    id: `fbq-${Date.now()}-${i + 1}`,
    question: `Q${i + 1}. [${difficulty} • ${cleanTopic}] ${t.q}`,
    options: t.opts,
    correctOptionIndex: t.correct,
    marks: 2,
    explanation: t.exp,
  }));
}
