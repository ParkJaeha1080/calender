/* Calendar AI client: OpenRouter free-only models.
   API keys are stored only in this browser's sessionStorage and are never committed. */
(function () {
  "use strict";
  const KEY_STORAGE = "calendar_openrouter_key_session";
  const MODEL_STORAGE = "calendar_openrouter_model_v1";
  const API = "https://openrouter.ai/api/v1";
  let models = [{ id: "openrouter/free", name: "OpenRouter 무료 자동 선택", provider: "OpenRouter" }];

  function getApiKey() {
    return sessionStorage.getItem(KEY_STORAGE) || "";
  }
  function setApiKey(key) {
    if (key) sessionStorage.setItem(KEY_STORAGE, key.trim());
    else sessionStorage.removeItem(KEY_STORAGE);
  }
  function getSelectedModel() {
    const saved = localStorage.getItem(MODEL_STORAGE);
    return models.some(m => m.id === saved) ? saved : (models[0]?.id || "openrouter/free");
  }
  function setSelectedModel(id) {
    if (!models.some(m => m.id === id)) throw new Error("무료 모델 목록에 없는 모델입니다.");
    localStorage.setItem(MODEL_STORAGE, id);
  }
  async function loadModels() {
    const response = await fetch(API + "/models", { headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("무료 모델 목록을 불러오지 못했습니다. (" + response.status + ")");
    const data = await response.json();
    const free = (data.data || []).filter(m =>
      typeof m.id === "string" &&
      m.id.endsWith(":free") &&
      m.pricing &&
      Number(m.pricing.prompt) === 0 &&
      Number(m.pricing.completion) === 0 &&
      (!m.architecture?.output_modalities || m.architecture.output_modalities.includes("text"))
    ).map(m => ({ id: m.id, name: (m.name || m.id) + " · 무료", provider: "OpenRouter" }));
    free.sort((a, b) => a.name.localeCompare(b.name));
    models = [{ id: "openrouter/free", name: "OpenRouter 무료 자동 선택", provider: "OpenRouter" }, ...free];
    return models.slice();
  }
  async function chat(prompt, options) {
    options = options || {};
    const key = getApiKey();
    if (!key) throw new Error("OpenRouter API 키를 먼저 입력하고 저장해 주세요.");
    const model = options.model || getSelectedModel();
    if (model !== "openrouter/free" && !models.some(m => m.id === model && m.id.endsWith(":free"))) {
      throw new Error("유료이거나 확인되지 않은 모델은 사용할 수 없습니다.");
    }
    if (model === "openrouter/free" && !models.some(m => m.id === model)) {
      throw new Error("무료 모델 목록을 먼저 새로고침해 주세요.");
    }
    if (options.onProgress) options.onProgress("OpenRouter 무료 모델에 연결 중...");
    const response = await fetch(API + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": location.origin,
        "X-Title": "Family Calendar AI Assistant"
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: String(prompt) }],
        temperature: options.temperature == null ? 0.2 : options.temperature,
        max_tokens: options.max_tokens || 1200
      })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload.error?.message || ("요청 실패 (" + response.status + ")");
      throw new Error(message + (response.status === 429 ? " · 무료 모델 사용량 제한일 수 있습니다." : ""));
    }
    const answer = payload.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) throw new Error("AI 응답이 비어 있습니다.");
    if (options.onProgress) options.onProgress("답변을 받았습니다.");
    return answer;
  }
  window.AIHub = {
    get models() { return models; },
    loadModels,
    getApiKey,
    setApiKey,
    getSelectedModel,
    setSelectedModel,
    chat
  };
})();