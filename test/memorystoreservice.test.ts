import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { existsSync, mkdirSync, rmSync } from "fs";
import { join } from "path";
import { MemoryStoreServiceImpl } from "../src/generated/memorystoreservice.impl";
import type { MemoryDoc } from "../src/entity/memory-doc";

const TEST_MEMORY_DIR = join(process.cwd(), "memory");

function makeDoc(overrides: Partial<MemoryDoc> = {}): MemoryDoc {
  return {
    id: "test-id-001",
    content: "测试内容",
    tags: ["test", "memory"],
    summary: "这是一条测试记录",
    authorAgentId: "agent-test",
    createdAt: 1000000,
    updatedAt: 1000000,
    version: 1,
    ...overrides,
  };
}

describe("MemoryStoreService", () => {
  let service: MemoryStoreServiceImpl;

  beforeEach(() => {
    service = new MemoryStoreServiceImpl();
    if (!existsSync(TEST_MEMORY_DIR)) {
      mkdirSync(TEST_MEMORY_DIR, { recursive: true });
    }
  });

  afterEach(() => {
    // 清理所有测试文件
    if (existsSync(TEST_MEMORY_DIR)) {
      rmSync(TEST_MEMORY_DIR, { recursive: true, force: true });
    }
  });

  // ── save ────────────────────────────────────────────────────────────────

  describe("save()", () => {
    it("创建新文档时应返回带 updatedAt 的文档", async () => {
      const doc = makeDoc();
      const saved = await service.save(doc);
      expect(saved.id).toBe(doc.id);
      expect(saved.content).toBe(doc.content);
      expect(saved.updatedAt).toBeGreaterThanOrEqual(doc.updatedAt);
    });

    it("创建新文档时 version 应为 1", async () => {
      const doc = makeDoc({ version: 1 });
      const saved = await service.save(doc);
      expect(saved.version).toBe(1);
    });

    it("更新已有文档时 version 应 +1", async () => {
      const doc = makeDoc();
      await service.save(doc);
      const updated = await service.save({ ...doc, content: "更新后的内容" });
      expect(updated.version).toBe(2);
    });

    it("更新已有文档时 updatedAt 应被刷新", async () => {
      const doc = makeDoc({ updatedAt: 1000 });
      await service.save(doc);
      const before = Date.now();
      const updated = await service.save({ ...doc, content: "新内容" });
      expect(updated.updatedAt).toBeGreaterThanOrEqual(before);
    });

    it("文档内容应正确持久化到磁盘", async () => {
      const doc = makeDoc({ content: "持久化测试内容" });
      await service.save(doc);
      const retrieved = await service.get(doc.id);
      expect(retrieved?.content).toBe("持久化测试内容");
    });
  });

  // ── get ─────────────────────────────────────────────────────────────────

  describe("get()", () => {
    it("获取不存在的文档应返回 null", async () => {
      const result = await service.get("non-existent-id");
      expect(result).toBeNull();
    });

    it("获取已存在的文档应返回完整数据", async () => {
      const doc = makeDoc();
      await service.save(doc);
      const result = await service.get(doc.id);
      expect(result).not.toBeNull();
      expect(result!.id).toBe(doc.id);
      expect(result!.content).toBe(doc.content);
      expect(result!.tags).toEqual(doc.tags);
      expect(result!.summary).toBe(doc.summary);
      expect(result!.authorAgentId).toBe(doc.authorAgentId);
    });
  });

  // ── getAll ───────────────────────────────────────────────────────────────

  describe("getAll()", () => {
    it("空目录时应返回空数组", async () => {
      const result = await service.getAll();
      expect(result).toEqual([]);
    });

    it("应返回所有已保存的文档", async () => {
      await service.save(makeDoc({ id: "id-1", updatedAt: 1000 }));
      await service.save(makeDoc({ id: "id-2", updatedAt: 2000 }));
      await service.save(makeDoc({ id: "id-3", updatedAt: 3000 }));
      const result = await service.getAll();
      expect(result.length).toBe(3);
    });

    it("应按 updatedAt 降序排列", async () => {
      await service.save(makeDoc({ id: "old", updatedAt: 1000 }));
      await service.save(makeDoc({ id: "new", updatedAt: 9999 }));
      await service.save(makeDoc({ id: "mid", updatedAt: 5000 }));
      const result = await service.getAll();
      // 最新的应排在前面
      expect(result[0].updatedAt).toBeGreaterThanOrEqual(result[1].updatedAt);
      expect(result[1].updatedAt).toBeGreaterThanOrEqual(result[2].updatedAt);
    });
  });

  // ── delete ───────────────────────────────────────────────────────────────

  describe("delete()", () => {
    it("删除存在的文档后应无法再获取", async () => {
      const doc = makeDoc();
      await service.save(doc);
      await service.delete(doc.id);
      const result = await service.get(doc.id);
      expect(result).toBeNull();
    });

    it("删除不存在的文档应静默忽略（不抛出异常）", async () => {
      await expect(service.delete("ghost-id")).resolves.toBeUndefined();
    });

    it("删除一条后其他文档不受影响", async () => {
      await service.save(makeDoc({ id: "keep" }));
      await service.save(makeDoc({ id: "remove" }));
      await service.delete("remove");
      const all = await service.getAll();
      expect(all.length).toBe(1);
      expect(all[0].id).toBe("keep");
    });
  });
});
