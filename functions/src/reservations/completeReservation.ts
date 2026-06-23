import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";
import Stripe from "stripe";
import {defineSecret} from "firebase-functions/params";
import {
  SeatBooking,
  createReservationsInTransaction,
} from "./reservationUtils";

const stripeSecret = defineSecret("STRIPE_TEST_SECRET_KEY");

/**
 * Endpoint para completar una reserva tras la autenticación 3DS.
 * Solo se invoca cuando createReservation devolvió requiresAction: true.
 */
export const completeReservation = onCall({
  secrets: [stripeSecret],
}, async (request) => {
  const stripe = new Stripe(stripeSecret.value(), {
    apiVersion: "2026-02-25.clover",
  });

  const {auth, data} = request;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  const {pendingReservationId} = data as {pendingReservationId?: string};

  if (!pendingReservationId) {
    throw new HttpsError("invalid-argument", "Falta el parámetro: pendingReservationId.");
  }

  const userId = auth.uid;

  try {
    // 1) Obtener la reserva pendiente
    const pendingRef = db.collection("pendingReservations").doc(pendingReservationId);
    const pendingSnap = await pendingRef.get();

    if (!pendingSnap.exists) {
      throw new HttpsError("not-found", "Reserva pendiente no encontrada.");
    }

    const pending = pendingSnap.data() as any;

    if (pending.userId !== userId) {
      throw new HttpsError("permission-denied", "Esta reserva pertenece a otro usuario.");
    }

    if (pending.status === "completed") {
      throw new HttpsError("already-exists", "Esta reserva ya fue completada.");
    }

    if (pending.status !== "pending") {
      throw new HttpsError("failed-precondition", `Estado inesperado de la reserva: ${pending.status}`);
    }

    // 2) Verificar que el pago se completó en Stripe
    const paymentIntent = await stripe.paymentIntents.retrieve(pending.paymentIntentId);

    if (paymentIntent.status !== "succeeded") {
      throw new HttpsError(
        "failed-precondition",
        `El pago no se ha completado. Estado actual: ${paymentIntent.status}`
      );
    }

    // 3) Crear reservas en transacción atómica
    const seats = pending.seats as SeatBooking[];
    let reservations;

    try {
      reservations = await createReservationsInTransaction(
        userId,
        pending.userName,
        pending.spaceId,
        pending.spaceName,
        seats
      );
    } catch (err) {
      // Si las reservas fallan tras cobrar → reembolso automático
      console.error("Reservas fallaron en completeReservation, reembolsando:", err);
      await stripe.refunds.create({payment_intent: pending.paymentIntentId});
      await pendingRef.update({
        status: "failed",
        updatedAt: FieldValue.serverTimestamp(),
      });
      throw err;
    }

    // 4) Marcar reserva como completada
    await pendingRef.update({
      status: "completed",
      updatedAt: FieldValue.serverTimestamp(),
    });

    return {
      success: true,
      bookingId: pending.paymentIntentId,
      paymentIntentId: pending.paymentIntentId,
      reservations,
      pricing: pending.pricing,
    };
  } catch (err: any) {
    console.error("Error en completeReservation:", err);
    if (err instanceof HttpsError) throw err;
    throw new HttpsError("internal", err.message);
  }
});
