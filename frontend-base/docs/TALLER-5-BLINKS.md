# Taller 5: Solana Actions y Blinks · Venta rápida

Documentación, guía reproducible y evidencias verificadas en **Solana Devnet** para la integración de la instrucción `registrar_venta` del programa **Registro de Ventas** como una **Solana Action** (`/api/actions/venta-rapida` + `/actions.json`) con tarjeta interactiva Blink (`/venta-rapida`) en la rama independiente `taller-5-blinks`.

---

## 1. Arquitectura: Action, Tarjeta Blink e Instrucción

| Pieza | Ruta / Archivo | Responsabilidad |
| --- | --- | --- |
| **Descubrimiento (`actions.json`)** | [`taller-blinks/servidor.ts`](../taller-blinks/servidor.ts) (`GET /actions.json`) | Publica las reglas `pathPattern` → `apiPath` para que clientes compatibles descubran la Action de `/venta-rapida`. No firma ni ejecuta instrucciones. |
| **Solana Action (API HTTP)** | [`taller-blinks/action.ts`](../taller-blinks/action.ts), [`taller-blinks/servidor.ts`](../taller-blinks/servidor.ts) | `GET /api/actions/venta-rapida` devuelve la ficha de la oferta fija (`CAF01` · `Café de la casa` · `50` unidades). `POST` valida `account`, programa en Devnet, PDAs y no-duplicación, y devuelve la transacción **sin firmar** serializada en `base64`. |
| **Tarjeta / Cliente Blink** | [`src/components/VentaRapida.tsx`](../src/components/VentaRapida.tsx) (`/venta-rapida`) | Carga la ficha con `GET`, solicita la TX con `POST`, **decodifica e inspecciona** los bytes antes de pedir firma (programa, `feePayer`, discriminador y datos de `registrar_venta`), pide confirmación explícita y envía vía Solflare (`sendTransaction`). |
| **Proxy CORS y estáticos** | [`vite.config.ts`](../vite.config.ts), [`public/cafe.svg`](../public/cafe.svg) | Expone el frontend y reenvía `/actions.json` y `/api/actions/` hacia `127.0.0.1:8787`, conservando encabezados CORS y de especificación Actions (`X-Action-Version: 2.4`, `X-Blockchain-Ids`). |
| **Instrucción del Programa** | `registrar_venta` (`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`) | Crea la cuenta PDA `Venta` (`["venta", cliente, sku]`) y actualiza `Cliente.compras` y `Cliente.historial` exigiendo la firma criptográfica de la autoridad (`Registro.owner`). |

### Ciclo de vida comprobado (`GET → POST → firma → ejecución`)
1. **`GET /api/actions/venta-rapida`:** Devuelve título, icono, descripción y etiqueta del botón sin requerir wallet ni modificar nada en cadena.
2. **`POST /api/actions/venta-rapida`:** Recibe `{ "account": "<pubkey>" }`, verifica en Devnet que el programa es ejecutable, que `Registro` y `Cliente` coinciden con la tarjeta y que `Venta(cliente, CAF01)` no existe todavía, y regresa `{ type: "transaction", transaction: "<base64>" }`. **Base64 es solo transporte**: la transacción llega sin firma y cancelar aquí no cambia el estado.
3. **Firma y envío en Solflare:** El cliente verifica los bytes decodificados, confirma con el usuario y solicita la firma de la autoridad del comercio. *Registrar la venta no cobra SOL al cliente*: `50 unidades` es un dato del registro; la wallet del comercio paga solo la comisión de red y la renta exenta de la cuenta `Venta`.
4. **Verificación onchain:** Explorer Devnet confirma `err: null` y al volver a **Consultar registro** en `/` se observa el incremento `compras: n → n + 1` y la nueva venta `CAF01`.

> **Nota sobre seguridad y CORS:** `OPTIONS` y los encabezados `Access-Control-Allow-*` habilitan únicamente el acceso HTTP desde navegadores y clientes de Blinks. **No otorgan permisos sobre la wallet ni el programa.** Aunque un tercero copiara la dirección pública del negocio en el cuerpo del `POST`, Anchor exige la firma real de `Registro.owner` en cadena para ejecutar `registrar_venta`.

---

## 2. Configuración y pasos de ejecución reproducible

