import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { normalizePhone, parseFullDate, parsePartialDate } from "../normalize.js";
import { EducationLevel, type ExtractedCV, formatIssues } from "../schema.js";
import type { ExtractionResult, Extractor, PageText, Usage } from "../types.js";
import { SYSTEM_PROMPT, userPrompt } from "./prompt.js";

// The schema sent to the model: same shape as ExtractedCV, but evidence carries only page + quote
// (exact character offsets are computed by the verifier, not trusted from the model).
const LlmEvidence = z.object({ page: z.number(), quote: z.string() });
const LlmConfidence = z.enum(["high", "medium", "low"]);
const F = <T extends z.ZodTypeAny>(t: T) =>
  z.object({ value: t.nullable(), evidence: LlmEvidence.nullable(), confidence: LlmConfidence });
const LlmCV = z.object({
  fullName: F(z.string()),
  dateOfBirth: F(z.string()),
  phone: F(z.string()),
  email: F(z.string()),
  city: F(z.string()),
  languageOfDocument: z.enum(["id", "en", "mixed"]),
  education: z.array(
    z.object({ institution: F(z.string()), level: F(EducationLevel), startYear: F(z.number()), endYear: F(z.number()) }),
  ),
  workHistory: z.array(
    z.object({ employer: F(z.string()), role: F(z.string()), startDate: F(z.string()), endDate: F(z.string()) }),
  ),
  certifications: z.array(F(z.string())),
});

/** USD per million tokens (input, output). Update when prices change. */
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

export const DEFAULT_MODEL = "claude-haiku-5-5";

export interface AnthropicExtractorOptions {
  model?: string;
  client?: Anthropic;
  effort?: "low" | "medium" | "high";
}

/** Optional LLM adapter. Structured output validated by Zod, one retry with the validation errors. */
export class AnthropicExtractor implements Extractor {
  readonly name = "anthropic";
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly effort: "low" | "medium" | "high";

  constructor(opts: AnthropicExtractorOptions = {}) {
    this.client = opts.client ?? new Anthropic();
    this.model = opts.model ?? process.env.CV_MODEL ?? DEFAULT_MODEL;
    this.effort = opts.effort ?? "low";
  }

  async extract(pages: PageText[]): Promise<ExtractionResult> {
    const usage: Usage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const prompt = userPrompt(pages);
    let messages: Anthropic.MessageParam[] = [{ role: "user", content: prompt }];
    let lastIssues: string[] = [];

    for (let attempt = 1; attempt <= 2; attempt++) {
      let response: Awaited<ReturnType<typeof this.call>>;
      try {
        response = await this.call(messages);
      } catch (err) {
        // The SDK throws (rather than returning) when the reply isn't valid JSON for the schema.
        if (!(err instanceof Anthropic.AnthropicError) || err instanceof Anthropic.APIError) throw err;
        lastIssues = [err.message];
        messages = [
          {
            role: "user",
            content: `${prompt}\n\nA previous attempt failed validation: ${err.message}. Return JSON that matches the schema.`,
          },
        ];
        continue;
      }
      usage.inputTokens += response.usage.input_tokens;
      usage.outputTokens += response.usage.output_tokens;
      const price = PRICES[this.model];
      usage.costUsd = price ? (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1e6 : Number.NaN;

      if (response.stop_reason === "refusal")
        throw new Error(`Model declined the request (${response.stop_details?.category ?? "no category"})`);

      const parsed = response.parsed_output;
      if (parsed) {
        const cv = normalise(parsed);
        const issues = formatIssues(cv);
        if (issues.length === 0) return { cv, usage, attempts: attempt, model: this.model };
        lastIssues = issues;
      } else {
        lastIssues = [
          response.stop_reason === "max_tokens"
            ? "the response was cut off; keep quotes short"
            : "the output did not match the JSON schema",
        ];
      }

      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      messages = [
        ...messages,
        { role: "assistant", content: text || "{}" },
        {
          role: "user",
          content: `Your output failed validation:\n- ${lastIssues.join("\n- ")}\nReturn the full corrected JSON. Use null rather than guessing.`,
        },
      ];
    }
    throw new ExtractionValidationError(lastIssues);
  }

  private call(messages: Anthropic.MessageParam[]) {
    return this.client.messages.parse({
      model: this.model,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages,
      output_config: { format: zodOutputFormat(LlmCV), effort: this.effort },
    });
  }
}

export class ExtractionValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Extraction failed validation after a retry: ${issues.join("; ")}`);
  }
}

/** Deterministic clean-up of common format slips before validating (e.g. "0812-..." instead of "+62812..."). */
function normalise(raw: z.infer<typeof LlmCV>): ExtractedCV {
  const cv = structuredClone(raw) as ExtractedCV;
  if (cv.phone.value) cv.phone.value = normalizePhone(cv.phone.value) ?? cv.phone.value;
  if (cv.dateOfBirth.value && !/^\d{4}-\d{2}-\d{2}$/.test(cv.dateOfBirth.value))
    cv.dateOfBirth.value = parseFullDate(cv.dateOfBirth.value) ?? cv.dateOfBirth.value;
  for (const job of cv.workHistory) {
    for (const k of ["startDate", "endDate"] as const) {
      const v = job[k].value;
      if (v && v !== "present" && !/^\d{4}(-\d{2})?$/.test(v)) job[k].value = parsePartialDate(v) ?? v;
    }
  }
  if (cv.email.value) cv.email.value = cv.email.value.trim().toLowerCase();
  return cv;
}
