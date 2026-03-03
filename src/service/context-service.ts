import { QueryRequest, QueryResult } from "../entity/memory-doc";
import { MemoryStoreService } from "./memory-store-service";

// @autogen
export abstract class ContextService {

  // @AutoGen
  public memoryStoreService?: MemoryStoreService;

  /**
   * 根据子 Agent 的任务需求，从 memory 中摘取相关上下文
   * 1. 调用 this.memoryStoreService.getAll() 获取所有文档
   * 2. 如果文档为空，返回 { context: "", sourceIds: [] }
   * 3. 构建 LLM prompt：
   *    - 任务描述（request.task）
   *    - 所有文档的摘要列表（格式：[id] tags: xxx | summary: xxx）
   *    - 要求 LLM 返回 JSON 数组：最相关的文档 id 列表（最多 5 条）
   * 4. 解析 LLM 返回的 id 列表，按顺序获取完整文档内容
   * 5. 拼装上下文字符串（格式：\n--- [doc.id] ---\n{doc.content}\n）
   * 6. 如果 request.maxTokens 有值，按字符数截断（1 token ≈ 4 chars）
   * 7. 返回 { context, sourceIds }
   */
  public abstract query(request: QueryRequest): Promise<QueryResult>;
}
