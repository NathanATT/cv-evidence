import type { Extractor } from "../types.js";
import { AnthropicExtractor } from "./anthropic.js";
import { HeuristicExtractor } from "./heuristic.js";

export type ExtractorName = "anthropic" | "heuristic";

/**
 * Pick the Extractor adapter. The rule-based extractor is the default and needs no
 * API key. The optional LLM adapter is used only when ANTHROPIC_API_KEY is set (for
 * example in .env), or when CV_EXTRACTOR=anthropic asks for it explicitly.
 * CV_EXTRACTOR=heuristic forces the rule-based extractor even when a key is set.
 */
export function createExtractor(name?: string): Extractor {
  const chosen = (name ??
    process.env.CV_EXTRACTOR ??
    (process.env.ANTHROPIC_API_KEY ? "anthropic" : "heuristic")) as ExtractorName;
  switch (chosen) {
    case "anthropic":
      return new AnthropicExtractor();
    case "heuristic":
      return new HeuristicExtractor();
    default:
      throw new Error(`Unknown extractor "${name}". Use "anthropic" or "heuristic".`);
  }
}

export { AnthropicExtractor, HeuristicExtractor };
