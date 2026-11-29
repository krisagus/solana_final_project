# Agente de Consulta · Registro de Ventas en Solana (Taller 1)

Asistente conversacional de **solo lectura** construido con `solana-agent-kit`, `@langchain/langgraph`, `@langchain/openai` y el cliente TypeScript generado por **Codama** en `frontend-base/clients/js/src/generated/`.

Consulta en vivo las cuentas PDA (`Registro`, `Cliente` y `Venta`) del programa desplegado en **Solana Devnet** (`AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`) y responde preguntas en español sin inventar datos, saldos ni cuentas.

---

## 1. Alcance y Seguridad

* **Solo lectura:** El agente únicamente ejecuta lecturas RPC (`fetchMaybeRegistro`, `fetchAllCliente`, `fetchAllVenta`). No firma ni envía transacciones onchain.
* **Wallet efímera:** Utiliza `Keypair.generate()` en memoria solo para inicializar `SolanaAgentKit`; no requiere fondos ni clave privada real.
* **Protección de credenciales:** El archivo `.env` está excluido en `.gitignore` (en la raíz del repositorio, en `frontend-base/` y en `frontend-base/agente/`). Nunca subas API keys ni claves privadas a Git.

---

## 2. Estructura del Módulo

```text
frontend-base/agente/
├── .env.example                                  # Plantilla de variables de entorno
├── .gitignore                                    # Excluye node_modules/ y .env
├── package.json                                  # Scripts: start, prueba, typecheck
├── tsconfig.json                                 # Configuración TypeScript (noEmit)
└── src/
    ├── agent.ts                                  # Asistente interactivo (LangGraph + LLM)
    ├── prueba.ts                                 # Lectura directa en Devnet sin IA
    └── plugins/
        └── registro-ventas/
            ├── index.ts                          # Plugin de SolanaAgentKit
            ├── tools/
            │   └── resumenNegocio.ts             # Derivación PDA + lectura RPC onchain
            └── actions/
                └── resumenNegocio.ts             # Acción REGISTRO_RESUMEN_NEGOCIO (schema Zod)
```

---

## 3. Guía Reproducible de Ejecución

### Prerrequisitos
* **Node.js `v22.x`** (`>= 22.12.0 < 25`).
* Cliente Codama coherente en `frontend-base/`.
* Proveedor LLM compatible con OpenAI Chat Completions + Tool Calling (p. ej. Gemini API vía endpoint compatible con OpenAI, LM Studio, Groq u OpenRouter).

### Paso 1: Verificar contrato IDL y cliente generado
Desde la raíz del proyecto (`solana_final_project/`):

```bash
npm --prefix frontend-base run comprobar:idl
```

Salida esperada:
```text
Contrato coherente: IDL, Program ID y cliente generado.
```

### Paso 2: Instalar dependencias y validar TypeScript
```bash
npm --prefix frontend-base/agente install
npm --prefix frontend-base/agente run typecheck
```

### Paso 3: Configurar variables de entorno
Crea `frontend-base/agente/.env` a partir de `.env.example`:

```bash
cp frontend-base/agente/.env.example frontend-base/agente/.env
```

Completa los valores reales en `frontend-base/agente/.env`:
* `RPC_URL`: `https://api.devnet.solana.com`
* `NEGOCIO`: nombre exacto del registro creado onchain (respetando mayúsculas y espacios, p. ej. `Cafe WayLearn D5`).
* `OWNER`: dirección pública base58 de la wallet autoridad del registro (no es el Program ID ni la PDA).
* `LLM_BASE_URL`, `LLM_MODEL` y `LLM_API_KEY`: credenciales de tu proveedor LLM (por ejemplo `https://generativelanguage.googleapis.com/v1beta/openai/` y `gemini-2.5-flash`).

### Paso 4: Prueba directa de lectura en Devnet (sin IA)
```bash
# Negocio existente configurado en .env
npm --prefix frontend-base/agente run prueba

# Caso sin registro (sobrescribiendo NEGOCIO solo para esta ejecución)
NEGOCIO="Negocio Inexistente" npm --prefix frontend-base/agente run prueba
```

