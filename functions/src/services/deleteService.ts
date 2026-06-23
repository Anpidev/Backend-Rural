import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const deleteService = onCall(async ({auth, data}) => {
  const IS_EMU = !!process.env.FUNCTIONS_EMULATOR;
  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (!IS_EMU && auth.token?.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos.");
  }

  const {spaceId, serviceId} = (data ?? {}) as {
    spaceId?: string; serviceId?: string;
  };

  if (!spaceId || !serviceId) {
    throw new HttpsError("invalid-argument", "spaceId y serviceId son obligatorios.");
  }

  await db.collection("spaces").doc(spaceId)
    .collection("services").doc(serviceId)
    .delete();

  return {success: true};
});
