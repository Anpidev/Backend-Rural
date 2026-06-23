import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const searchSpaces = onCall(async (request) => {
  const {data} = request;

  if (!data || typeof data !== "object") {
    throw new HttpsError("invalid-argument", "Body inválido (falta data).");
  }

  const {query, limit = 20} = data as { query?: string; limit?: number};

  if (!query || typeof query !== "string") {
    throw new HttpsError("invalid-argument", "query (string) es obligatorio.");
  }

  const q = query.trim().toLowerCase();
  if (!q) {
    throw new HttpsError("invalid-argument", "query no puede estar vacío.");
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 50));

  const snap = await db
    .collection("spaces")
    .orderBy("nameLower")
    .startAt(q)
    .endAt(q + "\uf8ff")
    .limit(safeLimit)
    .get();

  const spaces = snap.docs.map((d) => ({id: d.id, ...d.data()}));

  return {success: true, spaces};
});
