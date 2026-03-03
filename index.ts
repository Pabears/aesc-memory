/**
 * aesc-memory — Cross-device collaborative memory system for AI agents
 * Built with AetherScript (https://github.com/Pabears/AetherScript)
 *
 * Usage:
 *   bun index.ts          # start master agent HTTP server
 *
 * Environment:
 *   PORT          HTTP server port (default: 3000)
 *   LLM_API_KEY   LLM API key (OpenAI-compatible)
 *   LLM_BASE_URL  LLM base URL (default: https://api.openai.com/v1)
 *   LLM_MODEL     LLM model name (default: gpt-4o-mini)
 */

import { container } from "./src/generated/container";

const PORT = parseInt(process.env.PORT ?? "3000");

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const mergeService = container.get("MergeService");
    const contextService = container.get("ContextService");
    const syncService = container.get("SyncService");
    const storeService = container.get("MemoryStoreService");

    // POST /write — 子 Agent 委托写入
    if (req.method === "POST" && url.pathname === "/write") {
      const body = await req.json();
      const affected = await mergeService.processWriteRequest(body);
      await syncService.broadcastSync();
      return Response.json({ ok: true, affected });
    }

    // POST /query — 子 Agent 摘取上下文
    if (req.method === "POST" && url.pathname === "/query") {
      const body = await req.json();
      const result = await contextService.query(body);
      return Response.json(result);
    }

    // POST /agents/register — 注册子 Agent
    if (req.method === "POST" && url.pathname === "/agents/register") {
      const { agentId, endpoint } = await req.json();
      await syncService.registerAgent(agentId, endpoint);
      return Response.json({ ok: true });
    }

    // DELETE /agents/:agentId — 注销子 Agent
    if (req.method === "DELETE" && url.pathname.startsWith("/agents/")) {
      const agentId = url.pathname.split("/").pop()!;
      await syncService.unregisterAgent(agentId);
      return Response.json({ ok: true });
    }

    // GET /docs — 列出所有文档
    if (req.method === "GET" && url.pathname === "/docs") {
      const docs = await storeService.getAll();
      return Response.json(docs);
    }

    // POST /sync/push — 接收主 Agent 推来的同步数据（子 Agent 端点）
    if (req.method === "POST" && url.pathname === "/sync/push") {
      const payload = await req.json();
      // 子 Agent 收到同步数据后，写入本地存储
      for (const doc of payload.docs) {
        await storeService.save(doc);
      }
      return Response.json({ ok: true });
    }

    return new Response("Not Found", { status: 404 });
  },
});

console.log(`🧠 aesc-memory master agent running on http://localhost:${PORT}`);
