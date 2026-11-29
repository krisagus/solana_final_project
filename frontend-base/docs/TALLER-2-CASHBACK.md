# Taller 2: Tokens SPL y Token Extensions · Cashback para el Registro de Ventas

Integración en frontend de un token **Token-2022** de recompensas conectado al programa de Registro de Ventas en **Solana Devnet** (`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`), sin modificar el programa Rust, su IDL ni el cliente generado por Codama.

---

## 1. Arquitectura de la Integración

Se conservan intactas las operaciones originales en `src/solana/acciones.ts` (incluyendo la baja de cliente `eliminar_cliente` y la validación onchain `MontoInvalido` del proyecto final).

| Archivo | Responsabilidad |
| :--- | :--- |
| `src/solana/cashback.ts` | Funciones puras: conversión a unidades base (`2` decimales), cálculo con redondeo hacia abajo, derivación de ATA con `TOKEN_2022_PROGRAM_ID`, creación del mint con extensiones y construcción de instrucciones de transferencia y recuperación. |
| `src/solana/lealtad.ts` | Persistencia en `localStorage` por wallet (`cashback:<wallet>`), validaciones previas, lectura de saldos sin firma y composición atómica de instrucciones de Codama (`aWeb3`) con Token-2022. |
| `src/components/Cashback.tsx` | Vista dedicada para crear el token + reserva inicial (`1,000,000` tokens), reutilizar un mint existente, ajustar el porcentaje de cashback y consultar el saldo de cualquier cliente sin firma. |
| `src/components/Registro.tsx` | Campos opcionales de wallet beneficiaria en **Registrar venta** y **Devolución**; si quedan vacíos, conserva el flujo original sin cashback. |
| `src/App.tsx` | Agrega la pestaña **Cashback** al menú lateral. |
| `tests/cashback.test.ts` | Pruebas unitarias sobre decimales, ATA Token-2022 vs SPL clásico, orden de las 7 instrucciones de creación, roles de `PermanentDelegate` y límite de tamaño de transacción (`<= 1232` bytes). |

---

## 2. Instalación, Verificación y Ejecución

Desde la raíz del repositorio (`solana_final_project/`), en la rama `taller-2-cashback`:

```bash
# 1. Instalar dependencias (incluye @solana/spl-token y @solana/spl-token-metadata)
npm --prefix frontend-base install

# 2. Verificar contrato IDL, tipado TypeScript, pruebas unitarias y build de producción
npm --prefix frontend-base run verificar

# 3. Iniciar servidor de desarrollo
npm --prefix frontend-base run dev
```

Abre la URL local que muestre Vite (por defecto `http://localhost:5173/`), conecta **Solflare en Devnet** con la wallet autoridad de tu registro (`Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG` para `Cafe WayLearn D5`) y ten a mano la **dirección pública de una segunda wallet** como beneficiaria del cashback.

---

## 3. Autoridades, Extensiones y Limitaciones

### Extensiones de Token-2022 configuradas en el mint
1. **`MetadataPointer`:** apunta a la propia cuenta del mint.
2. **`TokenMetadata`:** guarda en el mint el nombre (`Cashback <Negocio>`), símbolo (`CBK`) y `uri` vacío.
3. **`PermanentDelegate`:** designa a la wallet del negocio como delegado permanente del mint.

### Matriz de autoridades
| Rol | Titular | Alcance real |
| :--- | :--- | :--- |
| **Autoridad del registro** | Wallet del negocio | Firma altas, ventas, devoluciones y bajas en el programa Anchor. |
| **Mint authority** | Wallet del negocio | Puede emitir nuevas unidades (`mintToChecked`); la reserva inicial de `1,000,000` **no** fija un suministro máximo. |
| **Freeze authority** | `null` | No se configura congelamiento de cuentas. |
| **Autoridad de la ATA de reserva** | Wallet del negocio | Autoriza las transferencias de cashback hacia las ATAs de clientes. |
| **Permanent delegate** | Wallet del negocio | Puede transferir o quemar tokens desde **cualquier token account** de ese mint **sin firma del cliente**; el cliente no puede revocar esta facultad desde su cuenta. |
| **Autoridad de la ATA del cliente** | Wallet del cliente | Controla normalmente sus tokens recibidos, sujeto a la facultad del delegado permanente. |

