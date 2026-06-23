import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue, Timestamp} from "firebase-admin/firestore";
import Stripe from "stripe";
import {defineSecret} from "firebase-functions/params";
import {
  SeatBooking,
  createReservationsInTransaction,
} from "./reservationUtils";

const stripeSecret = defineSecret("STRIPE_TEST_SECRET_KEY");

function isValidDate(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d);
}

export const createReservation = onCall({
  secrets: [stripeSecret],
}, async (request) => {
  const stripe = new Stripe(stripeSecret.value(), {
    apiVersion: "2026-02-25.clover",
  });

  const {auth, data} = request;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  // --- Validación de entrada ---
  const {spaceId, spaceName, paymentMethodId, seats} = data as {
    spaceId?: string;
    spaceName?: string;
    paymentMethodId?: string;
    seats?: SeatBooking[];
  };

  if (!spaceId || !spaceName || !paymentMethodId) {
    throw new HttpsError(
      "invalid-argument",
      "Faltan parámetros: spaceId, spaceName, paymentMethodId."
    );
  }

  if (!Array.isArray(seats) || seats.length === 0) {
    throw new HttpsError("invalid-argument", "Debes enviar al menos un sitio con fechas.");
  }

  for (const seat of seats) {
    if (!seat.seatId || !Array.isArray(seat.dates) || seat.dates.length === 0) {
      throw new HttpsError(
        "invalid-argument",
        "Cada sitio necesita seatId y al menos una fecha."
      );
    }
    for (const d of seat.dates) {
      if (!isValidDate(d)) {
        throw new HttpsError("invalid-argument", `Fecha '${d}' no tiene formato YYYY-MM-DD.`);
      }
    }
  }

  const userId = auth.uid;

  try {
    // --- 1) Leer datos del usuario + precios de cada seat + HOLDs en paralelo ---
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

    // Un único Promise.all para minimizar latencia
    const allSnaps = await Promise.all([
      db.collection("users").doc(userId).get(),
      ...seats.map((s) =>
        db.collection("spaces").doc(spaceId)
          .collection("seats").doc(s.seatId).get()
      ),
      ...availItems.map((a) => a.ref.get()),
    ]);

    const userSnap = allSnaps[0];
    const seatSnaps = allSnaps.slice(1, 1 + seats.length);
    const availSnaps = allSnaps.slice(1 + seats.length);

    // --- 2) Validar usuario ---
    if (!userSnap.exists) {
      throw new HttpsError("not-found", "Usuario no encontrado.");
    }

    const userData = userSnap.data()!;
    const userName = userData.name as string;

    if (!userName) {
      throw new HttpsError("failed-precondition", "Usuario sin nombre configurado.");
    }

    let customerId = userData.stripeCustomerId as string | undefined;

    if (!customerId) {
      const customer = await stripe.customers.create({
        metadata: {
          userId,
        },
      });

      customerId = customer.id;

      await db.collection("users").doc(userId).update({
        stripeCustomerId: customerId,
      });
    }

    // --- 3) Pre-validar HOLDs (fallo rápido antes de cobrar) ---
    const nowMs = Date.now();

    for (let i = 0; i < availSnaps.length; i++) {
      const snap = availSnaps[i];
      const {seatId, date} = availItems[i];

      if (!snap.exists) {
        throw new HttpsError(
          "failed-precondition",
          `No existe un HOLD para el sitio '${seatId}' en fecha '${date}'.`
        );
      }

      const av = snap.data() as any;

      if (av.status === "CONFIRMED") {
        throw new HttpsError("already-exists", `Sitio '${seatId}' ya reservado para '${date}'.`);
      }
      if (av.status !== "HOLD") {
        throw new HttpsError("failed-precondition", `Estado inválido para '${seatId}' en '${date}'.`);
      }
      if (av.userId !== userId) {
        throw new HttpsError("permission-denied", `HOLD de '${seatId}' en '${date}' pertenece a otro usuario.`);
      }
      const expiresAt: Timestamp | null = av.expiresAt ?? null;
      if (!expiresAt || expiresAt.toMillis() <= nowMs) {
        throw new HttpsError("failed-precondition", `HOLD de '${seatId}' en '${date}' ha expirado.`);
      }
    }

    // --- 4) Calcular precios por tramos ---
    const pricingDetails: Array<{
      seatId: string;
      days: number;
      pricePerDay: number;
      subtotal: number;
    }> = [];

    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i];
      const seatSnap = seatSnaps[i];

      if (!seatSnap.exists) {
        throw new HttpsError("not-found", `El asiento '${seat.seatId}' no existe.`);
      }

      const pricesMap = seatSnap.data()?.prices as Record<string, number>;
      if (!pricesMap || Object.keys(pricesMap).length === 0) {
        throw new HttpsError(
          "failed-precondition",
          `El asiento '${seat.seatId}' no tiene precios configurados.`
        );
      }

      const numDays = seat.dates.length;
      const sortedTiers = Object.keys(pricesMap).map(Number).sort((a, b) => a - b);
      let pricePerDay = pricesMap[String(sortedTiers[0])];

      for (const tier of sortedTiers) {
        if (numDays >= tier) {
          pricePerDay = pricesMap[String(tier)];
        } else {
          break;
        }
      }

      pricingDetails.push({
        seatId: seat.seatId,
        days: numDays,
        pricePerDay,
        subtotal: pricePerDay * numDays,
      });
    }

    const totalEuros = pricingDetails.reduce((sum, p) => sum + p.subtotal, 0);
    const amountStripe = Math.round(totalEuros * 100);

    // --- 5) Crear PaymentIntent con confirm: true ---
    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountStripe,
      currency: "eur",
      customer: customerId,
      payment_method: paymentMethodId,
      confirm: true,
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: "never",
      },
      metadata: {
        userId,
        spaceId,
        totalDays: String(seats.reduce((sum, s) => sum + s.dates.length, 0)),
        totalEuros: String(totalEuros),
      },
    });

    const pricing = {total: totalEuros, details: pricingDetails};

    // --- 6) Si requiere 3DS → guardar reserva pendiente ---
    if (paymentIntent.status === "requires_action") {
      const pendingRef = db.collection("pendingReservations").doc();
      await pendingRef.set({
        userId,
        spaceId,
        spaceName,
        userName,
        paymentIntentId: paymentIntent.id,
        seats,
        pricing,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
      });

      return {
        success: false,
        requiresAction: true,
        clientSecret: paymentIntent.client_secret,
        pendingReservationId: pendingRef.id,
        pricing,
      };
    }

    if (paymentIntent.status !== "succeeded") {
      throw new HttpsError("internal", `Estado de pago inesperado: ${paymentIntent.status}`);
    }

    // --- 7) Pago OK → crear reservas en transacción atómica ---
    let reservations;
    try {
      reservations = await createReservationsInTransaction(
        userId, userName, spaceId, spaceName, seats
      );
    } catch (err) {
      // Si las reservas fallan tras cobrar → reembolso automático
      console.error("Reservas fallaron tras pago exitoso, reembolsando:", err);
      await stripe.refunds.create({payment_intent: paymentIntent.id});
      throw err;
    }

    return {
      success: true,
      bookingId: paymentIntent.id,
      paymentIntentId: paymentIntent.id,
      reservations,
      pricing,
    };
  } catch (err: any) {
    console.error("Error en createReservation:", err);
    if (err instanceof HttpsError) throw err;
    throw new HttpsError("internal", err.message);
  }
});
