import { PublicKey, Transaction, type Connection, type Keypair, type TransactionInstruction } from '@solana/web3.js';
import { address, createNoopSigner } from '@solana/kit';
import { getRegistrarVentaInstruction, fetchMaybeCliente } from '../../clients/js/src/generated';
import { cadena, pdaCliente, pdaRegistro } from './pdas';
import { ENDPOINT, rpc } from './conexion';
import { aWeb3, confirmarEnvio, type WalletFirma, type OpcionesEnvio } from './tx';
import { comprobarDevnet, comprobarPrograma } from './seguridad';
import { negocioValido, idValido, skuValido, descripcionValida, montoValido } from './validaciones';
import { HITOS, hitoAlcanzado, uriMetadata, yaEmitido } from './certificados';
import { crearUmi, idDesdeTransaccion, infoArbol, ixsArbol, ixsCertificado, ixsColeccion, leerEmitidos } from './certificadoCnft';

/*
RECONOCIMIENTOS COMO cNFTs — operaciones con firma

Mismo caso de uso que el Dia 3, otra tecnologia. Si una venta lleva al cliente a
un hito, la venta y el cNFT van en UNA transaccion, con UNA sola firma: el cNFT
no crea cuentas, solo agrega una hoja al arbol.
*/

export type ConfigCnft = { coleccion: string; arbol: string; uri: string };

const umi = crearUmi(ENDPOINT);

const clave = (wallet: string) => 'reconocimientos-cnft:' + wallet;
export function leerConfigCnft(wallet: string): ConfigCnft | null {
  try { const valor = localStorage.getItem(clave(wallet)); return valor ? JSON.parse(valor) : null; } catch { return null; }
}
export function guardarConfigCnft(wallet: string, config: ConfigCnft | null) {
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

export const leerCertificadosCnft = (coleccion: string, registro: string) => leerEmitidos(umi, coleccion, registro);

/** Valida que la direccion sea un arbol de Bubblegum en el que esta wallet puede emitir. */
export async function validarArbol(arbol: string, wallet: string) {
  publica(arbol, 'El árbol');
  let info;
  try { info = await infoArbol(umi, arbol.trim()); } catch { throw new Error('Esa dirección no es un árbol de Bubblegum en esta red.'); }
  if (!info.publico && info.creador !== wallet) throw new Error('El árbol no es público y tu wallet no es su creador.');
  if (info.emitidos >= info.capacidad) throw new Error('El árbol está lleno.');
  return info;
}

/** Crea un arbol PUBLICO (por defecto 5/8 = 32 hojas para practica economica; 14/64 = 16,384 hojas para aula). */
export async function crearArbolPublico(wallet: WalletFirma, connection: Connection, opciones?: OpcionesEnvio, profundidad = 5, buffer = 8) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  await comprobarDevnet(connection);
  const a = await ixsArbol(umi, wallet.publicKey, profundidad, buffer);
  const antes = await connection.getBalance(wallet.publicKey, 'confirmed').catch(() => null);
  const firma = await enviarTx(a.ixs, wallet, connection, opciones, [a.firmante]);
  const despues = await connection.getBalance(wallet.publicKey, 'confirmed').catch(() => null);
  return { firma, arbol: a.direccion, costoSol: antes === null || despues === null ? null : (antes - despues) / 1e9 };
}

/** Coleccion de Core con el plugin BubblegumV2 (una vez por negocio). */
export async function crearColeccionCnft(wallet: WalletFirma, connection: Connection, nombreNegocio: string, uri: string, opciones?: OpcionesEnvio) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  await comprobarDevnet(connection);
  uri = uriMetadata(uri);
  const c = ixsColeccion(umi, wallet.publicKey, 'Reconocimientos ' + negocioValido(nombreNegocio), uri);
  const firma = await enviarTx(c.ixs, wallet, connection, opciones, [c.firmante]);
  return { firma, coleccion: c.direccion, uri };
}

/** Emite un cNFT pendiente. Devuelve su costo en SOL y, si ya esta disponible, su id. */
export async function emitirCnft(
  wallet: WalletFirma, connection: Connection, config: ConfigCnft,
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
  if (yaEmitido(registro, idCliente, hito, await leerCertificadosCnft(config.coleccion, registro))) throw new Error('Este cliente ya tiene ese reconocimiento.');

  const ixs = ixsCertificado(umi, wallet.publicKey, config.arbol, config.coleccion, cliente, hito, idCliente, config.uri);
  const antes = await connection.getBalance(wallet.publicKey, 'confirmed').catch(() => null);
  const firma = await enviarTx(ixs, wallet, connection, opciones);
  const despues = await connection.getBalance(wallet.publicKey, 'confirmed').catch(() => null);
  return { firma, costoSol: antes === null || despues === null ? null : (antes - despues) / 1e9, id: await idDesdeTransaccion(umi, firma) };
}

/*
registrar_venta + cNFT automatico.
Si con esta venta el cliente llega EXACTAMENTE a un hito y no tiene ese
reconocimiento, se agrega a la misma transaccion. Si no, solo la venta.
*/
export async function registrarVentaConCnft(
  wallet: WalletFirma, connection: Connection, config: ConfigCnft,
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

  const cuenta = await fetchMaybeCliente(rpc, c.cliente);
  if (!cuenta.exists) throw new Error('El cliente no existe en este registro.');
  const compras = cuenta.data.compras + 1; // compras que tendra despues de esta venta
  const hito = hitoAlcanzado(compras);
  let emitido: number | null = null;

  if (hito && !yaEmitido(c.registro, idCliente, hito, await leerCertificadosCnft(config.coleccion, c.registro))) {
    ixs.push(...ixsCertificado(umi, wallet.publicKey, config.arbol, config.coleccion, cliente, hito, idCliente, config.uri));
    emitido = hito;
  }

  const firma = await enviarTx(ixs, wallet, connection, opciones);
  const proximo = HITOS.find((h) => h > compras) ?? null;
  return { firma, hito: emitido, compras, proximo };
}
