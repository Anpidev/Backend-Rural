import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";


export const updateReservation = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  const {id, reservationDate, spaceName, userName} = data;

  if (!id) throw new HttpsError("invalid-argument", "Falta el ID de la reserva.");

  const isReservationDateUpdate = !!reservationDate;
  let reservationTimestamp: Date | undefined;

  // Validación de la fecha
  if (isReservationDateUpdate) {
    reservationTimestamp = new Date(reservationDate);
    if (isNaN(reservationTimestamp.getTime())) {
      throw new HttpsError("invalid-argument", "El campo 'reservationDate' no es una fecha válida.");
    }
  }

  const mainReservationRef = db.collection("reservations").doc(id);
  const snap = await mainReservationRef.get();

  if (!snap.exists) throw new HttpsError("not-found", "La reserva no existe.");

  // Extraer datos clave para la verificación de permisos y la construcción de rutas
  const existingData = snap.data()!;
  const existingUserId = existingData.userId;
  const existingSpaceId = existingData.spaceId;

  const isOwner = auth.uid === existingUserId;
  const isAdmin = auth.token.role === "admin";

  if (!isOwner && !isAdmin) {
    throw new HttpsError("permission-denied", "No tienes permisos para actualizar esta reserva.");
  }

  // Construcción de los objetos de actualización

  // Objeto para la colección principal
  const mainUpdate: { [key: string]: any } = {updatedAt: FieldValue.serverTimestamp()};

  // Objetos para las subcolecciones
  const userUpdate: { [key: string]: any } = {};
  const spaceUpdate: { [key: string]: any } = {};

  // Asignación condicional de campos a actualizar
  if (reservationTimestamp) {
    mainUpdate.reservationDate = reservationTimestamp;
    userUpdate.reservationDate = reservationTimestamp;
    spaceUpdate.reservationDate = reservationTimestamp;
  }

  // Asignación condicional de spaceName y userName
  if (spaceName) {
    mainUpdate.spaceName = spaceName;
    userUpdate.spaceName = spaceName;
  }
  if (userName) {
    mainUpdate.userName = userName;
    spaceUpdate.userName = userName;
  }

  // Verificación de que al menos un campo adicional se está actualizando
  if (Object.keys(mainUpdate).length === 1 && mainUpdate.updatedAt) {
    throw new HttpsError("invalid-argument", "No se proporcionaron campos para actualizar.");
  }

  // Referencias a las subcolecciones
  const userReservationRef = db.collection("users").doc(existingUserId).collection("reservations").doc(id);
  const spaceReservationRef = db.collection("spaces").doc(existingSpaceId).collection("reservations").doc(id);

  // Operación atómica de actualización
  const batch = db.batch();

  // Actualización de la reserva principal
  batch.update(mainReservationRef, mainUpdate);

  // Actualización de la reserva en la subcolección del usuario
  if (Object.keys(userUpdate).length > 0) {
    batch.update(userReservationRef, userUpdate);
  }

  // Actualización de la reserva en la subcolección del espacio
  if (Object.keys(spaceUpdate).length > 0) {
    batch.update(spaceReservationRef, spaceUpdate);
  }

  // Commit de la operación atómica
  try {
    await batch.commit();
    return {success: true, message: "Reserva actualizada atómicamente."};
  } catch (err) {
    console.error("Error al actualizar la reserva atómica:", err);
    throw new HttpsError("internal", "Error al actualizar la reserva.");
  }
});
