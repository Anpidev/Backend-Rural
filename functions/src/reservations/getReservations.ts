import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const getReservations = onCall(async (request) => {
  const auth = request.auth;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  if (auth.token.role !== "admin") throw new HttpsError("permission-denied", "No tienes permisos para listar todas las reservas.");

  try {
    const snapshot = await db.collection("reservations")
      .orderBy("creationDate", "desc")
      .get();

    const reservations = snapshot.docs.map((doc) => ({id: doc.id, ...doc.data()}));
    return {reservations};
  } catch (err) {
    console.error("Error al listar las reservas:", err);
    throw new HttpsError("internal", "Error al listar las reservas.");
  }
});
