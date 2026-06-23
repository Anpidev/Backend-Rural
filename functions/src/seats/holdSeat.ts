import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue, Timestamp} from "firebase-admin/firestore";


function isValidDateId(date: string) {
  // formato yyyy-MM-dd
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

export const holdSeat = onCall(async (request) => {
  const {auth, data} = request;
  // const IS_EMU = !!process.env.FUNCTIONS_EMULATOR;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  // si quieres que SOLO admin pueda hacer holds fuera del emulador:
  // if (!IS_EMU && auth.token?.role !== "admin") throw new HttpsError("permission-denied", "No tienes permisos.");

  if (!data || typeof data !== "object") {
    throw new HttpsError("invalid-argument", "Body inválido (data faltante).");
  }

  const {spaceId, seatId, date, expiresInSeconds, userId} = data as {
    spaceId?: string;
    seatId?: string;
    date?: string; // yyyy-MM-dd
    expiresInSeconds?: number;
    userId?: string;
  };

  if (!spaceId || !seatId || !date || !expiresInSeconds) {
    throw new HttpsError("invalid-argument", "Faltan campos: spaceId, seatId, date, expiresInSeconds.");
  }

  if (!isValidDateId(date)) {
    throw new HttpsError("invalid-argument", "date debe tener formato yyyy-MM-dd.");
  }

  const expiresSec = Number(expiresInSeconds);
  if (!Number.isFinite(expiresSec) || expiresSec <= 0) {
    throw new HttpsError("invalid-argument", "expiresInSeconds debe ser un número > 0.");
  }

  // IMPORTANTE: evitar undefined (tu caso)
  // - En emulador, a veces auth.uid te llega undefined con Postman.
  // - Por eso aceptamos userId en data y hacemos fallback.
  const finalUserId = userId ?? auth.uid ?? null;
  if (!finalUserId) {
    throw new HttpsError("invalid-argument", "No se pudo resolver userId (pásalo en data.userId).");
  }

  const availRef = db
    .doc(`spaces/${spaceId}/seats/${seatId}/availability/${date}`);

  const nowMs = Date.now();
  const expiresAt = Timestamp.fromMillis(nowMs + expiresSec * 1000);

  // Transacción: leer y decidir + escribir hold
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(availRef);

    if (snap.exists) {
      const prev = snap.data() as any;
      const status = prev?.status;
      const prevExpiresAt: Timestamp | null = prev?.expiresAt ?? null;

      // Si está CONFIRMED => denegar siempre
      if (status === "CONFIRMED") {
        throw new HttpsError("already-exists", "El asiento ya está reservado (CONFIRMED).");
      }

      // Si está HOLD y NO ha expirado => denegar
      if (status === "HOLD" && prevExpiresAt && prevExpiresAt.toMillis() > nowMs) {
        throw new HttpsError("resource-exhausted", "El asiento está bloqueado temporalmente (HOLD).");
      }
    }

    // Guardamos el hold
    tx.set(
      availRef,
      {
        reservationId: "", // BLANCO (no undefined)
        userId: finalUserId, // SIEMPRE string
        status: "HOLD",
        createdAt: FieldValue.serverTimestamp(),
        expiresAt, // Timestamp válido
      },
      {merge: true}
    );
  });

  return {success: true, spaceId, seatId, date};
});
