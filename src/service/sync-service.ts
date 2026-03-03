import { SyncPayload } from "../entity/memory-doc";
import { MemoryStoreService } from "./memory-store-service";

// @autogen
export abstract class SyncService {

  // @AutoGen
  public memoryStoreService?: MemoryStoreService;

  /**
   * 注册一个子 Agent
   * 1. 将 { agentId, endpoint } 加入已知子 Agent 列表
   * 2. 持久化到 ./sync-registry.json（JSON 数组格式）
   * 3. 立即向该 Agent 推送当前全量 SyncPayload（调用 pushToAgent）
   */
  public abstract registerAgent(agentId: string, endpoint: string): Promise<void>;

  /**
   * 注销一个子 Agent
   * 1. 从已知列表中移除该 agentId
   * 2. 更新 ./sync-registry.json
   */
  public abstract unregisterAgent(agentId: string): Promise<void>;

  /**
   * 向指定 Agent 推送同步数据
   * 1. 从注册表中查找 agentId 对应的 endpoint
   * 2. 如果找不到，直接返回（无 throw）
   * 3. 构造 SyncPayload：
   *    - docs: 调用 this.memoryStoreService.getAll() 获取全量文档
   *    - masterVersion: Date.now()
   * 4. 通过 HTTP POST 推送到 endpoint（Content-Type: application/json）
   * 5. 如果推送失败（网络错误或非 2xx），console.error 记录，不抛出异常
   */
  public abstract pushToAgent(agentId: string, payload: SyncPayload): Promise<void>;

  /**
   * 广播同步到所有已注册的子 Agent
   * 1. 读取 ./sync-registry.json 获取所有已注册 Agent
   * 2. 构建一次 SyncPayload（全量文档），复用给所有 Agent
   * 3. Promise.all 并行调用 pushToAgent
   * 4. 统计成功/失败数量并返回 { success: number; failed: number }
   */
  public abstract broadcastSync(): Promise<{ success: number; failed: number }>;

  /**
   * 获取所有已注册 Agent 列表
   * 1. 读取 ./sync-registry.json
   * 2. 如果文件不存在，返回空数组
   * 3. 返回 { agentId: string; endpoint: string }[] 数组
   */
  public abstract listAgents(): Promise<{ agentId: string; endpoint: string }[]>;
}
