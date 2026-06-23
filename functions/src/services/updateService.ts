import {onCall, HttpsError} from "firebase-functions/v2/https";
import {db} from "../firebaseAdmin";
import {FieldValue} from "firebase-admin/firestore";


export const updateService = onCall(async ({auth, data}) => {
  const IS_EMU = !!process.env.FUNCTIONS_EMULATOR;
  if (!auth) throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  if (!IS_EMU && auth.token?.role !== "admin") {
    throw new HttpsError("permission-denied", "No tienes permisos.");
  }

  const {
    spaceId,
    serviceId,
    name,
    description,
    image,
    price,
    type,
  } = (data ?? {}) as {
    spaceId?: string;
    serviceId?: string;
    name?: string;
    description?: string;
    image?: string;
    price?: number | string;
    type?: number | string;
  };

  if (!spaceId || !serviceId) {
    throw new HttpsError("invalid-argument", "spaceId y serviceId son obligatorios.");
  }

  const patch: Record<string, any> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (name !== undefined) patch.name = String(name);
  if (description !== undefined) patch.description = description ?? "";
  if (image !== undefined) patch.image = image ?? null;
  if (price !== undefined) patch.price = Number(price);
  if (type !== undefined) patch.type = Number(type);

  Object.keys(patch).forEach((k) => patch[k] === undefined && delete patch[k]);

  await db.collection("spaces").doc(spaceId)
    .collection("services").doc(serviceId)
    .update(patch);

  return {success: true};
});
