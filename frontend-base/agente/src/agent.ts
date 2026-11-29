import "dotenv/config";
import * as readline from "readline";
import { Keypair } from "@solana/web3.js";
import { ChatOpenAI } from "@langchain/openai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { HumanMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import { MemorySaver } from "@langchain/langgraph";
import {
  SolanaAgentKit,
  createLangchainTools,
  KeypairWallet,
} from "solana-agent-kit";
import RegistroVentasPlugin from "./plugins/registro-ventas";

const llm = new ChatOpenAI({
  model: process.env.LLM_MODEL || "qwen2.5-7b-instruct",
  configuration: {
    baseURL: process.env.LLM_BASE_URL || "http://localhost:1234/v1",
    apiKey: process.env.LLM_API_KEY || "lm-studio",
  },
  temperature: 0,
});

const wallet = new KeypairWallet(Keypair.generate(), process.env.RPC_URL!);
const solanaAgent = new SolanaAgentKit(wallet, process.env.RPC_URL!, {}).use(
  RegistroVentasPlugin
);
// Adapta las herramientas creadas por solana-agent-kit (@langchain/core 0.3)
// al @langchain/core actual para conservar ToolMessage.tool_call_id al serializar.
const tools = createLangchainTools(solanaAgent, solanaAgent.actions).map(
  (t: any) =>
    tool(async (input: any) => t.func(input), {
      name: t.name,
      description: t.description,
      schema: t.schema,
    })
);

const agent = createReactAgent({
  llm,
  tools: tools as any,
  checkpointSaver: new MemorySaver(),
  messageModifier: `Eres el asistente del negocio "${process.env.NEGOCIO}".
Para responder preguntas sobre su estado actual, solicita la herramienta
REGISTRO_RESUMEN_NEGOCIO y utiliza los datos que devuelva.
No inventes cuentas, importes ni resultados. Si la herramienta falla o indica
que el registro no existe, comunícalo sin presentar un resumen como válido.
Los totales corresponden a ventas activas, no a ventas históricas ni a SOL.
mejor_cliente utiliza compras como número de ventas activas. Si hay empate,
indica que el resultado no demuestra un ganador único. Si todas las compras
son cero, di que todavía no hay un cliente destacado por ventas activas.
Responde en español y menciona la dirección del registro cuando corresponda.`,
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: ">>>> Tú: ",
});

console.log(
  `Agente de "${process.env.NEGOCIO}" listo. Escribe 'exit' para salir.`
);
rl.prompt();

for await (const input of rl) {
  if (input.toLowerCase() === "exit") break;

  try {
    const respuesta = await agent.invoke(
      { messages: [new HumanMessage(input)] },
      // @langchain/core@1.5.1 omite dist/runnables/index.d.ts (solo incluye .d.cts),
      // impidiendo resolver RunnableConfig.configurable bajo moduleResolution: "bundler".
      { configurable: { thread_id: "sesion-1" } } as any
    );

    const ultimo = respuesta.messages[respuesta.messages.length - 1];
    console.log(`\nAgente: ${ultimo.content}\n`);
  } catch (error) {
    console.error("Error:", error);
  }

  rl.prompt();
}

rl.close();
