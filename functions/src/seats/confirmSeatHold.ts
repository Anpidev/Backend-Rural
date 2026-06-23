import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {Timestamp} from "firebase-admin/firestore";


function isValidDateId(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

export const confirmSeatHold = onCall(async (request) => {
  const {auth, data} = request;
  // const IS_EMU = !!process.env.FUNCTIONS_EMULATOR;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  if (!data || typeof data !== "object") {
    throw new HttpsError("invalid-argument", "Body inválido (data faltante).");
  }

  const {spaceId, seatId, date, reservationId, userId} = data as {
    spaceId?: string;
    seatId?: string;
    date?: string;
    reservationId?: string;
    userId?: string;
  };

  if (!spaceId || !seatId || !date || !reservationId) {
    throw new HttpsError("invalid-argument", "Faltan campos: spaceId, seatId, date, reservationId.");
  }
  if (!isValidDateId(date)) {
    throw new HttpsError("invalid-argument", "date debe tener formato yyyy-MM-dd.");
  }

  const finalUserId = userId ?? auth.uid ?? null;
  if (!finalUserId) {
    throw new HttpsError("invalid-argument", "No se pudo resolver userId (pásalo en data.userId).");
  }

  const availRef = db.doc(`spaces/${spaceId}/seats/${seatId}/availability/${date}`);

  const nowMs = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(availRef);
    if (!snap.exists) {
      throw new HttpsError("not-found", "No existe HOLD para ese asiento/fecha.");
    }

    const prev = snap.data() as any;
    const status = prev?.status;
    const prevUserId = prev?.userId ?? null;
    const prevExpiresAt: Timestamp | null = prev?.expiresAt ?? null;

    if (status === "CONFIRMED") {
      throw new HttpsError("already-exists", "Ya está CONFIRMED.");
    }

    // Si estaba HOLD pero expiró → no confirmamos
    if (status === "HOLD" && prevExpiresAt && prevExpiresAt.toMillis() <= nowMs) {
      throw new HttpsError("deadline-exceeded", "El HOLD ya expiró.");
    }

    // Si quieres que solo el mismo usuario que hizo HOLD pueda confirmar:
    if (prevUserId && prevUserId !== finalUserId) {
      throw new HttpsError("permission-denied", "Este HOLD pertenece a otro usuario.");
    }

    tx.set(
      availRef,
      {
        status: "CONFIRMED",
        reservationId, // ya existe
        // opcional: expiresAt null (o dejarlo)
        expiresAt: Timestamp.fromMillis(nowMs), // o null si prefieres
      },
      {merge: true}
    );
  });

  return {success: true, spaceId, seatId, date, reservationId};
});