### Requisitos
* Node.js `>= 22.12.0 < 25` (verificado con `v22.23.3`).
* IDL propio de Devnet ya configurado en [`frontend-base/`](../) (`npm run comprobar:idl`).
* Wallet Solflare configurada en **Solana Devnet** con la autoridad del negocio y SOL de prueba para comisión + renta de cuenta `Venta`.

### 1. Crear `.env.blink.local` (ignorado por Git)
Copia la plantilla sin credenciales [`.env.blink.example`](../.env.blink.example) a `.env.blink.local` dentro de `frontend-base/`:

```dotenv
BLINK_OWNER=PEGA_AQUI_LA_DIRECCION_PUBLICA_DEL_NEGOCIO
BLINK_NEGOCIO=Cafeteria
BLINK_CLIENTE=1
BLINK_ORIGEN=http://localhost:5173
BLINK_RPC_URL=https://api.devnet.solana.com
```

> Si el puerto `5173` está ocupado en tu máquina local, arranca Vite con `npm run dev -- --port 5174` y ajusta `BLINK_ORIGEN=http://localhost:5174`. Verifica siempre que `.env.blink.local` queda excluido de Git (`git check-ignore -v frontend-base/.env.blink.local`). Nunca coloques frases semilla ni claves privadas en este archivo.

### 2. Verificar tipos, pruebas unitarias, IDL y build
```bash
cd frontend-base
npm run blink:verificar
```
Resultado verificado: `tsc -p taller-blinks/tsconfig.json`, `tsc -b`, **12/12 pruebas en verde** (incluyendo las 3 pruebas de [`tests/blink.test.ts`](../tests/blink.test.ts)), coherencia del IDL y `vite build` sin errores.

### 3. Arrancar el servidor de la Action y el frontend (dos terminales)
```bash
# Terminal 1: backend de la Action (127.0.0.1:8787)
cd frontend-base
npm run blink:api
```

```bash
# Terminal 2: frontend y proxy Vite (puerto 5173, o -- --port 5174 si 5173 está ocupado)
cd frontend-base
npm run dev
```

Abre `http://localhost:5173/venta-rapida` (o `5174`), o usa el enlace **Venta rápida · Blink** en la barra lateral de la app.

---

## 3. Verificación HTTP de endpoints (vía proxy Vite)

Comprobaciones realizadas con `curl -i` sobre el origen del frontend (`http://localhost:5174`, reenviado a `127.0.0.1:8787`):

| Petición | Código HTTP | Resultado clave verificado |
| --- | --- | --- |
| `GET /actions.json` | **`200 OK`** | `{"rules":[{"pathPattern":"/venta-rapida","apiPath":"/api/actions/venta-rapida"},{"pathPattern":"/api/actions/venta-rapida","apiPath":"/api/actions/venta-rapida"}]}` |
| `GET /api/actions/venta-rapida` | **`200 OK`** | `type: "action"`, `title: "Venta rápida · Cafe WayLearn D5"`, `icon: "http://localhost:5174/cafe.svg"`, `label: "Registrar café"`, `description` con `Cliente #2`, `CAF01` y `50 unidades`. |
| `HEAD /cafe.svg` | **`200 OK`** | `Content-Type: image/svg+xml` (`327` bytes). |
| `OPTIONS /api/actions/venta-rapida` | **`204 No Content`** | `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS`, `X-Action-Version: 2.4`, `X-Blockchain-Ids: solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`. |
| `POST /api/actions/venta-rapida` (`{"account":"no-es-una-direccion"}`) | **`400 Bad Request`** | `{"message":"Dirección pública inválida."}` (rechazado antes de consultar RPC). |
| `POST /api/actions/venta-rapida` (wallet ajena `3UpdhZy...`) | **`403 Forbidden`** | `{"message":"Esta venta la firma la wallet del negocio."}` (rechazado antes de consultar RPC). |
| `POST /api/actions/venta-rapida` (autoridad `Cg92...`, antes de firmar) | **`200 OK`** | `{"type":"transaction","transaction":"<base64 sin firmar>","message":"Registrar café en Devnet: el importe es un dato, no un pago."}` |

---

## 4. Evidencias reales en Solana Devnet

