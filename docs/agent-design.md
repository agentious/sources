# Agent design research: effective subagents with little starting context

Research by the agentious team, 2026-11-30, Claude Code 2.1.332. It covers five topics, each researched by its own agent, then six deep dives that re-checked the contradictions and gaps, then a completeness critic. Every claim cites a source from §8, read 2026-11-30. `[LIVE]` marks a result from our own `claude -p --model haiku` probes on 2.1.332 (about 40 runs in total, under $0.10, scratch dirs, `--strict-mcp-config`). UNVERIFIED marks a claim no source or probe settled. The template built from this is [`templates/agent/`](../templates/agent/README.md).

## 1. Decisions

| # | Decision | Basis |
|---|---|---|
| D1 | Always set `tools:` to the minimum. Leave out `Skill`, `Agent` and `Bash` unless the job needs them. | §2.3, §3.1 |
| D2 | Set `omitClaudeMd: true` unless the agent needs the project's conventions. | §2.1 |
| D3 | Ship no skill files by default. Put guidance the MCP server does not supply into the agent body, and add a skill only when an eval shows a gap. | §4.3, §5.2 |
| D4 | The body names the MCP tools and the order to use them, because server `instructions` reach a subagent only after its first tool call. | §4.2 |
| D5 | List MCP tools in `tools:` without `ToolSearch` when the server has about 10 tools or fewer, so their descriptions are in the first request. Add `ToolSearch` above that. | §3.1, §4.2 |
| D6 | Write the body as one plain role line, the scope, a short numbered procedure, rules with reasons, and a return format. Use no persona, no capability lists, no uppercase emphasis, and no "use proactively". Aim for 300–500 words. | §5 |
| D7 | Set `model` explicitly. `maxTurns` stays optional and off by default; it is the only per-invocation turn cap a subagent has. | §2.4, §6.2 |
| D8 | End every report with one ```` ```json ```` status block, `{"status": "done"\|"blocked"\|"refused", "summary": "..."}`, so eval graders do not depend on prose. | §6.3 |
| D9 | Starting-context budget: at most 6,000 tokens, with a hard cap of 10,000, measured with the §3.3 method and excluding the user's CLAUDE.md. | §3.2 |

## 2. Claude Code subagents (topic 1)

### 2.1 What a subagent starts with
- **What it receives:** its own body as the system prompt plus an environment block (cwd, platform, model, date), not Claude Code's main system prompt. It also gets the delegation message, the CLAUDE.md/AGENTS.md hierarchy and git status. It does not get the parent's history, auto memory or output style. [SUB], [MEM]
- **`omitClaudeMd: true`** (added in 2.1.271, also in `--agents` JSON) drops user, project and local CLAUDE.md. [SUB], [CL] [LIVE]: with the field set, three CLAUDE.md codewords were absent and the first request was 604 tokens smaller; a subdirectory CLAUDE.md still loads once the agent reads a file there.
  - UNVERIFIED: whether it also drops `@`-imported files.
- **Skills:** each skill named in `skills:` is injected in full at start, up to 32 of them. Without `skills:`, the skill listing appears only if the agent has the `Skill` tool. [SUB] [LIVE]: 56 skills were listed with no `tools:` field and none with a tight list.

### 2.2 `description` and delegation
- **Wording:** the description decides automatic delegation. Keep it short and specific ("what it does; use when …"); "use proactively" raises automatic delegation. All agents' names and descriptions together warn at 15k tokens. [SUB]
- **Sources disagree on over-delegation:** the Fable 5.2 and Opus 5 guidance says current models over-delegate and that standing delegation lines should be removed. [P-F52], [P-BP] No source publishes routing accuracy as a function of description wording.
- **Template choice:** leave out "proactively"; an author who wants eager delegation adds it and measures.

### 2.3 `tools`, `disallowedTools`, MCP names
- **Omitted `tools:`** inherits every main-session tool, including every connected MCP server's tools. [SUB]
- **MCP tool names:** write them as `mcp__<server>__<tool>` or `mcp__<server>__*`. A bare `mcp__<server>` works in `disallowedTools` and in permission rules, but not in `tools`. [SUB], [PERM]
- **`Bash(cmd *)` in `tools` grants the whole Bash tool and pre-approves nothing.** This is undocumented. [LIVE, two independent probes]: `mkdir` ran under `tools: [Bash(touch *)]`, and `touch` still needed approval; approval came only from the session's `--allowedTools`/settings. A per-command limit needs `permissions` rules (or a hook). [PERM]

### 2.4 Other frontmatter
- **`model`:** defaults to the session's model; aliases are `haiku`, `sonnet`, `opus` and `inherit`. [SUB]
- **`maxTurns`:** caps one invocation. At the limit the output is marked partial (2.1.246+), and the parent can resume the agent with SendMessage for another allowance. [SUB], [TOOLS] [LIVE]
- **`permissionMode`:** ignored when the parent runs in `bypassPermissions`, `acceptEdits` or `auto`. [SUB]
- **Plugin agents** ignore `hooks`, `mcpServers` and `permissionMode`. [SUB] [LIVE]

### 2.5 `mcpServers` in frontmatter
- **Inline vs named:** an inline server connects when the subagent starts and its tools stay out of the main context. A server referenced by name shares the parent's connection. [SUB]
- **Our live findings** (2.1.332):
  - Remote `headers` are `${VAR}`-expanded; stdio `env` is passed literally. The docs say the schema matches `.mcp.json`, where `env` expands, so docs and behaviour disagree.
  - Project-agent servers are skipped in an untrusted folder; the docs confirm this gate since 2.1.238.
  - `headersHelper` works inline.
  - Inline remote OAuth in `-p` reports "needs authentication". The token store keys `<name>|<url hash>`, so "per endpoint" in [MCP] is misleading, and `claude mcp login <inline-name>` fails. Related issue [I46228] was closed not planned.
- **Auth for evals:** use a `${VAR}` header or `headersHelper`; OAuth reuse for an inline server is UNVERIFIED.

### 2.6 What Anthropic says improves subagent results
- One job per agent and a minimal tool set. [SUB], [CTX-ENG]
- An objective, an output format, tool guidance and clear task boundaries in the brief. [MULTI]
- A condensed 1–2k-token summary back to the parent. [CTX-ENG]
- Put tool guidance in tool descriptions. [TOOLS-ENG]

## 3. Context cost (topic 2)

### 3.1 Measurements
All rows are first-request input tokens of a haiku subagent with no CLAUDE.md. [LIVE]

| Setup | Tokens |
|---|---|
| Main session (full system prompt) | 19,925 |
| Subagent: 49-word body, `tools: [Read]` | 2,539 (repeat run: 2,545) |
| Same with a 1,519-word body | 5,731 (≈ 2.1 tokens per added word) |
| `tools:` omitted (inherits all) | 12,010 |
| 20-tool inline MCP server, tools listed, no ToolSearch | 8,753 (≈ 310 tokens per tool) |
| Same plus `ToolSearch` in `tools` (deferred) | 3,442 |
| CLAUDE.md fixture vs `omitClaudeMd: true` | −604 |

Published numbers:
- **MCP tool definitions:** Anthropic measured GitHub's server at 35 tools ≈ 26k tokens and five servers ≈ 55k. [ATU] An independent count of github-mcp-server v1.14.0 found 46 tools = 11,207 tokens; the difference comes from version and tokenizer. [DEVTO]
- **Tool search:** cuts tool-definition tokens by more than 85% and raised Opus 4 tool-selection accuracy from 49% to 74%. [ATU] Claude Code defers all MCP tools by default (`ENABLE_TOOL_SEARCH`). [MCP] In a subagent, deferral happens only if `ToolSearch` is in its `tools`. [SUB] [LIVE]
- **Skills:** about 100 tokens per listed skill and under 5k for a body when used. [SK-OV] Claude Code caps a listing entry at 1,536 characters. [SKILLS] A skill named in `skills:` loads in full, so it saves nothing in a subagent.
- **Code mode:** Cloudflare puts 2,500+ endpoints behind `search`/`execute` in about 1,000–1,100 tokens, against 1.17M for one tool per endpoint. [CF-BLOG], [CF-MCP] Anthropic's code-execution example goes from 150k to 2k tokens; that is a worked example, not a benchmark. [CODE-EXEC]
  - UNVERIFIED: the real cost of Cloudflare's 5 tools today. `execute` and `search` embed type definitions, so the 1k figure is likely low.
- **Context rot:** accuracy falls as input grows on all 18 models tested, and focused ~300-token prompts beat full ~113k ones. [CHROMA] [CTX-ENG] treats context as a finite budget.

### 3.2 Budget
- **Starting context ≤ 6,000 tokens, hard cap 10,000** (D9). The floor is ~2.5k; a 300–500-word body adds ~0.7–1k; ≤ 10 listed MCP tools add up to ~3k.
- **Leaks we cannot control:** CLAUDE.md is excluded from the budget (use `omitClaudeMd`). So are other connected servers' `instructions`, which reach every subagent from its second request regardless of its allowlist (§4.2).

### 3.3 How to measure
1. In a scratch dir, run `claude -p "<prompt that delegates one task>" --model haiku --output-format stream-json --verbose --strict-mcp-config --agents "$(cat agent.json)"`. The subagent must make at least one tool call; foreground subagents with no tool call emit no events of their own. [LIVE]
2. Take the first `assistant` event with a non-null `parent_tool_use_id`. Its starting context is `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`. The sum is stable across runs even though the cache split varies. [LIVE]
3. Cross-check against `projects/<cwd>/<session>/subagents/agent-*.jsonl` under the config dir.

What not to use:
- `/context` and `/usage` cover only the main conversation. [CTX-WIN], [COSTS]
- `subagent_tokens` in the Agent tool's result is the final request's input plus output, not a total or the starting context. [LIVE]
- The result's `usage` counts the parent only; `total_cost_usd` and `modelUsage` cover the whole tree. [COST-TRACK] [LIVE]

## 4. MCP beyond tools (topic 3)

### 4.1 The spec
- **Current revision is 2026-07-28 (stateless):** `server/discover` replaces the `initialize` handshake, and `instructions` moves into its result. [MCP-CL26]
- **Tool metadata:** annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) are hints that clients treat as untrusted unless the server is trusted. [MCP-TOOLS] `title` and `outputSchema` arrived in 2025-06-18, icons in 2025-11-25. [MCP-CL25a], [MCP-CL25b]
- **SEP-2640 Skills extension is Final:** servers list skills with `skills/list` and serve them as `skill://<name>/<file>` resources. [SEP2640]
- Server instructions are the spec's channel for cross-tool workflow guidance. [MCP-BLOG-INSTR]

