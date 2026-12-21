import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { AnthropicExtractor, ExtractionValidationError } from "../src/extractor/anthropic.js";
import { cv, f } from "./helpers.js";

/** A stand-in for the SDK client that replays canned responses and records the requests. */
function fakeClient(outputs: unknown[]) {
  const requests: { messages: Anthropic.MessageParam[] }[] = [];
  const client = {
    messages: {
      parse: async (req: { messages: Anthropic.MessageParam[] }) => {
        requests.push({ messages: structuredClone(req.messages) });
        const parsed = outputs.shift();
        return {
          parsed_output: parsed,
          stop_reason: "end_turn",
          usage: { input_tokens: 2000, output_tokens: 1000 },
          content: [{ type: "text", text: JSON.stringify(parsed) }],
        };
      },
    },
  };
  return { client: client as unknown as Anthropic, requests };
}

const pages = [{ page: 1, text: "Nama: Siti Rahayu" }];

describe("AnthropicExtractor", () => {
  it("returns the first valid output and prices it", async () => {
    const { client, requests } = fakeClient([cv()]);
    const r = await new AnthropicExtractor({ client, model: "claude-haiku-5-5" }).extract(pages);
    expect(r.attempts).toBe(1);
    expect(requests).toHaveLength(1);
    expect(r.usage.costUsd).toBeCloseTo((2000 * 0.1 + 1000 * 0.5) / 1e6);
  });

  it("normalises simple format slips without a retry", async () => {
    const { client } = fakeClient([cv({ phone: f("0810-1234-5678"), dateOfBirth: f("14/03/1998") })]);
    const r = await new AnthropicExtractor({ client }).extract(pages);
    expect(r.attempts).toBe(1);
    expect(r.cv.phone.value).toBe("+6281012345678");
    expect(r.cv.dateOfBirth.value).toBe("1998-03-14");
  });

  it("retries once with the validation errors", async () => {
    const bad = cv({ city: { value: "Bekasi", evidence: null, confidence: "high" } });
    const { client, requests } = fakeClient([bad, cv()]);
    const r = await new AnthropicExtractor({ client }).extract(pages);
    expect(r.attempts).toBe(2);
    const retry = requests[1].messages;
    expect(retry.at(-2)?.role).toBe("assistant");
    expect(String(retry.at(-1)?.content)).toContain("city has a value but no evidence");
  });

  it("gives up after the retry", async () => {
    const bad = cv({ dateOfBirth: f("sometime in 1998") });
    const { client } = fakeClient([bad, bad]);
    await expect(new AnthropicExtractor({ client }).extract(pages)).rejects.toBeInstanceOf(ExtractionValidationError);
  });
});
