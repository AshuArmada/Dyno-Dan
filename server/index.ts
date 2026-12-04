import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { PolicyStore, type RecordSessionRewardInput } from "./policyStore";

export interface PolicyServerOptions { dataPath?: string; port?: number }
const json = (response: ServerResponse, status: number, value: unknown): void => { response.writeHead(status, { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" }); response.end(JSON.stringify(value)); };
async function body(request: IncomingMessage): Promise<unknown> { let raw = ""; for await (const chunk of request) { raw += String(chunk); if (raw.length > 1_000_000) throw new Error("Request too large"); } return JSON.parse(raw || "{}"); }
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const validContext = (value: unknown): value is RecordSessionRewardInput["context"] => isRecord(value) && ["RU", "IN", "US", "DE", "JP"].includes(String(value.region)) && ["desktop", "mobile"].includes(String(value.device)) && ["day", "night"].includes(String(value.timeBucket)) && ["new", "returning"].includes(String(value.visitorType)) && ["fast", "slow"].includes(String(value.network)) && typeof value.reducedMotionPref === "boolean";
const staticTypes: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };

export function createPolicyServer(options: PolicyServerOptions = {}) {
  const store = new PolicyStore(options.dataPath ?? "server/data/policies.json");
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "OPTIONS") { response.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" }); response.end(); return; }
    try {
      if (request.method === "GET" && url.pathname === "/api/health") return json(response, 200, { ok: true });
      if (request.method === "GET" && url.pathname === "/api/policy") { const siteId = url.searchParams.get("siteId"); if (!siteId) return json(response, 400, { error: "siteId is required" }); const state = store.getPolicy(siteId); return state ? json(response, 200, state) : json(response, 404, { error: "policy not found" }); }
      if (request.method === "POST" && url.pathname === "/api/reward") { const value = await body(request); if (!isRecord(value) || typeof value.siteId !== "string" || typeof value.armId !== "string" || typeof value.sessionId !== "string" || !validContext(value.context) || (value.reward !== 0 && value.reward !== 1)) return json(response, 400, { error: "invalid reward" }); const result = store.recordSessionReward(value as unknown as RecordSessionRewardInput); return json(response, result.accepted ? 200 : 400, result); }
      if (request.method === "POST" && url.pathname === "/api/arms/admit") { const value = await body(request); if (!isRecord(value) || typeof value.siteId !== "string" || !isRecord(value.arm) || !isRecord(value.ast) || !isRecord(value.environment)) return json(response, 400, { error: "invalid arm admission" }); const result = store.admitArm(value as unknown as Parameters<PolicyStore["admitArm"]>[0]); return json(response, result.accepted ? 200 : 422, result); }
      if (request.method === "POST" && url.pathname === "/api/reset") { const value = await body(request); if (!isRecord(value) || typeof value.siteId !== "string") return json(response, 400, { error: "siteId is required" }); const state = store.resetSite(value.siteId); return state ? json(response, 200, state) : json(response, 404, { error: "policy not found" }); }
      const dist = resolve("dist"); if (existsSync(join(dist, "index.html")) && request.method === "GET") { const relative = decodeURIComponent(url.pathname).replace(/^\/+/, ""); const candidate = resolve(dist, relative || "index.html"); if ((candidate === dist || candidate.startsWith(`${dist}${sep}`)) && existsSync(candidate)) { response.writeHead(200, { "content-type": staticTypes[extname(candidate)] ?? "application/octet-stream", "access-control-allow-origin": "*" }); response.end(readFileSync(candidate)); return; } response.writeHead(200, { "content-type": "text/html; charset=utf-8" }); response.end(readFileSync(join(dist, "index.html"))); return; }
      json(response, 404, { error: "not found" });
    } catch { json(response, 400, { error: "invalid JSON request" }); }
  });
  Object.assign(server, { policyStore: store });
  return server;
}

const invokedAsCli = typeof process !== "undefined" && (process.env.DYNO_START_SERVER === "1" || (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href));
if (invokedAsCli) createPolicyServer({ port: Number(process.env.PORT ?? 8787) }).listen(Number(process.env.PORT ?? 8787), "0.0.0.0", () => console.log(`Dyno-Dan policy server listening on ${process.env.PORT ?? 8787}`));