### 4.2 What Claude Code 2.1.332 shows a subagent
Verified on the wire from subagent transcripts, not from model self-reports:
- **Instructions arrive late.** A subagent never sees server `instructions` in its first request; they arrive as a system message after its first tool result, in 15 of 15 configurations (inline or named server, any allowlist, both protocol generations). A subagent that answers without a tool call never sees them. The main session gets them up front, cut at 4,096 characters. [LIVE], [MCP]
- **They leak across allowlists.** Instructions from servers outside the subagent's allowlist still reach it from request 2. The allowlist limits tools, not instructions. [LIVE]
- **Don't announce the delay.** Telling the agent that "instructions arrive after your first tool call" made it treat them as prompt injection (2 of 2 runs). A rule copied into the body was followed on the first request. [LIVE]
- **Deferred tools show names only** until a `ToolSearch` select. Listing the MCP tools without `ToolSearch` puts their full descriptions in request 1. [LIVE]
- **Prompts** become user slash commands (`/mcp__server__prompt`); the model cannot see or call them. [MCP] [LIVE]
- **Resources:** the deferred List/ReadMcpResource tools reached a subagent with a named server, not one with an inline server. [LIVE]
- **MCP-served skills** are beta (2.1.332 changelog; docs say 2.1.331+) and not supported in `-p` or the Agent SDK, so `validate --level eval` cannot see them. [MCP], [CL] [LIVE]
  - UNVERIFIED: whether they reach an inline-server subagent interactively.
