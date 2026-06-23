import * as admin from "firebase-admin";
import {Auth} from "firebase-admin/auth";
import {Firestore} from "firebase-admin/firestore";

let appInitialized = false;

function ensureAdminApp(): void {
  if (!appInitialized) {
    admin.initializeApp();
    appInitialized = true;
  }
}

function bindServiceMethod(value: unknown, service: object): unknown {
  return typeof value === "function" ? value.bind(service) : value;
}

export function getDb(): Firestore {
  ensureAdminApp();
  return admin.firestore();
}

export function getAuth(): Auth {
  ensureAdminApp();
  return admin.auth();
}

export const db = new Proxy({} as Firestore, {
  get(_target, prop: PropertyKey): unknown {
    const firestore = getDb() as Firestore & Record<PropertyKey, unknown>;
    return bindServiceMethod(firestore[prop], firestore);
  },
}) as Firestore;
