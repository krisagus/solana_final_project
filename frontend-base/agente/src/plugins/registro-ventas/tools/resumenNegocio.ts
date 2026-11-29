import { address, createSolanaRpc } from "@solana/kit";
import { SolanaAgentKit } from "solana-agent-kit";
import {
  fetchMaybeRegistro,
  fetchAllCliente,
  fetchAllVenta,
} from "../../../../../clients/js/src/generated";
import { pdaRegistro } from "../../../../../src/solana/pdas";

export async function resumenNegocio(agent: SolanaAgentKit) {
  const negocio = process.env.NEGOCIO?.trim();
  const owner = process.env.OWNER?.trim();

  if (!negocio || !owner) {
    throw new Error(
      "Faltan las variables de entorno NEGOCIO y/o OWNER en agente/.env"
    );
  }

  const rpc = createSolanaRpc(agent.connection.rpcEndpoint);

  const direccion = pdaRegistro(negocio, address(owner));
  const registro = await fetchMaybeRegistro(rpc, direccion);

  if (!registro.exists) {
    return {
      existe: false,
      motivo: `No existe el registro "${negocio}" para la autoridad ${owner}`,
    };
  }

  const cuentasCliente =
    registro.data.clientes.length > 0
      ? await fetchAllCliente(rpc, registro.data.clientes)
      : [];

  const clientes = await Promise.all(
    cuentasCliente.map(async (c) => {
      const ventas =
        c.data.historial.length > 0
          ? await fetchAllVenta(rpc, c.data.historial)
          : [];

      return {
        id: c.data.idCliente,
        nombre: c.data.nombre,
        compras: c.data.compras,
        direccion: c.address,
        ventas: ventas.map((v) => ({
          sku: v.data.sku,
          descripcion: v.data.descripcion,
          monto: v.data.monto,
        })),
      };
    })
  );

  const ventas = clientes.flatMap((c) => c.ventas);
  const mejor = [...clientes].sort((a, b) => b.compras - a.compras)[0];

  return {
    existe: true,
    negocio: registro.data.nombreNegocio,
    direccion,
    total_clientes: clientes.length,
    total_ventas_activas: ventas.length,
    monto_total: ventas.reduce((suma, v) => suma + v.monto, 0),
    mejor_cliente: mejor
      ? { id: mejor.id, nombre: mejor.nombre, compras: mejor.compras }
      : null,
    clientes,
  };
}
