import { address, createNoopSigner } from '@solana/kit';
import { Connection, PublicKey, Transaction } from '@solana/web3.js';
import {
  getRegistrarVentaInstruction,
  getRegistroDecoder,
  getClienteDecoder,
  REGISTRO_PROGRAM_ADDRESS,
  REGISTRO_DISCRIMINATOR,
  CLIENTE_DISCRIMINATOR,
} from '../clients/js/src/generated';
import { cadena } from '../src/solana/pdas';
import { aWeb3 } from '../src/solana/tx';
import { comprobarPrograma } from '../src/solana/seguridad';
import { negocioValido, idValido } from '../src/solana/validaciones';

export const oferta = { sku: 'CAF01', descripcion: 'Café de la casa', monto: 50 };
export class Problema extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function clave(s: unknown) {
  if (typeof s !== 'string') throw new Problema(400, 'Se requiere account en base58.');
  try {
    const p = new PublicKey(s);
    if (p.toBase58() !== s) throw Error();
    return p;
  } catch {
    throw new Problema(400, 'Dirección pública inválida.');
  }
}
export function configuracion() {
  if (!process.env.BLINK_OWNER?.trim())
    throw Error('Completa BLINK_OWNER con la dirección pública del negocio.');
  const owner = clave(process.env.BLINK_OWNER.trim());
  const negocio = negocioValido(process.env.BLINK_NEGOCIO ?? '');
  const id = idValido(Number(process.env.BLINK_CLIENTE));
  const origen = new URL(process.env.BLINK_ORIGEN ?? 'http://localhost:5173').origin;
  return { owner, negocio, id, origen };
}
type Config = ReturnType<typeof configuracion>;
export function metadata(c: Config) {
  return {
    type: 'action',
    title: 'Venta rápida · ' + c.negocio,
    icon: c.origen + '/cafe.svg',
    label: 'Registrar café',
    description: `Devnet · Cliente #${c.id} · ${oferta.descripcion} (${oferta.sku}) · Importe ${oferta.monto} unidades. Registra una venta; no cobra SOL. Firma la wallet del negocio.`,
  };
}
// El noop signer describe el rol del owner. No tiene claves y no firma.
export function instruccion(c: Config) {
  const owner = createNoopSigner(address(c.owner.toBase58()));
  const p = cadena(c.negocio, owner.address, c.id, oferta.sku);
  return {
    p,
    ix: aWeb3(getRegistrarVentaInstruction({ owner, ...p, idCliente: c.id, ...oferta })),
  };
}
export async function preparar(c: Config, cuenta: unknown, rpc: Connection) {
  const firmante = clave(cuenta);
  if (!firmante.equals(c.owner))
    throw new Problema(403, 'Esta venta la firma la wallet del negocio.');
  await comprobarPrograma(rpc);
  return prepararVerificada(c, rpc);
}

// El servidor HTTP solo llama a preparar(), que verifica la wallet y el programa primero.
export async function prepararVerificada(
  c: Config,
  rpc: Pick<Connection, 'getMultipleAccountsInfo' | 'getLatestBlockhash'>,
) {
  const firmante = c.owner;
  const { p, ix } = instruccion(c);
  const [r, cl, v] = await rpc.getMultipleAccountsInfo(
    [p.registro, p.cliente, p.venta].map((k) => new PublicKey(k)),
    'confirmed',
  );
  if (!r || !cl) throw new Problema(404, 'Crea el negocio y el cliente indicados en la app.');
  // AccountInfo.owner identifica al programa. Registro.owner identifica al comercio.
  const programa = new PublicKey(REGISTRO_PROGRAM_ADDRESS);
  if (
    !r.owner.equals(programa) ||
    !cl.owner.equals(programa) ||
    !r.data.subarray(0, 8).equals(Buffer.from(REGISTRO_DISCRIMINATOR)) ||
    !cl.data.subarray(0, 8).equals(Buffer.from(CLIENTE_DISCRIMINATOR))
  )
    throw new Problema(409, 'Las cuentas no corresponden al programa y tipo esperados.');
  const reg = getRegistroDecoder().decode(r.data),
    cliente = getClienteDecoder().decode(cl.data);
  if (
    reg.owner !== c.owner.toBase58() ||
    reg.nombreNegocio !== c.negocio ||
    !reg.clientes.includes(p.cliente) ||
    cliente.idCliente !== c.id
  )
    throw new Problema(409, 'El registro y el cliente no coinciden con la tarjeta.');
  if (v)
    throw new Problema(
      409,
      'Este cliente ya tiene una venta activa con el SKU ' + oferta.sku + '.',
    );
  if (cliente.historial.length >= 10)
    throw new Problema(409, 'El historial de este cliente está lleno.');
  // El mismo cliente + el mismo SKU siempre derivan la misma PDA de Venta.
  // La comprobación anterior mejora el mensaje; Anchor vuelve a validar al ejecutar.
  const vigencia = await rpc.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: firmante, ...vigencia }).add(ix);
  return {
    type: 'transaction',
    transaction: tx
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString('base64'),
    message: 'Registrar café en Devnet: el importe es un dato, no un pago.',
  };
}
