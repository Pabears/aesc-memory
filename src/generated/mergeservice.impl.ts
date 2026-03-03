// Generated from /workspace/aesc-memory/src/service/merge-service.ts
import { randomUUID } from "crypto";
import { MemoryDoc, WriteRequest } from "../entity/memory-doc";
import { MergeService } from "../service/merge-service";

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
      temperature: 0.2,
    }),
  });
  if (!res.ok) {
    throw new Error(`LLM API error: ${res.status} ${await res.text()}`);
  }
  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content ?? "";
}

export class MergeServiceImpl extends MergeService {

  public async generateMetadata(content: string): Promise<{ tags: string[]; summary: string }> {
    try {
      const raw = await callLLM(
        "You are a metadata generator. Always respond with valid JSON only, no markdown.",
        `Generate metadata for the following content.
Return a JSON object with exactly two fields:
- "tags": an array of 3-5 English lowercase tags
- "summary": one sentence in Chinese summarizing the content

Content:
${content}`
      );
      // 尝试解析，兼容带 markdown fence 的返回
      const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      const parsed = JSON.parse(cleaned);
      return {
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        summary: typeof parsed.summary === "string" ? parsed.summary : content.slice(0, 50),
      };
    } catch {
      return { tags: [], summary: content.slice(0, 50) };
    }
  }

  public async findMergeTarget(newContent: string, existingDocs: MemoryDoc[]): Promise<string | null> {
    if (existingDocs.length === 0) return null;
    try {
      const docList = existingDocs
        .map(d => `[${d.id}] tags: ${d.tags.join(", ")} | summary: ${d.summary}`)
        .join("\n");
      const raw = await callLLM(
        "You are a relevance evaluator. Always respond with valid JSON only, no markdown.",
        `Determine if the new content is highly related to any existing document (relevance > 0.7).

Existing documents:
${docList}

New content:
${newContent}

Respond with a JSON object:
- "targetId": the id of the most relevant document (string), or null if no document is relevant enough
- "score": relevance score between 0 and 1 (number)`
      );
      const cleaned = raw.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed.score > 0.7 && typeof parsed.targetId === "string") {
        return parsed.targetId;
      }
      return null;
    } catch {
      return null;
    }
  }

  public async processWriteRequest(request: WriteRequest): Promise<MemoryDoc[]> {
    const store = this.memoryStoreService!;
    const existingDocs = await store.getAll();

    const targetId = await this.findMergeTarget(request.content, existingDocs);
    const metadata = await this.generateMetadata(request.content);
    const now = Date.now();

    let docToSave: MemoryDoc;

    if (targetId) {
      // Merge 进现有文档
      const existing = await store.get(targetId);
      if (!existing) {
        // 文档消失了，降级为新建
        docToSave = {
          id: randomUUID(),
          content: request.content,
          tags: metadata.tags,
          summary: metadata.summary,
          authorAgentId: request.fromAgentId,
          createdAt: now,
          updatedAt: now,
          version: 1,
        };
      } else {
        // 合并内容：追加新内容到已有内容
        const mergedContent = `${existing.content}\n\n---\n\n${request.content}`;
        const mergedMetadata = await this.generateMetadata(mergedContent);
        docToSave = {
          ...existing,
          content: mergedContent,
          tags: mergedMetadata.tags,
          summary: mergedMetadata.summary,
          updatedAt: now,
        };
      }
    } else {
      // 新建文档
      docToSave = {
        id: randomUUID(),
        content: request.content,
        tags: metadata.tags,
        summary: metadata.summary,
        authorAgentId: request.fromAgentId,
        createdAt: now,
        updatedAt: now,
        version: 1,
      };
    }

    const saved = await store.save(docToSave);
    return [saved];
  }
}
