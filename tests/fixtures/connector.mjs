import { createServer } from "node:http";

let item = {
  id: "2026-W38-MON",
  fileId: "143vloSt9bSRuLntCOzIZo7ei13enLmmGNsdnioEQRsI",
  title: "2026-09-14 — Monday Housing News Roundup — Review Package",
  week: "2026-W38",
  day: "Monday",
  plannedDate: "2026-09-14",
  status: "Ready for Review",
  category: "Housing News Roundup",
  finalPost: "Three housing stories last week point to the same question: what has to be solved before a project becomes financeable?\n\nDifferent projects, same discipline: identify the barrier, assign capital or risk capacity, and only then call the deal ready.",
  reviewPackageUrl: "https://docs.google.com/document/d/143vloSt9bSRuLntCOzIZo7ei13enLmmGNsdnioEQRsI/edit",
  updatedAt: "2026-09-13T15:14:37.066Z"
};

function reply(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1:3100");
  let body = {};
  if (request.method === "POST") {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }
  const secret = url.searchParams.get("secret") || body.secret;
  if (secret !== "test-secret") return reply(response, 200, { success: false, error: "Unauthorized" });
  const action = url.searchParams.get("action") || body.action;
  if (action === "status") return reply(response, 200, { success: true, data: { healthy: true, lastSync: new Date().toISOString(), counts: { contentBrain: 8, workingAssets: 1, video: 0, published: 0 } } });
  if (action === "list") return reply(response, 200, { success: true, data: { items: [item] } });
  if (action === "file") return reply(response, 200, { success: true, data: item });
  if (action === "changes") return reply(response, 200, { success: true, data: { changes: [] } });
  if (body.expectedUpdatedAt !== item.updatedAt) return reply(response, 200, { success: false, error: "Conflict: expectedUpdatedAt does not match" });
  const updatedAt = new Date(new Date(item.updatedAt).getTime() + 1000).toISOString();
  if (action === "updatePost") item = { ...item, finalPost: body.finalPost, status: "Ready for Review", updatedAt };
  if (action === "remixPost" && !body.content) return reply(response, 200, { success: false, error: "Missing required field: content" });
  if (action === "remixPost") item = { ...item, finalPost: `Capital stacks do not fail all at once.\n\nThey fail at the first unresolved constraint. Land structure, tax-credit equity, and environmental readiness each demand a different answer.\n\nThe operator's job is to name that constraint early, assign real risk capacity to it, and stop calling an unresolved project financeable.\n\nRemix direction: ${body.instructions}`, status: "Ready for Review", updatedAt };
  if (action === "rejectPost") item = { ...item, status: "Rejected", updatedAt };
  if (action === "approvePost") item = { ...item, status: "Approved", updatedAt };
  return reply(response, 200, { success: true, data: item });
}).listen(3100, "127.0.0.1", () => console.log("test connector ready on 3100"));
