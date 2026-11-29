import { z } from "zod";
import { resumenNegocio } from "../tools/resumenNegocio";

type AgentAction = {
  name: string;
  description: string;
  similes: string[];
  examples: any[];
  schema: any;
  handler: (agent: any, input: any) => Promise<any>;
};

const ResumenNegocioAction: AgentAction = {
  name: "REGISTRO_RESUMEN_NEGOCIO",
  description:
    "Consulta el estado actual del negocio en Solana: clientes, ventas activas, " +
    "suma de sus montos y cliente con más ventas activas. " +
    "Úsala para responder preguntas sobre el negocio configurado. " +
    "Sus totales no representan ventas históricas ni saldos de una wallet.",
  similes: [
    "resumen del negocio",
    "mis clientes",
    "ventas activas",
    "cliente con más ventas activas",
  ],
  examples: [
    [
      {
        input: {},
        output: { status: "success", result: { existe: true, total_clientes: 2 } },
        explanation: "Fragmento ilustrativo del resumen del negocio configurado.",
      },
    ],
  ],
  schema: z.object({
    detalle: z
      .boolean()
      .optional()
      .describe("Incluir detalle de clientes y ventas activas"),
  }),
  handler: async (agent: any) => {
    try {
      return { status: "success", result: await resumenNegocio(agent) };
    } catch (e) {
      return { status: "error", message: (e as Error).message };
    }
  },
};

export default ResumenNegocioAction;
