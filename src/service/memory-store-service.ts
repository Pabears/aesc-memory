import { MemoryDoc } from "../entity/memory-doc";

// @autogen
export abstract class MemoryStoreService {

  /**
   * 保存或更新一条 memory 文档
   * 1. 如果 doc.id 已存在，覆盖更新，version + 1
   * 2. 如果不存在，创建新文档
   * 3. 更新 updatedAt 时间戳
   * 4. 持久化到本地文件（JSON 格式，路径: ./memory/{id}.json）
   */
  public abstract save(doc: MemoryDoc): Promise<MemoryDoc>;

  /**
   * 按 ID 获取单条文档
   * 1. 从本地文件读取 ./memory/{id}.json
   * 2. 如果不存在，返回 null
   */
  public abstract get(id: string): Promise<MemoryDoc | null>;

  /**
   * 获取所有文档
   * 1. 扫描 ./memory/ 目录下所有 .json 文件
   * 2. 解析并返回 MemoryDoc 数组
   * 3. 按 updatedAt 降序排列
   */
  public abstract getAll(): Promise<MemoryDoc[]>;

  /**
   * 删除一条文档
   * 1. 删除 ./memory/{id}.json 文件
   * 2. 如果文件不存在，静默忽略
   */
  public abstract delete(id: string): Promise<void>;
}
