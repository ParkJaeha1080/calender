/* Calendar AI client: OpenRouter API, free models only. */
(function () {
  "use strict";

  const KEY_STORAGE = "calendar_openrouter_key_v1";
  const MODEL_STORAGE = "calendar_openrouter_model_v1";
  const API = "https://openrouter.ai/api/v1";
  let models = [];

  function getApiKey() {
    return localStorage.getItem(KEY_STORAGE) || "";
  }

  function setApiKey(key) {
    if (key && key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
    else localStorage.removeItem(KEY_STORAGE);
  }

  function getSelectedModel() {
    const saved = localStorage.getItem(MODEL_STORAGE);
    return models.some(model => model.id === saved) ? saved : (models[0]?.id || "");
  }

  function setSelectedModel(id) {
    if (!models.some(model => model.id === id)) {
      throw new Error("무료 OpenRouter 모델 목록에 없는 모델입니다.");
    }
    localStorage.setItem(MODEL_STORAGE, id);
  }

  async function loadModels() {
    const response = await fetch(API + "/models", {
      headers: { "Accept": "application/json" }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error?.message || "OpenRouter 모델 목록을 불러오지 못했습니다. (" + response.status + ")");
    }

    models = (payload.data || [])
      .filter(model =>
        model && typeof model.id === "string" &&
        model.pricing &&
        Number(model.pricing.prompt) === 0 &&
        Number(model.pricing.completion) === 0
      )
      .map(model => ({
        id: model.id,
        name: (model.name || model.id) + " · 무료",
        provider: "OpenRouter",
        reasoning: model.reasoning || null
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (!models.length) throw new Error("현재 무료로 표시되는 OpenRouter 모델이 없습니다.");
    return models.slice();
  }

  async function requestCompletion(key, model, prompt, options, jsonMode) {
    const body = {
      model,
      messages: [
        {
          role: "system",
          content: "너는 캘린더 비서다. 반드시 유효한 JSON 객체 하나만 답하고, 설명이나 마크다운은 절대 붙이지 마라."
        },
        { role: "user", content: String(prompt) }
      ],
      temperature: options.temperature == null ? 0.2 : options.temperature,
      max_tokens: options.max_tokens || 4000
    };

    // 추론형 모델이 출력 한도를 내부 추론에 모두 쓰지 않도록 추론량을 낮춘다.
    const modelInfo = models.find(item => item.id === model);
    const reasoning = modelInfo?.reasoning;
    if (reasoning?.supports_max_tokens) {
      body.reasoning = { max_tokens: 512, exclude: true };
    } else if (Array.isArray(reasoning?.supported_efforts)) {
      const effort = ["minimal", "low", "medium"].find(level =>
        reasoning.supported_efforts.includes(level)
      );
      if (effort) body.reasoning = { effort, exclude: true };
    }

    if (jsonMode) body.response_format = { type: "json_object" };

    const response = await fetch(API + "/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": location.origin,
        "X-Title": "Family Calendar"
      },
      body: JSON.stringify(body)
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload.error?.message || ("OpenRouter 요청 실패 (" + response.status + ")");
      throw new Error(message);
    }

    const choice = payload.choices?.[0];
    const message = choice?.message || {};
    const answer = message.content;
    const result = typeof answer === "string"
      ? answer
      : Array.isArray(answer)
        ? answer.map(part => typeof part === "string" ? part : (part?.text || "")).join("")
        : "";

    return { text: result.trim(), choice, message, payload };
  }

  async function chat(prompt, options) {
    options = options || {};
    const key = getApiKey();
    if (!key) throw new Error("OpenRouter API 키를 입력하고 저장해 주세요.");

    const model = options.model || getSelectedModel();
    if (!model) throw new Error("먼저 무료 OpenRouter 모델 목록을 새로고침해 주세요.");
    if (!models.some(item => item.id === model)) {
      throw new Error("선택한 모델이 목록에 없습니다. 모델 목록을 새로고침해 주세요.");
    }

    if (options.onProgress) options.onProgress("OpenRouter에 연결 중...");
    let result = await requestCompletion(key, model, prompt, options, false);

    // 일부 무료 모델은 JSON 모드를 쓰지 않을 때만 정상적인 본문을 반환한다.
    if (!result.text) {
      if (options.onProgress) options.onProgress("응답이 비어 있어 JSON 응답 모드로 다시 요청 중...");
      result = await requestCompletion(key, model, prompt, options, true);
    }

    if (!result.text) {
      const finish = result.choice?.finish_reason || "알 수 없음";
      const refusal = result.message?.refusal;
      const usage = result.payload?.usage;
      const reasoningTokens = usage?.completion_tokens_details?.reasoning_tokens;
      const detail = refusal
        ? "모델 거부 응답: " + refusal
        : "종료 사유: " + finish +
          (reasoningTokens != null ? " (추론 토큰 " + reasoningTokens + ")" : "") +
          ". 모델이 출력 한도를 소진했거나 답변 본문을 반환하지 않았습니다. 추론량을 낮추고 출력 한도를 늘려 다시 시도해 주세요.";
      throw new Error("OpenRouter 응답 본문이 비어 있습니다. " + detail);
    }

    if (options.onProgress) options.onProgress("OpenRouter 답변을 받았습니다.");
    return result.text;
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
