/* Google Calendar bridge for Family Calendar.
 * OAuth access tokens stay in memory only; the client ID is public configuration.
 * The linked Google Calendar is also the calendar Google Home / Nest Hub reads.
 */
(function () {
  "use strict";

  const CLIENT_ID_KEY = "family_calendar_google_client_id_v1";
  const SCOPE = "https://www.googleapis.com/auth/calendar.events";
  const API = "https://www.googleapis.com/calendar/v3";
  let tokenClient = null;
  let accessToken = "";
  let tokenExpiresAt = 0;
  let readyPromise = null;

  const $ = id => document.getElementById(id);
  const app = () => window.CalendarApp;
  const setStatus = message => {
    const el = $("googleCalendarStatus");
    if (el) el.textContent = message;
  };

  function loadIdentityScript() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (readyPromise) return readyPromise;
    readyPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-google-identity="true"]');
      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", () => reject(new Error("Google 로그인 라이브러리를 불러오지 못했습니다.")), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = "true";
      script.onload = resolve;
      script.onerror = () => reject(new Error("Google 로그인 라이브러리를 불러오지 못했습니다."));
      document.head.appendChild(script);
    });
    return readyPromise;
  }

  function clientId() {
    return (localStorage.getItem(CLIENT_ID_KEY) || "").trim();
  }

  function createTokenClient() {
    if (!clientId()) throw new Error("Google OAuth 클라이언트 ID를 먼저 저장해 주세요.");
    if (!window.google?.accounts?.oauth2) throw new Error("Google 로그인 라이브러리가 아직 준비되지 않았습니다.");
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId(),
      scope: SCOPE,
      callback: () => {}
    });
  }

  function requestToken(prompt) {
    if (!window.google?.accounts?.oauth2) {
      return Promise.reject(new Error("Google 로그인 라이브러리가 아직 준비되지 않았습니다. 잠시 후 다시 눌러 주세요."));
    }
    createTokenClient();
    return new Promise((resolve, reject) => {
      tokenClient.callback = response => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
          return;
        }
        accessToken = response.access_token || "";
        tokenExpiresAt = Date.now() + (Number(response.expires_in || 3600) - 60) * 1000;
        if (!accessToken) reject(new Error("Google 액세스 토큰을 받지 못했습니다."));
        else resolve(accessToken);
      };
      tokenClient.requestAccessToken({ prompt: prompt || "" });
    });
  }

  async function getToken() {
    if (accessToken && Date.now() < tokenExpiresAt) return accessToken;
    return requestToken("");
  }

  async function googleRequest(path, options = {}) {
    const token = await getToken();
    const response = await fetch(API + path, {
      ...options,
      headers: {
        "Authorization": "Bearer " + token,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = data.error?.message || ("Google Calendar API 오류 (" + response.status + ")");
      throw new Error(message);
    }
    return data;
  }

  function parseLocalDescription(description) {
    let text = String(description || "");
    let endDate = "";
    const endMatch = text.match(/^\[END:(\d{4}-\d{2}-\d{2})\]\n?/);
    if (endMatch) {
      endDate = endMatch[1];
      text = text.replace(endMatch[0], "");
    }
    text = text.replace(/^\[WEEKLY:[a-zA-Z0-9-]+\]\n?/, "");
    return { text, endDate };
  }

  function localToGoogleEvent(event) {
    const parsed = parseLocalDescription(event.description);
    const body = {
      summary: event.title || "(제목 없음)",
      description: parsed.text || "",
      extendedProperties: {
        private: {
          familyCalendarLocalEventId: String(event.id),
          familyCalendarSource: "family-calendar"
        }
      }
    };
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul";
    if (event.event_time) {
      const start = event.event_date + "T" + event.event_time.slice(0, 5) + ":00";
      const startDate = new Date(start);
      const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
      const pad = n => String(n).padStart(2, "0");
      const localStamp = d => d.getFullYear() + "-" + pad(d.getMonth()+1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":00";
      body.start = { dateTime: localStamp(startDate), timeZone: timezone };
      body.end = { dateTime: localStamp(endDate), timeZone: timezone };
    } else {
      const inclusiveEnd = parsed.endDate && parsed.endDate >= event.event_date ? parsed.endDate : event.event_date;
      const end = new Date(inclusiveEnd + "T00:00:00");
      end.setDate(end.getDate() + 1);
      body.start = { date: event.event_date };
      body.end = { date: end.getFullYear() + "-" + String(end.getMonth()+1).padStart(2,"0") + "-" + String(end.getDate()).padStart(2,"0") };
    }
    return body;
  }

  function googleToLocal(event, userId) {
    let date = event.start?.date || "";
    let time = "";
    if (event.start?.dateTime) {
      const start = new Date(event.start.dateTime);
      date = [start.getFullYear(), String(start.getMonth()+1).padStart(2,"0"), String(start.getDate()).padStart(2,"0")].join("-");
      time = String(start.getHours()).padStart(2,"0") + ":" + String(start.getMinutes()).padStart(2,"0");
    }
    let description = event.description || "";
    const endDate = event.end?.date ? new Date(event.end.date + "T00:00:00") : null;
    if (endDate) {
      endDate.setDate(endDate.getDate() - 1);
      const inclusive = [endDate.getFullYear(), String(endDate.getMonth()+1).padStart(2,"0"), String(endDate.getDate()).padStart(2,"0")].join("-");
      if (inclusive > date) description = "[END:" + inclusive + "]\n" + description;
    }
    return {
      title: event.summary || "(제목 없음)",
      event_date: date,
      event_time: time || null,
      description,
      color: "#2563eb",
      owner_id: userId,
      shared_with: [userId]
    };
  }

  async function loadLinks(userId) {
    const { data, error } = await app().supabase
      .from("google_calendar_links")
      .select("*")
      .eq("user_id", userId);
    if (error) throw new Error("Google 일정 연결표를 읽지 못했습니다. SQL 파일을 Supabase SQL Editor에서 먼저 실행해 주세요. (" + error.message + ")");
    return data || [];
  }

  async function saveLink(userId, localId, googleId) {
    const { error } = await app().supabase
      .from("google_calendar_links")
      .upsert({
        user_id: userId,
        local_event_id: String(localId),
        google_event_id: String(googleId),
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id,local_event_id" });
    if (error) throw error;
  }

  async function pullGoogleEvents(userId, links) {
    const now = new Date();
    const min = new Date(now);
    min.setMonth(min.getMonth() - 6);
    const max = new Date(now);
    max.setFullYear(max.getFullYear() + 1);
    const params = new URLSearchParams({
      timeMin: min.toISOString(),
      timeMax: max.toISOString(),
      singleEvents: "true",
      showDeleted: "false",
      maxResults: "2500",
      orderBy: "startTime"
    });
    let pageToken = "";
    let imported = 0;
    const byGoogleId = new Map(links.map(link => [link.google_event_id, link]));
    do {
      const pageParams = new URLSearchParams(params);
      if (pageToken) pageParams.set("pageToken", pageToken);
      const result = await googleRequest("/calendars/primary/events?" + pageParams.toString());
      for (const item of result.items || []) {
        if (item.status === "cancelled" || !item.start || item.transparency === "transparent") continue;
        const link = byGoogleId.get(item.id);
        const local = googleToLocal(item, userId);
        if (link) {
          const { error } = await app().supabase.from("events")
            .update(local)
            .eq("id", link.local_event_id)
            .eq("owner_id", userId);
          if (error) console.warn("Google 일정 업데이트를 반영하지 못했습니다.", error);
        } else {
          const { data, error } = await app().supabase.from("events")
            .insert(local)
            .select("id")
            .single();
          if (error) throw new Error("Google 일정 가져오기 실패: " + error.message);
          await saveLink(userId, data.id, item.id);
          imported++;
        }
      }
      pageToken = result.nextPageToken || "";
    } while (pageToken);
    return imported;
  }

  async function pushLocalEvents(userId, links) {
    const { data: localEvents, error } = await app().supabase
      .from("events")
      .select("*")
      .eq("owner_id", userId)
      .order("event_date", { ascending: true });
    if (error) throw new Error("사이트 일정을 읽지 못했습니다: " + error.message);
    const byLocalId = new Map(links.map(link => [String(link.local_event_id), link]));
    let created = 0, updated = 0;
    for (const event of localEvents || []) {
      const body = localToGoogleEvent(event);
      const link = byLocalId.get(String(event.id));
      if (link) {
        // Preserve the Google event's original duration because the site schema stores only its start time.
        const existing = await googleRequest("/calendars/primary/events/" + encodeURIComponent(link.google_event_id));
        if (existing.start?.dateTime && existing.end?.dateTime && body.start?.dateTime) {
          const duration = new Date(existing.end.dateTime).getTime() - new Date(existing.start.dateTime).getTime();
          if (Number.isFinite(duration) && duration > 0) {
            body.end.dateTime = new Date(new Date(body.start.dateTime).getTime() + duration).toISOString();
          }
        }
        await googleRequest("/calendars/primary/events/" + encodeURIComponent(link.google_event_id), {
          method: "PATCH",
          body: JSON.stringify(body)
        });
        updated++;
      } else {
        const result = await googleRequest("/calendars/primary/events", {
          method: "POST",
          body: JSON.stringify(body)
        });
        await saveLink(userId, event.id, result.id);
        created++;
      }
    }
    return { created, updated };
  }

  async function syncAll() {
    const user = app()?.user;
    if (!user) throw new Error("캘린더 사이트에 먼저 로그인해 주세요.");
    setStatus("Google Calendar 일정 확인 중...");
    let links = await loadLinks(user.id);
    const imported = await pullGoogleEvents(user.id, links);
    links = await loadLinks(user.id);
    const pushed = await pushLocalEvents(user.id, links);
    await app().reloadEvents();
    setStatus("동기화 완료 · Google에서 " + imported + "개 가져옴 · 사이트에서 " + pushed.created + "개 추가 / " + pushed.updated + "개 갱신");
  }

  function connect() {
    const id = $("googleClientId")?.value.trim();
    if (!id) return Promise.reject(new Error("Google OAuth 클라이언트 ID를 입력해 주세요."));
    localStorage.setItem(CLIENT_ID_KEY, id);
    setStatus("Google 계정 연결 승인 대기 중...");
    return requestToken("consent").then(() => {
      setStatus("Google 계정 연결됨 · 이제 동기화할 수 있습니다.");
    });
  }

  function setup() {
    const input = $("googleClientId");
    if (!input) return;
    input.value = clientId();
    $("googleConnect")?.addEventListener("click", async () => {
      try { await connect(); }
      catch (error) { console.error(error); setStatus("연결 실패: " + error.message); alert(error.message); }
    });
    $("googleSync")?.addEventListener("click", async () => {
      try {
        if (!accessToken || Date.now() >= tokenExpiresAt) await requestToken("");
        await syncAll();
      } catch (error) { console.error(error); setStatus("동기화 실패: " + error.message); alert(error.message); }
    });
    $("googleDisconnect")?.addEventListener("click", () => {
      if (accessToken && window.google?.accounts?.oauth2) {
        window.google.accounts.oauth2.revoke(accessToken, () => {});
      }
      accessToken = "";
      tokenExpiresAt = 0;
      setStatus("연결 해제됨 · 사이트와 Google 계정의 기존 일정은 삭제되지 않습니다.");
    });
    setStatus(clientId() ? "OAuth Client ID 저장됨 · Google 계정을 연결해 주세요." : "Google OAuth Client ID를 설정해 주세요.");
    loadIdentityScript().catch(error => {
      console.warn(error);
      setStatus("Google 로그인 라이브러리 로드 실패 · 인터넷 연결을 확인해 주세요.");
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, { once: true });
  else setup();

  window.GoogleCalendarBridge = { connect, sync: syncAll };
})();