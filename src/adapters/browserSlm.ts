export interface BrowserSlmModelOption {
  id: string;
  label: string;
  approxSizeLabel: string;
}

export const DEFAULT_BROWSER_SLM_MODEL = "Llama-3.2-1B-Instruct-q4f16_1-MLC";

export const BROWSER_SLM_MODELS: readonly BrowserSlmModelOption[] = [
  { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", label: "Llama 3.2 1B Instruct (q4f16)", approxSizeLabel: "~880 MB" },
  { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", label: "Qwen 2.5 1.5B Instruct (q4f16)", approxSizeLabel: "~1.1 GB" },
  { id: "SmolLM2-360M-Instruct-q4f16_1-MLC", label: "SmolLM2 360M Instruct (q4f16)", approxSizeLabel: "~250 MB" },
];

export interface BrowserSlmChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface BrowserSlmEngine {
  chat: {
    completions: {
      create(request: {
        messages: BrowserSlmChatMessage[];
        temperature?: number;
        response_format?: { type: "json_object" };
      }): Promise<{ choices?: Array<{ message?: { content?: unknown } }> }>;
    };
  };
}

export type BrowserSlmEngineLoader = (
  model: string,
  options?: { onProgress?: (text: string) => void },
) => Promise<BrowserSlmEngine>;

export function isWebGPUAvailable(): boolean {
  if (typeof navigator === "undefined") return false;
  return Boolean((navigator as Navigator & { gpu?: unknown }).gpu);
}

const cachedEngines = new Map<string, Promise<BrowserSlmEngine>>();

async function loadWebLLMEngine(
  model: string,
  onProgress?: (text: string) => void,
): Promise<BrowserSlmEngine> {
  const scope = globalThis as typeof globalThis & { __DYNO_WEBLLM_CREATE_ENGINE__?: BrowserSlmEngineLoader };
  if (typeof scope.__DYNO_WEBLLM_CREATE_ENGINE__ === "function") {
    return scope.__DYNO_WEBLLM_CREATE_ENGINE__(model, onProgress ? { onProgress } : undefined);
  }
  if (!isWebGPUAvailable()) {
    throw new Error("WebGPU is unavailable in this browser.");
  }
  const webllm = (await import("@mlc-ai/web-llm")) as {
    CreateMLCEngine?: (
      selectedModel: string,
      engineOptions?: { initProgressCallback?: (report: { text?: string }) => void },
    ) => Promise<BrowserSlmEngine>;
  };
  if (typeof webllm.CreateMLCEngine !== "function") {
    throw new Error("WebLLM CreateMLCEngine export not found.");
  }
  return webllm.CreateMLCEngine(model, {
    initProgressCallback: report => {
      if (report?.text && onProgress) onProgress(report.text);
    },
  });
}

export interface BrowserSlmCompletionResult {
  content?: unknown;
  error?: string;
}

export async function requestBrowserSlmCompletion(params: {
  model?: string;
  systemPrompt: string;
  userPrompt: string;
  loader?: BrowserSlmEngineLoader;
  onProgress?: (text: string) => void;
}): Promise<BrowserSlmCompletionResult> {
  const model = params.model?.trim() || DEFAULT_BROWSER_SLM_MODEL;
  try {
    let engine: BrowserSlmEngine;
    if (params.loader) {
      engine = await params.loader(model, params.onProgress ? { onProgress: params.onProgress } : undefined);
    } else {
      let pending = cachedEngines.get(model);
      if (!pending) {
        pending = loadWebLLMEngine(model, params.onProgress);
        cachedEngines.set(model, pending);
      }
      try {
        engine = await pending;
      } catch (error) {
        cachedEngines.delete(model);
        throw error;
      }
    }
    const response = await engine.chat.completions.create({
      messages: [
        { role: "system", content: params.systemPrompt },
        { role: "user", content: params.userPrompt },
      ],
      temperature: 0,
      response_format: { type: "json_object" },
    });
    const content = response.choices?.[0]?.message?.content;
    return content !== undefined ? { content } : { error: "Browser SLM returned an empty response." };
  } catch (error) {
    return { error: error instanceof Error && error.message ? error.message : "Browser SLM failed to run." };
  }
}

export function clearBrowserSlmCache(): void {
  cachedEngines.clear();
}
