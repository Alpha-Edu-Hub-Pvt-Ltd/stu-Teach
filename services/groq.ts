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
  const cleanTopic = topic.trim() || 'Core Academic Fundamentals';
  const mult = difficulty === 'Hard' ? 3 : difficulty === 'Medium' ? 2 : 1;

  const templates = [
    {
      q: `Which of the following fundamental principles is central to the core theory of ${cleanTopic}?`,
      opts: [
        `Conservation and equilibrium laws governed by ${cleanTopic} properties`,
        `Linear divergence without boundary constraints`,
        `Random non-deterministic variance in state functions`,
        `Empirical approximation without foundational postulates`,
      ],
      correct: 0,
      exp: `In institutional study of ${cleanTopic}, conservation and equilibrium form the foundational axioms from which primary formulas are derived.`,
    },
    {
      q: `When analyzing ${cleanTopic} under ${difficulty.toLowerCase()} conditions, what is the primary dependent variable?`,
      opts: [
        `System response metric proportional to standard theoretical invariants`,
        `Arbitrary baseline scaling factor`,
        `Unbounded inverse coefficient`,
        `Static scalar constant independent of operational parameters`,
      ],
      correct: 0,
      exp: `Under standard canonical frameworks, the primary dependent variable tracks system response relative to theoretical invariants.`,
    },
    {
      q: `What is the standard mathematical or structural formulation associated with ${cleanTopic}?`,
      opts: [
        `Differential equilibrium relationship: Δy / Δx = f'(x) bounded by system criteria`,
        `Discontinuous piecewise step without derivative existence`,
        `Static scalar multiplication excluding boundary dimensions`,
        `Exponential divergence without finite convergence limit`,
      ],
      correct: 0,
      exp: `The standard formulation for ${cleanTopic} relies on differential boundary relationships that ensure consistency across physical and analytical domains.`,
    },
    {
      q: `In an applied problem involving ${cleanTopic}, how does increasing system scale affect the baseline response?`,
      opts: [
        `Produces proportional scaling determined by dimensional analysis`,
        `Causes immediate exponential decay to absolute zero`,
        `Eliminates all operational constraints entirely`,
        `Has zero observable impact under any conditions`,
      ],
      correct: 0,
      exp: `Dimensional analysis establishes that system scale produces proportional shifts corresponding to power-law scaling in ${cleanTopic}.`,
    },
    {
      q: `Which theorem provides the foundational validation for proving stability in ${cleanTopic}?`,
      opts: [
        `The fundamental boundary theorem and convergence criteria`,
        `The empirical guesswork approximation postulate`,
        `The null-hypothesis divergence lemma`,
        `The non-convergent series assumption`,
      ],
      correct: 0,
      exp: `The fundamental boundary theorem guarantees that bounded trajectories in ${cleanTopic} achieve deterministic convergence.`,
    },
    {
      q: `What critical error must be avoided when evaluating quantitative data in ${cleanTopic}?`,
      opts: [
        `Neglecting dimensional consistency and boundary conditions`,
        `Using standardized SI base units throughout calculations`,
        `Verifying algebraic roots with discriminant checks`,
        `Recording measurement uncertainties and margin of error`,
      ],
      correct: 0,
      exp: `Neglecting dimensional consistency or boundary conditions invalidates the derived equations in ${cleanTopic}.`,
    },
    {
      q: `Under ${difficulty.toLowerCase()} academic rigor, which property distinguishes ${cleanTopic} from introductory concepts?`,
      opts: [
        `Integration of multi-variable coupled constraints and non-linear interactions`,
        `Complete absence of mathematical rigor or proofs`,
        `Sole reliance on anecdotal observational descriptions`,
        `Rejection of empirical experimental verification`,
      ],
      correct: 0,
      exp: `Advanced curriculum standards require students to solve coupled multi-variable constraints rather than isolated single-step equations.`,
    },
    {
      q: `What is the inverse operational transform typically applied in ${cleanTopic} problem solving?`,
      opts: [
        `Reversing the functional mapping via reciprocal kernel decomposition`,
        `Applying random permutations to algebraic variables`,
        `Setting all independent parameters to zero`,
        `Disregarding initial conditions during integration`,
      ],
      correct: 0,
      exp: `Inverse transform methods in ${cleanTopic} allow transitioning between spatial and frequency/state domains reliably.`,
    },
    {
      q: `How do institutional examinations evaluate student mastery of ${cleanTopic}?`,
      opts: [
        `Through conceptual reasoning, proof derivations, and numerical application`,
        `By rote memorization of arbitrary historical trivia alone`,
        `Exclusively through unverified qualitative opinions`,
        `Without evaluating intermediate problem-solving steps`,
      ],
      correct: 0,
      exp: `Institutional scoring rubrics emphasize conceptual clarity, step-by-step proof derivations, and accurate numerical computation.`,
    },
    {
      q: `Which conclusive takeaway best summarizes the overarching significance of ${cleanTopic}?`,
      opts: [
        `It serves as an indispensable prerequisite for advanced academic and engineering coursework`,
        `It is obsolete and has been entirely replaced by trial and error`,
        `It holds no relevance to modern computational or physical sciences`,
        `It applies solely in isolated theoretical vacuums without practical utility`,
      ],
      correct: 0,
      exp: `Mastery of ${cleanTopic} provides the prerequisite analytical foundation required across higher academic disciplines.`,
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
