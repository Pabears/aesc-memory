// Generated from /workspace/aesc-memory/src/service/sync-service.ts
import { existsSync, writeFileSync } from "fs";
import { join } from "path";
import { SyncPayload } from "../entity/memory-doc";
import { SyncService } from "../service/sync-service";

const REGISTRY_PATH = join(process.cwd(), "sync-registry.json");

interface AgentEntry {
  agentId: string;
  endpoint: string;
}

export class SyncServiceImpl extends SyncService {

  private async readRegistry(): Promise<AgentEntry[]> {
    if (!existsSync(REGISTRY_PATH)) return [];
    try {
      const file = Bun.file(REGISTRY_PATH);
      return await file.json() as AgentEntry[];
    } catch {
      return [];
    }
  }

  private writeRegistry(agents: AgentEntry[]): void {
    writeFileSync(REGISTRY_PATH, JSON.stringify(agents, null, 2), "utf8");
  }

  public async listAgents(): Promise<AgentEntry[]> {
    return this.readRegistry();
  }

  public async registerAgent(agentId: string, endpoint: string): Promise<void> {
    const agents = await this.readRegistry();
    const existing = agents.findIndex(a => a.agentId === agentId);
    if (existing >= 0) {
      agents[existing].endpoint = endpoint;
    } else {
      agents.push({ agentId, endpoint });
    }
    this.writeRegistry(agents);
    // 立即推送全量同步
    const docs = await this.memoryStoreService!.getAll();
    const payload: SyncPayload = { docs, masterVersion: Date.now() };
    await this.pushToAgent(agentId, payload);
  }

  public async unregisterAgent(agentId: string): Promise<void> {
    const agents = await this.readRegistry();
    this.writeRegistry(agents.filter(a => a.agentId !== agentId));
  }

  public async pushToAgent(agentId: string, payload: SyncPayload): Promise<void> {
    const agents = await this.readRegistry();
    const agent = agents.find(a => a.agentId === agentId);
    if (!agent) return;
    try {
      const res = await fetch(`${agent.endpoint}/sync/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        console.error(`[SyncService] pushToAgent failed: agentId=${agentId} status=${res.status}`);
      }
    } catch (e) {
      console.error(`[SyncService] pushToAgent error: agentId=${agentId}`, e);
    }
  }

  public async broadcastSync(): Promise<{ success: number; failed: number }> {
    const agents = await this.readRegistry();
    if (agents.length === 0) return { success: 0, failed: 0 };

    const docs = await this.memoryStoreService!.getAll();
    const payload: SyncPayload = { docs, masterVersion: Date.now() };

    let success = 0;
    let failed = 0;

    await Promise.all(
      agents.map(async agent => {
        try {
          await this.pushToAgent(agent.agentId, payload);
          success++;
        } catch {
          failed++;
        }
      })
    );

    return { success, failed };
  }
}
