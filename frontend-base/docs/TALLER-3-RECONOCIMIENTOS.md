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

Todas las operaciones fueron ejecutadas en **Solana Devnet** con Solflare y verificadas mediante RPC (`getTransaction`) y el SDK oficial `@metaplex-foundation/mpl-core` (`fetchCollection` y `fetchAssetsByCollection`), además de `npm run verificar` (`tsc -b`, 12/12 pruebas unitarias, `comprobar:idl` y `vite build`).

### Cuentas y metadata pública verificadas
* **Cluster:** Solana Devnet (`https://api.devnet.solana.com`)
* **Program ID (Registro):** [`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`](https://explorer.solana.com/address/AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF?cluster=devnet)
* **Metaplex Core Program:** `CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d`
* **Registro (`Cafe WayLearn D5`):** [`8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`](https://explorer.solana.com/address/8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri?cluster=devnet)
* **Autoridad / Pagador (Negocio):** `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`
* **Wallet beneficiaria (práctica, nunca firma):** `3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW`
* **Metadata JSON pública (HTTP `200`) + Imagen PNG (HTTP `200`, `image/png`):**  
  `https://raw.githubusercontent.com/krisagus/solana_final_project/taller-3-reconocimientos/metadata/reconocimiento.json`
* **Colección Core creada:** [`8789Ufs4quZDRWFiBMkctnqWsEE5z6Envg7tX4c5i6Sm`](https://explorer.solana.com/address/8789Ufs4quZDRWFiBMkctnqWsEE5z6Envg7tX4c5i6Sm?cluster=devnet) (`updateAuthority: Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`)

### Recorrido completo comprobado en Devnet

| Paso | Operación | Resultado verificado en Devnet | Firma / Asset en Explorer |
| :--- | :--- | :--- | :--- |
| **1** | Crear Colección Core (`CreateCollectionV2`) | Colección creada con 2 firmantes (negocio + keypair efímero de colección). Costo: `0.00166608 SOL`. | TX: [`MmPafNYcRnFn1jx9RUAkpWikGxQb...`](https://explorer.solana.com/tx/MmPafNYcRnFn1jx9RUAkpWikGxQbHB1PR16RLtzj2L9dXvAhejuQa3WsRrKRCGHVTzTzpN3ZMoDFCM3CSj3SgxB?cluster=devnet) |
| **2a** | Crear cliente ficticio `Mateo` (`#5`) + 1.ª venta `MTC01` (`monto: 25`) **sin wallet** | Flujo original sin NFT (`RegistrarVenta` sin Core). Mateo alcanza 1 compra y aparece automáticamente en **Pendientes**. | Alta: [`5EtY5Xycpw2qmPY...`](https://explorer.solana.com/tx/5EtY5Xycpw2qmPYAW7jh8fD8SXy1y7uFuQUoubR5LAFSThEPaqJHYPn4KUp8cL1CDjDbAfzJFDgCBKoxR7jGM81x?cluster=devnet) · Venta: [`2RatkGM5Ex6RfDL...`](https://explorer.solana.com/tx/2RatkGM5Ex6RfDLKaV5iUSsVT8RRQfJBjgmEjp4pCSki5dWt1zArxTKS8Mc17fSNbHZrr9Az4c8T9Rz5SdhYosQn?cluster=devnet) |
| **2b** | Emitir **Pendiente** de `Mateo` (`#5`, Hito 1) por separado | Emisión independiente (`CreateV2`, `client_signed: false`). **Costo exacto medido: `0.00418716 SOL` (`4,187,160` lamports)**. | TX: [`3t21vG1JpzMtt41...`](https://explorer.solana.com/tx/3t21vG1JpzMtt41mmA4tDF734xQGLhwEgcVE2U1QP2v2qzyypQnNUaErXoU8JWLydt2bTqJSpBsALbXkSJXz611s?cluster=devnet) · Asset: [`68HNTP3SjKr6...`](https://explorer.solana.com/address/68HNTP3SjKr639j8rYjk6jyD1wVa4d4nqLKDrm9FGTTq?cluster=devnet) |
| **3** | 2.ª venta de `Mateo` (`#5`, `SKU: MTC02`, `monto: 30`) con wallet | Solo ejecuta `RegistrarVenta` (sin Core; no corresponde hito; próximo hito: 3 compras). Colección sigue en `1` Asset. | TX: [`4pt7JHJ6vs3EbPe...`](https://explorer.solana.com/tx/4pt7JHJ6vs3EbPe5w33S4MX8dpDoF6wGy2AA5QQobiqSJC5chYPuFF9CdGXEdvoN2CfGgwfZ4cZcDJTFVSTs4KG1?cluster=devnet) |
| **4** | Prueba de rechazo por SKU duplicado (`Mateo #5`, `MTC02` con 2 compras) | Rechazo en **simulación / preflight** (sin TX onchain): *"Esa cuenta ya existe. El mismo cliente solo puede tener una venta activa por SKU."* Contador sigue en `2` y colección en `1` Asset. | Simulación / preflight (sin TX) |
| **5** | 3.ª venta de `Mateo` (`#5`, `SKU: MTC03`, `monto: 40`) con wallet | **1 TX atómica (`RegistrarVenta` + `CreateV2`)**: registra la venta y emite **Reconocimiento 3 compras** en la misma transacción (`client_signed: false`). Colección pasa a `2` Assets. | TX: [`5nCcUgsUdDrqZs7...`](https://explorer.solana.com/tx/5nCcUgsUdDrqZs7dChUgMdSBdDv2MyLVxkV2z9yLab6tDbi5xcHeyxqzn8GFav4LWuGaRYQqD5ERfPGUGKzXJiAE?cluster=devnet) · Asset: [`36ftALKa1oFQ...`](https://explorer.solana.com/address/36ftALKa1oFQyhF3ZxNbMMpibaf1nrc4Ls1yEh39HFNE?cluster=devnet) |
| **6** | Devolución `MTC03` (3→2) + Recompra `MTC04` (2→3) con misma wallet | La devolución no revoca el Asset de Hito 3 y la recompra solo ejecuta `RegistrarVenta` (sin Core): **no duplica** el reconocimiento (`collection_assets_count` sigue en `2`). | Dev: [`29kNgwQPxxPLchk...`](https://explorer.solana.com/tx/29kNgwQPxxPLchkNzCZD9Z3GmATvXRBnKA93QrzueDs4FKAoNjEkbhfDjWJ5JDYQynKYxRJvsehyqHKASaB8sGH6?cluster=devnet) · Recompra: [`5qqdShXucUWVeBD...`](https://explorer.solana.com/tx/5qqdShXucUWVeBDwo6DLwMwW13phUp8hDb8xPEoNXUgiGKYor4ZBQwSH1SrxeWAgHxU5qKq7JiNVM1teAnT5iemw?cluster=devnet) |
| **7** | Crear cliente ficticio `Sofia` (`#6`) + 1.ª venta `SOF01` (`monto: 20`) **con wallet** | **1 TX atómica (`RegistrarVenta` + `CreateV2`)**: emite **Reconocimiento 1 compra** propio para Sofía (`client_signed: false`). Demuestra 2 Assets distintos del mismo hito e imagen para dos clientes diferentes (`3` Assets totales). | Alta: [`4WoPWAthAcvvZRV...`](https://explorer.solana.com/tx/4WoPWAthAcvvZRVqn5Dh8vqUTnq2wo1GyGiKehQpp9w3FBr6mgLWXrQBfneiZY3wak5NmAjxZz5KWQBkdD12CMih?cluster=devnet) · TX: [`vtZAJYUrcZMVYDQ...`](https://explorer.solana.com/tx/vtZAJYUrcZMVYDQ96XrRjkiPx91y9X71w3hyEA1Vc6crUUdZZgngszE9tCyyHqrqhpw67Mv4Zdyb5cEvS4qPhnc?cluster=devnet) · Asset: [`BEeLRewXkFUB...`](https://explorer.solana.com/address/BEeLRewXkFUBpYMULuEMbbxMQsak9AQ3Xi4VXuAtEdKu?cluster=devnet) |

### Lectura onchain verificada con `@metaplex-foundation/mpl-core` (`fetchAssetsByCollection`)
Los 3 Assets fueron leídos directamente desde Devnet y verificados con `owner = 3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW`, `uri` pública y `PermanentFreezeDelegate = { frozen: true, authority: UpdateAuthority }`:

| Asset Core | Nombre | Atributos onchain (`Attributes`) | Estado `PermanentFreezeDelegate` |
| :--- | :--- | :--- | :--- |
| [`68HNTP3SjKr639j8rYjk6jyD1wVa4d4nqLKDrm9FGTTq`](https://explorer.solana.com/address/68HNTP3SjKr639j8rYjk6jyD1wVa4d4nqLKDrm9FGTTq?cluster=devnet) | `Reconocimiento 1 compra` | `hito: "1"`, `cliente: "5"`, `nombre: "Mateo"`, `negocio: "Cafe WayLearn D5"`, `registro: "8ja2i1wf...UwMri"` | `frozen: true` · `UpdateAuthority` |
| [`36ftALKa1oFQyhF3ZxNbMMpibaf1nrc4Ls1yEh39HFNE`](https://explorer.solana.com/address/36ftALKa1oFQyhF3ZxNbMMpibaf1nrc4Ls1yEh39HFNE?cluster=devnet) | `Reconocimiento 3 compras` | `hito: "3"`, `cliente: "5"`, `nombre: "Mateo"`, `negocio: "Cafe WayLearn D5"`, `registro: "8ja2i1wf...UwMri"` | `frozen: true` · `UpdateAuthority` |
| [`BEeLRewXkFUBpYMULuEMbbxMQsak9AQ3Xi4VXuAtEdKu`](https://explorer.solana.com/address/BEeLRewXkFUBpYMULuEMbbxMQsak9AQ3Xi4VXuAtEdKu?cluster=devnet) | `Reconocimiento 1 compra` | `hito: "1"`, `cliente: "6"`, `nombre: "Sofia"`, `negocio: "Cafe WayLearn D5"`, `registro: "8ja2i1wf...UwMri"` | `frozen: true` · `UpdateAuthority` |

### Medición de costos en Devnet (referencia para comparar con Taller 4 · cNFTs)

| Operación medida (Devnet) | Firma | Delta saldo pagador | Detalle |
| :--- | :--- | :--- | :--- |
| **Creación de Colección Core** | [`MmPafNYcRnFn1jx...`](https://explorer.solana.com/tx/MmPafNYcRnFn1jx9RUAkpWikGxQbHB1PR16RLtzj2L9dXvAhejuQa3WsRrKRCGHVTzTzpN3ZMoDFCM3CSj3SgxB?cluster=devnet) | **`0.00166608 SOL`** (`1,666,080` lamports) | Rent cuenta colección + fee `10,000` lamports (2 firmas). |
| **Emisión independiente de 1 Asset Core (Pendiente · Mateo Hito 1)** | [`3t21vG1JpzMtt41...`](https://explorer.solana.com/tx/3t21vG1JpzMtt41mmA4tDF734xQGLhwEgcVE2U1QP2v2qzyypQnNUaErXoU8JWLydt2bTqJSpBsALbXkSJXz611s?cluster=devnet) | **`0.00418716 SOL`** (`4,187,160` lamports) | **Referencia aislada de 1 Asset Core** (cuenta Asset + plugins `Attributes` y `PermanentFreezeDelegate` + fee `10,000` lamports, separado de colección y venta). |
| **Venta + Asset Core en 1 TX atómica (Sofía Hito 1)** | [`vtZAJYUrcZMVYDQ...`](https://explorer.solana.com/tx/vtZAJYUrcZMVYDQ96XrRjkiPx91y9X71w3hyEA1Vc6crUUdZZgngszE9tCyyHqrqhpw67Mv4Zdyb5cEvS4qPhnc?cluster=devnet) | **`0.00521840 SOL`** (`5,218,400` lamports) | Incluye cuenta `Venta` + cuenta Asset Core + fee `10,000` lamports. |
| **Venta + Asset Core en 1 TX atómica (Mateo Hito 3)** | [`5nCcUgsUdDrqZs7...`](https://explorer.solana.com/tx/5nCcUgsUdDrqZs7dChUgMdSBdDv2MyLVxkV2z9yLab6tDbi5xcHeyxqzn8GFav4LWuGaRYQqD5ERfPGUGKzXJiAE?cluster=devnet) | **`0.00522348 SOL`** (`5,223,480` lamports) | Incluye cuenta `Venta` + cuenta Asset Core + fee `10,000` lamports. |

> *Nota metodológica:* Estas cifras reflejan el desembolso exacto observado en Devnet (`preBalances[0] - postBalances[0]` en cada transacción confirmada); sirven como línea base frente a la emisión en árbol de Merkle (Bubblegum V2) del Taller 4.
