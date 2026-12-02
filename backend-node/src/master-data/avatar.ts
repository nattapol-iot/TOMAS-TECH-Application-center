import type { MasterDataBinary, MasterDataClient } from "./client.js";
import { MASTER_DATA_PATHS, OWN_RECORD_CACHE_TTL_MS } from "./constants.js";

export type EmployeeAvatarReader = {
  forUser: (email: string, masterLineworksId?: string | null) => Promise<MasterDataBinary | null>;
};

const lower = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "");
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function photoPathOf(row: Record<string, unknown>): string | null {
  const photoUrl = text(row.photo_url);
  if (photoUrl.startsWith("/")) return photoUrl;
  const key = text(row.lineworks_user_id);
  return key ? MASTER_DATA_PATHS.employeePhoto(key) : null;
}

export function createEmployeeAvatarReader(client: MasterDataClient, now: () => number = Date.now): EmployeeAvatarReader {
  let directoryCache: { at: number; byEmail: Map<string, string> } | null = null;

  const pathByEmail = async (email: string): Promise<string | null> => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    if (!directoryCache || now() - directoryCache.at >= OWN_RECORD_CACHE_TTL_MS) {
      const rows = await client.listAll(`${MASTER_DATA_PATHS.employees}?limit=500`);
      const byEmail = new Map<string, string>();
      for (const entry of rows) {
        if (!entry || typeof entry !== "object") continue;
        const row = entry as Record<string, unknown>;
        const path = photoPathOf(row);
        if (!path) continue;
        for (const candidate of [lower(row.employee_lineworks_email), lower(row.microsoft_email), lower(row.email)]) {
          if (candidate && !byEmail.has(candidate)) byEmail.set(candidate, path);
        }
      }
      directoryCache = { at: now(), byEmail };
    }
    return directoryCache.byEmail.get(normalized) ?? null;
  };

  return {
    async forUser(email, masterLineworksId) {
      if (!client.getBinary) return null;
      const directKey = masterLineworksId?.trim();
      if (directKey) {
        const direct = await client.getBinary(MASTER_DATA_PATHS.employeePhoto(directKey));
        if (direct) return direct;
      }
      const directoryPath = await pathByEmail(email);
      return directoryPath ? client.getBinary(directoryPath) : null;
    },
  };
}
