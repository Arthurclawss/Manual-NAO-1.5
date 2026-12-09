import "server-only";
import { DEFAULT_AVATAR_RAW, PRESET_AVATARS } from "@/data/profileAvatars";
import { getServices } from "./session";
import { migrateUserState } from "./user-state-schema.mjs";

let schemaReady;

async function ensureUserStateTables(db) {
  schemaReady ??= migrateUserState(db).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

const MAX_MODULE_ID = 8;
const MAX_AVATAR_DATA_URL_LENGTH = 500_000;
const PHOTO_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function sanitizeAvatarPayload(value) {
  if (!value || typeof value !== "object") return null;

  if (value.type === "preset" && PRESET_AVATARS.some((item) => item.id === value.id)) {
    return JSON.stringify({ type: "preset", id: value.id });
  }

  if (
    value.type === "photo" &&
    typeof value.dataUrl === "string" &&
    value.dataUrl.length <= MAX_AVATAR_DATA_URL_LENGTH &&
    PHOTO_DATA_URL_RE.test(value.dataUrl)
  ) {
    return JSON.stringify({ type: "photo", dataUrl: value.dataUrl });
  }

  return null;
}

export async function getUserState(userId) {
  const { db } = await getServices();
  await ensureUserStateTables(db);

  const [progressRows, profileRow] = await Promise.all([
    db
      .selectFrom("user_module_progress")
      .select(["module_id", "progress", "quiz_score"])
      .where("user_id", "=", userId)
      .execute(),
    db
      .selectFrom("user_profiles")
      .select(["avatar_json"])
      .where("user_id", "=", userId)
      .executeTakeFirst(),
  ]);

  const progressByModule = {};
  for (const row of progressRows) {
    progressByModule[row.module_id] = {
      progress: Number(row.progress) || 0,
      quizScore: row.quiz_score === null || row.quiz_score === undefined ? undefined : Number(row.quiz_score),
    };
  }

  return {
    progressByModule,
    avatarRaw: profileRow?.avatar_json || DEFAULT_AVATAR_RAW,
  };
}

export async function saveUserModuleProgress(userId, moduleId, progress, quizScore, { isAdmin = false } = {}) {
  const parsedId = Number(moduleId);
  const parsedProgress = Number(progress);
  const parsedScore = quizScore === null || quizScore === undefined ? null : Number(quizScore);

  if (!Number.isInteger(parsedId) || parsedId < 1 || parsedId > MAX_MODULE_ID) {
    return { ok: false, status: 400, error: "Módulo inválido." };
  }

  if (!Number.isInteger(parsedProgress) || parsedProgress < 0 || parsedProgress > 100) {
    return { ok: false, status: 400, error: "Progresso inválido." };
  }

  if (parsedScore !== null && (!Number.isInteger(parsedScore) || parsedScore < 0 || parsedScore > 100)) {
    return { ok: false, status: 400, error: "Pontuação inválida." };
  }

  const { db } = await getServices();
  await ensureUserStateTables(db);

  if (!isAdmin && parsedProgress > 0 && parsedId > 1) {
    const completedRows = await db
      .selectFrom("user_module_progress")
      .select(["module_id", "progress"])
      .where("user_id", "=", userId)
      .where("module_id", "<", parsedId)
      .execute();

    const completedIds = new Set(
      completedRows.filter((row) => Number(row.progress) >= 100).map((row) => Number(row.module_id))
    );

    for (let prereq = 1; prereq < parsedId; prereq++) {
      if (!completedIds.has(prereq)) {
        return { ok: false, status: 403, error: `Conclua o Módulo ${prereq} antes de avançar.` };
      }
    }
  }

  const now = Date.now();
  await db
    .insertInto("user_module_progress")
    .values({
      user_id: userId,
      module_id: parsedId,
      progress: parsedProgress,
      quiz_score: parsedScore,
      updated_at: now,
    })
    .onConflict((oc) =>
      oc.columns(["user_id", "module_id"]).doUpdateSet({
        progress: parsedProgress,
        quiz_score: parsedScore,
        updated_at: now,
      })
    )
    .execute();

  return { ok: true };
}

export async function saveUserAvatar(userId, avatarValue) {
  const avatarJson = sanitizeAvatarPayload(avatarValue);
  if (!avatarJson) {
    return { ok: false, status: 400, error: "Avatar inválido ou imagem muito grande." };
  }

  const { db } = await getServices();
  await ensureUserStateTables(db);
  const now = Date.now();

  await db
    .insertInto("user_profiles")
    .values({
      user_id: userId,
      avatar_json: avatarJson,
      updated_at: now,
    })
    .onConflict((oc) =>
      oc.column("user_id").doUpdateSet({
        avatar_json: avatarJson,
        updated_at: now,
      })
    )
    .execute();

  return { ok: true, avatarRaw: avatarJson };
}
