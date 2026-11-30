# Agent template

A starting point for a Claude Code subagent that works through one MCP server: [`agent.md`](agent.md) and a minimal eval suite, [`evals/my-agent.yaml`](evals/my-agent.yaml). Every rule below comes from [docs/agent-design.md](../../docs/agent-design.md) (Claude Code 2.1.332, sources read 2026-11-30); the § numbers point there.

## Use it
1. Copy `agent.md` to `<name>.md` and replace every `<...>`. Delete the comments.
2. Copy `evals/my-agent.yaml` to `<project>/evals/<name>.yaml` and write real prompts and graders.
3. Install it and check it:
   - `agentious install ./<name>.md`
   - `agentious validate <name> --level smoke`
   - `agentious validate <name> --level eval --k 1`
   - Run `--k 3` before you publish.

## Rules
1. **Keep the starting context small.** Starting context is what the subagent receives before its first step. Budget: at most 6,000 tokens, hard cap 10,000, not counting the user's CLAUDE.md. A minimal subagent starts at ~2.5k tokens. Each word of body adds ~2 tokens, and each MCP tool listed up front adds ~300. (§3)
2. **Always set `tools:` to the minimum.** Without it the agent inherits every tool and server of the session: ~12k tokens and the user's whole toolset. Leave out `Skill`, `Agent` and `Bash` unless the job needs them. `Bash(cmd *)` in `tools` restricts nothing. (§2.3)
3. **Use the server, not skill files.** Point the agent at the MCP server's tools and their descriptions. Add a skill only when an eval shows the agent fails without guidance the server cannot give. Never add an unevaluated, model-written skill: in SkillsBench, self-generated skills scored 8–12 points below no skills. (§4.3, §5.2)
4. **Name the first tool call and the tool order in the body.** A subagent sees a server's `instructions` only after its first tool call, so anything essential from them goes into the body. Do not tell the agent the instructions arrive late: it then treats them as prompt injection. (§4.2)
5. **List up to ~10 MCP tools directly; add `ToolSearch` above that.** Listed tools put their descriptions in the first request. With `ToolSearch` they load on demand, and only their names are visible at first. (§3.1, §4.2)
6. **Write a short body.** Use:
   - one plain role line (no "You are a senior/elite …");
   - the scope and what is out of scope;
   - a few numbered steps;
   - rules with their reasons;
   - a return format.

   Keep it to 300–500 words. Avoid capability lists, uppercase MUST/CRITICAL and "use proactively" in the description. (§5.2)
7. **Pin `model`; set `omitClaudeMd: true`** unless the agent needs project conventions; it removes the user's CLAUDE.md files, 600+ tokens in our probe. `maxTurns` is optional and off by default. Without it, a subagent stops only when done, at the budget or at a timeout, because `claude -p --max-turns` does not reach it. (§2.1, §6.2)
8. **Secrets only as `${VAR}`.** Remote `headers` expand `${VAR}`; stdio `env` does not. Keep one non-MCP tool such as `Read`, so the agent can report a missing sign-in instead of failing to start. (§2.5)
9. **End every report with one json block,** `{"status": "done"|"blocked"|"refused", "summary": "..."}`. It lets eval graders check results without parsing prose. (§6.2)
10. **Ship an eval.** At least three tasks:
    - a core task with a code grader;
    - an out-of-scope request the agent must refuse;
    - a quality task with the one `llm-judge`.

    Gate on every run passing (pass^k). Each run gets a temp copy of only `.claude/`, `.mcp.json` and `CLAUDE.md`, so a task cannot read your source files. (§6)

## Measure the starting context
1. Run `claude -p "<a prompt that delegates one task>" --model haiku --output-format stream-json --verbose --strict-mcp-config --agents "<agent as JSON>"` in an empty directory. The subagent must make at least one tool call.
2. Take the first `assistant` event whose `parent_tool_use_id` is not null. Starting context = `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`.
3. Don't use these instead:
   - `/context` and `/usage`, which cover only the main conversation;
   - `subagent_tokens`, which is the size of the final request, not the starting context. (§3.3)

## Re-check after a Claude Code upgrade
Rules 2, 4 and 8 rest on undocumented behaviour of 2.1.332:
- `Bash(...)` in `tools` restricts nothing;
- server instructions reach a subagent late;
- stdio `env` is passed literally.

Re-run the probes in §3.3 and §4.2 when Claude Code changes.
