import { PublicKey, Transaction, type Connection, type Keypair, type TransactionInstruction } from '@solana/web3.js';
import { address, createNoopSigner } from '@solana/kit';
import { getRegistrarVentaInstruction, fetchMaybeCliente } from '../../clients/js/src/generated';
import { cadena, pdaCliente, pdaRegistro } from './pdas';
import { ENDPOINT, rpc } from './conexion';
import { aWeb3, confirmarEnvio, type WalletFirma, type OpcionesEnvio } from './tx';
import { comprobarDevnet, comprobarPrograma } from './seguridad';
import { negocioValido, idValido, skuValido, descripcionValida, montoValido } from './validaciones';
import { HITOS, hitoAlcanzado, uriMetadata, yaEmitido } from './certificados';
import { crearUmi, ixsCertificado, ixsColeccion, leerEmitidos } from './certificadoCore';

/*
RECONOCIMIENTOS — operaciones con firma

Une las instrucciones de Metaplex Core (certificadoCore.ts) con las del programa
del registro. Si una venta lleva al cliente a un hito, la venta y el certificado
van en UNA transaccion: si una falla, ninguna se aplica.
*/

export type ConfigReconocimientos = { coleccion: string; uri: string };

const umi = crearUmi(ENDPOINT);

// Configuracion por wallet en el navegador; localStorage puede no estar disponible.
const clave = (wallet: string) => 'reconocimientos:' + wallet;
export function leerConfig(wallet: string): ConfigReconocimientos | null {
  try { const valor = localStorage.getItem(clave(wallet)); return valor ? JSON.parse(valor) : null; } catch { return null; }
}
export function guardarConfig(wallet: string, config: ConfigReconocimientos | null) {
  try { if (config) localStorage.setItem(clave(wallet), JSON.stringify(config)); else localStorage.removeItem(clave(wallet)); } catch { /* sin almacenamiento */ }
}

function publica(valor: string, etiqueta: string): PublicKey {
  try { return new PublicKey(valor.trim()); } catch { throw new Error(etiqueta + ' no es una dirección válida de Solana.'); }
}

async function enviarTx(ixs: TransactionInstruction[], wallet: WalletFirma, connection: Connection, opciones: OpcionesEnvio = {}, firmantes: Keypair[] = []) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: wallet.publicKey, blockhash, lastValidBlockHeight }).add(...ixs);
  opciones.onEstado?.('firma');
  const firma = await wallet.sendTransaction(tx, connection, { signers: firmantes, preflightCommitment: 'confirmed' });
  opciones.onEstado?.('confirmacion');
  return confirmarEnvio(connection, { signature: firma, blockhash, lastValidBlockHeight });
}

export const leerCertificados = (coleccion: string) => leerEmitidos(umi, coleccion);

/** Crea la coleccion "Reconocimientos <negocio>" (una vez). */
export async function crearColeccion(wallet: WalletFirma, connection: Connection, nombreNegocio: string, uri: string, opciones?: OpcionesEnvio) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  await comprobarDevnet(connection);
  uri = uriMetadata(uri);
  const c = ixsColeccion(umi, wallet.publicKey, 'Reconocimientos ' + negocioValido(nombreNegocio), uri);
  const firma = await enviarTx(c.ixs, wallet, connection, opciones, [c.firmante]);
  return { firma, coleccion: c.direccion, uri };
}

/** Emite un certificado pendiente (cliente que ya alcanzo el hito). Devuelve tambien su costo en SOL. */
export async function emitirCertificado(
  wallet: WalletFirma, connection: Connection, config: ConfigReconocimientos,
  nombreNegocio: string, idCliente: number, hito: number, destino: string, opciones?: OpcionesEnvio,
) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  nombreNegocio = negocioValido(nombreNegocio); idCliente = idValido(idCliente);
  const cliente = publica(destino, 'La wallet del cliente');
  await comprobarPrograma(connection);

  const registro = pdaRegistro(nombreNegocio, address(wallet.publicKey.toBase58()));
  const cuenta = await fetchMaybeCliente(rpc, pdaCliente(registro, idCliente));
  if (!cuenta.exists) throw new Error('El cliente no existe en este registro.');
  if (cuenta.data.compras < hito) throw new Error(`El cliente tiene ${cuenta.data.compras} compras; el reconocimiento requiere ${hito}.`);
  if (yaEmitido(registro, idCliente, hito, await leerCertificados(config.coleccion))) throw new Error('Este cliente ya tiene ese reconocimiento.');

  const cert = ixsCertificado(umi, wallet.publicKey, config.coleccion, cliente,
    { hito, idCliente, nombreCliente: cuenta.data.nombre, registro, negocio: nombreNegocio }, config.uri);
  const antes = await connection.getBalance(wallet.publicKey, 'confirmed');
  const firma = await enviarTx(cert.ixs, wallet, connection, opciones, [cert.firmante]);
  const despues = await connection.getBalance(wallet.publicKey, 'confirmed').catch(() => null);
  return { firma, certificado: cert.direccion, costoSol: despues === null ? null : (antes - despues) / 1e9 };
}

/*
registrar_venta + certificado automatico.
Si con esta venta el cliente llega EXACTAMENTE a un hito (1, 3 o 5 compras) y no
tiene ese certificado (las devoluciones restan compras), se agrega a la misma
transaccion. Si no, se registra solo la venta.
*/
export async function registrarVentaConReconocimiento(
  wallet: WalletFirma, connection: Connection, config: ConfigReconocimientos,
  nombreNegocio: string, idCliente: number, sku: string, descripcion: string, monto: number, destino: string,
  opciones?: OpcionesEnvio,
) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  nombreNegocio = negocioValido(nombreNegocio); idCliente = idValido(idCliente);
  sku = skuValido(sku); descripcion = descripcionValida(descripcion); monto = montoValido(monto);
  const cliente = publica(destino, 'La wallet del reconocimiento');
  await comprobarPrograma(connection);

  const owner = createNoopSigner(address(wallet.publicKey.toBase58()));
  const c = cadena(nombreNegocio, owner.address, idCliente, sku);
  const ixs = [aWeb3(getRegistrarVentaInstruction({ owner, ...c, idCliente, sku, descripcion, monto }))];
  const firmantes: Keypair[] = [];

  const cuenta = await fetchMaybeCliente(rpc, c.cliente);
  if (!cuenta.exists) throw new Error('El cliente no existe en este registro.');
  const compras = cuenta.data.compras + 1; // compras que tendra despues de esta venta
  const hito = hitoAlcanzado(compras);
  let certificado: { hito: number; direccion: string } | null = null;

  if (hito && !yaEmitido(c.registro, idCliente, hito, await leerCertificados(config.coleccion))) {
    const cert = ixsCertificado(umi, wallet.publicKey, config.coleccion, cliente,
      { hito, idCliente, nombreCliente: cuenta.data.nombre, registro: c.registro, negocio: nombreNegocio }, config.uri);
    ixs.push(...cert.ixs); firmantes.push(cert.firmante);
    certificado = { hito, direccion: cert.direccion };
  }

  const firma = await enviarTx(ixs, wallet, connection, opciones, firmantes);
  const proximo = HITOS.find((h) => h > compras) ?? null;
  return { firma, certificado, compras, proximo };
}
