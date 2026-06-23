import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const getService = onCall(async ({auth, data}) => {
  const IS_EMU = !!process.env.FUNCTIONS_EMULATOR;
  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (!IS_EMU && auth.token?.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos.");
  }

  const {spaceId, limit = 50} = (data ?? {}) as {
    spaceId?: string;
    limit?: number;
  };

  if (!spaceId) {
    throw new HttpsError("invalid-argument", "spaceId es obligatorio.");
  }

  let q = db.collection("spaces").doc(spaceId)
    .collection("services")
    .orderBy("createdAt", "desc");

  q = q.limit(Math.min(Number(limit) || 50, 200));

  const snap = await q.get();
  const items = snap.docs.map((d) => ({id: d.id, ...d.data()}));

  return {items};
});
