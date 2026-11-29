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

Todas las operaciones fueron ejecutadas en **Solana Devnet** con Solflare a través de **Helius Devnet (`devnet.helius-rpc.com`)** y verificadas mediante RPC (`getTransaction`) y la **DAS API** (`getAssetsByGroup` y `getAsset`), además de `npm run verificar` (`tsc -b`, 12/12 pruebas unitarias, `comprobar:idl` y `vite build`).

### Cuentas y parámetros verificados
* **Cluster / Proveedor DAS:** Solana Devnet · `devnet.helius-rpc.com`
* **Program ID (Registro):** [`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`](https://explorer.solana.com/address/AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF?cluster=devnet)
* **Bubblegum V2 Program:** `BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY`
* **Registro (`Cafe WayLearn D5`):** [`8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`](https://explorer.solana.com/address/8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri?cluster=devnet)
* **Autoridad / Pagador (Negocio):** `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`
* **Wallet beneficiaria (`leafOwner`, nunca firma):** `3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW`
* **Metadata JSON pública (HTTPS):** `https://raw.githubusercontent.com/krisagus/solana_final_project/taller-4-reconocimientos-cnft/metadata/reconocimiento.json`
* **Árbol de Merkle Bubblegum V2 (`depth=5`, `buffer=8`, capacidad `32` hojas, `public: true`):** [`3n1iaNLnMSGhVPzCAr7caspUYRde3XQz3Hnk23jyKifD`](https://explorer.solana.com/address/3n1iaNLnMSGhVPzCAr7caspUYRde3XQz3Hnk23jyKifD?cluster=devnet)
* **Colección Core con plugin `BubblegumV2`:** [`6udvcaNyHCckBqtgSbseXQ1XPfNSj67GSFEPDEVmCj4M`](https://explorer.solana.com/address/6udvcaNyHCckBqtgSbseXQ1XPfNSj67GSFEPDEVmCj4M?cluster=devnet)

### Recorrido completo de 7 pasos comprobado en Devnet

| Paso | Operación | Resultado verificado en Devnet | Firma / cNFT ID |
| :--- | :--- | :--- | :--- |
| **1** | Crear árbol público Bubblegum V2 (`5/8`, 32 hojas) | `CreateTreeV2` + `InitEmptyMerkleTree` (2 firmas: negocio + keypair efímero del árbol). Costo exacto: **`0.01134856 SOL`**. | TX: [`2Voqih6QYJN5zkix63NBXE64ggtb...`](https://explorer.solana.com/tx/2Voqih6QYJN5zkix63NBXE64ggtb6xVd7N3VbWDj3xENW8C3aQ81kzo6gK32GzSN637CSFhxbFZB5ZPkkQaavphh?cluster=devnet) |
| **2** | Crear colección Core con plugin `BubblegumV2` | `CreateCollectionV2` (2 firmas: negocio + keypair colección). Dirección distinta al árbol. Costo: `0.00200136 SOL`. | TX: [`26EX2DnavwUj9fXhybKH2o9tHBzX...`](https://explorer.solana.com/tx/26EX2DnavwUj9fXhybKH2o9tHBzXmY1ReQTho4q6wT3V79DJvHt6oM5MK4hsthdYjzF7rbdZ9WWkpP29WDokjwTH?cluster=devnet) |
| **3** | Crear cliente `Lucas` (`#7`) + 1.ª venta `CN01` (`monto: 25`) con wallet | **1 TX atómica (`RegistrarVenta` + `MintV2`) con 1 sola firma** (`signer_count: 1`, solo negocio). Costo combinado: `0.00116624 SOL`. | Alta: [`5oBhfspvFeV3X7Pa...`](https://explorer.solana.com/tx/5oBhfspvFeV3X7PaNtxwq4Q8n1ig9nyJDRNorZAEHmMwVTT9DVnFhdqXkvdJ5UGbtX5Zqzizo4yXSMhNCtAauTFe?cluster=devnet) · TX: [`3wfMqf6n4Se25fVv...`](https://explorer.solana.com/tx/3wfMqf6n4Se25fVvmtg4SFjbVaFF7Mq4KeFuMYrivE88rMiTJB4FpfacmEzy5VS7y1AUgNXXFnKSXQXsGsBcJM8?cluster=devnet) |
| **4** | Consultar Emitidos (`getAssetsByGroup`) y `getAsset` (Helius DAS) | Indexado `Reconocimiento 1 compra #7` (`interface: MplBubblegumV2`, `compressed: true`, `leaf_id: 0`, `seq: 1`, `owner: 3UpdhZy...`). | cNFT ID: `HvbdZTxUpfJ2JuBkpLaDr7359C5vtfVWARwQxUYRTxwc` |
| **5** | 2.ª venta `CN02` (sin emitir) + 3.ª venta `CN03` (Hito 3 cNFT) | `CN02` solo ejecuta `RegistrarVenta` (`1,056,240` lamports); `CN03` ejecuta `RegistrarVenta` + `MintV2` en **1 TX y 1 firma** (`leaf_id: 1`, `seq: 2`). | `CN02`: [`3zpibUuEmEc5Tmdb...`](https://explorer.solana.com/tx/3zpibUuEmEc5TmdbC2z5xovxpzeeqedqncUxAxhhD4X5pZ72Nvc2TC3YC2vFXvhupnMbb3pfXrzCLN97gAhWJM16?cluster=devnet) · `CN03`: [`F5BvoyAPGQQS856E...`](https://explorer.solana.com/tx/F5BvoyAPGQQS856ENDjUohpgmXP5MXs9LtqE612xk79BH8fdaG85RkZExbMS2N6X9kxxeoC4zT5pq8EqZrmMZcY?cluster=devnet) · ID: `6VbpEADd93Gzq1vQSmpXKG5k3Aq5RgR3de34GH5BDyJq` |
| **6** | Devolución `CN03` (3→2) + Recompra `CN04` (2→3) con misma wallet | La devolución no revoca la hoja y la recompra solo ejecuta `RegistrarVenta` (sin Bubblegum V2): **no duplica** el Hito 3 (DAS sigue en `2` cNFTs). | Dev: [`3JBsX9wCyDEWsLJG...`](https://explorer.solana.com/tx/3JBsX9wCyDEWsLJGFoZnbu1n3tbEAwoZnKTasrvKo21kfhFF66sCMGfsUMdFMS31U6itchvpoxo5hQuj6MrxSGQx?cluster=devnet) · `CN04`: [`fFsqezGwBLodeBP3...`](https://explorer.solana.com/tx/fFsqezGwBLodeBP3x1tQoBgwvwBDSktbTHTHZ2ac7iqvWjCPk1z5bdNyGUUFXtUY1VZiSDrMdAtqpuGNZhzv5K7?cluster=devnet) |
| **7** | Cliente `Elena` (`#8`) + venta `EL01` **sin wallet** → emitir en **Pendientes** | `EL01` sin cNFT; emisión independiente (`MintV2`, **1 firma**) añade `leaf_id: 2`, `seq: 3`. **Costo aislado medido: `0.000115 SOL` (`115,000` lamports)**. | Alta: [`5SRPywFDVmAKf51x...`](https://explorer.solana.com/tx/5SRPywFDVmAKf51x2pBCRPDh7UiY79bMDemrCsuYZG6LihUpNvLaxzTosRM6bmAQsyM6ZAHmrUgVBzWDv65y89PR?cluster=devnet) · `EL01`: [`5vPoP9rVVKYFBeLn...`](https://explorer.solana.com/tx/5vPoP9rVVKYFBeLnYxGSG6QxSkJVGSCD2cjn3LyFRhgkCXMwq4e1ToifLjcVEt3RLxqNnuhYfqm9omr2Y4VbJZur?cluster=devnet) · Pendiente: [`2bzYDrzy6w8UynPs...`](https://explorer.solana.com/tx/2bzYDrzy6w8UynPsSh4CMJVqgEKA3wJZy3MzhB1zm6NG4wzMAY9xW17XgxGTrJ2TYbYE1txZEagoMzyAniNz3ZNE?cluster=devnet) · ID: `HPPXH7ognkFKqHrjmVqbuPjUNwNo9grwFWCHsNt4oP41` |

### Verificación DAS `getAsset` de los 3 cNFTs emitidos
Todos verificados en `devnet.helius-rpc.com` con `interface: "MplBubblegumV2"`, `compressed: true`, `owner: "3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW"`, `tree: "3n1iaNLnMSGhVPzCAr7caspUYRde3XQz3Hnk23jyKifD"` y `collection: "6udvcaNyHCckBqtgSbseXQ1XPfNSj67GSFEPDEVmCj4M"`:

| Asset ID (cNFT) | Nombre | `leaf_id` / `seq` | `asset_hash` |
| :--- | :--- | :--- | :--- |
| `HvbdZTxUpfJ2JuBkpLaDr7359C5vtfVWARwQxUYRTxwc` | `Reconocimiento 1 compra #7` | `0` / `1` | `5YWatkoryyQy7sQFjicPVC3wTVq3pc2HE9enY2GZe7RC` |
| `6VbpEADd93Gzq1vQSmpXKG5k3Aq5RgR3de34GH5BDyJq` | `Reconocimiento 3 compras #7` | `1` / `2` | `9h6PpRD2v6qVkXHZoudyDRz9cRHKgVUi1TPuvCL67eGf` |
| `HPPXH7ognkFKqHrjmVqbuPjUNwNo9grwFWCHsNt4oP41` | `Reconocimiento 1 compra #8` | `2` / `3` | `HCn51KoxEBs5eRQ6KotScUsMbBZRYGWofYa3rZCjhgbC` |

### Comparativa cuantitativa de costos en Devnet: Metaplex Core vs. Bubblegum V2

| Concepto medido en Devnet | Taller 3 · Metaplex Core | Taller 4 · Bubblegum V2 (cNFT) | Diferencia |
| :--- | :--- | :--- | :--- |
| **Preparación del árbol (única vez)** | No aplica (`0 SOL`) | **`0.01134856 SOL`** (árbol `5/8`, 32 hojas; un árbol `14/64` de 16,384 hojas cuesta `≈ 0.164 SOL`) | Inversión inicial amortizable |
| **Creación de colección** | `0.00166608 SOL` | `0.00200136 SOL` (incluye plugin `BubblegumV2`) | `+0.000335 SOL` |
| **Emisión aislada de 1 reconocimiento (Pendiente)** | **`0.00418716 SOL`** (`4,187,160` lamports) | **`0.00011500 SOL`** (`115,000` lamports · 0 rent) | **`36.4×` más barato** (`-97.3 %`) |
| **Venta + reconocimiento en 1 TX atómica** | `0.00521840 SOL` (2 firmas) | **`0.00116624 SOL`** (**1 sola firma**) | **`4.5×` más barato** (`-77.7 %`) |

#### Análisis de amortización del árbol
* El costo inicial del árbol se amortiza entre las hojas **realmente emitidas**, no entre su capacidad teórica:
  * Con el árbol `5/8` (`0.01134856 SOL`), el punto de equilibrio frente a Core ocurre a partir del **3.er cNFT** (`0.01134856 / (0.00418716 - 0.000115) = 2.79`). Si se aprovechan las 32 hojas, el costo medio total baja a `≈ 0.000470 SOL/cNFT` (**~8.9× más barato** que Core).
  * Con un árbol compartido `14/64` (`≈ 0.164 SOL` para 16,384 hojas), el punto de equilibrio se alcanza a partir de **~41 emisiones**, convergiendo hacia `≈ 0.000125 SOL/cNFT` (**~33× más barato**) conforme aumenta el volumen. Para muy pocas emisiones aisladas sin árbol compartido, Core puede resultar más económico; a escala o sobre un árbol compartido, Bubblegum V2 reduce drásticamente el costo por unidad.
