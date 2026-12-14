import {
  BrowserProfile,
  TinyFish,
  type AgentRunParams,
  type OutputSchema,
} from "@tiny-fish/sdk";

let cachedClient: TinyFish | null = null;

export function isTinyFishConfigured(): boolean {
  const key = process.env.TINYFISH_API_KEY?.trim();
  return Boolean(key && key !== "your_tinyfish_api_key_here");
}

export function getTinyFishClient(): TinyFish {
  if (!isTinyFishConfigured()) {
    throw new Error(
      "TINYFISH_API_KEY is not configured. Set TINYFISH_API_KEY in .env.local to enable live retailer automation."
    );
  }
  if (!cachedClient) {
    cachedClient = new TinyFish({
      apiKey: process.env.TINYFISH_API_KEY!.trim(),
    });
  }
  return cachedClient;
}

export interface TinyFishStreamCallbacks {
  onStarted?: (runId: string) => void;
  onStreamingUrl?: (streamingUrl: string) => void;
  onProgress?: (purpose: string) => void;
}

export interface TinyFishRunOutcome<T = Record<string, unknown>> {
  ok: boolean;
  run_id: string | null;
  streaming_url: string | null;
  result: T | null;
  error_message: string | null;
  error_category: string | null;
  is_blocked: boolean;
}

function detectBlockedMessage(msg: string | null | undefined): boolean {
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes("captcha") ||
    lower.includes("access denied") ||
    lower.includes("cloudflare") ||
    lower.includes("403") ||
    lower.includes("bot") ||
    lower.includes("blocked") ||
    lower.includes("human verification")
  );
}

/**
 * Executes a live TinyFish browser agent task using SSE streaming (`client.agent.stream`)
 * with Indian proxy routing, stealth browser profile, structured `output_schema`,
 * and bounded timeout cancellation.
 */
export async function runTinyFishExtraction<T = Record<string, unknown>>(params: {
  url: string;
  goal: string;
  outputSchema: OutputSchema;
  timeoutMs?: number;
  maxSteps?: number;
  browserProfile?: "lite" | "stealth";
  useIndiaProxy?: boolean;
  callbacks?: TinyFishStreamCallbacks;
}): Promise<TinyFishRunOutcome<T>> {
  if (!isTinyFishConfigured()) {
    return {
      ok: false,
      run_id: null,
      streaming_url: null,
      result: null,
      error_message:
        "TinyFish API key is missing. Configure TINYFISH_API_KEY in .env.local to run live retailer searches.",
      error_category: "CONFIG_MISSING",
      is_blocked: false,
    };
  }

  const client = getTinyFishClient();
  const timeoutMs =
    params.timeoutMs ??
    Number(process.env.DEALSENSE_TINYFISH_TIMEOUT_MS || "150000");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let runId: string | null = null;
  let streamingUrl: string | null = null;
  let finalResult: T | null = null;
  let finalError: string | null = null;
  let finalCategory: string | null = null;
  let completedOk = false;

  const requestParams: AgentRunParams = {
    url: params.url,
    goal: params.goal,
    browser_profile:
      params.browserProfile === "lite"
        ? BrowserProfile.LITE
        : BrowserProfile.STEALTH,
    output_schema: params.outputSchema,
  };

  if (params.useIndiaProxy !== false) {
    requestParams.proxy_config = {
      enabled: true,
      country_code: "IN",
    };
  }

  try {
    const stream = await client.agent.stream(requestParams, {
      signal: controller.signal,
      onStarted: (event) => {
        runId = event.run_id;
        params.callbacks?.onStarted?.(event.run_id);
      },
      onStreamingUrl: (event) => {
        streamingUrl = event.streaming_url;
        params.callbacks?.onStreamingUrl?.(event.streaming_url);
      },
      onProgress: (event) => {
        params.callbacks?.onProgress?.(event.purpose);
      },
    });

    for await (const event of stream) {
      if (event.type === "STARTED") {
        runId = event.run_id;
      } else if (event.type === "STREAMING_URL") {
        streamingUrl = event.streaming_url;
      } else if (event.type === "COMPLETE") {
        runId = event.run_id;
        if (event.status === "COMPLETED" && event.result) {
          completedOk = true;
          finalResult = event.result as T;
        } else {
          completedOk = false;
          finalError =
            event.error?.message ??
            `TinyFish run ended with status ${event.status}`;
          finalCategory = event.error?.category ?? event.status;
        }
      }
    }

    return {
      ok: completedOk,
      run_id: runId,
      streaming_url: streamingUrl,
      result: finalResult,
      error_message: finalError,
      error_category: finalCategory,
      is_blocked: detectBlockedMessage(finalError),
    };
  } catch (err: unknown) {
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || err.message.toLowerCase().includes("abort"));
    const message = isAbort
      ? `Timed out after ${Math.round(timeoutMs / 1000)}s while extracting live page`
      : err instanceof Error
        ? err.message
        : "Unknown TinyFish execution error";
    return {
      ok: false,
      run_id: runId,
      streaming_url: streamingUrl,
      result: null,
      error_message: message,
      error_category: isAbort ? "TIMEOUT" : "SDK_ERROR",
      is_blocked: detectBlockedMessage(message),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Optional stretch feature: creates a TinyMonitor scheduled fetch watch
 * on a verified product URL.
 */
export async function createTinyFishPriceMonitor(params: {
  url: string;
  name: string;
  purpose: string;
  scheduleCron?: string;
}): Promise<{ ok: boolean; monitorId?: string; error?: string }> {
  if (!isTinyFishConfigured()) {
    return {
      ok: false,
      error: "TINYFISH_API_KEY is not configured.",
    };
  }
  try {
    const client = getTinyFishClient();
    const res = await client.monitors.create({
      type: "fetch",
      schedule_cron: params.scheduleCron ?? "0 */6 * * *",
      name: params.name,
      purpose: params.purpose,
      config: {
        url: params.url,
        format: "markdown",
      },
    });
    return { ok: true, monitorId: res.monitor.id };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to create TinyMonitor",
    };
  }
}
