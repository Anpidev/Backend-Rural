import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";


export const createSeat = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  // Authentication y role check: Solo usuarios autenticados con rol 'admin' pueden crear asientos/sitios
  if (!auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  const role = auth.token.role;
  if (role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos para crear sitios/seats.");
  }

  const {
    spaceId,
    amount,
    description,
    image,
    name,
    prices, // Actualizado para recibir el mapa de precios por tramos desde el front-end
  } = data;

  // Validar que se reciban los campos necesarios y que tengan el formato correcto
  if (!spaceId) {
    throw new HttpsError("invalid-argument", "Falta el ID del espacio (spaceId) al que pertenece el asiento.");
  }

  if (!name || amount === undefined || !prices) {
    throw new HttpsError("invalid-argument", "Faltan campos obligatorios: name, amount, o prices.");
  }

  // Validar que 'amount' sea un número y 'prices' sea un objeto (mapa de precios por tramos)
  if (typeof amount !== "number") {
    throw new HttpsError("invalid-argument", "El campo 'amount' debe ser numérico.");
  }

  if (typeof prices !== "object" || Array.isArray(prices)) {
    throw new HttpsError("invalid-argument", "El campo 'prices' debe ser un objeto/mapa de precios por tramos.");
  }

  // Verificar que el espacio al que se quiere agregar el asiento exista
  const spaceRef = db.collection("spaces").doc(spaceId);
  const spaceSnap = await spaceRef.get();
  if (!spaceSnap.exists) {
    throw new HttpsError("not-found", `El espacio con ID ${spaceId} no existe.`);
  }

  // Crear el nuevo asiento/sitio dentro de la colección 'seats' del espacio correspondiente, incluyendo el mapa de precios por tramos
  const newSeatRef = spaceRef.collection("seats").doc();
  await newSeatRef.set({
    amount: amount,
    description: description || "",
    image: image || "",
    name: name,
    prices: prices, // Almacenar el mapa de precios por tramos en el documento del asiento
    spaceId: spaceId,
    createdBy: auth.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {id: newSeatRef.id};
});
