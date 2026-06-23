import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue, Timestamp} from "firebase-admin/firestore";


export const createDirectReservation = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  // Auth
  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para crear una reserva.");
  }

  // Data validation
  if (!data || typeof data !== "object") {
    throw new HttpsError("invalid-argument", "Body inválido (data faltante).");
  }

  const {
    reservationDate,
    spaceId,
    spaceName,
    userName,

    // NUEVO
    seatId,
    date, // YYYY-MM-DD
  } = data;

  if (!reservationDate || !spaceId || !spaceName || !userName || !seatId || !date) {
    throw new HttpsError(
      "invalid-argument",
      "Faltan campos obligatorios: reservationDate, spaceId, spaceName, userName, seatId, date."
    );
  }

  // Validación formato date
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new HttpsError("invalid-argument", "El campo 'date' debe tener formato YYYY-MM-DD.");
  }

  // Validar reservationDate
  const parsedReservationDate = new Date(reservationDate);
  if (isNaN(parsedReservationDate.getTime())) {
    throw new HttpsError("invalid-argument", "El campo 'reservationDate' no es una fecha válida.");
  }

  const userId = auth.uid;
  const nowMs = Date.now();

  // Refs
  const newReservationRef = db.collection("reservations").doc();
  const reservationId = newReservationRef.id;

  const userReservationRef = db
    .collection("users").doc(userId)
    .collection("reservations").doc(reservationId);

  const spaceReservationRef = db
    .collection("spaces").doc(spaceId)
    .collection("reservations").doc(reservationId);

  // Ref availability HOLD/CONFIRM
  const availabilityRef = db
    .collection("spaces").doc(spaceId)
    .collection("seats").doc(seatId)
    .collection("availability").doc(date);

  // Datos de la reserva
  const mainReservationData = {
    creationDate: FieldValue.serverTimestamp(),
    reservationDate: Timestamp.fromDate(parsedReservationDate),
    spaceId: String(spaceId),
    spaceName: String(spaceName),
    userId: String(userId),
    userName: String(userName),
    seatId: String(seatId),
    date: String(date),
  };

  const userReservationData = {
    reservationDate: Timestamp.fromDate(parsedReservationDate),
    spaceName: String(spaceName),
    spaceId: String(spaceId),
    seatId: String(seatId),
    date: String(date),
  };

  const spaceReservationData = {
    reservationDate: Timestamp.fromDate(parsedReservationDate),
    userName: String(userName),
    userId: String(userId),
    seatId: String(seatId),
    date: String(date),
  };

  try {
    await db.runTransaction(async (tx) => {
      // 1) Validar HOLD
      const snap = await tx.get(availabilityRef);

      if (!snap.exists) {
        throw new HttpsError(
          "failed-precondition",
          "No existe un HOLD para ese sitio y fecha. Debes bloquear antes de reservar."
        );
      }

      const av = snap.data() as any;
      const status = av?.status;
      const holdUserId = av?.userId;
      const expiresAt: Timestamp | null = av?.expiresAt ?? null;

      if (status === "CONFIRMED") {
        throw new HttpsError("already-exists", "Este sitio ya está reservado (CONFIRMED) para esa fecha.");
      }

      if (status !== "HOLD") {
        throw new HttpsError("failed-precondition", "Estado inválido en availability. Se esperaba HOLD.");
      }

      if (holdUserId !== userId) {
        throw new HttpsError("permission-denied", "El HOLD pertenece a otro usuario.");
      }

      if (!expiresAt || expiresAt.toMillis() <= nowMs) {
        throw new HttpsError("failed-precondition", "El HOLD ha expirado. Debes volver a bloquear.");
      }

      // 2) Crear reserva
      tx.set(newReservationRef, mainReservationData);
      tx.set(userReservationRef, userReservationData);
      tx.set(spaceReservationRef, spaceReservationData);

      // 3) Confirmar el seat: status=CONFIRMED + reservationId
      tx.set(
        availabilityRef,
        {
          reservationId,
          status: "CONFIRMED",
          updatedAt: FieldValue.serverTimestamp(),
        },
        {merge: true}
      );
    });

    return {id: reservationId, success: true};
  } catch (err) {
    console.error("Error al crear la reserva:", err);

    if (err instanceof HttpsError) throw err;

    throw new HttpsError("internal", "Error al procesar la reserva. Por favor, inténtalo de nuevo.");
  }
});
