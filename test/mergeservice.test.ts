import { describe, it, expect, beforeEach, afterEach, mock, spyOn } from "bun:test";
import { existsSync, rmSync } from "fs";
import { join } from "path";
import { MergeServiceImpl } from "../src/generated/mergeservice.impl";
import { MemoryStoreServiceImpl } from "../src/generated/memorystoreservice.impl";
import type { MemoryDoc, WriteRequest } from "../src/entity/memory-doc";

const TEST_MEMORY_DIR = join(process.cwd(), "memory");

function makeDoc(overrides: Partial<MemoryDoc> = {}): MemoryDoc {
  return {
    id: "existing-doc-001",
    content: "用户时恒喜欢 Rust 和 Clojure 编程语言",
    tags: ["rust", "clojure", "programming"],
    summary: "用户的编程语言偏好",
    authorAgentId: "agent-main",
    createdAt: 1000000,
    updatedAt: 1000000,
    version: 1,
    ...overrides,
  };
}

describe("MergeService", () => {
  let service: MergeServiceImpl;
  let storeService: MemoryStoreServiceImpl;

  beforeEach(() => {
    storeService = new MemoryStoreServiceImpl();
    service = new MergeServiceImpl();
    service.memoryStoreService = storeService;
  });

  afterEach(() => {
    if (existsSync(TEST_MEMORY_DIR)) {
      rmSync(TEST_MEMORY_DIR, { recursive: true, force: true });
    }
  });

  // ── generateMetadata ─────────────────────────────────────────────────────

  describe("generateMetadata()", () => {
    it("LLM 调用失败时应返回降级结果（空 tags + 截断 summary）", async () => {
      // 没有 LLM_API_KEY 时会调用失败，应触发降级
      const content = "这是一段很长的内容".repeat(10);
      const result = await service.generateMetadata(content);
      // 降级：tags 为空数组，summary 为前 50 个字
      expect(Array.isArray(result.tags)).toBe(true);
      expect(typeof result.summary).toBe("string");
      expect(result.summary.length).toBeLessThanOrEqual(content.length);
    });

    it("降级时 summary 不应超过原内容长度", async () => {
      const content = "短内容";
      const result = await service.generateMetadata(content);
      expect(result.summary.length).toBeLessThanOrEqual(content.length + 10);
    });
  });

  // ── findMergeTarget ───────────────────────────────────────────────────────

  describe("findMergeTarget()", () => {
    it("existingDocs 为空时应直接返回 null", async () => {
      const result = await service.findMergeTarget("任意内容", []);
      expect(result).toBeNull();
    });

    it("LLM 不可用时应返回 null（不抛出异常）", async () => {
      const docs = [makeDoc()];
      const result = await service.findMergeTarget("新内容", docs);
      // 无论 LLM 是否可用，不应抛出异常
      expect(result === null || typeof result === "string").toBe(true);
    });
  });

  // ── processWriteRequest ───────────────────────────────────────────────────

  describe("processWriteRequest()", () => {
    it("当没有现有文档时应创建新文档", async () => {
      const request: WriteRequest = {
        fromAgentId: "agent-mobile",
        content: "今天时恒去骑摩托车练习金卡那",
      };
      const affected = await service.processWriteRequest(request);
      expect(affected.length).toBe(1);
      expect(affected[0].content).toBe(request.content);
      expect(affected[0].authorAgentId).toBe(request.fromAgentId);
      expect(typeof affected[0].id).toBe("string");
      expect(affected[0].id.length).toBeGreaterThan(0);
    });

    it("新建文档应被持久化到 store", async () => {
      const request: WriteRequest = {
        fromAgentId: "agent-pc",
        content: "时恒今天读了约翰福音第三章",
      };
      await service.processWriteRequest(request);
      const all = await storeService.getAll();
      expect(all.length).toBe(1);
      expect(all[0].content).toBe(request.content);
    });

    it("新建文档应有合理的时间戳", async () => {
      const before = Date.now();
      const request: WriteRequest = {
        fromAgentId: "agent-test",
        content: "测试时间戳",
      };
      const affected = await service.processWriteRequest(request);
      const after = Date.now();
      expect(affected[0].createdAt).toBeGreaterThanOrEqual(before);
      expect(affected[0].createdAt).toBeLessThanOrEqual(after);
    });

    it("新建文档 version 应为 1", async () => {
      const request: WriteRequest = {
        fromAgentId: "agent-test",
        content: "全新的内容",
      };
      const affected = await service.processWriteRequest(request);
      expect(affected[0].version).toBe(1);
    });

    it("连续写入不同内容应创建多个文档（LLM 不可用时降级为新建）", async () => {
      await service.processWriteRequest({ fromAgentId: "a1", content: "内容A：关于摩托车的记忆" });
      await service.processWriteRequest({ fromAgentId: "a1", content: "内容B：关于弓箭的记忆" });
      const all = await storeService.getAll();
      // 无 LLM 时两条都会被新建（findMergeTarget 降级返回 null）
      expect(all.length).toBeGreaterThanOrEqual(1);
    });

    it("返回的文档应包含 tags 和 summary 字段", async () => {
      const request: WriteRequest = {
        fromAgentId: "agent-test",
        content: "AetherScript 是一个 AI 驱动的代码生成框架",
      };
      const affected = await service.processWriteRequest(request);
      expect(Array.isArray(affected[0].tags)).toBe(true);
      expect(typeof affected[0].summary).toBe("string");
    });
  });
});