### Qué valida la red vs. qué vive en el navegador (Limitaciones)
* **Onchain (Programa del registro + Token-2022):**
  * Valida autoridad del registro, unicidad de `(cliente, sku)` en ventas activas, `monto > 0`, saldo suficiente en la ATA de origen y validez de firmas/delegado permanente.
  * Garantiza **atomicidad** únicamente sobre las instrucciones agrupadas en una misma transacción (`registrar_venta` + ATA idempotente + `TransferChecked`, o `hacer_devolucion` + recuperación): si una falla, ninguna altera el estado.
* **Frontend / Navegador:**
  * El programa del registro **no exige** cashback en todas las ventas: si el campo de recompensa queda vacío (o se llama al programa directamente), la venta se registra sin mover tokens.
  * El `mint` seleccionado y el `porcentaje` viven en `localStorage` bajo `cashback:<wallet>` (borrar `localStorage` o cambiar de navegador pierde esa preferencia, pero no borra el mint ni los saldos en Devnet).
  * La cuenta `Venta` **no guarda** ni la wallet beneficiaria ni el cashback originalmente entregado: la devolución calcula la recuperación con el `mint`, `porcentaje` y `monto` **actuales**, acotada al saldo disponible del cliente. Cambiar el porcentaje o corregir el monto después de la venta no concilia automáticamente tokens ya enviados.
  * El cashback es un token de práctica sin valor monetario ni canje garantizado y no equivale a un reembolso en SOL.

---

## 4. Evidencias Verificadas en Solana Devnet

Todas las operaciones fueron ejecutadas en **Solana Devnet** con Solflare y verificadas posteriormente por RPC (`getAccountInfo`, `getTransaction` y `getTokenAccountsByOwner`), además de `npm run verificar` (`tsc -b`, 13/13 pruebas unitarias, `comprobar:idl` y `vite build`).

