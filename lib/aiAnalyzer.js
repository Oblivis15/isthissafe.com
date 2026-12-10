// V1 placeholder: returns no AI delta so the pipeline stays fast and zero-cost.
// In V2, plug your LLM call here and return { extraScore, extraReasons, sourceTag }.
export async function analyzeWithAI(_text, _context = {}) {
  return {
    extraScore: 0,
    extraReasons: [],
    sourceTag: null
  };
}