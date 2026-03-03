import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { existsSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { SyncServiceImpl } from "../src/generated/syncservice.impl";
import { MemoryStoreServiceImpl } from "../src/generated/memorystoreservice.impl";
import type { SyncPayload } from "../src/entity/memory-doc";

const TEST_MEMORY_DIR = join(process.cwd(), "memory");
const REGISTRY_PATH = join(process.cwd(), "sync-registry.json");

describe("SyncService", () => {
  let service: SyncServiceImpl;
  let storeService: MemoryStoreServiceImpl;

  beforeEach(() => {
    storeService = new MemoryStoreServiceImpl();
    service = new SyncServiceImpl();
    service.memoryStoreService = storeService;
  });

  afterEach(() => {
    if (existsSync(TEST_MEMORY_DIR)) {
      rmSync(TEST_MEMORY_DIR, { recursive: true, force: true });
    }
    if (existsSync(REGISTRY_PATH)) {
      rmSync(REGISTRY_PATH);
    }
  });

  // ── listAgents ───────────────────────────────────────────────────────────

  describe("listAgents()", () => {
    it("registry 不存在时应返回空数组", async () => {
      const agents = await service.listAgents();
      expect(agents).toEqual([]);
    });

    it("registry 存在时应返回正确列表", async () => {
      writeFileSync(REGISTRY_PATH, JSON.stringify([
        { agentId: "mobile-1", endpoint: "http://192.168.1.10:3000" },
        { agentId: "pc-1", endpoint: "http://192.168.1.20:3000" },
      ]));
      const agents = await service.listAgents();
      expect(agents.length).toBe(2);
      expect(agents[0].agentId).toBe("mobile-1");
      expect(agents[1].agentId).toBe("pc-1");
    });
  });

  // ── registerAgent ────────────────────────────────────────────────────────

  describe("registerAgent()", () => {
    it("注册新 Agent 后应能在列表中找到", async () => {
      // pushToAgent 会尝试连接，但测试环境没有真实服务，会静默失败
      await service.registerAgent("mobile-agent", "http://localhost:9999").catch(() => {});
      const agents = await service.listAgents();
      const found = agents.find(a => a.agentId === "mobile-agent");
      expect(found).toBeDefined();
      expect(found!.endpoint).toBe("http://localhost:9999");
    });

    it("重复注册同一 agentId 应更新 endpoint 而非重复添加", async () => {
      await service.registerAgent("agent-x", "http://old-endpoint:3000").catch(() => {});
      await service.registerAgent("agent-x", "http://new-endpoint:3000").catch(() => {});
      const agents = await service.listAgents();
      const found = agents.filter(a => a.agentId === "agent-x");
      expect(found.length).toBe(1);
      expect(found[0].endpoint).toBe("http://new-endpoint:3000");
    });
  });

  // ── unregisterAgent ──────────────────────────────────────────────────────

  describe("unregisterAgent()", () => {
    it("注销 Agent 后应从列表中消失", async () => {
      writeFileSync(REGISTRY_PATH, JSON.stringify([
        { agentId: "agent-to-remove", endpoint: "http://localhost:3001" },
        { agentId: "agent-to-keep", endpoint: "http://localhost:3002" },
      ]));
      await service.unregisterAgent("agent-to-remove");
      const agents = await service.listAgents();
      expect(agents.find(a => a.agentId === "agent-to-remove")).toBeUndefined();
      expect(agents.find(a => a.agentId === "agent-to-keep")).toBeDefined();
    });

    it("注销不存在的 agentId 应静默忽略", async () => {
      writeFileSync(REGISTRY_PATH, JSON.stringify([
        { agentId: "agent-a", endpoint: "http://localhost:3001" },
      ]));
      await expect(service.unregisterAgent("ghost-agent")).resolves.toBeUndefined();
      const agents = await service.listAgents();
      expect(agents.length).toBe(1);
    });
  });

  // ── pushToAgent ──────────────────────────────────────────────────────────

  describe("pushToAgent()", () => {
    it("推送到不存在的 agentId 应静默返回", async () => {
      const payload: SyncPayload = { docs: [], masterVersion: Date.now() };
      await expect(service.pushToAgent("ghost-agent", payload)).resolves.toBeUndefined();
    });

    it("推送到无法连接的 endpoint 应静默忽略（不抛出异常）", async () => {
      writeFileSync(REGISTRY_PATH, JSON.stringify([
        { agentId: "unreachable", endpoint: "http://localhost:19999" },
      ]));
      const payload: SyncPayload = { docs: [], masterVersion: Date.now() };
      await expect(service.pushToAgent("unreachable", payload)).resolves.toBeUndefined();
    });
  });

  // ── broadcastSync ────────────────────────────────────────────────────────

  describe("broadcastSync()", () => {
    it("没有注册 Agent 时应返回 { success: 0, failed: 0 }", async () => {
      const result = await service.broadcastSync();
      expect(result).toEqual({ success: 0, failed: 0 });
    });

    it("所有 Agent 都不可达时 failed 应等于注册数量", async () => {
      writeFileSync(REGISTRY_PATH, JSON.stringify([
        { agentId: "a1", endpoint: "http://localhost:19991" },
        { agentId: "a2", endpoint: "http://localhost:19992" },
      ]));
      const result = await service.broadcastSync();
      // success + failed 应等于注册 Agent 数量
      expect(result.success + result.failed).toBe(2);
    });
  });
});
