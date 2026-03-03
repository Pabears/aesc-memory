import { MemoryDoc, WriteRequest } from "../entity/memory-doc";

// @autogen
export abstract class MergeService {

  // @AutoGen
  public memoryStoreService?: MemoryStoreService;

  /**
   * 处理子 Agent 的写入请求，执行 LLM merge
   * 1. 调用 this.memoryStoreService.getAll() 获取所有现有 memory 文档
   * 2. 构建 LLM prompt：
   *    - 现有文档列表（id + summary + tags）
   *    - 子 Agent 要写入的新内容（request.content）
   *    - 子 Agent 的 hint（如果有）
   * 3. 让 LLM 判断：
   *    a. 新内容是否与某条现有文档高度相关？如果是，merge 进去（更新 content，重新生成 summary/tags）
   *    b. 如果是全新信息，创建新文档（新 UUID）
   * 4. 调用 generateMetadata() 生成 tags 和 summary
   * 5. 调用 this.memoryStoreService.save() 保存结果
   * 6. 返回受影响的文档列表
   */
  public abstract processWriteRequest(request: WriteRequest): Promise<MemoryDoc[]>;

  /**
   * LLM 生成文档的 tags 和 summary
   * 1. 构建 prompt：给定文档内容，生成 3-5 个英文 tag 和一句话中文 summary
   * 2. 调用 LLM API（使用环境变量 LLM_API_KEY / LLM_BASE_URL / LLM_MODEL）
   * 3. 解析返回结果为 JSON，返回 { tags: string[], summary: string }
   * 4. 如果解析失败，返回 { tags: [], summary: content 的前 50 个字 }
   */
  public abstract generateMetadata(content: string): Promise<{ tags: string[]; summary: string }>;

  /**
   * 判断新内容应该 merge 进哪条现有文档，或者创建新文档
   * 1. 如果 existingDocs 为空，直接返回 null（代表需要创建新文档）
   * 2. 构建 prompt：列出所有现有文档的 id + summary，问 LLM 哪条与 newContent 最相关
   * 3. 如果相关性评分 > 0.7，返回该文档的 id
   * 4. 否则返回 null（代表需要创建新文档）
   */
  public abstract findMergeTarget(newContent: string, existingDocs: MemoryDoc[]): Promise<string | null>;
}

// 避免循环引用的 import 问题，直接在文件内声明引用类型
import { MemoryStoreService } from "./memory-store-service";
