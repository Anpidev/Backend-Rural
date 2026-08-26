# Rural Backend API

Backend serverless desarrollado con **Firebase Cloud Functions** y **TypeScript** para la gestión de espacios rurales, reservas de puestos/asientos, catálogo de servicios y procesamiento de pagos.

---

## 📌 Características Principales

* **Gestión de Espacios (`spaces`):** Creación, actualización, listado y búsqueda avanzada de espacios rurales disponibles.


* **Control de Asientos / Puestos (`seats`):** Administración de capacidad, bloqueo temporal (`holdSeat`) y confirmación de puestos.


* **Sistema de Reservas (`reservations`):** Flujo completo de reservas directas, validaciones, utilidades de disponibilidad, historial por usuario/espacio y finalización de reservas.


* **Servicios Adicionales (`services`):** CRUD de servicios complementarios asociados a las estancias.


* **Pagos y Métodos de Pago (`payments` / `paymentMethods`):** Integración de intents de pago y administración de métodos de pago guardados.


* **Documentación OpenAPI:** Especificación de endpoints en formato OpenAPI/Swagger (`openapi.yaml`).



---

## 📁 Estructura del Proyecto

```text
Backend-Rural-main/
├── LICENSE
└── functions/
    ├── openapi.yaml               # Especificación OpenAPI / Swagger
    ├── package.json
    ├── tsconfig.json
    ├── .eslintrc.js
    └── src/
        ├── firebaseAdmin.ts       # Inicialización del SDK de Firebase Admin
        ├── index.ts               # Punto de entrada y exportación de funciones
        ├── spaces/                # Endpoints y lógica de espacios
        ├── seats/                 # Gestión de asientos y retenciones temporales
        ├── reservations/          # Creación, gestión y utilidades de reservas
        ├── services/              # Gestión de servicios adicionales
        ├── paymentMethods/        # Gestión de métodos de pago
        └── payments/              # Procesamiento de intenciones de pago

```

---

## 🚀 Requisitos Previos

* **Node.js** (versión LTS recomendada: 18 o superior)
* **npm** o **yarn**
* **Firebase CLI** instalado globalmente:
```bash
npm install -g firebase-tools

```



---

## 🛠️ Instalación y Configuración

1. **Clonar el repositorio:**
```bash
git clone <URL_DEL_REPOSITORIO>
cd Backend-Rural-main/functions

```


2. **Instalar dependencias:**
```bash
npm install

```


3. **Autenticación con Firebase:**
```bash
firebase login

```


4. **Configurar variables de entorno / Firebase Config:**
Asegúrate de configurar las credenciales de Firebase Admin y claves de servicios de pago (ej. Stripe) según los entornos requeridos.



---

## 💻 Scripts Disponibles

Dentro del directorio `functions/`:

* **Compilar TypeScript en modo escucha:**
```bash
npm run build:watch

```


* **Compilar el proyecto:**
```bash
npm run build

```


* **Ejecutar linter:**
```bash
npm run lint

```


* **Emular funciones localmente:**
```bash
firebase emulators:start --only functions

```



---

## 📖 Documentación de la API

La especificación completa de los endpoints, esquemas de entrada y respuestas HTTP se encuentra documentada en el archivo:

* `functions/openapi.yaml`


Puedes visualizarla importando este archivo en herramientas como [Swagger Editor](https://editor.swagger.io/) o [Postman].

---

## 🚀 Despliegue

Para desplegar las funciones en tu entorno de producción de Firebase:

```bash
firebase deploy --only functions

```

---

## 📄 Licencia

Este proyecto está bajo la licencia establecida en el archivo `LICENSE`.
