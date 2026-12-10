const api = process.env.SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GITHUB_TOKEN;
if (!api || !key || !repo || !token) {
  throw new Error("Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GITHUB_REPOSITORY, or GITHUB_TOKEN.");
}
const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};
async function supabase(path, options = {}) {
  const response = await fetch(`${api}/rest/v1/${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${body}`);
  return body ? JSON.parse(body) : null;
}
async function createIssue(proposal) {
  const response = await fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: `[AI 기능 제안] ${String(proposal.title).slice(0, 180)}`,
      labels: ["ai-feature", "needs-triage"],
      body: [
        "## 승인된 AI 기능 제안",
        "",
        `- 제안 ID: \`${proposal.id}\``,
        `- 요청자 ID: \`${proposal.user_id}\``,
        `- 승인 시각: ${proposal.reviewed_at || "정보 없음"}`,
        "",
        "## 요청 내용",
        proposal.description,
        "",
        "## 구현 계획",
        proposal.implementation_plan,
        "",
        "## 변경 대상",
        proposal.affected_areas || "미지정",
        "",
        "## 완료 기준",
        proposal.acceptance_criteria || "미지정",
        "",
        "---",
        "이 이슈는 관리자 승인 후 자동 생성된 개발 작업 티켓입니다.",
        "코드 변경은 별도 검토 및 Pull Request를 거쳐야 하며, 이슈 생성만으로 사이트에 배포되지 않습니다.",
      ].join("\n"),
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${JSON.stringify(data)}`);
  return data;
}
const pending = await supabase(
  "ai_feature_proposals?select=id,user_id,title,description,implementation_plan,affected_areas,acceptance_criteria,reviewed_at&status=eq.approved&implementation_status=eq.awaiting_approval&github_issue_url=is.null&order=created_at.asc&limit=20"
);
console.log(`Found ${pending.length} approved proposal(s).`);
for (const proposal of pending) {
  try {
    const issue = await createIssue(proposal);
    await supabase(`ai_feature_proposals?id=eq.${encodeURIComponent(proposal.id)}&status=eq.approved&github_issue_url=is.null`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        github_issue_url: issue.html_url,
        github_issue_number: issue.number,
        implementation_status: "queued",
      }),
    });
    console.log(`Created #${issue.number} for ${proposal.id}: ${issue.html_url}`);
  } catch (error) {
    console.error(`Failed proposal ${proposal.id}: ${error.message}`);
    process.exitCode = 1;
  }
}
