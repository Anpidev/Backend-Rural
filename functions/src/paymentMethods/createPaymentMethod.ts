import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";
// Importacion de Stripe y firebase functions params para manejar variables de entorno seguras
import Stripe from "stripe";
import {defineSecret} from "firebase-functions/params";


// Variable de entorno segura , Stripe Test Key  establecida en Firebase Functions
// Stripe Secret guardada en cd functions como .secret.local
// Stripe Test Key: sk_test_51N1XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
const stripeTestKey = defineSecret("STRIPE_TEST_SECRET_KEY");

export const createPaymentMethod = onCall({
  // secrets para acceder a las variables de entorno seguras
  secrets: [stripeTestKey],
}, async (request) => {
  const stripe = new Stripe(stripeTestKey.value(), {
    apiVersion: "2026-02-25.clover",
  });

  const auth = request.auth;
  const data = request.data;

  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  const {
    stripeId,
    type,
    brand,
    lastDigits,
    expMonth,
    expYear,
    isDefault,
    billingDetails,
    status,
    fingerprint} =
    data;

  // Validacion de datos obligatorios
  if (!stripeId) {
    throw new HttpsError("invalid-argument", "Falta el stripeId (pm_...).");
  }

  const userId = auth.uid;
  const userRef = db.collection("users").doc(userId);

  try {
    // Buscar o crear el cliente en Stripe
    const userSnap = await userRef.get();
    let customerId = userSnap.data()?.stripeCustomerId;

    // Si no existe el cliente en Stripe, lo creamos
    if (!customerId) {
      console.log(`Creando nuevo cliente en Stripe para el usuario: ${userId}`);
      const customer = await stripe.customers.create({
        email: auth.token.email,
        name: billingDetails?.name || "Usuario RuralConX",
        metadata: {firebaseUID: userId},
      });

      // Salvamos el customerId en Firestore
      customerId = customer.id;
      await userRef.set({stripeCustomerId: customerId}, {merge: true});
    }

    // Vincular el método de pago al cliente en Stripe
    console.log(`Vinculando método de pago ${stripeId} al cliente ${customerId}`);

    const attachedPaymentMethod = await stripe.paymentMethods.attach(stripeId, {
      customer: customerId,
    });

    // Obtener detalles de la tarjeta adjunta
    const finalStripeId = attachedPaymentMethod.id;
    const cardInfo = attachedPaymentMethod.card;

    // Marcar como método de pago por defecto si se indicó
    if (isDefault) {
      // Actualizar el cliente en Stripe para usar este método como predeterminado
      await stripe.customers.update(customerId, {
        invoice_settings: {default_payment_method: finalStripeId},
      });

      // Solo puede haber una por defecto en Firestore, buscamos las existentes
      const existingMethods = await userRef.collection("paymentMethods").get();

      if (!existingMethods.empty) {
        const batch = db.batch();
        existingMethods.docs.forEach((doc) => {
          // Si hay alguna marcada como default, la ponemos en false
          if (doc.data().isDefault === true) {
            batch.update(doc.ref, {isDefault: false});
          }
        });

        // Ejecutamos los cambios en batch
        await batch.commit();
      }
    }

    // Guardar el nuevo método de pago en Firestore
    const newPaymentMethodRef = userRef.collection("paymentMethods").doc();

    await newPaymentMethodRef.set({
      // Priorizamos datos obtenidos de Stripe, luego los del request y por último valores por defecto
      stripeId: finalStripeId,
      type: type || "card",
      brand: cardInfo?.brand || brand || "unknown",
      lastDigits: cardInfo?.last4 || lastDigits || "0000",
      expMonth: cardInfo?.exp_month || expMonth || 0,
      expYear: cardInfo?.exp_year || expYear || 0,
      fingerprint: cardInfo?.fingerprint || fingerprint || "",
      isDefault: isDefault || false,
      billingDetails: billingDetails || {},
      status: status || "active",
      creationDate: FieldValue.serverTimestamp(),
      createdBy: userId,
    });

    return {id: newPaymentMethodRef.id, success: true};

    // Manejo de errores específicos de Stripe
  } catch (err: any) {
    console.error("Error en createPaymentMethod:", err);
    if (err.type === "StripeCardError") {
      throw new HttpsError("aborted", err.message);
    }
    throw new HttpsError("internal", "Error al procesar la tarjeta: " + err.message);
  }
});
