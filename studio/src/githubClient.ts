import {
  validateProjectJson,
  type ProjectConfig,
} from "@engine/schema/projectSchema";
import {
  base64ToBlob,
  normalizeKeyframeToBase64,
  yieldToBrowser,
} from "./imagePipeline";

export type VaultConnection = {
  readonly pat: string;
  readonly repo: string; // owner/repo
  readonly branch: string;
};

export type PendingKeyframeUpload = {
  /** Path relative to product folder, e.g. "keyframes/01-hero.png" */
  readonly relativePath: string;
  /** Lightweight File/Blob handle normalized & base64-encoded lazily 1-by-1 during push */
  readonly file: Blob;
};

export type AtomicPushProgress = {
  readonly phase: "preparing" | "uploading" | "finalizing";
  /** 1-based index of current image blob during uploading phase */
  readonly current: number;
  /** Total number of image blobs queued for sequential upload */
  readonly total: number;
  /** Human-readable label shown in Studio UI (e.g. "Uploading 1/5...") */
  readonly label: string;
  readonly relativePath?: string;
};

export type AtomicPushOptions = {
  readonly onProgress?: (progress: AtomicPushProgress) => void;
  /** Optional encoder override (defaults to max 1080x1920 `normalizeKeyframeToBase64`) */
  readonly encodeFile?: (
    file: Blob,
    relativePath: string,
  ) => Promise<{ readonly base64: string }>;
  /** Optional yield hook between sequential uploads (defaults to `yieldToBrowser`) */
  readonly yieldBetweenUploads?: () => Promise<void>;
};

export type VaultLoadProgress = {
  readonly current: number;
  readonly total: number;
  readonly label: string;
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
 * Loads `products/<slug>/project.json` and fetches keyframe blobs sequentially
 * (1-by-1) as lightweight `blob:` object URLs instead of base64 Data URLs.
 */
export async function loadVaultProduct(
  conn: VaultConnection,
  slug: string,
  options: { readonly onProgress?: (progress: VaultLoadProgress) => void } = {},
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

  for (let i = 0; i < uniqueImages.length; i += 1) {
    const relPath = uniqueImages[i];
    const cleanRel = relPath.replace(/^\/+/, "");
    options.onProgress?.({
      current: i + 1,
      total: uniqueImages.length,
      label: `Loading keyframe ${i + 1}/${uniqueImages.length}...`,
    });

    try {
      const meta = await ghFetch<{ sha: string; content?: string }>(
        conn,
        `/repos/${owner}/${name}/contents/products/${encodeURIComponent(slug)}/${cleanRel}?ref=${ref}`,
      );
      let b64: string | null = meta.content?.replace(/\s+/g, "") ?? "";
      if (!b64 && meta.sha) {
        const blob = await ghFetch<{ content: string }>(
          conn,
          `/repos/${owner}/${name}/git/blobs/${meta.sha}`,
        );
        b64 = blob.content.replace(/\s+/g, "");
      }
      if (b64) {
        const lower = cleanRel.toLowerCase();
        const mime =
          lower.endsWith(".jpg") || lower.endsWith(".jpeg")
            ? "image/jpeg"
            : lower.endsWith(".webp")
              ? "image/webp"
              : "image/png";
        const binaryBlob = base64ToBlob(b64, mime);
        b64 = null;
        assetMap[relPath] = URL.createObjectURL(binaryBlob);
      }
    } catch {
      // Missing image renders cleanly via DepthStage fallback until uploaded
    }
  }

  return { project, assetMap };
}

/**
 * Commits `project.json` + all uploaded/changed keyframes in a SINGLE atomic
 * Git Data API commit (blobs -> tree -> commit -> ref) so GitHub Actions triggers once.
 *
 * Keyframe images are normalized (max 1080x1920) and uploaded strictly sequentially
 * (1-by-1, never `Promise.all`) with immediate buffer release between blobs to stay
 * well within iOS Safari WebContent memory limits.
 */
export async function atomicPushProduct(
  conn: VaultConnection,
  project: ProjectConfig,
  uploads: readonly PendingKeyframeUpload[],
  commitMessage: string,
  options: AtomicPushOptions = {},
): Promise<{ readonly commitSha: string }> {
  const { owner, name } = splitOwnerRepo(conn.repo);
  const slug = project.product_slug;
  const branchRef = `heads/${conn.branch}`;
  const encodeFile =
    options.encodeFile ??
    ((file: Blob, relativePath: string) =>
      normalizeKeyframeToBase64(file, relativePath));
  const yieldStep = options.yieldBetweenUploads ?? yieldToBrowser;

  options.onProgress?.({
    phase: "preparing",
    current: 0,
    total: uploads.length,
    label: "Fetching repository HEAD...",
  });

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

  // 3. Create blobs for project.json + every uploaded keyframe strictly 1-by-1
  const treeEntries: Array<{
    path: string;
    mode: "100644";
    type: "blob";
    sha: string;
  }> = [];

  options.onProgress?.({
    phase: "preparing",
    current: 0,
    total: uploads.length,
    label: "Uploading project.json...",
  });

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

  for (let idx = 0; idx < uploads.length; idx += 1) {
    const upload = uploads[idx];
    const cleanRel = upload.relativePath.replace(/^\/+/, "");
    options.onProgress?.({
      phase: "uploading",
      current: idx + 1,
      total: uploads.length,
      label: `Uploading ${idx + 1}/${uploads.length}...`,
      relativePath: cleanRel,
    });

    // Yield before normalization so the UI immediately paints `Uploading k/N...`
    await yieldStep();

    let encoded: { readonly base64: string } | null = await encodeFile(
      upload.file,
      cleanRel,
    );
    let bodyJson: string | null = JSON.stringify({
      content: encoded.base64,
      encoding: "base64",
    });
    // Release base64 string reference before awaiting network response
    encoded = null;

    const binBlob = await ghFetch<{ sha: string }>(
      conn,
      `/repos/${owner}/${name}/git/blobs`,
      {
        method: "POST",
        body: bodyJson,
      },
    );
    // Release serialized payload immediately after the blob request finishes
    bodyJson = null;

    treeEntries.push({
      path: `products/${slug}/${cleanRel}`,
      mode: "100644",
      type: "blob",
      sha: binBlob.sha,
    });

    // Give WebKit/JSC a clean turn to reclaim the released buffer before next image
    await yieldStep();
  }

  options.onProgress?.({
    phase: "finalizing",
    current: uploads.length,
    total: uploads.length,
    label: "Creating atomic commit...",
  });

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
