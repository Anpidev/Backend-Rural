import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";

export const getSpaces = onCall(async (request) => {
  try {
    const snapshot = await db.collection("spaces")
      .orderBy("createdAt", "desc")
      .get();
    const spaces = snapshot.docs.map((doc) => ({id: doc.id, ...doc.data()}));
    return {spaces};
  } catch (err) {
    throw new HttpsError("internal", "Error al listar los espacios.");
  }
});