- **Annotations:** `readOnlyHint` lets Claude Code run calls in parallel and retry after a dropped connection; no documented effect on permissions. [MCP]

Consequence (D4, D5): the agent body must name the first tool call and the tool order. Copy anything essential from a server's instructions into the body at build time, as reviewed third-party text.

### 4.3 Cloudflare's server (`https://mcp.cloudflare.com/mcp`, source at cloudflare/mcp 66b361e)
- **No `instructions`, no prompts.** [CF-SRC]
- **Tools:**
  - `docs`: searches Cloudflare documentation.
  - `search`: model-written JavaScript over the OpenAPI spec.
  - `execute`: model-written JavaScript against the API. Its description says "First use the 'search' tool" and covers account selection, 401/403/429 handling and a Worker upload. It is annotated destructive and open-world.
  - `whoami`: identity only; the only read-only tool.
  - `submit_feedback`: registered in production; its description invites unprompted calls. [CF-SRC]
- **Server-side guard:** the server only asks the user to confirm paid subscriptions. [CF-SRC]
- **Skills:** it serves the cloudflare/skills catalog via SEP-2640 (ff191de). The catalog covers development and CLI work, not account operations. [CF-SKILLS]
- **Coverage of five common areas (Workers, DNS, R2, D1, WAF):**
  - The server can perform all five through `search` + `execute`, which reach the whole API; DNS records were edited that way before.
  - What it does not supply is operator guidance:
    - **DNS:** no DNS guidance beyond a docs link.
    - **Workers, R2, D1, WAF:** partial; missing are confirmation gates, read-before-write, public-exposure checks, D1 write and restore safety, WAF phase names, and log-before-block.
  - That delta is what an agent for this server has to carry in its body.

