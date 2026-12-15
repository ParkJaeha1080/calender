/* AI Hub shared browser-local inference client.
   No provider API key or server is required. Inference runs on the visitor's device. */
(function () {
  "use strict";
  const MODELS = [
    { id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC", name: "Qwen 2.5 0.5B · 가벼움" },
    { id: "Llama-3.2-1B-Instruct-q4f16_1-MLC", name: "Llama 3.2 1B" },
    { id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", name: "Qwen 2.5 1.5B · 고성능" }
  ];
  const STORAGE_KEY = "aihub_local_model_v1";
  let engine = null;
  let loadedModel = "";
  let loading = null;

  function getSelectedModel() {
    const saved = localStorage.getItem(STORAGE_KEY);
    return MODELS.some(m => m.id === saved) ? saved : MODELS[0].id;
  }
  function setSelectedModel(id) {
    if (!MODELS.some(m => m.id === id)) throw new Error("지원하지 않는 모델입니다.");
    localStorage.setItem(STORAGE_KEY, id);
  }
  async function ensureEngine(modelId, onProgress) {
    if (!navigator.gpu) {
      throw new Error("이 브라우저에서 WebGPU를 사용할 수 없습니다. 최신 Chrome/Edge에서 다시 시도하거나 WebGPU 지원 기기를 사용해 주세요.");
    }
    if (engine && loadedModel === modelId) return engine;
    if (loading) await loading;
    if (engine && loadedModel === modelId) return engine;
    loading = (async () => {
      if (engine) {
        try { await engine.unload(); } catch (_) {}
        engine = null;
        loadedModel = "";
      }
      if (onProgress) onProgress("AI 엔진 불러오는 중...");
      const webllm = await import("https://esm.run/@mlc-ai/web-llm");
      engine = await webllm.CreateMLCEngine(modelId, {
        initProgressCallback: report => {
          if (onProgress && report && report.text) onProgress(report.text);
        }
      });
      loadedModel = modelId;
    })();
    try { await loading; } finally { loading = null; }
    return engine;
  }
  async function chat(prompt, options) {
    options = options || {};
    const modelId = options.model || getSelectedModel();
    const activeEngine = await ensureEngine(modelId, options.onProgress);
    if (options.onProgress) options.onProgress("답변 생성 중...");
    const result = await activeEngine.chat.completions.create({
      messages: [{ role: "user", content: String(prompt) }],
      temperature: options.temperature == null ? 0.7 : options.temperature,
      max_tokens: options.max_tokens || 900
    });
    return result.choices && result.choices[0] && result.choices[0].message
      ? result.choices[0].message.content : "";
  }
  window.AIHub = {
    models: MODELS,
    getSelectedModel,
    setSelectedModel,
    chat,
    supportsWebGPU: () => !!navigator.gpu
  };
})();
