import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";

export const getSeats = onCall(async (request) => {
  const data = request.data;
  const {spaceId} = data;

  if (!spaceId) {
    throw new HttpsError("invalid-argument", "Falta el ID del espacio (spaceId) para listar sus asientos.");
  }

  try {
    const spaceRef = db.collection("spaces").doc(spaceId);
    const spaceSnap = await spaceRef.get();
    if (!spaceSnap.exists) {
      throw new HttpsError("not-found", `El espacio con ID ${spaceId} no existe.`);
    }


    const snapshot = await spaceRef.collection("seats")
      .orderBy("createdAt", "desc")
      .get();

    const seats = snapshot.docs.map((doc) => ({id: doc.id, ...doc.data()}));
    return {seats};
  } catch (err) {
    if (err instanceof HttpsError) {
      throw err;
    }
    throw new HttpsError("internal", "Error al listar los sitios/seats.");
  }
});
