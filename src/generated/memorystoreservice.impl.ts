// Generated from /workspace/aesc-memory/src/service/memory-store-service.ts
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { MemoryDoc } from "../entity/memory-doc";
import { MemoryStoreService } from "../service/memory-store-service";

const MEMORY_DIR = join(process.cwd(), "memory");

export class MemoryStoreServiceImpl extends MemoryStoreService {

  private ensureDir() {
    if (!existsSync(MEMORY_DIR)) {
      mkdirSync(MEMORY_DIR, { recursive: true });
    }
  }

  private filePath(id: string): string {
    return join(MEMORY_DIR, `${id}.json`);
  }

  public async save(doc: MemoryDoc): Promise<MemoryDoc> {
    this.ensureDir();
    const existing = await this.get(doc.id);
    const now = Date.now();
    const toSave: MemoryDoc = existing
      ? { ...doc, version: existing.version + 1, updatedAt: now }
      : { ...doc, version: doc.version ?? 1, createdAt: doc.createdAt ?? now, updatedAt: now };
    writeFileSync(this.filePath(toSave.id), JSON.stringify(toSave, null, 2), "utf8");
    return toSave;
  }

  public async get(id: string): Promise<MemoryDoc | null> {
    const path = this.filePath(id);
    if (!existsSync(path)) return null;
    try {
      const file = Bun.file(path);
      return await file.json() as MemoryDoc;
    } catch {
      return null;
    }
  }

  public async getAll(): Promise<MemoryDoc[]> {
    this.ensureDir();
    const files = readdirSync(MEMORY_DIR).filter(f => f.endsWith(".json"));
    const docs: MemoryDoc[] = [];
    for (const file of files) {
      try {
        const f = Bun.file(join(MEMORY_DIR, file));
        const doc = await f.json() as MemoryDoc;
        docs.push(doc);
      } catch {
        // 忽略损坏的文件
      }
    }
    return docs.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public async delete(id: string): Promise<void> {
    const path = this.filePath(id);
    if (existsSync(path)) {
      rmSync(path);
    }
  }
}