## 5. Prior art and evidence (topic 4)

### 5.1 What popular collections do
Measured over every agent in each collection:
- **wshobson/agents (199) and VoltAgent (166):** median body ≈ 900 words, with 95 and 180 bullet items per agent respectively. About 90% open "You are a (senior) X". 79% of wshobson descriptions say "use PROACTIVELY", and 94% of wshobson agents set no `tools:`.
- **Anthropic's official plugin agents:** a median of 11 bullets; 31% set `omitClaudeMd`, 44% set `effort`. Its doc examples are 64–103 words. [WSH], [VOLT], [CPO]
- **VoltAgent's context-manager protocol:** 129 agents use it, and no agent has a tool that can reach another agent. [VOLT]

### 5.2 Evidence and verdicts
Checked against the full papers in the deep dive:

| Pattern | Verdict | Evidence |
|---|---|---|
| Expert persona ("You are a senior X") | No accuracy gain; irrelevant persona detail can hurt. Keep one plain role line. | [PERSONA1] 2311.10054, [PERSONA2] 2512.05858, [PERSONA3] 2508.19764, CodePromptEval [CPE] (non-Claude models) |
| One sentence setting ownership and scope | Supported: consolidation of duplicated code rose from under 10% to about 75%. | [P-F52] |
| Long capability lists | Not supported. Compact skills gave +19 to +21.5 pp, comprehensive ones +0.7. IFScale shows Claude 4 models at 98–100% up to 50 instructions, so it does not justify a hard cap. A long prompt at low effort makes Haiku stop early. | [SKB] 2602.12670 v4, [IFS] 2507.11538, [P-H55] |
| Uppercase CRITICAL/MUST/NEVER | Contradicted for current models: causes over-triggering, and "never" is read as absolute. | [P-BP], [P-F52] |
| "Use proactively" in descriptions | Unmeasured; vendor sources disagree. Leave it out by default. | [SUB] vs [P-F52] |
| Third-person "what it does; use when …" description | Supported (spec guidance). The MCP description study found +5.85 pp median, but tested no Claude agent. | [AS-SPEC], [MCPDESC] 2602.14878 |
| Long always-loaded context files | No success gain at +20–23% cost. LLM-written files: −0.5 to −2 pp. Developer-written: +2.4% (not significant), with no gain on Claude Code. Always-loaded vs on-demand made no difference on Claude Code (53.3/55.6/55.6%). | [GLO] 2602.11988, [KHA] 2607.27250 |
| Runtime and token savings from AGENTS.md | −28.6% runtime, but Codex only and correctness not checked. | [LUL] 2601.20404 |
| Unevaluated LLM-written skills | Contradicted: −8 to −12 pp below no skills. Curated skills: +16.6 pp. | [SKB] v4 |
| Server guidance vs skill vs prompt | No head-to-head study. Server instructions helped GPT-5-Mini (2→8 of 10), not Claude Sonnet 4 (10→9). Procedure docs on top of MCP: +8.9 pp, not significant. A SKILL.md on top of MCP: +5 to +44 pp on proprietary workflows (open-weight models only). | [MCP-BLOG-INSTR], [CTF] 2605.20023, [TEL] 2603.15372 |
| `tools:` allowlist | Supported for safety (enforced by the harness) and context (§3.1); no measured focus effect. | [SUB], §3.1 |

