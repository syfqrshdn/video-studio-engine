import {
  validateProjectJson,
  type ProjectConfig,
} from "@engine/schema/projectSchema";

export type VaultConnection = {
  readonly pat: string;
  readonly repo: string; // owner/repo
  readonly branch: string;
};

export type PendingBinaryUpload = {
  /** Path relative to product folder, e.g. "keyframes/01-hero.png" */
  readonly relativePath: string;
  /** Pure base64 string without data: prefix */
  readonly base64Content: string;
};

export type WorkflowJobSummary = {
  readonly id: number;
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
};

export type WorkflowRunSummary = {
  readonly id: number;
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly html_url: string;
  readonly created_at: string;
  readonly jobs: readonly WorkflowJobSummary[];
};

export type ReleaseAssetItem = {
  readonly id: number;
  readonly name: string;
  readonly size: number;
  readonly browser_download_url: string;
  readonly api_url: string;
};

export type ReleaseSummary = {
  readonly id: number;
  readonly tag_name: string;
  readonly name: string;
  readonly published_at: string;
  readonly html_url: string;
  readonly assets: readonly ReleaseAssetItem[];
};

const STORAGE_KEY = "vse_github_settings_v1";
const GITHUB_API = "https://api.github.com";

export const DEFAULT_VAULT_CONNECTION: VaultConnection = {
  pat: "",
  repo: "syfqrshdn/tiktok-video-hq",
  branch: "main",
};

export function loadVaultConnection(): VaultConnection {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VAULT_CONNECTION;
    const parsed = JSON.parse(raw) as Partial<VaultConnection>;
    return {
      pat: typeof parsed.pat === "string" ? parsed.pat : "",
      repo:
        typeof parsed.repo === "string" && parsed.repo.includes("/")
          ? parsed.repo
          : DEFAULT_VAULT_CONNECTION.repo,
      branch:
        typeof parsed.branch === "string" && parsed.branch.trim()
          ? parsed.branch.trim()
          : DEFAULT_VAULT_CONNECTION.branch,
    };
  } catch {
    return DEFAULT_VAULT_CONNECTION;
  }
}

export function saveVaultConnection(conn: VaultConnection): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(conn));
}

function splitOwnerRepo(repo: string): { owner: string; name: string } {
  const parts = repo.trim().split("/").filter(Boolean);
  if (parts.length !== 2) {
    throw new Error("Vault repository must be in 'owner/repo' format.");
  }
  return { owner: parts[0], name: parts[1] };
}

async function ghFetch<T>(
  conn: VaultConnection,
  apiPath: string,
  init: Omit<RequestInit, "headers"> & { headers?: Record<string, string> } = {},
): Promise<T> {
  if (!conn.pat.trim()) {
    throw new Error("Add your GitHub Fine-Grained PAT in Settings first.");
  }
  const url = `${GITHUB_API}${apiPath}`;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${conn.pat.trim()}`,
    "X-GitHub-Api-Version": "2022-11-28",
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(init.headers ?? {}),
  };
  const res = await fetch(url, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GitHub API ${res.status}: ${body.slice(0, 220)}`);
  }
  return (await res.json()) as T;
}

function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Lists product slugs under `products/` in the connected Product Vault.
 */
export async function listVaultProducts(
  conn: VaultConnection,
): Promise<string[]> {
  const { owner, name } = splitOwnerRepo(conn.repo);
  try {
    const items = await ghFetch<Array<{ name: string; type: string }>>(
      conn,
      `/repos/${owner}/${name}/contents/products?ref=${encodeURIComponent(conn.branch)}`,
    );
    return items
      .filter((item) => item.type === "dir")
      .map((item) => item.name)
      .sort((a, b) => a.localeCompare(b));
  } catch (err) {
    if (err instanceof Error && err.message.includes("404")) {
      return [];
    }
    throw err;
  }
}

/**
 * Loads `products/<slug>/project.json` and keyframe blob data URLs from the Vault.
 */
export async function loadVaultProduct(
  conn: VaultConnection,
  slug: string,
): Promise<{
  readonly project: ProjectConfig;
  readonly assetMap: Record<string, string>;
}> {
  const { owner, name } = splitOwnerRepo(conn.repo);
  const ref = encodeURIComponent(conn.branch);

  const fileRes = await ghFetch<{ content: string }>(
    conn,
    `/repos/${owner}/${name}/contents/products/${encodeURIComponent(slug)}/project.json?ref=${ref}`,
  );
  const project = validateProjectJson(JSON.parse(decodeBase64Utf8(fileRes.content)));

  const assetMap: Record<string, string> = {};
  const uniqueImages = [...new Set(project.slides.map((s) => s.image))];

  await Promise.all(
    uniqueImages.map(async (relPath) => {
      const cleanRel = relPath.replace(/^\/+/, "");
      try {
        const meta = await ghFetch<{ sha: string; content?: string }>(
          conn,
          `/repos/${owner}/${name}/contents/products/${encodeURIComponent(slug)}/${cleanRel}?ref=${ref}`,
        );
        let b64 = meta.content?.replace(/\s+/g, "") ?? "";
        if (!b64 && meta.sha) {
          const blob = await ghFetch<{ content: string }>(
            conn,
            `/repos/${owner}/${name}/git/blobs/${meta.sha}`,
          );
          b64 = blob.content.replace(/\s+/g, "");
        }
        if (b64) {
          const lower = cleanRel.toLowerCase();
          const mime = lower.endsWith(".jpg") || lower.endsWith(".jpeg")
            ? "image/jpeg"
            : lower.endsWith(".webp")
              ? "image/webp"
              : "image/png";
          assetMap[relPath] = `data:${mime};base64,${b64}`;
        }
      } catch {
        // Missing image renders cleanly via DepthStage fallback until uploaded
      }
    }),
  );

  return { project, assetMap };
}

