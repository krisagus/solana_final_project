# Taller 3: NFTs con Metaplex Core · Reconocimientos por Compras

Variante independiente sobre el Registro de Ventas en **Solana Devnet** (`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`) que emite **Assets individuales de Metaplex Core** cuando un cliente alcanza hitos de compras (`1`, `3` o `5` ventas activas), agrupando la venta y la creación del Asset en una sola transacción sin modificar el programa de Rust ni su IDL.

---

## 1. Arquitectura de la Integración

Se conservan intactos el programa Rust, el cliente Codama, `src/solana/acciones.ts` y la baja de cliente `eliminar_cliente` del proyecto final.

| Archivo | Responsabilidad |
| :--- | :--- |
| `metadata/reconocimiento.json` | Metadata JSON pública HTTPS con imagen accesible sin sesión para la colección y los Assets. |
| `src/solana/certificados.ts` | Reglas comunes (sin red ni SDK de NFTs): `HITOS = [1, 3, 5]`, `nombreCertificado`, `hitoAlcanzado`, `hitosPendientes`, `yaEmitido` y normalización `uriMetadata` (`github.com/.../blob/...` → `raw.githubusercontent.com/...`). |
| `src/solana/certificadoCore.ts` | Construcción de instrucciones puras de **Metaplex Core** vía Umi (`createCollection`, `create` con plugins `Attributes` y `PermanentFreezeDelegate`), adaptación a `@solana/web3.js` con `toWeb3JsInstruction` y lectura de Assets emitidos con `fetchAssetsByCollection`. |
| `src/solana/reconocimientos.ts` | Persistencia en `localStorage` por wallet (`reconocimientos:<wallet>`), creación de colección, emisión de pendientes (con medición de cambio de saldo en SOL) y composición atómica `registrar_venta + Asset Core`. |
| `src/components/Certificados.tsx` | Vista **Reconocimientos** con paneles de **Colección**, **Pendientes** (emisión individual con medición de costo SOL) y **Emitidos**. |
| `src/components/Registro.tsx` | Campo opcional de wallet beneficiaria en **Registrar venta** (si queda vacío, ejecuta el flujo original sin emitir NFT). |
| `src/App.tsx` | Añade la pestaña **Reconocimientos** al menú lateral. |
| `tests/certificados.test.ts` | Pruebas unitarias de hitos, duplicados, normalización de URI, roles de firma y límite de tamaño de transacción atómica (`<= 1232` bytes con campos de longitud máxima). |

---

## 2. Instalación, Verificación y Ejecución

Desde la raíz del repositorio (`solana_final_project/`), en la rama `taller-3-reconocimientos`:

```bash
# 1. Instalar dependencias (incluye @metaplex-foundation/mpl-core y Umi)
npm --prefix frontend-base install

# 2. Verificar contrato IDL, TypeScript, pruebas unitarias y build
npm --prefix frontend-base run verificar

# 3. Iniciar servidor de desarrollo
npm --prefix frontend-base run dev
```

Abre la URL local de Vite, conecta **Solflare en Devnet** con la wallet autoridad de tu registro (`Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG` para `Cafe WayLearn D5`) y usa la URI pública de metadata:

```text
https://raw.githubusercontent.com/krisagus/solana_final_project/taller-3-reconocimientos/metadata/reconocimiento.json
```

---

## 3. Autoridades, Qué Guarda Core y Limitaciones

### Qué guarda cada capa
| Ubicación | Datos almacenados |
| :--- | :--- |
| **Programa del registro (`Registro`, `Cliente`, `Venta`)** | Nombre del negocio, clientes, contador `compras` (ventas activas) y ventas activas. **No** valida reglas de NFTs ni vincula wallets beneficiarias a `Cliente`. |
| **Cuenta Asset de Metaplex Core (`CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d`)** | Dirección única del Asset, propietario (`owner` = wallet beneficiaria), nombre (`Reconocimiento 1 compra`, etc.), colección y `uri`. |
| **Plugin `Attributes` onchain** | Pares clave–valor: `hito`, `cliente`, `nombre` (ficticio), `negocio` y `registro`. Escritos por la autoridad de la colección; no constituyen verificación automática del historial. |
| **Plugin `PermanentFreezeDelegate`** | Inicializado con `frozen: true` y autoridad `UpdateAuthority`. |
| **JSON externo en `uri`** | Nombre, descripción e `image` cargados fuera de Solana (cambiar el archivo remoto altera la visualización sin modificar la cuenta onchain). |

