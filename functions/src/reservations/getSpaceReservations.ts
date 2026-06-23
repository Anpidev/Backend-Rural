import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const getSpaceReservations = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  // Verificación de autenticación y autorización
  if (!auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }


  // Dado que los espacios son gestionados por admins, solo ellos deberían ver quién ha reservado.
  if (auth.token.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos para ver las reservas de este espacio.");
  }

  const {spaceId, active} = data;

  // Validación de parámetros
  if (!spaceId) {
    throw new HttpsError("invalid-argument", "Falta el ID del espacio (spaceId).");
  }


  // Si active es true o no se envía (undefined), muestra reservas futuras (Activas).
  // Si active es false explícitamente, muestra reservas pasadas (Historial).
  const isActiveFilter = active !== false;

  try {
    // Verificación de existencia del espacio
    const spaceRef = db.collection("spaces").doc(spaceId);
    const spaceSnap = await spaceRef.get();

    // Verifica si el espacio existe
    if (!spaceSnap.exists) {
      throw new HttpsError("not-found", `El espacio con ID ${spaceId} no existe.`);
    }

    // Consulta de reservas
    const spaceReservationsRef = spaceRef.collection("reservations");


    const now = new Date();

    // Ordenamiento: Ascendente para futuras (lo más próximo primero), Descendente para pasadas.
    let query = spaceReservationsRef.orderBy("reservationDate", isActiveFilter ? "asc" : "desc");

    // Filtro según el estado (activo o pasado)
    if (isActiveFilter) {
      query = query.where("reservationDate", ">=", now);
    } else {
      query = query.where("reservationDate", "<", now);
    }

    // Ejecución de la consulta
    const snapshot = await query.get();


    // Formateo de resultados
    const reservations = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    // Retorno de las reservas
    return {reservations};

    // Manejo de errores
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    console.error("Error al obtener las reservas del espacio:", err);
    throw new HttpsError("internal", "Error al obtener el listado de reservas del espacio.");
  }
});
