/* Calendar AI client: Google Gemini API.
   The user's API key is kept only in this browser tab's sessionStorage. */
(function () {
  "use strict";

  const KEY_STORAGE = "calendar_gemini_key_session";
  const MODEL_STORAGE = "calendar_gemini_model_v1";
  const API = "https://generativelanguage.googleapis.com/v1beta";
  const DEFAULT_MODEL = "gemini-helium";
  let models = [{ id: DEFAULT_MODEL, name: "Gemini Helium · 기본 모델", provider: "Google Gemini" }];

  function getApiKey() {
    return sessionStorage.getItem(KEY_STORAGE) || "";
  }

  function setApiKey(key) {
    if (key && key.trim()) sessionStorage.setItem(KEY_STORAGE, key.trim());
    else sessionStorage.removeItem(KEY_STORAGE);
  }

  function getSelectedModel() {
    const saved = localStorage.getItem(MODEL_STORAGE);
    return models.some(model => model.id === saved) ? saved : DEFAULT_MODEL;
  }

  function setSelectedModel(id) {
    if (!models.some(model => model.id === id)) {
      throw new Error("Gemini 모델 목록에 없는 모델입니다.");
    }
    localStorage.setItem(MODEL_STORAGE, id);
  }

  async function loadModels() {
    const key = getApiKey();
    if (!key) {
      models = [{ id: DEFAULT_MODEL, name: "Gemini Helium · 기본 모델", provider: "Google Gemini" }];
      return models.slice();
    }

    const response = await fetch(API + "/models?pageSize=1000", {
      headers: { "x-goog-api-key": key, "Accept": "application/json" }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error?.message || "Gemini 모델 목록을 불러오지 못했습니다. (" + response.status + ")");
    }

    const available = (payload.models || [])
      .filter(model =>
        typeof model.name === "string" &&
        model.name.startsWith("models/gemini-") &&
        Array.isArray(model.supportedGenerationMethods) &&
        model.supportedGenerationMethods.includes("generateContent") &&
        !/gemini-(1\.5|2\.|2$)/i.test(model.name)
      )
      .map(model => ({
        id: model.name.replace(/^models\//, ""),
        name: (model.displayName || model.name.replace(/^models\//, "")) + " · Gemini",
        provider: "Google Gemini"
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (!available.some(model => model.id === DEFAULT_MODEL)) {
      available.unshift({ id: DEFAULT_MODEL, name: "Gemini Helium · 기본 모델", provider: "Google Gemini" });
    }
    models = available;
    return models.slice();
  }

  async function chat(prompt, options) {
    options = options || {};
    const key = getApiKey();
    if (!key) throw new Error("Gemini API 키를 입력하고 '이 기기에 저장'을 눌러 주세요.");

    const model = options.model || getSelectedModel();
    if (!models.some(item => item.id === model)) {
      throw new Error("선택한 Gemini 모델이 목록에 없습니다. 모델 목록을 새로고침해 주세요.");
    }

    if (options.onProgress) options.onProgress("Google Gemini에 연결 중...");
    const response = await fetch(API + "/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: {
        "x-goog-api-key": key,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: String(prompt) }] }],
        generationConfig: {
          temperature: options.temperature == null ? 0.2 : options.temperature,
          maxOutputTokens: options.max_tokens || 1200,
          responseMimeType: "application/json"
        }
      })
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload.error?.message || ("Gemini 요청 실패 (" + response.status + ")");
      if (response.status === 503 && !options.fallbackAttempt) {
        const alternative = models.find(item => item.id !== model);
        if (alternative) {
          if (options.onProgress) options.onProgress("선택한 Gemini 모델이 혼잡합니다. 다른 Gemini 모델로 전환합니다...");
          await new Promise(resolve => setTimeout(resolve, 1200));
          return chat(prompt, { ...options, model: alternative.id, fallbackAttempt: true });
        }
      }
      throw new Error(message);
    }

    const answer = (payload.candidates || [])
      .flatMap(candidate => candidate.content?.parts || [])
      .map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      const reason = payload.promptFeedback?.blockReason;
      throw new Error(reason ? "Gemini 응답이 안전 필터에 의해 차단되었습니다: " + reason : "Gemini 응답이 비어 있습니다.");
    }
    if (options.onProgress) options.onProgress("Gemini 답변을 받았습니다.");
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
