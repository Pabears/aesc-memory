import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { existsSync, rmSync } from "fs";
import { join } from "path";
import { ContextServiceImpl } from "../src/generated/contextservice.impl";
import { MemoryStoreServiceImpl } from "../src/generated/memorystoreservice.impl";
import type { MemoryDoc, QueryRequest } from "../src/entity/memory-doc";

const TEST_MEMORY_DIR = join(process.cwd(), "memory");

function makeDoc(overrides: Partial<MemoryDoc> = {}): MemoryDoc {
  return {
    id: `doc-${Math.random().toString(36).slice(2, 8)}`,
    content: "默认测试内容",
    tags: ["test"],
    summary: "测试文档摘要",
    authorAgentId: "agent-test",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    version: 1,
    ...overrides,
  };
}

describe("ContextService", () => {
  let service: ContextServiceImpl;
  let storeService: MemoryStoreServiceImpl;

  beforeEach(() => {
    storeService = new MemoryStoreServiceImpl();
    service = new ContextServiceImpl();
    service.memoryStoreService = storeService;
  });

  afterEach(() => {
    if (existsSync(TEST_MEMORY_DIR)) {
      rmSync(TEST_MEMORY_DIR, { recursive: true, force: true });
    }
  });

  // ── query — 空文档库 ──────────────────────────────────────────────────────

  describe("query() — 空文档库", () => {
    it("无文档时应返回空 context 和空 sourceIds", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-mobile",
        task: "帮我回忆用户的编程偏好",
      };
      const result = await service.query(request);
      expect(result.context).toBe("");
      expect(result.sourceIds).toEqual([]);
    });
  });

  // ── query — 有文档，LLM 降级 ──────────────────────────────────────────────

  describe("query() — 有文档（LLM 降级到最近 3 条）", () => {
    beforeEach(async () => {
      // 存入 5 条文档
      for (let i = 1; i <= 5; i++) {
        await storeService.save(makeDoc({
          id: `doc-${i}`,
          content: `第 ${i} 条记忆：关于主题 ${i} 的详细描述`,
          summary: `主题 ${i} 的摘要`,
          tags: [`topic-${i}`],
          updatedAt: i * 1000,
        }));
      }
    });

    it("应返回非空 context", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-pc",
        task: "查询所有相关记忆",
      };
      const result = await service.query(request);
      expect(result.context.length).toBeGreaterThan(0);
    });

    it("应返回非空 sourceIds", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-pc",
        task: "查询所有相关记忆",
      };
      const result = await service.query(request);
      expect(result.sourceIds.length).toBeGreaterThan(0);
    });

    it("sourceIds 中的 id 应都存在于文档库", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-pc",
        task: "查询所有相关记忆",
      };
      const result = await service.query(request);
      for (const id of result.sourceIds) {
        const doc = await storeService.get(id);
        expect(doc).not.toBeNull();
      }
    });

    it("context 应包含 sourceIds 对应文档的内容", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-pc",
        task: "查询主题相关记忆",
      };
      const result = await service.query(request);
      for (const id of result.sourceIds) {
        expect(result.context).toContain(id);
      }
    });

    it("LLM 不可用时应降级返回最近文档（不超过 3 条）", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-pc",
        task: "随便查点什么",
      };
      const result = await service.query(request);
      // 降级最多返回 3 条
      expect(result.sourceIds.length).toBeLessThanOrEqual(3);
    });
  });

  // ── query — maxTokens 截断 ────────────────────────────────────────────────

  describe("query() — maxTokens 截断", () => {
    beforeEach(async () => {
      await storeService.save(makeDoc({
        id: "long-doc",
        content: "这是一段非常非常长的内容，".repeat(200),
        summary: "长文档",
        tags: ["long"],
        updatedAt: Date.now(),
      }));
    });

    it("设置 maxTokens 时 context 长度不应超过 maxTokens * 4 字符", async () => {
      const maxTokens = 50;
      const request: QueryRequest = {
        fromAgentId: "agent-test",
        task: "查询长文档",
        maxTokens,
      };
      const result = await service.query(request);
      expect(result.context.length).toBeLessThanOrEqual(maxTokens * 4);
    });

    it("不设置 maxTokens 时不应截断", async () => {
      const request: QueryRequest = {
        fromAgentId: "agent-test",
        task: "查询长文档",
        // 不设置 maxTokens
      };
      const result = await service.query(request);
      // 内容应该比 50 tokens 更长
      expect(result.context.length).toBeGreaterThan(200);
    });
  });

  // ── query — 返回结构验证 ──────────────────────────────────────────────────

  describe("query() — 返回结构", () => {
    it("返回值应包含 context 字符串和 sourceIds 数组", async () => {
      await storeService.save(makeDoc({ id: "struct-test" }));
      const result = await service.query({
        fromAgentId: "agent-test",
        task: "结构验证",
      });
      expect(typeof result.context).toBe("string");
      expect(Array.isArray(result.sourceIds)).toBe(true);
    });
  });
});
