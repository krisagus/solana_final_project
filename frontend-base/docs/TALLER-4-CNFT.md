# Taller 4: cNFTs con Bubblegum V2 · Reconocimientos Comprimidos

Variante independiente sobre el Registro de Ventas en **Solana Devnet** (`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`) que emite reconocimientos por hitos (`1`, `3` o `5` compras activas) como **NFTs comprimidos (cNFTs)** con **Metaplex Bubblegum V2** sobre un árbol de Merkle compartido y consulta los activos mediante la **DAS API** (Helius Devnet), sin modificar el programa de Rust ni su IDL.

---

## 1. Arquitectura y Diferencias frente a Metaplex Core (Taller 3)

Se conservan intactos el programa Rust, el cliente Codama, `src/solana/acciones.ts` y la baja de cliente `eliminar_cliente`.

| Archivo | Responsabilidad |
| :--- | :--- |
| `metadata/reconocimiento.json` | Metadata JSON pública HTTPS con imagen accesible sin sesión. |
| `src/solana/certificados.ts` | Reglas comunes de hitos (`[1, 3, 5]`), pendientes, duplicados y normalización de URI. |
| `src/solana/certificadoCnft.ts` | Instrucciones puras de Bubblegum V2 y Core (`createTreeV2`, `createCollection` con plugin `BubblegumV2`, `mintV2`), lectura de configuración del árbol (`fetchTreeConfigFromSeeds`), extracción de ID desde TX (`parseLeafFromMintV2Transaction`) y lectura DAS (`getAssetsByGroup`). |
| `src/solana/reconocimientosCnft.ts` | Validación de árbol, persistencia en `localStorage` (`reconocimientos-cnft:<wallet>`), creación de colección, emisión de pendientes (con medición de costo SOL) y composición atómica `registrar_venta + mintV2` con **una sola firma** (la wallet del negocio). |
| `src/components/CertificadosCnft.tsx` | Vista **Reconocimientos cNFT** (validar/crear árbol público, crear colección, emitir pendientes y listar emitidos por DAS). |
| `src/components/Registro.tsx` | Campo opcional de wallet beneficiaria en **Registrar venta** (si queda vacío, ejecuta el flujo original sin emitir cNFT). |
| `src/App.tsx` | Añade la pestaña **Reconocimientos cNFT** al menú lateral. |
| `tests/certificados-cnft.test.ts` | Pruebas unitarias del límite de 32 bytes del nombre cNFT, plugin `BubblegumV2`, firma única en TX atómica (`<= 1232` bytes) y lectura DAS simulada. |

### Comparativa arquitectónica: Metaplex Core (Taller 3) vs. Bubblegum V2 (Taller 4)
| Dimensión | Taller 3 · Metaplex Core | Taller 4 · Bubblegum V2 (cNFT) |
| :--- | :--- | :--- |
| **Almacenamiento onchain** | 1 cuenta Solana individual por Asset | 1 hoja (hash) en un árbol de Merkle compartido |
| **Firmantes en venta + emisión** | 2 firmas (negocio + keypair del Asset nuevo) | **1 sola firma** (negocio; no crea cuenta de Asset) |
| **Identificación cliente/hito** | Plugin `Attributes` onchain | Convención en nombre (`Reconocimiento <hito> compras #<id>`, <= 32 bytes) + colección del negocio |
| **Consulta de emitidos** | `fetchAssetsByCollection` (`getProgramAccounts`) | Indexador **DAS API** (`getAssetsByGroup` / `getAsset`) |
| **Transferibilidad en la práctica** | Congelado por `PermanentFreezeDelegate` (`UpdateAuthority`) | Transferible (sin bloqueo de transferencia) |
| **Estructura de costos** | Colección + rent completo por cada Asset (`0.00418716 SOL` medido en Taller 3) | Preparación única del árbol (~0.22 SOL para 16,384 hojas) + colección + desembolso mínimo por emisión |

---

## 2. Instalación, Configuración de Helius Devnet y Ejecución

Desde la raíz del repositorio (`solana_final_project/`), en la rama `taller-4-reconocimientos-cnft`:

