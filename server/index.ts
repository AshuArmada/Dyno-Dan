import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer, type IncomingMessage } from "node:http";
import { selectVariantForContext, type BanditContext } from "../src/engine";
import { PolicyStore, type RecordSessionRewardInput } from "./policyStore";

export interface PolicyServerOptions { dataPath?: string; sitesFile?: string; port?: number; adminSecret?: string; tokenSecret?: string; allowedOrigins?: string[]; trustProxy?: boolean; trustedHops?: number; rateLimit?: number; rateWindowMs?: number; now?: () => number }
interface SessionClaims { siteId: string; sessionId: string; policyVersion: number; exp: number; simulated?: boolean }
const staticTypes: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const validContext = (value: unknown): value is RecordSessionRewardInput["context"] => isRecord(value) && ["RU", "IN", "US", "DE", "JP"].includes(String(value.region)) && ["desktop", "mobile"].includes(String(value.device)) && ["day", "night"].includes(String(value.timeBucket)) && ["new", "returning"].includes(String(value.visitorType)) && ["fast", "slow"].includes(String(value.network)) && typeof value.reducedMotionPref === "boolean";
const safeContextKey = (key: string): boolean => /^(RU|IN|US|DE|JP)\|(desktop|mobile)\|(day|night)\|(new|returning)\|(fast|slow)\|(motion|reduced)$/.test(key);
function readBody(request: IncomingMessage): Promise<unknown> { return new Promise((resolveBody, reject) => { const chunks: Uint8Array[] = []; let bytes = 0; const consume = async () => { try { for await (const chunk of request) { const data = typeof chunk === "string" ? Buffer.from(chunk) : chunk as Uint8Array; bytes += data.byteLength; if (bytes > 1_000_000) throw new Error("Request too large"); chunks.push(data); } resolveBody(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (error) { reject(error); } }; void consume(); }); }
function secureEqual(left: string, right: string): boolean { const a = Buffer.from(left); const b = Buffer.from(right); const size = Math.max(a.byteLength, b.byteLength, 1); const aa = new Uint8Array(size); const bb = new Uint8Array(size); aa.set(a); bb.set(b); return a.byteLength === b.byteLength && timingSafeEqual(aa, bb); }
function hasAdminAuth(request: IncomingMessage, adminSecret: string | undefined): boolean { if (!adminSecret) return false; const header = request.headers["x-dyno-admin-token"]; const authorization = request.headers.authorization; const bearer = typeof authorization === "string" && /^Bearer\s+/i.test(authorization) ? authorization.replace(/^Bearer\s+/i, "") : ""; const supplied = (Array.isArray(header) ? header[0] : header) ?? bearer; return secureEqual(supplied, adminSecret); }
function sessionSecret(dataPath: string): string { const file = `${dataPath}.secret`; try { const value = readFileSync(file, "utf8").trim(); if (value) return value; } catch { /* generate and persist a private signing key */ } const value = randomBytes(32).toString("base64url"); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, value, { mode: 0o600 }); return value; }
function sign(secret: string, value: string): string { return createHmac("sha256", secret).update(value).digest("base64url"); }
function issueToken(secret: string, siteId: string, policyVersion: number, simulated = false, now = Date.now()): { sessionId: string; sessionToken: string } { const claims: SessionClaims = { siteId, sessionId: randomBytes(18).toString("base64url"), policyVersion, exp: now + 24 * 60 * 60 * 1000, ...(simulated ? { simulated: true } : {}) }; const payload = Buffer.from(JSON.stringify(claims)).toString("base64url"); return { sessionId: claims.sessionId, sessionToken: `${payload}.${sign(secret, payload)}` }; }
function verifyToken(secret: string, token: unknown, siteId: string, sessionId: string, expectedVersion: number, now = Date.now()): { ok: true; simulated: boolean } | { ok: false } { if (typeof token !== "string") return { ok: false }; const [payload, signature, extra] = token.split("."); if (!payload || !signature || extra) return { ok: false }; if (!secureEqual(sign(secret, payload), signature)) return { ok: false }; try { const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionClaims; if (claims.siteId !== siteId || claims.sessionId !== sessionId || claims.policyVersion !== expectedVersion || !Number.isFinite(claims.exp) || claims.exp <= now) return { ok: false }; return { ok: true, simulated: claims.simulated === true }; } catch { return { ok: false }; } }
function forwardedClient(request: IncomingMessage, trustProxy: boolean, trustedHops: number): string { const remote = request.socket.remoteAddress ?? "unknown"; if (!trustProxy || trustedHops < 1) return remote; const raw = request.headers["x-forwarded-for"]; const chain = (Array.isArray(raw) ? raw.join(",") : raw ?? "").split(",").map(value => value.trim()).filter(value => /^[0-9a-fA-F:.]{3,45}$/.test(value)); if (!chain.length) return remote; return chain.length >= trustedHops ? chain[chain.length - trustedHops] : remote; }

export function createPolicyServer(options: PolicyServerOptions = {}) {
  const dataPath = options.dataPath ?? "server/data/policies.json";
  const store = new PolicyStore(dataPath, { sitesFile: options.sitesFile ?? process.env.DYNO_SITES_FILE });
  const secret = options.tokenSecret ?? (process.env.DYNO_TOKEN_SECRET || process.env.DYNO_SESSION_SECRET || sessionSecret(dataPath));
  const adminSecret = options.adminSecret ?? process.env.DYNO_ADMIN_SECRET;
  const origins = new Set((options.allowedOrigins ?? process.env.DYNO_ALLOWED_ORIGINS?.split(",") ?? []).map(value => value.trim()).filter(Boolean));
  const trustProxy = options.trustProxy ?? process.env.DYNO_TRUST_PROXY === "1";
  const trustedHops = Math.max(0, Math.floor(options.trustedHops ?? Number(process.env.DYNO_TRUSTED_HOPS ?? 1)));
  const rateLimit = Math.max(1, options.rateLimit ?? 120); const rateWindowMs = Math.max(1000, options.rateWindowMs ?? 60_000);
  const buckets = new Map<string, number[]>();
  const nowFn = options.now ?? Date.now; let lastBucketSweep = 0;
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost"); const originHeader = request.headers.origin; const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    let sameOrigin = false;
    if (origin && origin !== "*") {
      try {
        const parsedOrigin = new URL(origin);
        const forwarded = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim();
        const host = trustProxy ? (forwarded(request.headers["x-forwarded-host"]) ?? request.headers.host) : request.headers.host;
        const forwardedProto = trustProxy ? forwarded(request.headers["x-forwarded-proto"]) : undefined;
        const proto = forwardedProto ?? ((request.socket as typeof request.socket & { encrypted?: boolean }).encrypted ? "https" : "http");
        sameOrigin = (parsedOrigin.protocol === "http:" || parsedOrigin.protocol === "https:") && parsedOrigin.host === host && parsedOrigin.protocol === `${proto}:`;
      } catch { sameOrigin = false; }
    }
    if (origin && (origin === "*" || (!sameOrigin && !origins.has(origin)))) { response.writeHead(403); response.end(); return; }
    const cors: Record<string, string> = origin ? { "access-control-allow-origin": origin, vary: "Origin", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,authorization,x-dyno-admin-token,x-dyno-session-token" } : {};
    const json = (status: number, value: unknown) => { response.writeHead(status, { ...cors, "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(value)); };
    if (request.method === "OPTIONS") { response.writeHead(204, cors); response.end(); return; }
    const now = nowFn();
    if (now - lastBucketSweep >= rateWindowMs) { const cutoff = now - rateWindowMs; for (const [key, timestamps] of buckets) { const retained = timestamps.filter(timestamp => timestamp > cutoff); if (retained.length) buckets.set(key, retained); else buckets.delete(key); } lastBucketSweep = now; }
    const rateKey = forwardedClient(request, trustProxy, trustedHops); const isLimitedRoute = request.method === "GET" && url.pathname === "/api/policy" || request.method === "POST";
    if (isLimitedRoute) { const recent = (buckets.get(rateKey) ?? []).filter(time => time > now - rateWindowMs); if (recent.length >= rateLimit) return json(429, { error: "rate limit exceeded" }); recent.push(now); buckets.set(rateKey, recent); }
    try {
      if (request.method === "GET" && url.pathname === "/api/health") return json(200, { ok: true });
      if (request.method === "GET" && url.pathname === "/api/policy") {
        const siteId = url.searchParams.get("siteId"); if (!siteId) return json(400, { error: "siteId is required" }); const state = store.getPolicy(siteId); if (!state) return json(404, { error: "policy not found" });
        const simulatedSession = url.searchParams.get("simulated") === "1"; const token = issueToken(secret, siteId, state.policy.version, simulatedSession, now); const admin = hasAdminAuth(request, adminSecret);
        if (url.searchParams.get("admin") === "1" && !admin) return json(401, { error: "unauthorized" });
        if (admin) return json(200, { ...state, ...token });
        const contextKey = url.searchParams.get("contextKey");
        let selectedArmId: string | undefined; let assignmentMode: "holdout-control" | "bandit" | undefined;
        if (contextKey && safeContextKey(contextKey)) {
          const [region, device, timeBucket, visitorType, network, motion] = contextKey.split("|");
          const context: BanditContext = { region: region as BanditContext["region"], device: device as BanditContext["device"], timeBucket: timeBucket as BanditContext["timeBucket"], visitorType: visitorType as BanditContext["visitorType"], network: network as BanditContext["network"], reducedMotionPref: motion === "reduced" };
          const requestedHoldout = url.searchParams.get("holdoutRate");
          const configuredHoldout = requestedHoldout ?? process.env.DYNO_HOLDOUT_RATE;
          const parsedHoldout = configuredHoldout === undefined || configuredHoldout === null || configuredHoldout.trim() === "" ? 0.1 : Number(configuredHoldout);
          const holdoutRate = Number.isFinite(parsedHoldout) ? Math.min(0.5, Math.max(0, parsedHoldout)) : 0.1;
          const selection = selectVariantForContext(context, state.arms, state.policy, { random: Math.random, now: () => now, holdoutRate });
          selectedArmId = selection.armId; assignmentMode = selection.assignmentMode;
        }
        const globalPriors = Object.fromEntries(state.arms.map(arm => [arm.id, { armId: arm.id, alpha: 1, beta: 1, updatedAt: state.updatedAt }]));
        return json(200, { version: state.version, siteId: state.siteId, arms: state.arms, policy: { version: state.policy.version, decayFactor: state.policy.decayFactor, globalPriors, contextPosteriors: {} }, evolvedCount: 0, updatedAt: state.updatedAt, ...token, ...(selectedArmId ? { selectedArmId, assignmentMode } : {}) });
      }
      if (request.method === "POST" && url.pathname === "/api/reward") {
        const value = await readBody(request); if (!isRecord(value) || typeof value.siteId !== "string" || typeof value.armId !== "string" || typeof value.sessionId !== "string" || !validContext(value.context) || (value.reward !== 0 && value.reward !== 1) || (value.simulated !== undefined && typeof value.simulated !== "boolean")) return json(400, { error: "invalid reward" });
        const state = store.getPolicy(value.siteId); if (!state) return json(404, { error: "policy not found" });
        const token = request.headers["x-dyno-session-token"] ?? value.sessionToken; const tokenCheck = verifyToken(secret, token, value.siteId, value.sessionId, state.policy.version, now); if (!tokenCheck.ok) return json(401, { error: "invalid session token" });
        const trustedSimulated = tokenCheck.simulated || value.simulated === true; const result = store.recordSessionReward({ ...value, simulated: trustedSimulated } as unknown as RecordSessionRewardInput); return json(result.accepted ? 200 : 400, { accepted: result.accepted });
      }
      if (request.method === "POST" && (url.pathname === "/api/reset" || url.pathname === "/api/arms/admit")) {
        if (!hasAdminAuth(request, adminSecret)) return json(401, { error: "unauthorized" });
        const value = await readBody(request);
        if (url.pathname === "/api/reset") { if (!isRecord(value) || typeof value.siteId !== "string") return json(400, { error: "siteId is required" }); const state = store.resetSite(value.siteId); return state ? json(200, state) : json(404, { error: "policy not found" }); }
        if (!isRecord(value) || typeof value.siteId !== "string" || !isRecord(value.arm) || !isRecord(value.environment)) return json(400, { error: "invalid arm admission" });
        const result = store.admitArm(value as unknown as Parameters<PolicyStore["admitArm"]>[0]); return json(result.accepted ? 200 : 422, result);
      }
      const dist = resolve("dist"); const indexFile = join(dist, "index.html");
      if (request.method === "GET" && existsSync(indexFile) && statSync(indexFile).isFile()) {
        let relative: string; try { relative = decodeURIComponent(url.pathname).replace(/^\/+/, ""); } catch { return json(400, { error: "invalid path" }); }
        const candidate = resolve(dist, relative || "index.html");
        if ((candidate === dist || candidate.startsWith(`${dist}${sep}`)) && existsSync(candidate) && statSync(candidate).isFile()) { response.writeHead(200, { ...cors, "content-type": staticTypes[extname(candidate)] ?? "application/octet-stream" }); response.end(readFileSync(candidate)); return; }
        response.writeHead(200, { ...cors, "content-type": "text/html; charset=utf-8" }); response.end(readFileSync(indexFile)); return;
      }
      return json(404, { error: "not found" });
    } catch { return json(400, { error: "invalid JSON request" }); }
  });
  Object.assign(server, { policyStore: store, flush: () => store.flush(), rateLimitBucketCount: () => buckets.size });
  return server;
}

const invokedAsCli = typeof process !== "undefined" && (process.env.DYNO_START_SERVER === "1" || (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href));
if (invokedAsCli) {
  const server = createPolicyServer({ port: Number(process.env.PORT ?? 8787) });
  const store = (server as typeof server & { policyStore: PolicyStore }).policyStore;
  const drain = () => { void store.flush().finally(() => { store.flushSync(); server.close(); }); };
  process.on("SIGTERM", drain); process.on("SIGINT", drain); process.on("beforeExit", () => store.flushSync());
  server.listen(Number(process.env.PORT ?? 8787), "0.0.0.0", () => console.log(`Dyno-Dan policy server listening on ${process.env.PORT ?? 8787}`));
}
