import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";

export const deleteSpace = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (auth.token.role !== "admin") throw new HttpsError("permission-denied", "No tienes permisos.");

  const {id} = data;
  if (!id) throw new HttpsError("invalid-argument", "Falta el ID del espacio.");

  const ref = db.collection("spaces").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "El espacio no existe.");

  await ref.delete();
  return {success: true};
});
