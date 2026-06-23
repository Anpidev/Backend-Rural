import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";


// Función para obtener los métodos de pago del usuario autenticado
export const getPaymentMethods = onCall(async (request) => {
  const auth = request.auth;

  // Verificación de Autenticación
  if (!auth || !auth.uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para ver tus métodos de pago.");
  }

  const userId = auth.uid;

  // Apunta a toda la subcolección 'paymentMethods' del usuario autenticado
  const userPaymentMethodsRef = db.collection("users").doc(userId).collection("paymentMethods");

  try {
    // Ejecuta la consulta para obtener todos los documentos
    const snapshot = await userPaymentMethodsRef.get();

    // Mapea los resultados a un array de objetos
    if (snapshot.empty) {
      return {paymentMethods: []};
    }

    const paymentMethods = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
      };
    });

    return {paymentMethods};

    // Manejo de errores
  } catch (err) {
    console.error("Error al obtener los métodos de pago:", err);
    throw new HttpsError("internal", "Error al obtener la lista de métodos de pago.");
  }
});
