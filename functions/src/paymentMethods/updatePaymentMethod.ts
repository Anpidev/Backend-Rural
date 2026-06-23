import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";

// Importacion de Stripe y funciones de parametros secretos
import Stripe from "stripe";
import {defineSecret} from "firebase-functions/params";

const stripeTestKey = defineSecret("STRIPE_TEST_SECRET_KEY");

export const updatePaymentMethod = onCall({
  secrets: [stripeTestKey],
}, async (request) => {
  const stripe = new Stripe(stripeTestKey.value(), {
    apiVersion: "2026-02-25.clover",
  });

  const auth = request.auth;
  const data = request.data;


  // Validacion de autenticacion
  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  const {
    id,
    expMonth,
    expYear,
    billingDetails,
    isDefault, // El campo crítico
    brand,
    lastDigits,
    status,
    fingerprint,
  } = data;

  // Validacion de parametros
  if (!id) {
    throw new HttpsError("invalid-argument", "Falta el ID del método de pago.");
  }

  const userId = auth.uid;

  // Referencias a Firestore
  const userRef = db.collection("users").doc(userId);
  const pmRef = userRef.collection("paymentMethods").doc(id);

  try {
    const snap = await pmRef.get();

    // Verificar que el método de pago existe
    if (!snap.exists) {
      throw new HttpsError("not-found", "El método de pago no existe.");
    }

    const currentData = snap.data();
    const stripeId = currentData?.stripeId;

    // Validación crítica: No permitir desmarcar la tarjeta predeterminada
    // Si la tarjeta actual es la predeterminada y se intenta desmarcarla, lanzar un error
    if (currentData?.isDefault === true && isDefault === false) {
      throw new HttpsError(
        "failed-precondition",
        "No puedes desmarcar la tarjeta predeterminada. Debes marcar otra tarjeta como predeterminada en su lugar."
      );
    }

    // Payload de actualización para Firestore
    const updatePayload: { [key: string]: any } = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    // Si es default, actualizar en Stripe y desmarcar otras en Firestore
    if (isDefault === true) {
      if (stripeId) {
        const userSnap = await userRef.get();
        const customerId = userSnap.data()?.stripeCustomerId;
        if (customerId) {
          console.log(`Actualizando cliente ${customerId}: tarjeta por defecto ${stripeId}`);
          await stripe.customers.update(customerId, {
            invoice_settings: {default_payment_method: stripeId},
          });
        }
      }
      // Desmarcar las demás en Firestore
      const allMethods = await userRef.collection("paymentMethods").get();
      if (!allMethods.empty) {
        const batch = db.batch();
        allMethods.docs.forEach((doc) => {
          if (doc.id !== id && doc.data().isDefault === true) {
            batch.update(doc.ref, {isDefault: false});
          }
        });

        // Commit del batch
        await batch.commit();
      }
    }

    // Actualizar expMonth, expYear y billingDetails en Stripe si es necesario
    if (stripeId && (expMonth || expYear || billingDetails)) {
      const stripeUpdateParams: Stripe.PaymentMethodUpdateParams = {};
      if (billingDetails) stripeUpdateParams.billing_details = billingDetails;
      if (expMonth || expYear) {
        stripeUpdateParams.card = {};
        if (expMonth) stripeUpdateParams.card.exp_month = expMonth;
        if (expYear) stripeUpdateParams.card.exp_year = expYear;
      }
      try {
        await stripe.paymentMethods.update(stripeId, stripeUpdateParams);
      } catch (stripeError) {
        console.error("Error actualizando Stripe:", stripeError);
      }
    }

    // Actualizar Firestore con los campos proporcionados
    if (brand !== undefined) updatePayload.brand = brand;
    if (lastDigits !== undefined) updatePayload.lastDigits = lastDigits;
    if (expMonth !== undefined) updatePayload.expMonth = expMonth;
    if (expYear !== undefined) updatePayload.expYear = expYear;
    if (isDefault !== undefined) updatePayload.isDefault = isDefault;
    if (billingDetails !== undefined) updatePayload.billingDetails = billingDetails;
    if (status !== undefined) updatePayload.status = status;
    if (fingerprint !== undefined) updatePayload.fingerprint = fingerprint;

    await pmRef.update(updatePayload);

    return {success: true};

    // Manejo de errores
  } catch (err: any) {
    if (err instanceof HttpsError) throw err;
    console.error("Error al actualizar:", err);
    throw new HttpsError("internal", "Error al actualizar: " + err.message);
  }
});