### Roles y alcance de congelamiento (`PermanentFreezeDelegate`)
* **Propietario del Asset:** wallet beneficiaria (`owner`). **No necesita firmar** para recibir el Asset.
* **Autoridad de actualización de la colección y pagador:** wallet del negocio (`Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`), que cubre las comisiones y el rent de la colección y de cada Asset.
* **Firmante de cuenta nueva:** keypair efímero generado en memoria para la colección o cada Asset (adjuntado en `signers`, nunca persistido).
* **Alcance real de `PermanentFreezeDelegate`:** mientras `frozen: true`, el propietario no puede transferir el Asset por el flujo normal. Sin embargo, al configurarse con `authority: UpdateAuthority`, **el negocio conserva la facultad de descongelarlo** (para un comportamiento *soulbound* irreversible se requeriría `authority: None`).
* **Unicidad y concurrencia:** la comprobación de duplicados (`registro + cliente + hito`) se realiza en el frontend leyendo la colección antes de enviar; el programa del registro no impide emitir duplicados ante llamadas concurrentes o directas.
* **Devoluciones:** una devolución reduce `cliente.compras` pero **no revoca ni elimina** el Asset ya emitido; al volver a alcanzar ese mismo hito, la app detecta que ya existe en la colección y no crea un duplicado.

---

## 4. Evidencias Verificadas en Solana Devnet

> **Estado actual:** Implementación, 12 pruebas unitarias (`tests/integracion-cliente.test.ts` + `tests/certificados.test.ts`), verificación de tipos (`tsc -b`), coherencia IDL y `vite build` completadas. Pendiente ejecutar el recorrido en Devnet con Solflare y registrar las firmas + medición de costo en SOL.

* **Program ID (Registro):** `AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`
* **Metaplex Core Program:** `CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d`
* **Registro:** `Cafe WayLearn D5` (`8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`)
* **Autoridad / Pagador:** `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`
* **Metadata JSON pública:** `https://raw.githubusercontent.com/krisagus/solana_final_project/taller-3-reconocimientos/metadata/reconocimiento.json`
* **Colección Core creada:** `_PENDIENTE_`
* **Wallet beneficiaria (práctica):** `3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW`

| Paso | Operación | Resultado esperado | Firma / Asset en Explorer |
| :--- | :--- | :--- | :--- |
| **1** | Crear colección en **Reconocimientos** | Colección `Reconocimientos Cafe WayLearn D5` con autoridad del negocio y URI pública | `_PENDIENTE_` |
| **2** | Crear cliente ficticio (`Mateo`) + 1.ª venta (`MTC01`) con wallet beneficiaria | 1 TX atómica (`RegistrarVenta` + creación Asset Core Hito 1) | `_PENDIENTE_` |
| **3** | 2.ª venta (`MTC02`) con la misma wallet beneficiaria | Solo `RegistrarVenta` (sin crear Asset); muestra próximo hito `3 compras` | `_PENDIENTE_` |
| **3b** | Prueba de rechazo por SKU duplicado (`MTC02`) estando en 2 compras | Rechazo en simulación/preflight; contador sigue en `2` y sin nuevo Asset | `_PENDIENTE_` |
| **4** | 3.ª venta (`MTC03`) con la misma wallet beneficiaria | 1 TX atómica (`RegistrarVenta` + Asset Core Hito 3) | `_PENDIENTE_` |
| **5** | Devolución de `MTC03` (3→2) + nueva venta `MTC04` (2→3) con misma wallet | El Asset de Hito 3 permanece y la recompra **no** crea duplicado | `_PENDIENTE_` |
| **6** | Crear cliente ficticio (`Sofia`) + venta `SOF01` **sin** wallet → emitir en **Pendientes** | Venta original sin NFT + emisión independiente del Asset Hito 1 con medición de costo SOL | `_PENDIENTE_` |
| **7** | Verificación onchain del Asset (Explorer + lectura RPC/SDK) | Colección, propietario beneficiario, URI, atributos (`hito`, `cliente`, `nombre`, `negocio`, `registro`) y `PermanentFreezeDelegate` (`frozen: true`, `UpdateAuthority`) | `_PENDIENTE_` |

### Medición de costo de emisión de 1 Asset Core (para comparar con Taller 4 · cNFTs)
* **TX de emisión independiente (Paso 6 · Pendiente):** `_PENDIENTE_`
* **Asset Core emitido:** `_PENDIENTE_`
* **Desembolso medido (delta saldo pagador en Devnet):** `_PENDIENTE_ SOL` *(estimación de esta prueba: rent de la cuenta Asset + comisiones de red/protocolo; se mide por separado de la colección y de la venta).*
