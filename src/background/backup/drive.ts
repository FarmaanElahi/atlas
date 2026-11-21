import type { BackupFile, BackupKind } from "@atlas/core/lib/backup/types";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
const FILE_FIELDS = "files(id,name,createdTime,size,appProperties),nextPageToken";

export interface DriveFileInfo {
  id: string;
  name: string;
  createdAt: number;
  bytes: number;
  kind: BackupKind;
}

interface DriveFileResponse {
  id: string;
  name?: string;
  createdTime?: string;
  size?: string;
  appProperties?: Record<string, string>;
}

function auth(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

async function driveError(response: Response): Promise<Error> {
  let detail = "";
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    detail = body.error?.message ?? "";
  } catch {
    // The body is not JSON; the status is all there is.
  }
  return new Error(`Google Drive returned HTTP ${response.status}${detail ? `: ${detail}` : ""}`);
}

function toEntry(file: DriveFileResponse): DriveFileInfo {
  return {
    id: file.id,
    name: file.name ?? "Atlas backup",
    createdAt: file.createdTime ? Date.parse(file.createdTime) : 0,
    bytes: Number(file.size ?? 0),
    kind:
      file.appProperties?.kind === "manual" || file.appProperties?.kind === "pre-restore"
        ? file.appProperties.kind
        : "auto",
  };
}

/** Minimal Drive v3 client over appDataFolder. */
export class DriveClient {
  constructor(private readonly token: string) {}

  async list(): Promise<DriveFileInfo[]> {
    const files: DriveFileInfo[] = [];
    let pageToken: string | undefined;

    do {
      const url = new URL(`${DRIVE_API}/files`);
      url.searchParams.set("spaces", "appDataFolder");
      url.searchParams.set("q", "name contains 'atlas-backup-' and trashed = false");
      url.searchParams.set("fields", FILE_FIELDS);
      url.searchParams.set("pageSize", "100");
      url.searchParams.set("orderBy", "createdTime desc");
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const response = await fetch(url, { headers: auth(this.token) });
      if (!response.ok) throw await driveError(response);
      const payload = (await response.json()) as {
        files?: DriveFileResponse[];
        nextPageToken?: string;
      };
      for (const file of payload.files ?? []) files.push(toEntry(file));
      pageToken = payload.nextPageToken;
    } while (pageToken);

    return files.sort((a, b) => b.createdAt - a.createdAt);
  }

  async download(id: string): Promise<unknown> {
    const response = await fetch(`${DRIVE_API}/files/${encodeURIComponent(id)}?alt=media`, {
      headers: auth(this.token),
    });
    if (!response.ok) throw await driveError(response);
    return response.json();
  }

  async upload(file: BackupFile): Promise<DriveFileInfo> {
    const boundary = `atlas-backup-${file.createdAt}`;
    const metadata = {
      name: `atlas-backup-${new Date(file.createdAt).toISOString().replace(/[:.]/g, "-")}.json`,
      parents: ["appDataFolder"],
      appProperties: { kind: file.kind, version: String(file.version) },
    };

    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(metadata),
      `\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(file),
      `\r\n--${boundary}--`,
    ]);

    const response = await fetch(
      `${UPLOAD_API}/files?uploadType=multipart&fields=id,name,createdTime,size,appProperties`,
      {
        method: "POST",
        headers: {
          ...auth(this.token),
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
      },
    );
    if (!response.ok) throw await driveError(response);
    return toEntry((await response.json()) as DriveFileResponse);
  }

  async remove(id: string): Promise<void> {
    const response = await fetch(`${DRIVE_API}/files/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: auth(this.token),
    });
    if (!response.ok && response.status !== 404) throw await driveError(response);
  }

  /** Deletes every file this app created; appDataFolder is exclusive to us. */
  async eraseAll(): Promise<void> {
    let pageToken: string | undefined;

    do {
      const url = new URL(`${DRIVE_API}/files`);
      url.searchParams.set("spaces", "appDataFolder");
      url.searchParams.set("fields", "files(id),nextPageToken");
      url.searchParams.set("pageSize", "100");
      if (pageToken) url.searchParams.set("pageToken", pageToken);

      const response = await fetch(url, { headers: auth(this.token) });
      if (!response.ok) throw await driveError(response);
      const payload = (await response.json()) as {
        files?: { id: string }[];
        nextPageToken?: string;
      };
      for (const file of payload.files ?? []) await this.remove(file.id);
      pageToken = payload.nextPageToken;
    } while (pageToken);
  }
}