### Cuentas y parámetros de la demostración
* **Cluster:** Solana Devnet (`https://api.devnet.solana.com`)
* **Program ID (Registro):** [`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`](https://explorer.solana.com/address/AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF?cluster=devnet)
* **Token Program:** `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` (Token-2022)
* **Negocio / PDA Registro:** `Cafe WayLearn D5` · [`8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`](https://explorer.solana.com/address/8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri?cluster=devnet)
* **Autoridad del negocio (Mint Authority & Permanent Delegate):** `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`
* **Mint Token-2022 creado (`Cashback Cafe WayLearn D5` · `CBK`, 2 decimales, `freezeAuthority: null`):** [`4edSEVfJfGQ1h5WEeZzieVSLFigZqVyRapyTzyHN5DUC`](https://explorer.solana.com/address/4edSEVfJfGQ1h5WEeZzieVSLFigZqVyRapyTzyHN5DUC?cluster=devnet)
  * Extensiones verificadas onchain: `metadataPointer`, `permanentDelegate`, `tokenMetadata` (`uri: ""`).
  * Suministro total: `100,000,000` unidades base (`1,000,000 CBK`).
* **ATA de reserva del negocio:** [`2emEQnNXgEfwkE5QoFW45Z6BHd9b9sAnTjYNiHyrs3Ng`](https://explorer.solana.com/address/2emEQnNXgEfwkE5QoFW45Z6BHd9b9sAnTjYNiHyrs3Ng?cluster=devnet)
* **Wallet beneficiaria (cliente):** `3UpdhZyDqHiyevv1YaZN7ed8nqSvWBatQNnm9zLLQLNW`
* **ATA beneficiaria (Token-2022):** [`Dt7ZkGxNNYYbz9pKr8MwtMRuU9GZmLoknH3QNCA27TuK`](https://explorer.solana.com/address/Dt7ZkGxNNYYbz9pKr8MwtMRuU9GZmLoknH3QNCA27TuK?cluster=devnet)

### Recorrido completo de 7 pasos (transacciones y saldos comprobados)

| Paso | Operación | Resultado verificado en Devnet | Tipo de verificación / Firma en Explorer |
| :--- | :--- | :--- | :--- |
| **1 y 2** | Crear token `CBK` y reserva inicial (`5 %`) | Mint con 2 decimales, `MetadataPointer`, `TokenMetadata`, `PermanentDelegate`, `freezeAuthority: null` y emisión de `1,000,000 CBK` a la ATA de reserva (7 instrucciones en 1 TX). | [`3rcvLev3KJFF2hT4RiyGULUakWo4...`](https://explorer.solana.com/tx/3rcvLev3KJFF2hT4RiyGULUakWo4Q2tkbKM5aGqqUX37Ec7Wu5m25Ut1P9vSukWwk82uv5vku3KmhJL4HkhATKAQ?cluster=devnet) |
| **3** | Venta con cashback (`Cliente #2` Ana, `SKU: CBK01`, `monto: 45`, `5 %`) | 1 TX atómica (`RegistrarVenta` + creación idempotente de ATA + `TransferChecked`): reserva pasa a `999,997.75 CBK` (`-2.25`) y beneficiaria recibe `2.25 CBK` (`225` unidades base). Solo firmó el negocio. | [`MsbbQqXsghYHgtKRPP5R1SAoS2CG...`](https://explorer.solana.com/tx/MsbbQqXsghYHgtKRPP5R1SAoS2CGtv89zVCeKyfi7vndpjniYVe7Lg64Cac4nb6bokaPrCd9rdXfPFXLpUm2k56?cluster=devnet) |
| **4** | Consultar saldo de la wallet beneficiaria desde Cashback | `2.25 CBK` (`225` unidades base) en ATA `Dt7ZkGxNNYYbz9pKr8MwtMRuU9GZmLoknH3QNCA27TuK`, sin solicitar firma. | Lectura RPC sin firma (`getTokenAccountsByOwner`) + UI |
| **5** | Repetir venta activa con mismo `Cliente #2` y `SKU: CBK01` | Rechazada con mensaje: *"Esa cuenta ya existe. El mismo cliente solo puede tener una venta activa por SKU."* Saldos intactos (`beneficiaria: 2.25 CBK`, `reserva: 999,997.75 CBK`). | Rechazo en simulación / preflight (sin TX onchain) |
| **6** | Devolución con recuperación (`Cliente #2`, `SKU: CBK01`, `5 %`) | 1 TX atómica (`HacerDevolucion` + `TransferChecked` inverso vía `PermanentDelegate`): cierra la cuenta `Venta`, recupera `2.25 CBK` **sin firma del cliente** (`client_signed: false`), beneficiaria vuelve a `0 CBK` y reserva vuelve a `1,000,000 CBK`. | [`2vTUmCg1V4EAQHwwhzxrpa1ySoMt...`](https://explorer.solana.com/tx/2vTUmCg1V4EAQHwwhzxrpa1ySoMtXQe25UBua5VSgzfAAYGkGxsDripP7mtJNe11wyi8nEuZ1mwsBzQ6P4xRuBSz?cluster=devnet) |
| **7** | Venta sin cashback (`Cliente #2`, `SKU: CBK02`, `monto: 10`, recompensa vacía) | Solo ejecuta `RegistrarVenta` (sin instrucciones de Token-2022). Saldos sin cambio (`beneficiaria: 0 CBK`, `reserva: 1,000,000 CBK`). | [`4Fb8cWrF8m5fJQcwf23TR3X394kJ...`](https://explorer.solana.com/tx/4Fb8cWrF8m5fJQcwf23TR3X394kJavG1kg6znoHh69hW4NfuTHH3jRLcw46p1Bsjw365X7bmDYpNs9YxXvV99RKS?cluster=devnet) |

### Verificación rápida reproducible por RPC
Se incluye un script de solo lectura sin credenciales para volver a comprobar el estado actual del mint y los saldos en Devnet:

```bash
python3 scripts/verificar_cashback_devnet.py --mint 4edSEVfJfGQ1h5WEeZzieVSLFigZqVyRapyTzyHN5DUC
```