### Cuentas y configuración probadas
* **Program ID:** [`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`](https://explorer.solana.com/address/AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF?cluster=devnet)
* **Negocio:** `Cafe WayLearn D5` · PDA Registro: [`8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`](https://explorer.solana.com/address/8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri?cluster=devnet)
* **Autoridad del negocio (`BLINK_OWNER`):** [`Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`](https://explorer.solana.com/address/Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG?cluster=devnet)
* **Cliente objetivo (`BLINK_CLIENTE=2`):** `Ana` · PDA Cliente: [`BoRr7c8JedBxjciTfuLZ8PBJhkKgK9Sb5fkzEQMCyjnm`](https://explorer.solana.com/address/BoRr7c8JedBxjciTfuLZ8PBJhkKgK9Sb5fkzEQMCyjnm?cluster=devnet)
* **Venta creada (`CAF01`):** PDA Venta: [`71HscAMvGneVVsQ38mXGWyuupaqnpHL1qRWxz9mJepph`](https://explorer.solana.com/address/71HscAMvGneVVsQ38mXGWyuupaqnpHL1qRWxz9mJepph?cluster=devnet) (`1,031,240` lamports = `0.00103124 SOL` rent-exempt)

### Transacción confirmada en Devnet
* **Firma:** [`5MDwmq4UFxv83rjtbK8qqJNQkeSNsmbppLWrZYZMmhxEjDgxEV32K4o9VMZCvZ8g2sLpEgTkeqvFK5XrukP4mPsJ`](https://explorer.solana.com/tx/5MDwmq4UFxv83rjtbK8qqJNQkeSNsmbppLWrZYZMmhxEjDgxEV32K4o9VMZCvZ8g2sLpEgTkeqvFK5XrukP4mPsJ?cluster=devnet)
* **Slot:** `527745282` · **Estado:** Confirmada sin errores (`err: null`).

### Estado Antes vs. Cancelación vs. Después (Cliente `#2` · Ana)

| Etapa | `Ana.compras` | Ventas activas en `Ana.historial` | Cuenta PDA `Venta(Ana, CAF01)` |
| --- | :---: | --- | --- |
| **1. Antes del Blink** | `1` | `CBK02` (`Cafe sin cashback`, monto `10`) | No existe (`null`) |
| **2. Tras cancelar 1.er intento** | `1` | `CBK02` (`Cafe sin cashback`, monto `10`) | No existe (`null`) — confirmar que `GET`/`POST` sin firma no alteran Devnet |
| **3. Tras aprobar en Solflare (`5MDwmq4U...`)** | **`2`** | `CBK02` (`10`), **`CAF01` (`Café de la casa`, monto `50`)** | **Activa** (`71HscAMv...`, `monto: 50`, `1,031,240` lamports) |
| **4. Tras intentar rechazos (`409` y `403`)** | **`2`** | `CBK02` (`10`), `CAF01` (`50`) — **sin cambios** | Sin cambios |

---

## 5. Casos de rechazo verificados (sin cambio de estado)

1. **Venta duplicada (`409 Conflict`):**
   * **Petición:** `POST /api/actions/venta-rapida` con la wallet del negocio (`Cg92...ZERG`) después de confirmar `CAF01`.
   * **Respuesta:** HTTP `409` → `{"message":"Este cliente ya tiene una venta activa con el SKU CAF01."}` (sin abrir Solflare ni emitir una segunda transacción).
   * **Explicación:** La PDA de cada venta se deriva con `["venta", cliente, sku]`; como `Venta(Ana, CAF01)` ya está inicializada en Devnet, el servidor detiene el `POST` con `409` (y Anchor igualmente impediría reinicializarla en cadena), manteniendo el historial de Ana intacto en `2` compras.

2. **Wallet ajena (`403 Forbidden`):**
   * **Petición:** `POST /api/actions/venta-rapida` con `{"account":"3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW"}`.
   * **Respuesta:** HTTP `403` → `{"message":"Esta venta la firma la wallet del negocio."}`.
   * **Explicación:** Cualquier wallet puede leer la tarjeta (`GET`), pero `preparar()` rechaza cualquier `account` distinta a `BLINK_OWNER` antes de consultar el RPC, y la instrucción onchain `registrar_venta` exige la firma criptográfica real de `Registro.owner`, evitando cualquier escritura no autorizada.
