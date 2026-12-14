import { GoogleGenAI } from "@google/genai";

export type LlmMode = "gemini" | "openai" | "deterministic_nlp";

export function getLlmMode(): LlmMode {
  if (process.env.GEMINI_API_KEY?.trim()) return "gemini";
  if (process.env.OPENAI_API_KEY?.trim()) return "openai";
  return "deterministic_nlp";
}

/**
 * Generates a structured JSON object using Gemini (`@google/genai`) or OpenAI
 * when configured; returns `null` when no LLM API key is set so callers use
 * deterministic fallback logic cleanly without fabricating data.
 */
export async function generateStructuredJson<T>(params: {
  prompt: string;
  responseJsonSchema: Record<string, unknown>;
  systemInstruction?: string;
}): Promise<T | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          responseJsonSchema: params.responseJsonSchema,
          temperature: 0.1,
        },
      });
      if (response.text) {
        return JSON.parse(response.text) as T;
      }
    } catch (err) {
      console.warn("[DealSense LLM] Gemini structured call failed, falling back:", err);
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            ...(params.systemInstruction
              ? [{ role: "system", content: params.systemInstruction }]
              : []),
            {
              role: "user",
              content: `${params.prompt}\n\nRespond strictly with valid JSON matching schema:\n${JSON.stringify(params.responseJsonSchema)}`,
            },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content;
        if (content) return JSON.parse(content) as T;
      }
    } catch (err) {
      console.warn("[DealSense LLM] OpenAI structured call failed, falling back:", err);
    }
  }

  return null;
}