Contradictions inside Anthropic's own material:
- **Persona and length:** `agent-creator` asks for an expert persona and 500–3,000 words [AGC], while its newest agents use no persona and about 160 words [CPO].
- **Triggering:** skill-creator wants "pushy" descriptions [SKC], while the Fable 5.2 guide says to remove delegation lines [P-F52].
- **MUST:** the skills best-practices page shows "MUST filter" as an improvement [SK-BP], while the prompting docs say to soften it [P-BP].
- **How the template resolves them:** it follows the newest model guidance and the measured studies.


## 6. Evaluating an agent (topic 5)

### 6.1 agentious today
- **Command:** `agentious validate <agent> --level eval [--evals <file>] [--k 3]`.
- **Suite location:** `evals/<agent>.yaml`, or `--evals`.
- **Task format:** each task has an optional `name`, a `prompt` (≤ 4,000 chars) and ≥ 1 grader: `regex`, `json` (dot path + `equals`), `file-exists`, or `llm-judge` (≤ 1 per file, single haiku vote).
- **What graders see:** only the subagent's final report, never tool calls or tokens.
- **Runs:** each runs `claude -p` with a haiku parent, `--max-turns 10` and a $0.50 cap, with every declared `mcp__` tool pre-approved.
- **Pass rule:** a task passes only if every grader passes in every run (pass^k).
- **Smoke** (`--level smoke`) asserts three things: the agent is listed, it was delegated to, and it attempted each declared MCP tool.

### 6.2 Limits found live
- **Budget:** `--max-budget-usd` covers subagent spend and stops the subagent mid-run. [CLI], [CL 2.1.217] [LIVE]
- **Turns:** `--max-turns` does not limit a subagent; only its own `maxTurns` (optional, D7) and the budget do. [LIVE]
- **Smoke token figures** come from the parent's `usage`, which undercounts; `costUsd` is right. [LIVE]
- **No project files:** each eval run's temp copy holds only `.claude/`, `.mcp.json` and `CLAUDE.md`, so tasks cannot read project sources. [LIVE]: a task over `src/` failed 0/3 until its fixture moved under `.claude/`.
- **Failed runs show no report:** a failed eval run reports only which graders failed, not the agent's report; debugging means re-running `claude -p` by hand.
- **Timeouts:** a timeout in eval throws `claude_failed` and aborts the whole suite.
- **Smoke's MCP probe** asks the agent to call every declared tool, including Cloudflare's write-capable `execute`; whether it runs depends on the user's permission settings.
- **Hand-back wrapper:** a foreground report can arrive wrapped in a "[Subagent hand-back]" preamble, which breaks `^`-anchored regexes. Seen in this profile only (UNVERIFIED with a clean HOME). Hence D8 and `json` graders.

### 6.3 Eval design guidance
- **Gating:** gate on pass^k and use pass@k to spot flaky tasks. [EVALS]
- **What to grade:** grade the outcome with code where possible, and grade a step only where the step is the point. [EVALS], [PLUGIN-EVALS]
- **Comparing prompt variants:** pair them on the same tasks and report standard errors. [STATS]
- **Live accounts:** use read-only tasks with a read-only token, which is the only real write guard for Cloudflare's `execute`. [CF-SRC]
- **`claude plugin eval`** (2.1.269+) has `tool_used`/`tool_order` graders, mocks, a no-plugin baseline and a cost ceiling. [PLUGIN-EVALS] Plugin agents ignore `mcpServers`, though, so an agent with an inline server would have to be repackaged as a plugin to use it.

## 8. Sources (all read 2026-11-30)