/**
 * Commits `project.json` + all uploaded/changed keyframes in a SINGLE atomic
 * Git Data API commit (blobs -> tree -> commit -> ref) so GitHub Actions triggers once.
 */
export async function atomicPushProduct(
  conn: VaultConnection,
  project: ProjectConfig,
  uploads: readonly PendingBinaryUpload[],
  commitMessage: string,
): Promise<{ readonly commitSha: string }> {
  const { owner, name } = splitOwnerRepo(conn.repo);
  const slug = project.product_slug;
  const branchRef = `heads/${conn.branch}`;

  // 1. Get HEAD commit SHA
  const refData = await ghFetch<{ object: { sha: string } }>(
    conn,
    `/repos/${owner}/${name}/git/ref/${branchRef}`,
  );
  const headCommitSha = refData.object.sha;

  // 2. Get base tree SHA
  const commitData = await ghFetch<{ tree: { sha: string } }>(
    conn,
    `/repos/${owner}/${name}/git/commits/${headCommitSha}`,
  );
  const baseTreeSha = commitData.tree.sha;

  // 3. Create blobs for project.json + every uploaded binary keyframe
  const treeEntries: Array<{
    path: string;
    mode: "100644";
    type: "blob";
    sha: string;
  }> = [];

  const jsonBlob = await ghFetch<{ sha: string }>(
    conn,
    `/repos/${owner}/${name}/git/blobs`,
    {
      method: "POST",
      body: JSON.stringify({
        content: `${JSON.stringify(project, null, 2)}\n`,
        encoding: "utf-8",
      }),
    },
  );
  treeEntries.push({
    path: `products/${slug}/project.json`,
    mode: "100644",
    type: "blob",
    sha: jsonBlob.sha,
  });

  for (const file of uploads) {
    const cleanRel = file.relativePath.replace(/^\/+/, "");
    const binBlob = await ghFetch<{ sha: string }>(
      conn,
      `/repos/${owner}/${name}/git/blobs`,
      {
        method: "POST",
        body: JSON.stringify({
          content: file.base64Content,
          encoding: "base64",
        }),
      },
    );
    treeEntries.push({
      path: `products/${slug}/${cleanRel}`,
      mode: "100644",
      type: "blob",
      sha: binBlob.sha,
    });
  }

  // 4. Create tree
  const newTree = await ghFetch<{ sha: string }>(
    conn,
    `/repos/${owner}/${name}/git/trees`,
    {
      method: "POST",
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: treeEntries,
      }),
    },
  );

  // 5. Create atomic commit
  const newCommit = await ghFetch<{ sha: string }>(
    conn,
    `/repos/${owner}/${name}/git/commits`,
    {
      method: "POST",
      body: JSON.stringify({
        message: commitMessage,
        tree: newTree.sha,
        parents: [headCommitSha],
      }),
    },
  );

  // 6. Fast-forward branch ref
  await ghFetch(conn, `/repos/${owner}/${name}/git/refs/${branchRef}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: newCommit.sha, force: false }),
  });

  return { commitSha: newCommit.sha };
}

/**
 * Polls the latest GitHub Actions workflow run + live job steps on the Product Vault.
 */
export async function fetchLatestWorkflowRun(
  conn: VaultConnection,
): Promise<WorkflowRunSummary | null> {
  const { owner, name } = splitOwnerRepo(conn.repo);
  const runsRes = await ghFetch<{
    workflow_runs: Array<{
      id: number;
      name: string;
      status: string;
      conclusion: string | null;
      html_url: string;
      created_at: string;
    }>;
  }>(
    conn,
    `/repos/${owner}/${name}/actions/runs?branch=${encodeURIComponent(conn.branch)}&per_page=1`,
  );

  const run = runsRes.workflow_runs[0];
  if (!run) return null;

  const jobsRes = await ghFetch<{
    jobs: Array<{
      id: number;
      name: string;
      status: string;
      conclusion: string | null;
    }>;
  }>(conn, `/repos/${owner}/${name}/actions/runs/${run.id}/jobs`);

  return {
    id: run.id,
    name: run.name,
    status: run.status,
    conclusion: run.conclusion,
    html_url: run.html_url,
    created_at: run.created_at,
    jobs: jobsRes.jobs.map((j) => ({
      id: j.id,
      name: j.name,
      status: j.status,
      conclusion: j.conclusion,
    })),
  };
}

/**
 * Lists GitHub Releases on the Product Vault exposing raw direct `.mp4` assets.
 */
export async function fetchVaultReleases(
  conn: VaultConnection,
): Promise<ReleaseSummary[]> {
  const { owner, name } = splitOwnerRepo(conn.repo);
  const raw = await ghFetch<
    Array<{
      id: number;
      tag_name: string;
      name: string | null;
      published_at: string;
      html_url: string;
      assets: Array<{
        id: number;
        name: string;
        size: number;
        browser_download_url: string;
        url: string;
      }>;
    }>
  >(conn, `/repos/${owner}/${name}/releases?per_page=10`);

  return raw.map((rel) => ({
    id: rel.id,
    tag_name: rel.tag_name,
    name: rel.name ?? rel.tag_name,
    published_at: rel.published_at,
    html_url: rel.html_url,
    assets: rel.assets
      .filter((a) => a.name.toLowerCase().endsWith(".mp4"))
      .map((a) => ({
        id: a.id,
        name: a.name,
        size: a.size,
        browser_download_url: a.browser_download_url,
        api_url: a.url,
      })),
  }));
}
