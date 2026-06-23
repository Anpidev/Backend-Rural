import {db} from "../firebaseAdmin";
import {FieldValue, Timestamp} from "firebase-admin/firestore";
import {HttpsError} from "firebase-functions/v2/https";

export interface SeatBooking {
  seatId: string;
  dates: string[];
}

export interface ReservationResult {
  reservationId: string;
  seatId: string;
  date: string;
}

/**
 * Crea todas las reservas y confirma los HOLDs en una única transacción atómica.
 * Usada tanto por createBooking (pago directo) como por completeBooking (3DS).
 */
export async function createReservationsInTransaction(
  userId: string,
  userName: string,
  spaceId: string,
  spaceName: string,
  seats: SeatBooking[]
): Promise<ReservationResult[]> {
  const results: ReservationResult[] = [];
  const nowMs = Date.now();

  // Preparar refs de availability fuera de la transacción
  const availItems: Array<{
    ref: FirebaseFirestore.DocumentReference;
    seatId: string;
    date: string;
  }> = [];

  for (const seat of seats) {
    for (const date of seat.dates) {
      availItems.push({
        ref: db
          .collection("spaces").doc(spaceId)
          .collection("seats").doc(seat.seatId)
          .collection("availability").doc(date),
        seatId: seat.seatId,
        date,
      });
    }
  }

  await db.runTransaction(async (tx) => {
    // 1) Leer todos los docs de availability dentro de la transacción
    const snaps = await Promise.all(availItems.map((a) => tx.get(a.ref)));

    // 2) Validar todos los HOLDs
    for (let i = 0; i < snaps.length; i++) {
      const snap = snaps[i];
      const {seatId, date} = availItems[i];

      if (!snap.exists) {
        throw new HttpsError(
          "failed-precondition",
          `No existe un HOLD para el sitio '${seatId}' en fecha '${date}'.`
        );
      }

      const av = snap.data() as any;
      const status = av?.status;
      const holdUserId = av?.userId;
      const expiresAt: Timestamp | null = av?.expiresAt ?? null;

      if (status === "CONFIRMED") {
        throw new HttpsError("already-exists", `El sitio '${seatId}' ya está reservado para '${date}'.`);
      }

      if (status !== "HOLD") {
        throw new HttpsError(
          "failed-precondition",
          `Estado inválido para sitio '${seatId}' fecha '${date}'. Se esperaba HOLD.`
        );
      }

      if (holdUserId !== userId) {
        throw new HttpsError(
          "permission-denied",
          `El HOLD del sitio '${seatId}' fecha '${date}' pertenece a otro usuario.`
        );
      }

      if (!expiresAt || expiresAt.toMillis() <= nowMs) {
        throw new HttpsError(
          "failed-precondition",
          `El HOLD del sitio '${seatId}' fecha '${date}' ha expirado.`
        );
      }
    }

    // 3) Crear reservas y confirmar holds
    for (let i = 0; i < availItems.length; i++) {
      const {ref: availRef, seatId, date} = availItems[i];

      const reservationRef = db.collection("reservations").doc();
      const reservationId = reservationRef.id;
      const parsedDate = new Date(date + "T00:00:00");
      const reservationTimestamp = Timestamp.fromDate(parsedDate);

      // Colección principal
      tx.set(reservationRef, {
        creationDate: FieldValue.serverTimestamp(),
        reservationDate: reservationTimestamp,
        spaceId: String(spaceId),
        spaceName: String(spaceName),
        userId: String(userId),
        userName: String(userName),
        seatId: String(seatId),
        date: String(date),
      });

      // Subcolección del usuario
      tx.set(
        db.collection("users").doc(userId)
          .collection("reservations").doc(reservationId),
        {
          reservationDate: reservationTimestamp,
          spaceName: String(spaceName),
          spaceId: String(spaceId),
          seatId: String(seatId),
          date: String(date),
        }
      );

      // Subcolección del espacio
      tx.set(
        db.collection("spaces").doc(spaceId)
          .collection("reservations").doc(reservationId),
        {
          reservationDate: reservationTimestamp,
          userName: String(userName),
          userId: String(userId),
          seatId: String(seatId),
          date: String(date),
        }
      );

      // Confirmar hold → CONFIRMED
      tx.set(
        availRef,
        {
          reservationId,
          status: "CONFIRMED",
          updatedAt: FieldValue.serverTimestamp(),
        },
        {merge: true}
      );

      results.push({reservationId, seatId, date});
    }
  });

  return results;
}
