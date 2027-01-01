/* Naver Calendar ICS import for Family Calendar */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  let parsedEvents = [];

  function unfoldICS(text) {
    return String(text || "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").replace(/\r/g, "\n");
  }
  function unescapeICS(value) {
    return String(value || "").replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
  }
  function parseDateValue(raw, params) {
    const value = String(raw || "").trim();
    if (/^\d{8}$/.test(value)) {
      return { date: value.slice(0,4)+"-"+value.slice(4,6)+"-"+value.slice(6,8), time: null };
    }
    const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
    if (!m) return null;
    if (m[7]) {
      const d = new Date(Date.UTC(+m[1], +m[2]-1, +m[3], +m[4], +m[5], +(m[6] || 0)));
      return {
        date: [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"),
        time: String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")
      };
    }
    return { date: m[1]+"-"+m[2]+"-"+m[3], time: m[4]+":"+m[5] };
  }
  function property(line) {
    const i = line.indexOf(":");
    if (i < 0) return null;
    const head = line.slice(0,i).split(";");
    const params = {};
    head.slice(1).forEach(p => {
      const n=p.indexOf("=");
      if(n>0) params[p.slice(0,n).toUpperCase()]=p.slice(n+1).replace(/^"|"$/g,"");
    });
    return { name:head[0].toUpperCase(), params, value:line.slice(i+1) };
  }
  function parseICS(text) {
    const lines=unfoldICS(text).split("\n");
    const result=[];
    let item=null;
    for(const line of lines) {
      if(line.trim().toUpperCase()==="BEGIN:VEVENT") { item={}; continue; }
      if(line.trim().toUpperCase()==="END:VEVENT") {
        if(item) {
          const start=parseDateValue(item.DTSTART?.value,item.DTSTART?.params);
          if(start && item.SUMMARY) {
            result.push({
              uid:unescapeICS(item.UID?.value || [start.date,item.SUMMARY.value].join("|")),
              title:unescapeICS(item.SUMMARY.value).trim() || "(제목 없음)",
              event_date:start.date,
              event_time:start.time,
              description:unescapeICS(item.DESCRIPTION?.value || "")
            });
          }
        }
        item=null; continue;
      }
      if(item) {
        const p=property(line);
        if(p) item[p.name]=p;
      }
    }
    return result;
  }
  function safeText(value) {
    return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  async function readFile() {
    const file=$("naverIcsFile")?.files?.[0];
    if(!file) throw new Error("먼저 네이버 캘린더 ICS 파일을 선택해 주세요.");
    if(file.size > 10*1024*1024) throw new Error("10MB 이하의 ICS 파일만 가져올 수 있습니다.");
    const text=await file.text();
    if(!/BEGIN:VCALENDAR/i.test(text)) throw new Error("올바른 ICS 캘린더 파일이 아닙니다.");
    parsedEvents=parseICS(text);
    if(!parsedEvents.length) throw new Error("가져올 수 있는 일정이 없습니다. DTSTART와 SUMMARY가 있는지 확인해 주세요.");
    const preview=$("naverIcsPreviewList");
    preview.innerHTML=parsedEvents.slice(0,30).map(e =>
      "<div style='padding:5px 0;border-bottom:1px solid rgba(255,255,255,.1)'>"+safeText(e.event_date)+" "+safeText(e.event_time || "종일")+" · "+safeText(e.title)+"</div>"
    ).join("")+(parsedEvents.length>30 ? "<div>외 "+(parsedEvents.length-30)+"개</div>" : "");
    $("naverIcsStatus").textContent=parsedEvents.length+"개 일정을 확인했습니다. 가져오기를 누르면 중복을 건너뜁니다.";
    $("naverIcsImport").disabled=false;
  }
  async function importEvents() {
    const app=window.CalendarApp;
    const user=app?.user;
    const db=app?.supabase;
    if(!user || !db) throw new Error("사이트에 로그인한 뒤 다시 시도해 주세요.");
    if(!parsedEvents.length) await readFile();
    const {data:existing,error}=await db.from("events").select("description").eq("owner_id",user.id);
    if(error) throw new Error("기존 일정을 확인하지 못했습니다: "+error.message);
    const known=new Set((existing || []).map(e => {
      const m=String(e.description || "").match(/\[NAVER_ICS_UID:([^\]]+)\]/);
      return m ? m[1] : "";
    }).filter(Boolean));
    const rows=[];
    let duplicates=0;
    for(const e of parsedEvents) {
      const uid=String(e.uid || "").replace(/[\]\r\n]/g,"").slice(0,240);
      if(known.has(uid)) { duplicates++; continue; }
      known.add(uid);
      const marker="[NAVER_ICS_UID:"+uid+"]";
      rows.push({
        title:e.title,
        event_date:e.event_date,
        event_time:e.event_time,
        description:marker+(e.description ? "\n"+e.description : ""),
        color:"#16a085",
        owner_id:user.id,
        shared_with:[user.id]
      });
    }
    if(rows.length) {
      const {error:insertError}=await db.from("events").insert(rows);
      if(insertError) throw new Error("일정 저장 실패: "+insertError.message);
    }
    await app.reloadEvents();
    $("naverIcsStatus").textContent="가져오기 완료 · "+rows.length+"개 추가 · "+duplicates+"개 중복 건너뜀";
    $("naverIcsImport").disabled=true;
  }
  function setup() {
    if(!$("naverIcsFile")) return;
    $("naverIcsPreview")?.addEventListener("click",async()=>{try{await readFile();}catch(e){$("naverIcsStatus").textContent=e.message;$("naverIcsImport").disabled=true;}});
    $("naverIcsImport")?.addEventListener("click",async()=>{const b=$("naverIcsImport");b.disabled=true;try{await importEvents();}catch(e){$("naverIcsStatus").textContent=e.message;b.disabled=false;alert(e.message);}});
    $("naverIcsFile")?.addEventListener("change",()=>{parsedEvents=[];$("naverIcsPreviewList").textContent="";$("naverIcsStatus").textContent="파일 확인을 눌러 일정을 미리 보세요.";$("naverIcsImport").disabled=true;});
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",setup,{once:true}); else setup();
})();