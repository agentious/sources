# agentious/sources

Community sources for the default [agentious](https://agentious.ai) hosted index. Open a pull request that adds one entry to `sources.json`:

```json
{ "sources": [{ "id": "my-agents", "spec": "github:me/my-agents#main//agents" }] }
```

- `id`: `^[a-z0-9][a-z0-9-]{0,39}$`, unique.
- `spec`: `github:<owner>/<repo>[#<ref>][//<subpath>]`, a public repo.

## Checks (automatic, run on every push to the PR)

- Only `sources.json` changes; at most 5 entries added; at most 200 entries in total.
- Valid format, no duplicate id or repo.
- Only the owner of an entry's repo may change or remove that entry.
- For each added repo: it exists, is public and not archived, has a license from the mirror allowlist (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, Unlicense, CC0-1.0, CC-BY-4.0), is at most 50 MiB, the `#ref` exists, and there is at least one `.md` file under the subpath.

A PR that passes is **merged automatically**. Merging is not an endorsement: the daily index re-checks every agent and lists none with a high-risk finding or a lint error, so a repo that changes after merging is gated too. Single agents can use `agentious publish` instead.

## Writing a good agent
[docs/agent-design.md](docs/agent-design.md) collects sourced research on subagents that work well with little starting context (Claude Code 2.1.332, 2026-11-30). [templates/agent/](templates/agent/README.md) is a template built from it: a commented agent file, the rules, and a minimal eval suite.
