import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const getNextActiveReservation = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  // Verificación de autenticación
  if (!auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  // Determinar el usuario  (userId opcional para admins)
  const targetUserId = data.userId || auth.uid;

  // Verificación de permisos
  // Un usuario solo puede ver su propia próxima reserva. Un admin puede ver la de cualquiera.
  if (targetUserId !== auth.uid && auth.token.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos para ver la próxima reserva de otro usuario.");
  }

  try {
    const userReservationsRef = db.collection("users").doc(targetUserId).collection("reservations");
    const now = new Date();


    // Busamos reservas futuras (>= now), ordenamos por fecha ascendente (la más cercana primero)
    // y limitamos a 1 solo documento.
    const snapshot = await userReservationsRef
      .where("reservationDate", ">=", now)
      .orderBy("reservationDate", "asc")
      .limit(1)
      .get();

    if (snapshot.empty) {
      return {reservation: null, message: "No hay reservas próximas."};
    }

    // Formateo del resultado
    const doc = snapshot.docs[0];
    const reservation = {
      id: doc.id,
      ...doc.data(),
    };

    return {reservation};
  } catch (err) {
    // Respuesta de error genérica
    console.error("Error al obtener la próxima reserva:", err);
    throw new HttpsError("internal", "Error al obtener la información de la reserva.");
  }
});
