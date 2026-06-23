import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


export const getPaymentMethod = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para ver tus métodos de pago.");
  }

  const {id} = data;
  if (!id) {
    throw new HttpsError("invalid-argument", "Falta el ID del método de pago.");
  }

  const userId = auth.uid;

  const ref = db.collection("users").doc(userId).collection("paymentMethods").doc(id);

  try {
    const snap = await ref.get();

    if (!snap.exists) {
      throw new HttpsError("not-found", "El método de pago no existe en tu perfil.");
    }

    const paymentMethodData = snap.data()!;
    const paymentMethod = {id: snap.id, ...paymentMethodData};

    return {paymentMethod};
  } catch (err) {
    if (err instanceof HttpsError) throw err;
    console.error("Error al obtener el método de pago:", err);
    throw new HttpsError("internal", "Error al obtener el método de pago.");
  }
});