```bash
# 1. Instalar dependencias (Bubblegum V2, Core, DAS API, Umi)
npm --prefix frontend-base install

# 2. Configurar Helius Devnet RPC con DAS en frontend-base/.env (excluido de Git)
cp frontend-base/.env.example frontend-base/.env
# Edita frontend-base/.env:
# VITE_SOLANA_RPC_URL=https://devnet.helius-rpc.com/?api-key=TU_API_KEY

# 3. Verificar contrato IDL, TypeScript, pruebas unitarias y build
npm --prefix frontend-base run verificar

# 4. Iniciar servidor de desarrollo
npm --prefix frontend-base run dev
```

> **Seguridad:** `frontend-base/.env` está excluido en `.gitignore`. Nunca subas tu API key de Helius ni claves privadas al repositorio.

---

## 3. Evidencias Verificadas en Solana Devnet y Comparativa de Costos

> **Estado actual:** Implementación, 12 pruebas unitarias (`tests/integracion-cliente.test.ts` + `tests/certificados-cnft.test.ts`), `tsc -b`, `comprobar:idl` y `vite build` completadas. Pendiente configurar `VITE_SOLANA_RPC_URL` (Helius Devnet) en `frontend-base/.env` y ejecutar el recorrido en Devnet con Solflare.

* **Program ID (Registro):** `AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`
* **Bubblegum V2 Program:** `BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY`
* **Registro (`Cafe WayLearn D5`):** `8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`
* **Autoridad / Pagador:** `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`
* **Wallet beneficiaria (práctica):** `3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW`
* **Metadata JSON pública:** `https://raw.githubusercontent.com/krisagus/solana_final_project/taller-4-reconocimientos-cnft/metadata/reconocimiento.json`
* **Árbol de Merkle Bubblegum V2:** `_PENDIENTE_`
* **Colección Core con plugin `BubblegumV2`:** `_PENDIENTE_`

| Paso | Operación | Resultado esperado | Firma / Asset ID |
| :--- | :--- | :--- | :--- |
| **1** | Validar (o crear) árbol público Bubblegum V2 | Árbol en Devnet, `public: true`, capacidad disponible | `_PENDIENTE_` |
| **2** | Crear colección con plugin `BubblegumV2` | Colección propia del negocio distinta a la dirección del árbol | `_PENDIENTE_` |
| **3** | Crear cliente ficticio + 1.ª venta con wallet beneficiaria | 1 TX atómica (`RegistrarVenta` + `mintV2`, **1 sola firma** del negocio) | `_PENDIENTE_` |
| **4** | Consultar Emitidos (DAS `getAssetsByGroup`) y `getAsset` | ID del cNFT, `owner`, nombre con hito e ID de cliente y sección `compression` verificados | `_PENDIENTE_` |
| **5** | 2.ª venta (sin emitir) y 3.ª venta (emite Hito 3) | 2.ª solo registra venta; 3.ª agrega nueva hoja Hito 3 en la misma TX | `_PENDIENTE_` |
| **6** | Devolución + recompra a 3 compras (tras indexar Hito 3) | Flujo secuencial detecta el cNFT previo y **no** duplica | `_PENDIENTE_` |
| **7** | Otro cliente: venta sin wallet → emitir desde **Pendientes** + medición de costo | Venta original sin cNFT + emisión aislada con medición exacta en SOL | `_PENDIENTE_` |

### Comparativa cuantitativa de costos en Devnet (Core vs. Bubblegum V2)
* **Taller 3 (Metaplex Core · referencia medida en Devnet):** `0.00418716 SOL` (`4,187,160` lamports) por 1 Asset Core aislado (`3t21vG1JpzMtt41...`).
* **Taller 4 (Bubblegum V2 · emisión aislada de 1 cNFT):** `_PENDIENTE_ SOL` (`_PENDIENTE_` lamports).
* **Costo de preparación del árbol (profundidad 14 / buffer 64 · 16,384 hojas):** `_PENDIENTE_ SOL` *(amortizado únicamente entre las hojas realmente utilizadas; el ahorro crece conforme aumenta el volumen de emisiones).*
