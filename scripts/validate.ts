// Standalone: only node:* and global fetch, erasable TS (Node 24 runs it directly). Reads the PR through the GitHub API as data; never runs PR code.
type Env = Record<string, string | undefined>;
type Entry = { id: string; spec: string };

// Equals MIRROR_LICENSES in agentious src/app/hosted-index.ts (a test there pins it).
export const MIRROR_LICENSES = [
	"MIT",
	"Apache-2.0",
	"BSD-2-Clause",
	"BSD-3-Clause",
	"ISC",
	"0BSD",
	"Unlicense",
	"CC0-1.0",
	"CC-BY-4.0",
];
export const MAX_ENTRIES = 200;
export const MAX_ADDED = 5;
export const MAX_SIZE_KB = 51200;

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SPEC = /^github:([^/#]+)\/([^/#]+?)(?:#((?:(?!\/\/).)+))?(?:\/\/(.*))?$/;
const OWNER = /^[A-Za-z0-9][A-Za-z0-9-]*$/;
const REPO = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
// biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters is the point
const CONTROL = /[\u0000-\u001f\u007f]/;

type Parsed = { owner: string; repo: string; ref?: string; subpath: string };

/** The agentious `github:<owner>/<repo>[#<ref>][//<subpath>]` grammar; a string is a problem. */
export function parseSpec(spec: string): Parsed | string {
	const m = SPEC.exec(spec);
	if (!m || CONTROL.test(spec)) return `bad spec ${JSON.stringify(spec)}`;
	const repo = m[2].replace(/\.git$/, "");
	const subpath = m[4] ?? "";
	if (!OWNER.test(m[1]) || !REPO.test(repo))
		return `bad owner/repo in ${JSON.stringify(spec)}`;
	if (m[3]?.startsWith("-") || m[3]?.includes(".."))
		return `bad ref in ${JSON.stringify(spec)}`;
	if (
		subpath.startsWith("/") ||
		subpath.includes("\\") ||
		subpath.split("/").some((s) => s === ".." || s === ".")
	)
		return `bad subpath in ${JSON.stringify(spec)}`;
	return { owner: m[1], repo, ref: m[3], subpath: subpath.replace(/\/$/, "") };
}

/** Strict parse of sources.json: only {"sources":[{id,spec}]}, valid id and spec. */
export function parseFile(text: string): {
	entries: Entry[];
	problems: string[];
} {
	const problems: string[] = [];
	let j: unknown;
	try {
		j = JSON.parse(text);
	} catch {
		return { entries: [], problems: ["sources.json is not JSON"] };
	}
	const o = j as { sources?: unknown } | null;
	if (
		typeof j !== "object" ||
		j === null ||
		Array.isArray(j) ||
		Object.keys(j).join() !== "sources" ||
		!Array.isArray(o?.sources)
	)
		return {
			entries: [],
			problems: ['sources.json must be {"sources": [...]} and nothing else'],
		};
	const entries: Entry[] = [];
	for (const e of o.sources as unknown[]) {
		const r = e as Record<string, unknown> | null;
		if (
			typeof e !== "object" ||
			e === null ||
			Object.keys(e).sort().join() !== "id,spec" ||
			typeof r?.id !== "string" ||
			typeof r.spec !== "string"
		) {
			problems.push(
				'each entry must be exactly {"id": string, "spec": string}',
			);
			continue;
		}
		if (!ID.test(r.id)) problems.push(`bad id ${JSON.stringify(r.id)}`);
		const p = parseSpec(r.spec);
		if (typeof p === "string") problems.push(p);
		entries.push({ id: r.id, spec: r.spec });
	}
	return { entries, problems };
}

const key = (e: Entry) => `${e.id}\0${e.spec}`;
const repoOf = (p: Parsed) =>
	`${p.owner}/${p.repo}//${p.subpath}`.toLowerCase();
const enc = (ref: string) => ref.split("/").map(encodeURIComponent).join("/");

/** Every problem with the PR described by `env`; an empty list means it may merge. */
export async function validate(
	env: Env,
	fetchFn: typeof fetch = fetch,
): Promise<string[]> {
	const {
		REPO: repo,
		PR_NUMBER: pr,
		PR_AUTHOR: author = "",
		HEAD_SHA,
		BASE_SHA,
	} = env;
	if (!repo || !pr || !HEAD_SHA || !BASE_SHA)
		return ["REPO, PR_NUMBER, HEAD_SHA and BASE_SHA are required"];
	const api = async (path: string): Promise<unknown | null> => {
		const res = await fetchFn(`https://api.github.com${path}`, {
			headers: {
				accept: "application/vnd.github+json",
				"user-agent": "agentious-sources-validate",
				...(env.GITHUB_TOKEN
					? { authorization: `Bearer ${env.GITHUB_TOKEN}` }
					: {}),
			},
		});
		if (res.status === 404) return null;
		if (!res.ok) throw new Error(`GitHub API ${path}: HTTP ${res.status}`);
		return res.json();
	};
	const fileAt = async (sha: string) => {
		const c = (await api(
			`/repos/${repo}/contents/sources.json?ref=${sha}`,
		)) as {
			content?: string;
		} | null;
		return c?.content === undefined
			? null
			: Buffer.from(c.content, "base64").toString("utf8");
	};
	const problems: string[] = [];

	const files = (await api(`/repos/${repo}/pulls/${pr}/files?per_page=100`)) as
		| { filename: string; previous_filename?: string }[]
		| null;
	if (files === null) problems.push("cannot list PR files");
	for (const f of files ?? []) {
		if (f.filename !== "sources.json")
			problems.push(`only sources.json may change, not ${f.filename}`);
		// a rename onto sources.json would delete the old file on merge
		if (
			f.previous_filename !== undefined &&
			f.previous_filename !== "sources.json"
		)
			problems.push(`only sources.json may change, not ${f.previous_filename}`);
	}

	const headText = await fileAt(HEAD_SHA);
	if (headText === null) return [...problems, "sources.json is missing"];
	const head = parseFile(headText);
	problems.push(...head.problems);
	if (head.entries.length > MAX_ENTRIES)
		problems.push(`more than ${MAX_ENTRIES} entries`);
	const seenId = new Set<string>();
	const seenRepo = new Set<string>();
	for (const e of head.entries) {
		if (seenId.has(e.id)) problems.push(`duplicate id ${e.id}`);
		seenId.add(e.id);
		const p = parseSpec(e.spec);
		if (typeof p === "string") continue;
		if (seenRepo.has(repoOf(p))) problems.push(`duplicate repo ${e.spec}`);
		seenRepo.add(repoOf(p));
	}

	const baseText = await fileAt(BASE_SHA);
	const base = parseFile(baseText ?? '{"sources":[]}').entries;
	const headKeys = new Set(head.entries.map(key));
	const baseKeys = new Set(base.map(key));
	for (const e of base.filter((e) => !headKeys.has(key(e)))) {
		const p = parseSpec(e.spec);
		if (typeof p === "string" || p.owner.toLowerCase() !== author.toLowerCase())
			problems.push(
				`only the owner of ${e.spec} may change or remove entry ${e.id}`,
			);
	}
	const added = head.entries.filter((e) => !baseKeys.has(key(e)));
	if (added.length > MAX_ADDED)
		problems.push(`more than ${MAX_ADDED} entries added`);

	for (const e of added.slice(0, MAX_ADDED)) {
		const p = parseSpec(e.spec);
		if (typeof p === "string") continue;
		const at = `${p.owner}/${p.repo}`;
		const r = (await api(`/repos/${at}`)) as {
			private: boolean;
			archived: boolean;
			size: number;
			default_branch: string;
			license: { spdx_id: string } | null;
		} | null;
		if (r === null) {
			problems.push(`${e.spec}: repo not found`);
			continue;
		}
		if (r.private) problems.push(`${e.spec}: repo is private`);
		if (r.archived) problems.push(`${e.spec}: repo is archived`);
		if (!MIRROR_LICENSES.includes(r.license?.spdx_id ?? ""))
			problems.push(
				`${e.spec}: license ${r.license?.spdx_id ?? "none"} is not allowed`,
			);
		if (r.size > MAX_SIZE_KB)
			problems.push(`${e.spec}: repo is larger than 50 MiB`);
		const ref = p.ref ?? r.default_branch;
		if (
			p.ref !== undefined &&
			(await api(`/repos/${at}/commits/${enc(p.ref)}`)) === null
		) {
			problems.push(`${e.spec}: ref ${p.ref} not found`);
			continue;
		}
		const t = (await api(`/repos/${at}/git/trees/${enc(ref)}?recursive=1`)) as {
			truncated: boolean;
			tree: { path: string; type: string }[];
		} | null;
		if (t === null || t.truncated) {
			problems.push(
				`${e.spec}: git tree is ${t === null ? "missing" : "truncated"}`,
			);
			continue;
		}
		const under = p.subpath === "" ? "" : `${p.subpath}/`;
		if (
			!t.tree.some(
				(f) =>
					f.type === "blob" &&
					f.path.endsWith(".md") &&
					f.path.startsWith(under),
			)
		)
			problems.push(
				`${e.spec}: no .md files${under ? ` under ${p.subpath}` : ""}`,
			);
	}
	return problems;
}

if (import.meta.main) {
	validate(process.env).then(
		(problems) => {
			if (problems.length) {
				for (const p of problems) console.log(p);
				process.exit(1);
			}
			console.log("ok");
		},
		(e: Error) => {
			console.log(e.message);
			process.exit(1);
		},
	);
}
