import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";

// Importamos Stripe y funciones de parámetros secretos
import Stripe from "stripe";
import {defineSecret} from "firebase-functions/params";


// Inicializamos Firestore

// Definimos el secreto para la clave de Stripe contenido en .secret.local
const stripeTestKey = defineSecret("STRIPE_TEST_SECRET_KEY");

export const deletePaymentMethod = onCall({

  // Indicamos que usaremos el secreto
  secrets: [stripeTestKey],
}, async (request) => {
  // Inicializamos Stripe
  const stripe = new Stripe(stripeTestKey.value(), {
    apiVersion: "2026-02-25.clover",
  });

  const auth = request.auth;
  const data = request.data;


  // Validación de autenticación
  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para eliminar métodos de pago.");
  }

  // Validación de datos de entrada
  const {id} = data;
  if (!id) {
    throw new HttpsError("invalid-argument", "Falta el ID del método de pago.");
  }

  const userId = auth.uid;
  // Referencia al método de pago en Firestore
  const ref = db.collection("users").doc(userId).collection("paymentMethods").doc(id);

  try {
    const snap = await ref.get();

    // Validación: Verificar si el método de pago existe
    if (!snap.exists) {
      throw new HttpsError("not-found", "El método de pago no existe en tu perfil.");
    }

    const paymentMethodData = snap.data();
    const stripeId = paymentMethodData?.stripeId;

    // Validación: No permitir borrar el método predeterminado para evitar errores de cobro
    if (paymentMethodData?.isDefault === true) {
      throw new HttpsError("failed-precondition", "No se puede eliminar el método de pago predeterminado. Asigna otro método como predeterminado primero.");
    }

    // Desvincular de Stripe si tiene un stripeId asociado
    if (stripeId) {
      try {
        console.log(`Desvinculando tarjeta ${stripeId} de Stripe...`);
        await stripe.paymentMethods.detach(stripeId);
      } catch (stripeError: any) {
        console.error("Aviso: Error al desvincular de Stripe (se borrará de BD igualmente):", stripeError);
      }
    }

    // Borrar de Firestore
    await ref.delete();
    return {success: true};

    // Manejo de errores generales
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    console.error("Error al eliminar el método de pago:", err);
    throw new HttpsError("internal", "Error al eliminar el método de pago.");
  }
});
