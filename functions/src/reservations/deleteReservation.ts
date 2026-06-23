import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const deleteReservation = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  const {id} = data;
  if (!id) throw new HttpsError("invalid-argument", "Falta el ID de la reserva.");

  const mainReservationRef = db.collection("reservations").doc(id);
  const snap = await mainReservationRef.get();

  if (!snap.exists) throw new HttpsError("not-found", "La reserva no existe.");

  const existingData = snap.data()!;
  const existingUserId = existingData.userId;
  const existingSpaceId = existingData.spaceId;

  const isOwner = auth.uid === existingUserId;
  const isAdmin = auth.token.role === "admin";

  if (!isOwner && !isAdmin) {
    throw new HttpsError("permission-denied", "No tienes permisos para eliminar esta reserva.");
  }

  const userReservationRef = db.collection("users").doc(existingUserId).collection("reservations").doc(id);
  const spaceReservationRef = db.collection("spaces").doc(existingSpaceId).collection("reservations").doc(id);

  const batch = db.batch();

  batch.delete(mainReservationRef);

  batch.delete(userReservationRef);

  batch.delete(spaceReservationRef);

  try {
    await batch.commit();
    return {success: true, message: "Reserva eliminada correctamente."};
  } catch (err) {
    console.error("Error al eliminar la reserva :", err);
    throw new HttpsError("internal", "Error al eliminar la reserva.");
  }
});
