# Plan de Trabajo - Proyecto Final Solana Engineering Track (Advanced)

- [x] **Fase 1: Preparación del Código del Programa y Mejora Funcional**
  - [x] Implementar la instrucción `eliminar_cliente` (baja de cliente del Día 5).
  - [x] Definir la mejora funcional adicional (validación onchain de `monto > 0` en `registrar_venta` y `cambiar_monto`).
  - [x] Validar los contextos de cuentas y restricciones en Rust (`has_one`, `close`, `seeds`, `bump`, `require!`).
- [x] **Fase 2: Compilación y Despliegue en Solana Playground**
  - [x] Abrir el código en [Solana Playground](https://beta.solpg.io/).
  - [x] Compilar (Build) y Desplegar (Deploy) en Solana Devnet.
  - [x] Exportar el archivo `idl.json` y copiar el `Program ID` (`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`).
- [x] **Fase 3: Configuración y Generación del Cliente Frontend**
  - [x] Configurar el `idl.json` y el Program ID en el proyecto frontend.
  - [x] Ejecutar la generación con Codama (`npm run cliente` y `npm run comprobar:idl`).
  - [x] Integrar las acciones en `src/solana/acciones.ts` y componentes de UI en `src/components/Registro.tsx` (incluyendo `eliminar_cliente`).
- [x] **Fase 4: Pruebas y Evidencias en Devnet**
  - [x] Ejecutar el flujo completo conectando Solflare en Devnet.
  - [x] Registrar firmas de transacciones exitosas (crear registro, crear cliente, registrar venta, baja/devolución y baja de cliente).
  - [x] Ejecutar y documentar los casos de rechazo (falta de autoridad, precondiciones de baja con ventas activas, monto = 0).
- [ ] **Fase 5: Documentación (README), Demo y Entrega**
  - [x] Redactar el `README.md` completo según los criterios de acreditación.
  - [x] Grabar el video demo (60-90 segundos) en local/Codespaces mostrando la wallet y la UI.
  - [ ] Completar el formulario de entrega en Airtable.

---

# Taller 1: Solana Agent · Asistente de consulta para el registro de ventas

- [x] **Paso 1: Verificar proyecto base y cliente Codama**
  - [x] Confirmar `npm run comprobar:idl` en `frontend-base/`.
  - [x] Validar versión de Node.js (`v22.23.3`) y estructura de `pdas.ts` + cliente generado.
- [x] **Paso 2: Crear espacio del agente (`frontend-base/agente/`)**
  - [x] Configurar `package.json`, `tsconfig.json`, `.gitignore` y `.env.example`.
  - [x] Implementar `tools/resumenNegocio.ts`, `actions/resumenNegocio.ts` y plugin `index.ts`.
  - [x] Implementar `src/agent.ts` y `src/prueba.ts`.
- [x] **Paso 3: Instalar dependencias y validar TypeScript**
  - [x] Ejecutar `npm install` dentro de `frontend-base/agente/`.
  - [x] Verificar compilación con `npx tsc -p .`.
- [x] **Paso 4: Prueba directa de lectura en Devnet (sin IA)**
  - [x] Configurar `agente/.env` con `RPC_URL`, `NEGOCIO` y `OWNER`.
  - [x] Ejecutar `npx tsx src/prueba.ts` y contrastar el JSON con el estado real en Devnet.
  - [x] Comprobar el caso sin registro (`existe: false`).
- [x] **Paso 5: Conectar API LLM compatible y probar el asistente**
  - [x] Configurar `LLM_BASE_URL`, `LLM_MODEL` y `LLM_API_KEY` en `agente/.env`.
  - [x] Ejecutar `npm start` y contrastar las respuestas de la IA con la prueba directa (incluyendo caso sin registro).
- [x] **Paso 6: Documentación y evidencias del taller**
  - [x] Crear `frontend-base/agente/README.md` con guía reproducible y resultados comprobados.
  - [x] Verificar que `.env` y credenciales queden fuera de Git.

---

# Taller 4: cNFTs con Bubblegum V2 · Reconocimientos comprimidos

- [x] **Paso 1: Preparar rama `taller-4-reconocimientos-cnft` desde `main`**
  - [x] Crear rama independiente `taller-4-reconocimientos-cnft` desde `main`.
  - [x] Comprobar existencia de `frontend-base/.env` (pendiente configurar Helius Devnet DAS).
- [x] **Paso 2: Instalar dependencias Bubblegum V2 + Core + DAS + Umi**
  - [x] Instalar `@metaplex-foundation/mpl-bubblegum`, `@metaplex-foundation/mpl-core`, `@metaplex-foundation/digital-asset-standard-api`, `@metaplex-foundation/umi`, `@metaplex-foundation/umi-bundle-defaults` y `@metaplex-foundation/umi-web3js-adapters`.
- [x] **Paso 3: Crear metadata pública y módulos cNFT**
  - [x] Crear `metadata/reconocimiento.json`.
  - [x] Implementar `src/solana/certificados.ts`, `src/solana/certificadoCnft.ts` y `src/solana/reconocimientosCnft.ts`.
- [x] **Paso 4: Integrar UI de Reconocimientos cNFT**
  - [x] Crear `src/components/CertificadosCnft.tsx`.
  - [x] Actualizar `src/components/Registro.tsx` (conservando `eliminar_cliente` y el flujo sin cNFT).
  - [x] Actualizar `src/App.tsx` añadiendo la vista `Reconocimientos cNFT`.
- [x] **Paso 5: Pruebas unitarias y verificación (`npm run verificar`)**
  - [x] Añadir pruebas unitarias en `tests/certificados-cnft.test.ts` (límite 32 bytes del nombre cNFT, plugin `BubblegumV2`, 1 solo firmante en TX atómica y límite 1232 bytes).
  - [x] Ejecutar `npm run verificar` (`tsc -b`, `test`, `comprobar:idl`, `vite build`) sin errores.
- [ ] **Paso 6: Configurar Helius DAS, recorrido Devnet, `getAsset`, comparación de costos y publicación**
  - [ ] Configurar `VITE_SOLANA_RPC_URL` con Helius Devnet en `frontend-base/.env` (excluido de Git).
  - [ ] Ejecutar el recorrido completo en Devnet (validar/crear árbol público, crear colección `BubblegumV2`, venta + cNFT en 1 TX, consulta DAS `getAssetsByGroup` + `getAsset`, compra sin emitir, hito 3, devolución + recompra sin duplicar, emisión de pendiente con medición de costo SOL).
  - [ ] Documentar evidencias y comparación cuantitativa vs Core (`0.00418716 SOL`) en `frontend-base/docs/TALLER-4-CNFT.md`, hacer commit y push en `taller-4-reconocimientos-cnft`.
