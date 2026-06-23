import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {GeoPoint, FieldValue} from "firebase-admin/firestore";

export const createSpace = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }

  const role = auth.token.role;

  if (role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos para crear espacios.");
  }

  const {
    city,
    country,
    description,
    discounts,
    facilities,
    images,
    location,
    name,
    openingHours,
    phone,
    rate,
    street,
    type,
    web,
    zip,
    minPrice,
  } = data;


  // Validación básica para campos esenciales
  if (!name || !city || !country || !street || !location) {
    throw new HttpsError("invalid-argument", "Faltan campos obligatorios: name, city, country , street o location.");
  }

  // Conversión del objeto location a GeoPoint de Firestore
  let geoPoint;

  try {
    // Creación de GeoPoint
    geoPoint = new GeoPoint(location.latitude, location.longitude);
  } catch (e) {
    throw new HttpsError("invalid-argument", "El campo 'location' no tiene el formato {latitude, longitude} correcto (debe ser numérico).");
  }

  const newSpaceRef = db.collection("spaces").doc();
  await newSpaceRef.set({
    city,
    country,
    description: description ?? "",
    discounts: discounts ?? {},
    facilities: facilities ?? [],
    images: images ?? [],
    location: geoPoint,
    name,
    openingHours: openingHours ?? [],
    phone: phone ?? "",
    rate: rate ?? 0.0,
    street,
    type: type ?? 0,
    web: web ?? "",
    zip: zip ?? "",
    minPrice: minPrice ?? 0.0,


    createdBy: auth.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {id: newSpaceRef.id};
});
