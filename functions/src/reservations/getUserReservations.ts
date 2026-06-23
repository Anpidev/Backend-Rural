import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const getUserReservations = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  // Verificación de autenticación
  if (!auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  // Usamos userId y activa para filtrar reservas
  const {userId, active} = data;

  // Validación de userId. Si no se envía, asumimos que el usuario quiere ver sus propias reservas.
  const targetUserId = userId || auth.uid;
  // Validación del parámetro active.
  // Si active es true explícitamente, filtramos activas.
  // Si active es false, null o undefined (no se envía), filtramos pasadas (historial).
  const isActiveFilter = active === true;

  // Verificación de permisos. Solo el usuario mismo o un admin pueden ver las reservas.
  if (targetUserId !== auth.uid && auth.token.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos para ver las reservas de otro usuario.");
  }

  try {
    // Referencia a la colección de reservas del usuario
    const userReservationsRef = db.collection("users").doc(targetUserId).collection("reservations");

    const now = new Date();

    // Construcción de la consulta con filtro por estado.
    let query = userReservationsRef.orderBy("reservationDate", isActiveFilter ? "asc" : "desc");

    // Filtro por reservas activas o pasadas.
    // Las reservas activas son las que tienen fecha igual o posterior a hoy.
    // Las reservas pasadas son las que tienen fecha anterior a hoy.
    if (isActiveFilter) {
      query = query.where("reservationDate", ">=", now);
    } else {
      query = query.where("reservationDate", "<", now);
    }

    const snapshot = await query.get();

    // Mapeo de los documentos obtenidos
    // Fecha se devuelve en formato compatible con JSON
    const reservations = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    // Devolvemos las reservas obtenidas
    return {reservations};

    // Manejo de errores
  } catch (err) {
    console.error("Error al obtener las reservas del usuario:", err);
    throw new HttpsError("internal", "Error al obtener el historial de reservas.");
  }
});
