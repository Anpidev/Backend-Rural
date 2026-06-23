import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";

export const deleteSeat = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (auth.token.role !== "admin") throw new HttpsError("permission-denied", "No tienes permisos.");

  const {id, spaceId} = data;

  if (!spaceId) throw new HttpsError("invalid-argument", "Falta el ID del espacio (spaceId).");
  if (!id) throw new HttpsError("invalid-argument", "Falta el ID del sitio/seat.");


  const ref = db.collection("spaces").doc(spaceId).collection("seats").doc(id);
  const snap = await ref.get();

  if (!snap.exists) {
    const spaceRef = db.collection("spaces").doc(spaceId);
    const spaceSnap = await spaceRef.get();
    if (!spaceSnap.exists) {
      throw new HttpsError("not-found", `El espacio con ID ${spaceId} no existe.`);
    }
    throw new HttpsError("not-found", "El sitio/seat no existe dentro del espacio.");
  }

  await ref.delete();
  return {success: true};
});
