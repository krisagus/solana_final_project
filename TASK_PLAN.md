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

# Taller 5: Solana Actions y Blinks · Venta rápida

- [x] **Paso 1: Preparar rama `taller-5-blinks` y verificar base**
  - [x] Crear rama independiente `taller-5-blinks` desde `main`.
  - [x] Comprobar Node `v22.23.3` y coherencia del IDL (`npm run comprobar:idl`).
- [x] **Paso 2: Implementar backend de la Action y configuración**
  - [x] Crear `frontend-base/taller-blinks/action.ts`, `servidor.ts` y `tsconfig.json`.
  - [x] Configurar scripts `blink:api` y `blink:verificar` en `package.json`, proxy CORS en `vite.config.ts` e icono `public/cafe.svg`.
  - [x] Crear `.env.blink.example` (versionado) y `.env.blink.local` (ignorado por Git).
- [x] **Paso 3: Implementar tarjeta Blink y pruebas automatizadas**
  - [x] Crear `frontend-base/src/components/VentaRapida.tsx` y enlazar `/venta-rapida` en `main.tsx` y `App.tsx`.
  - [x] Crear `frontend-base/tests/blink.test.ts` y validar `npm run blink:verificar`.
- [x] **Paso 4: Comprobar API HTTP (GET, OPTIONS y POST)**
  - [x] Arrancar `blink:api` (`127.0.0.1:8787`) y Vite (`http://localhost:5174`).
  - [x] Verificar `GET /actions.json` (200), `GET /api/actions/venta-rapida` (200), `OPTIONS` (204 + CORS/headers), `POST` inválido (400) y wallet ajena (403).
- [x] **Paso 5: Firmar y verificar el antes y el después en Devnet**
  - [x] Cancelar el primer intento y confirmar que Cliente `#2` (Ana) no cambia (`compras: 1`).
  - [x] Aprobar en Solflare (`CAF01`, 50 unidades), verificar firma en Explorer Devnet (`5MDwmq4U...`, `err: null`) e incremento `1 -> 2` en el Registro.
  - [x] Comprobar rechazos `409` (SKU duplicado) y `403` (wallet ajena) sin cambio de estado.
- [x] **Paso 6: Documentación, limpieza y publicación en GitHub**
  - [x] Crear `frontend-base/docs/TALLER-5-BLINKS.md` con guía reproducible y evidencias reales de Devnet.
  - [x] Confirmar que `.env.blink.local` y `.env` están excluidos de Git, hacer commit y `git push -u origin taller-5-blinks`.
