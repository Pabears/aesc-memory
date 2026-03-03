# aesc-memory

跨多端协同 Memory 系统，用于让手机、电脑上的多个 AI Agent 共享同一套记忆。

**完全用 [AetherScript](https://github.com/Pabears/AetherScript) 构建** — 验证 aesc 工作流的实验性项目。

## 架构

```
[手机 Agent] ──┐
[电脑 Agent A] ─┤── POST /write ──▶ [主 Agent / Master]
[电脑 Agent B] ─┘                         │
                                    MergeService (LLM)
                                          │
                                   MemoryStoreService
                                    (本地文件 → IPFS)
                                          │
                               ◀── broadcastSync ──
```

## 设计决策

| 决策点 | 选择 |
|--------|------|
| 存储 | 本地文件（JSON），接口预留 IPFS 替换 |
| 同步触发 | 写入时触发（on-write） |
| 冲突处理 | 主 Agent LLM merge |
| 权限模型 | 主 Agent 有写权限，子 Agent 委托写 |
| 上下文摘取 | 写入时 LLM 生成 tags/summary，读时 LLM 按任务选取 |

## 快速开始

```bash
# 安装依赖
bun install

# 配置环境变量
export LLM_API_KEY=your_key
export LLM_BASE_URL=https://api.openai.com/v1
export LLM_MODEL=gpt-4o-mini

# 启动主 Agent
bun index.ts
```

## API

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/write` | 子 Agent 委托写入新记忆 |
| POST | `/query` | 按任务摘取相关上下文 |
| GET  | `/docs` | 列出所有 memory 文档 |
| POST | `/agents/register` | 注册子 Agent（用于同步推送） |
| DELETE | `/agents/:id` | 注销子 Agent |
| POST | `/sync/push` | 接收主 Agent 推来的同步数据 |

## AetherScript 工作流

```
src/service/*.ts   ← 你只需要关心这里（// @autogen 抽象类）
src/generated/     ← AI 自动生成，不要手动修改
```

## 路线图

- [x] 本地文件存储
- [ ] IPFS 存储后端
- [ ] 端到端加密
- [ ] Agent 认证