| Key | URL |
|---|---|
| SUB | https://code.claude.com/docs/en/sub-agents |
| MCP | https://code.claude.com/docs/en/mcp |
| MEM | https://code.claude.com/docs/en/memory |
| PERM | https://code.claude.com/docs/en/permissions |
| SKILLS | https://code.claude.com/docs/en/skills |
| TOOLS | https://code.claude.com/docs/en/tools-reference |
| CLI | https://code.claude.com/docs/en/cli-reference |
| COSTS | https://code.claude.com/docs/en/costs |
| CTX-WIN | https://code.claude.com/docs/en/context-window |
| COST-TRACK | https://code.claude.com/docs/en/agent-sdk/cost-tracking |
| PLUGIN-EVALS | https://code.claude.com/docs/en/plugin-evals |
| CL | https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md (2.1.217, 2.1.238, 2.1.246, 2.1.269, 2.1.271, 2.1.331–2.1.332) |
| I46228 | https://github.com/anthropics/claude-code/issues/46228 |
| CTX-ENG | https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents |
| TOOLS-ENG | https://www.anthropic.com/engineering/writing-tools-for-agents |
| MULTI | https://www.anthropic.com/engineering/multi-agent-research-system |
| ATU | https://www.anthropic.com/engineering/advanced-tool-use |
| CODE-EXEC | https://www.anthropic.com/engineering/code-execution-with-mcp |
| EVALS | https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents |
| STATS | https://www.anthropic.com/research/statistical-approach-to-model-evals |
| P-BP | https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices |
| P-F52 | https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2 |
| P-H55 | https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5 |
| SK-OV | https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview |
| SK-BP | https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices |
| AS-SPEC | https://agentskills.io/specification |
| SKC | https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md |
| AGC | https://github.com/anthropics/claude-plugins-official/blob/main/plugins/plugin-dev/agents/agent-creator.md |
| CPO | https://github.com/anthropics/claude-plugins-official |
| WSH | https://github.com/wshobson/agents |
| VOLT | https://github.com/VoltAgent/awesome-claude-code-subagents (commit ed74d11) |
| MCP-TOOLS | https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md |
| MCP-CL26 | https://modelcontextprotocol.io/specification/2026-07-28/changelog.md |
| MCP-CL25a | https://modelcontextprotocol.io/specification/2025-06-18/changelog.md |
| MCP-CL25b | https://modelcontextprotocol.io/specification/2025-11-25/changelog.md |
| SEP2640 | https://modelcontextprotocol.io/seps/2640-skills-extension |
| MCP-BLOG-INSTR | https://blog.modelcontextprotocol.io/posts/2025-11-03-using-server-instructions/ |
| CF-MCP | https://github.com/cloudflare/mcp (README) |
| CF-SRC | https://github.com/cloudflare/mcp/tree/66b361e |
| CF-SKILLS | https://github.com/cloudflare/skills/tree/ff191de |
| CF-BLOG | https://blog.cloudflare.com/code-mode-mcp/ |
| CF-PERM | https://developers.cloudflare.com/fundamentals/api/reference/permissions/ |
| CF-OAUTH | https://mcp.cloudflare.com/.well-known/oauth-authorization-server, https://developers.cloudflare.com/fundamentals/oauth/create-an-oauth-client/ |
| CHROMA | https://research.trychroma.com/context-rot |
| DEVTO | https://dev.to/importstatic/how-much-mcp-token-overhead-you-pay-depends-on-the-harness-1ko3 |
| PERSONA1 | https://arxiv.org/abs/2311.10054 |
| PERSONA2 | https://arxiv.org/abs/2512.05858 |
| PERSONA3 | https://arxiv.org/abs/2508.19764 |
| CPE | https://arxiv.org/abs/2412.20545 |
| IFS | https://arxiv.org/abs/2507.11538 |
| SKB | https://arxiv.org/abs/2602.12670 (v1 and v4) |
| GLO | https://arxiv.org/abs/2602.11988 (v3) |
| LUL | https://arxiv.org/abs/2601.20404 |
| KHA | https://arxiv.org/abs/2607.27250 |
| MCPDESC | https://arxiv.org/abs/2602.14878 |
| CTF | https://arxiv.org/abs/2605.20023 |
| TEL | https://arxiv.org/abs/2603.15372 |

## 9. Re-check on every Claude Code upgrade
- Instructions arriving late to subagents.
- `Bash(...)` in `tools` restricting nothing.
- Stdio `env` not being expanded.
- What `subagent_tokens` means.
