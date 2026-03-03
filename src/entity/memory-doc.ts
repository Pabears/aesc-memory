export interface MemoryDoc {
  id: string;           // UUID，后期对应 IPFS CID
  content: string;      // 纯文本，核心内容
  tags: string[];       // LLM 写入时生成
  summary: string;      // LLM 写入时生成的摘要
  authorAgentId: string;
  createdAt: number;
  updatedAt: number;
  version: number;
}

export interface WriteRequest {
  fromAgentId: string;
  content: string;      // 子 Agent 想写入的原始内容
  hint?: string;        // 可选：子 Agent 给主 Agent 的上下文提示
}

export interface SyncPayload {
  docs: MemoryDoc[];
  masterVersion: number;  // 主 Agent 的全局版本号，子 Agent 用来判断是否需要同步
}

export interface QueryRequest {
  fromAgentId: string;
  task: string;         // 当前任务描述，LLM 用来决定摘哪些文档
  maxTokens?: number;   // 期望返回的上下文长度上限
}

export interface QueryResult {
  context: string;      // 拼装好的最终上下文字符串
  sourceIds: string[];  // 来源文档 ID 列表，便于溯源
}
