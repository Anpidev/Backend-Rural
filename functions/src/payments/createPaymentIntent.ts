import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import Stripe from "stripe";
import {defineSecret} from "firebase-functions/params";

// Inicializar el acceso a la base de datos Firestore

// Definir el acceso seguro a la clave secreta de Stripe guardada en Firebase
const stripeSecret = defineSecret("STRIPE_TEST_SECRET_KEY");


export const createPaymentIntent = onCall({
  // Indicar que esta función necesita usar la clave secreta de Stripe
  secrets: [stripeSecret],
}, async (request) => {
  // Inicializar Stripe con la clave secreta y la versión de la API
  const stripe = new Stripe(stripeSecret.value(), {
    apiVersion: "2026-02-25.clover",
  });

  // Extraer la información del usuario autenticado y los datos enviados desde el front
  const {auth, data} = request;

  // Si el usuario no está logueado, rechazar la operación
  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");

  // Extraer los IDs necesarios y las fechas del cuerpo de la petición
  const {spaceId, seatId, startDate, endDate, paymentMethodId} = data;

  // Verificar que no falte ningún dato esencial para el cálculo
  if (!spaceId || !seatId || !startDate || !endDate) {
    throw new HttpsError("invalid-argument", "Faltan parámetros obligatorios.");
  }

  try {
    // Convertir las fechas recibidas
    const inicio = new Date(Number(startDate));
    const fin = new Date(Number(endDate));

    // Calcular la diferencia en milisegundos y la pasamos a días
    const diffMs = fin.getTime() - inicio.getTime();
    // Redondear hacia arriba para cobrar días completos
    const numDias = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    // Si las fechas están al revés o son iguales, lanzar error
    if (numDias <= 0) throw new HttpsError("invalid-argument", "Rango de fechas inválido.");


    // Buscar el asiento en la base de datos para obtener su mapa de precios real
    const seatSnap = await db.collection("spaces").doc(spaceId).collection("seats").doc(seatId).get();

    if (!seatSnap.exists) throw new HttpsError("not-found", "El asiento no existe.");

    // Obtener el mapa de precios (ej: { "1": 15, "5": 10 }) guardado en el backend
    const pricesMap = seatSnap.data()?.prices as Record<string, number>;

    if (!pricesMap || Object.keys(pricesMap).length === 0) {
      throw new HttpsError("failed-precondition", "El asiento no tiene precios configurados.");
    }


    // Convertir las claves del mapa (días) a números y ordenar de menor a mayor
    const tramosOrdenados = Object.keys(pricesMap)
      .map(Number)
      .sort((a, b) => a - b);

    // Empezar asumiendo el precio del primer tramo (el más caro)
    let precioAplicable = pricesMap[tramosOrdenados[0]];

    // Recorrer los tramos para ver en cuál encaja el número de días del usuario
    for (const tramo of tramosOrdenados) {
      if (numDias >= tramo) {
        // Si el usuario llega a este número de días, actualizar al precio de este tramo
        precioAplicable = pricesMap[String(tramo)];
      } else {
        // Como están ordenados, si no llega a este tramo, no llegará a los siguientes
        break;
      }
    }


    const totalEuros = precioAplicable * numDias;
    // Stripe requiere el monto en céntimos y sin decimales
    const montoStripe = Math.round(totalEuros * 100);

    // Buscar el ID de cliente de Stripe que guardamos previamente en el perfil del usuario
    const userSnap = await db.collection("users").doc(auth.uid).get();
    const customerId = userSnap.data()?.stripeCustomerId;

    if (!customerId) throw new HttpsError("failed-precondition", "Usuario sin Stripe Customer ID.");


    // Le decimos a Stripe que prepare un cobro con el monto calculado por nosotros
    const paymentIntent = await stripe.paymentIntents.create({
      amount: montoStripe,
      currency: "eur",
      customer: customerId,
      payment_method: paymentMethodId,
      automatic_payment_methods: {
        enabled: true,
        allow_redirects: "never",
      },
      // Guardamos información extra en Stripe para que se vea en el panel de control
      metadata: {
        userId: auth.uid,
        seatId,
        dias: String(numDias),
        precioPorDia: String(precioAplicable),
      },
    });

    // Respuesta al frontend con el 'clientSecret' (necesario para finalizar el pago)
    // y los detalles del cálculo para que el usuario los vea.
    return {
      clientSecret: paymentIntent.client_secret,
      total: totalEuros,
      precioPorDia: precioAplicable,
      dias: numDias,
    };
  } catch (err: any) {
    // Respuesta en caso de error
    console.error("Error en pago por tramos:", err);
    throw new HttpsError("internal", err.message);
  }
});
