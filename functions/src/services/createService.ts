import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";


export const createService = onCall(async ({auth, data}) => {
  const IS_EMU = !!process.env.FUNCTIONS_EMULATOR;

  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (!IS_EMU && auth.token?.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos.");
  }

  if (!data || typeof data !== "object") {
    throw new HttpsError("invalid-argument", "Body inválido (data faltante).");
  }

  const {
    spaceId,
    name,
    description,
    image,
    price,
    type,
  } = data as {
    spaceId?: string;
    name?: string;
    description?: string;
    image?: string;
    price?: number | string;
    type?: number | string;
  };

  if (!spaceId || !name || price === undefined || type === undefined) {
    throw new HttpsError(
      "invalid-argument",
      "spaceId, name, price y type son obligatorios."
    );
  }

  const doc: Record<string, any> = {
    name: String(name),
    description: description ?? "",
    image: image ?? null,
    price: Number(price),
    type: Number(type),
    createdBy: auth.uid ?? null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  // Quita cualquier undefined, por si acaso:
  Object.keys(doc).forEach((k) => doc[k] === undefined && delete doc[k]);

  const ref = await db.collection("spaces")
    .doc(spaceId)
    .collection("services")
    .add(doc);

  return {success: true, id: ref.id};
});
