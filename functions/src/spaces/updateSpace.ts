import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {GeoPoint, FieldValue} from "firebase-admin/firestore";

export const updateSpace = onCall(async (request) => {
  const auth = request.auth;
  const data = request.data;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (auth.token.role !== "admin") throw new HttpsError("permission-denied", "No tienes permisos.");

  const {
    id,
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
  if (!id) throw new HttpsError("invalid-argument", "Falta el ID del espacio.");

  const ref = db.collection("spaces").doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "El espacio no existe.");

  await ref.update({

    ...(city && {city}),
    ...(country && {country}),
    ...(description && {description}),
    ...(discounts && {discounts}),
    ...(facilities && {facilities}),
    ...(images && {images}),

    // Conversión de GeoPoint
    ...(location && {location: new GeoPoint(location.latitude, location.longitude)}),

    ...(name && {name}),
    ...(openingHours && {openingHours}),
    ...(phone && {phone}),
    ...(rate && {rate}),
    ...(street && {street}),
    ...(type && {type}),
    ...(web && {web}),
    ...(zip && {zip}),
    ...(minPrice && {minPrice}),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {success: true};
});