### Paso 5: Probar el asistente conversacional con IA
```bash
# Sesión interactiva con el negocio configurado en .env
npm --prefix frontend-base/agente start

# Caso sin registro
NEGOCIO="Negocio Inexistente" npm --prefix frontend-base/agente start
```

Escribe tus preguntas en consola y escribe `exit` para salir.

---

## 4. Resultados Comprobados en Devnet

### Datos onchain consultados
* **Cluster:** Solana Devnet
* **Program ID:** `AFAyoCUgudQWLQAZCn5fSFHKpBqYYubfEV3ZZvUx1dvF`
* **Negocio:** `Cafe WayLearn D5`
* **Autoridad (`OWNER`):** `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG`
* **PDA del Registro:** `8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`

### A. Prueba directa (`npm run prueba`) — Negocio existente
```json
{
  "existe": true,
  "negocio": "Cafe WayLearn D5",
  "direccion": "8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri",
  "total_clientes": 1,
  "total_ventas_activas": 0,
  "monto_total": 0,
  "mejor_cliente": {
    "id": 2,
    "nombre": "Ana",
    "compras": 0
  },
  "clientes": [
    {
      "id": 2,
      "nombre": "Ana",
      "compras": 0,
      "direccion": "BoRr7c8JedBxjciTfuLZ8PBJhkKgK9Sb5fkzEQMCyjnm",
      "ventas": []
    }
  ]
}
```
> Coincide con el estado final de Devnet documentado en `README.md`: tras dar de baja la venta `CAF01` y eliminar al Cliente #1 (*Luis*), permanece únicamente el Cliente #2 (*Ana*) con `0` ventas activas.

### B. Prueba directa (`npm run prueba`) — Caso sin registro (`existe: false`)
```json
{
  "existe": false,
  "motivo": "No existe el registro \"Negocio Inexistente\" para la autoridad Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG"
}
```

### C. Prueba conversacional (`npm start` con `gemini-2.5-flash`)
1. **Resumen del negocio real (`Cafe WayLearn D5`):**
   * Reportó la dirección `8ja2i1wfJomwRKVper4PY4Qcz45uutQABSJ9RgXUwMri`, `1` cliente, `0` ventas activas y monto total de ventas activas `0`.
2. **Pregunta `¿Quién es el mejor cliente del negocio?`:**
   * Aplicó correctamente la regla de `compras === 0` e informó que *todavía no hay un cliente destacado por ventas activas* (sin coronar erróneamente a Ana).
3. **Caso sin registro (`NEGOCIO="Negocio Inexistente"`):**
   * Comunicó que no existe el registro `"Negocio Inexistente"` para la autoridad `Cg92r9XbPtmreFy37whsCcy6ek5fCoM6bEqAygQvZERG` y se abstuvo de inventar clientes o importes.

---

## 5. Notas Técnicas y Compatibilidad

1. **Esquema no vacío en `REGISTRO_RESUMEN_NEGOCIO` (`src/plugins/registro-ventas/actions/resumenNegocio.ts`):** Se incluyó la propiedad opcional `detalle` en el schema Zod (`z.object({ detalle: z.boolean().optional().describe(...) })`) para evitar errores de validación en proveedores estrictos con schemas vacíos como Gemini API.
2. **Puente de versión `@langchain/core` (`src/agent.ts`):** `solana-agent-kit@2.0.10` incluye internamente `@langchain/core@0.3.80`, mientras que `@langchain/langgraph` y `@langchain/openai` utilizan `@langchain/core@1.5.1`. Envolver cada herramienta devuelta por `createLangchainTools` con `tool(...)` del workspace garantiza que el `ToolMessage` conserve `tool_call_id` al serializarse hacia el LLM.
3. **Validación TypeScript (`src/agent.ts`):** `@langchain/core@1.5.1` omite `dist/runnables/index.d.ts` (solo incluye `.d.cts`), por lo que la configuración de hilo `{ configurable: { thread_id: "sesion-1" } }` se tipa explícitamente para que `tsc -p .` compile con 0 errores bajo `moduleResolution: "bundler"`.
