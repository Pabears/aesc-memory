// Generated from /workspace/aesc-memory/src/service/context-service.ts
import { QueryRequest, QueryResult } from "../entity/memory-doc";
import { ContextService } from "../service/context-service";

const LLM_API_KEY = process.env.LLM_API_KEY ?? "";
const LLM_BASE_URL = process.env.LLM_BASE_URL ?? "https://api.openai.com/v1";
const LLM_MODEL = process.env.LLM_MODEL ?? "gpt-4o-mini";

async function callLLM(systemPrompt: string, userPrompt: string): Promise<string> {
  const res = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.1,
    }),
  });
  if (!res.ok) {
    throw new Error(`LLM API error: ${res.status} ${await res.text()}`);
  }
  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content ?? "";
}

export class ContextServiceImpl extends ContextService {

  public async query(request: QueryRequest): Promise<QueryResult> {
    const store = this.memoryStoreService!;
    const allDocs = await store.getAll();

    if (allDocs.length === 0) {
      return { context: "", sourceIds: [] };
    }

    // 构建文档摘要列表（只传 id + tags + summary，节省 tokens）
    const docList = allDocs
      .map(d => `[${d.id}] tags: ${d.tags.join(", ")} | summary: ${d.summary}`)
      .join("\n");

    let selectedIds: string[] = [];

    try {
      const raw = await callLLM(
        "You are a memory retrieval system. Always respond with valid JSON only, no markdown.",
        `Select the most relevant memory documents for the given task.

Task: ${request.task}

Available documents:
${docList}

Return a JSON array of document IDs (strings) that are most relevant to the task.
Select at most 5 documents. Return only IDs, ordered by relevance (most relevant first).
Example: ["id1", "id2", "id3"]`
      );
      const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) {
        selectedIds = parsed.filter(id => typeof id === "string").slice(0, 5);
      }
    } catch {
      // 降级：返回最近 3 条文档
      selectedIds = allDocs.slice(0, 3).map(d => d.id);
    }

    // 按选出的 ID 顺序获取完整内容
    const selectedDocs = selectedIds
      .map(id => allDocs.find(d => d.id === id))
      .filter((d): d is NonNullable<typeof d> => d != null);

    // 拼装上下文字符串
    let context = selectedDocs
      .map(d => `\n--- [${d.id}] ---\n${d.content}\n`)
      .join("");

    // 按 maxTokens 截断（1 token ≈ 4 chars）
    if (request.maxTokens && context.length > request.maxTokens * 4) {
      context = context.slice(0, request.maxTokens * 4);
    }

    return {
      context,
      sourceIds: selectedDocs.map(d => d.id),
    };
  }
}
