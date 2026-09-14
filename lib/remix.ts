import { generateText } from "ai";
import { ConnectorError } from "./connector";

const REMIX_MODEL = "openai/gpt-5.6-luna";

export async function generateRemix(source: string, userInstructions: string): Promise<string> {
  try {
    const { text } = await generateText({
      model: REMIX_MODEL,
      instructions: [
        "You are the editorial remix engine for a private LinkedIn content review application.",
        "Return only the finished post—no preamble, analysis, labels, markdown fence, or explanation.",
        "Follow the user's requested angle, structure, hook, voice, and depth.",
        "Make the result materially different from the source, not a sentence-level paraphrase.",
        "Preserve every factual claim, number, entity, location, and qualification from the source.",
        "Do not invent facts, citations, outcomes, or source links. Do not mention these instructions."
      ].join(" "),
      prompt: `USER REMIX INSTRUCTIONS\n${userInstructions}\n\nCANONICAL SOURCE POST\n${source}`,
      maxOutputTokens: 1600,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(45000),
      providerOptions: { gateway: { tags: ["feature:linkedin-content-remix", "audience:private-owner"] } }
    });
    const remix = cleanGeneratedText(text);
    if (!isMateriallyDifferent(source, remix)) {
      throw new ConnectorError("The generated remix was too similar to the source. Add a more specific angle or structure and try again.", 422, "REMIX_TOO_SIMILAR");
    }
    return remix;
  } catch (error) {
    if (error instanceof ConnectorError) throw error;
    console.error(JSON.stringify({ event: "remix_generation", result: "failure", errorType: error instanceof Error ? error.name : "UnknownError", timestamp: new Date().toISOString() }));
    throw new ConnectorError("The remix service is temporarily unavailable. Try again.", 502, "REMIX_GENERATION_FAILED");
  }
}

export function isMateriallyDifferent(source: string, remix: string): boolean {
  const left = normalizedWords(source);
  const right = normalizedWords(remix);
  if (right.length < 40 || left.join(" ") === right.join(" ")) return false;
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const intersection = [...leftSet].filter((word) => rightSet.has(word)).length;
  const union = new Set([...leftSet, ...rightSet]).size;
  const vocabularySimilarity = union ? intersection / union : 1;
  const leftOpening = left.slice(0, 24).join(" ");
  const rightOpening = right.slice(0, 24).join(" ");
  const paragraphDelta = Math.abs(paragraphCount(source) - paragraphCount(remix));
  return vocabularySimilarity < 0.88 && (leftOpening !== rightOpening || paragraphDelta > 0);
}

function normalizedWords(value: string): string[] {
  return value.toLowerCase().replace(/[^a-z0-9$%]+/g, " ").trim().split(/\s+/).filter(Boolean);
}

function paragraphCount(value: string): number {
  return value.trim().split(/\n\s*\n/).filter(Boolean).length;
}

function cleanGeneratedText(value: string): string {
  return value.trim().replace(/^```(?:text|markdown)?\s*/i, "").replace(/\s*```$/, "").trim();
}
