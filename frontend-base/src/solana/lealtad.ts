import { Keypair, PublicKey, Transaction, type Connection, type TransactionInstruction } from '@solana/web3.js';
import { getAccount, TokenAccountNotFoundError, TOKEN_2022_PROGRAM_ID } from '@solana/spl-token';
import { address, createNoopSigner } from '@solana/kit';
import { getRegistrarVentaInstruction, getHacerDevolucionInstruction, fetchMaybeVenta } from '../../clients/js/src/generated';
import { cadena } from './pdas';
import { rpc } from './conexion';
import { aWeb3, confirmarEnvio, type WalletFirma, type OpcionesEnvio } from './tx';
import { comprobarDevnet, comprobarPrograma } from './seguridad';
import { negocioValido, idValido, skuValido, descripcionValida, montoValido, texto } from './validaciones';
import { ata, aTokens, cashbackBase, ixsCrearToken, ixsCashback, ixRecuperar, metadataDe, tamanoMint } from './cashback';

/*
CASHBACK — operaciones con firma

Une las instrucciones de cashback.ts con las del programa del registro en una
sola transaccion. Si cualquiera de sus instrucciones falla, se revierten sus
cambios de estado. Esto solo cubre las instrucciones que incluimos juntas;
el programa del registro no exige cashback en todos sus usos.
*/

export type ConfigCashback = { mint: string; porcentaje: number };

// La configuracion vive en el navegador, por wallet. localStorage puede no estar
// disponible (modo privado, iframes), asi que todo acceso va en try/catch.
const clave = (wallet: string) => 'cashback:' + wallet;
export function leerConfig(wallet: string): ConfigCashback | null {
  try { const valor = localStorage.getItem(clave(wallet)); return valor ? JSON.parse(valor) : null; } catch { return null; }
}
export function guardarConfig(wallet: string, config: ConfigCashback) {
  try { localStorage.setItem(clave(wallet), JSON.stringify(config)); } catch { /* sin almacenamiento disponible */ }
}

function publica(valor: string, etiqueta: string): PublicKey {
  try { return new PublicKey(valor.trim()); } catch { throw new Error(etiqueta + ' no es una dirección válida de Solana.'); }
}

/** Envia varias instrucciones en una transaccion firmada por la wallet (y firmantes extra, como un mint nuevo). */
async function enviarTx(ixs: TransactionInstruction[], wallet: WalletFirma, connection: Connection, opciones: OpcionesEnvio = {}, firmantes: Keypair[] = []) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  const tx = new Transaction({ feePayer: wallet.publicKey, blockhash, lastValidBlockHeight }).add(...ixs);
  opciones.onEstado?.('firma');
  const firma = await wallet.sendTransaction(tx, connection, { signers: firmantes, preflightCommitment: 'confirmed' });
  opciones.onEstado?.('confirmacion');
  return confirmarEnvio(connection, { signature: firma, blockhash, lastValidBlockHeight });
}

/** Saldo en unidades base de la ATA de una wallet; 0 si la cuenta todavia no existe. */
async function saldoBase(connection: Connection, mint: PublicKey, owner: PublicKey): Promise<bigint> {
  try { return (await getAccount(connection, ata(mint, owner), 'confirmed', TOKEN_2022_PROGRAM_ID)).amount; }
  catch (error) { if (error instanceof TokenAccountNotFoundError) return 0n; throw error; }
}

export async function saldoCashback(connection: Connection, mint: string, wallet: string): Promise<number> {
  return aTokens(await saldoBase(connection, publica(mint, 'El token'), publica(wallet, 'La wallet')));
}

/** Crea el token de cashback (Token-2022 + metadata + PermanentDelegate) y su reserva inicial. */
export async function crearTokenCashback(wallet: WalletFirma, connection: Connection, nombreNegocio: string, simbolo: string, opciones?: OpcionesEnvio) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  await comprobarDevnet(connection);
  const negocio = wallet.publicKey;
  const mint = Keypair.generate(); // el mint es una cuenta nueva: su keypair firma solo esta vez
  const metadata = metadataDe(mint.publicKey, negocio, 'Cashback ' + negocioValido(nombreNegocio), texto(simbolo, 'El símbolo', 10));
  const renta = await connection.getMinimumBalanceForRentExemption(tamanoMint(metadata).totalLen);
  const firma = await enviarTx(ixsCrearToken(negocio, mint.publicKey, metadata, renta), wallet, connection, opciones, [mint]);
  return { firma, mint: mint.publicKey.toBase58() };
}

/** registrar_venta + cashback en una sola transaccion. */
export async function registrarVentaConCashback(
  wallet: WalletFirma, connection: Connection, config: ConfigCashback,
  nombreNegocio: string, idCliente: number, sku: string, descripcion: string, monto: number, destino: string,
  opciones?: OpcionesEnvio,
) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  nombreNegocio = negocioValido(nombreNegocio); idCliente = idValido(idCliente);
  sku = skuValido(sku); descripcion = descripcionValida(descripcion); monto = montoValido(monto);
  const mint = publica(config.mint, 'El token de cashback');
  const cliente = publica(destino, 'La wallet de recompensa');
  if (cliente.equals(wallet.publicKey)) throw new Error('La recompensa debe ir a una wallet distinta de la del negocio.');

  const cantidad = cashbackBase(monto, config.porcentaje);
  if (cantidad === 0n) throw new Error('El importe es muy bajo para generar cashback con ese porcentaje.');
  if (await saldoBase(connection, mint, wallet.publicKey) < cantidad) throw new Error('La reserva de cashback no alcanza para esta venta.');
  await comprobarPrograma(connection);

  const owner = createNoopSigner(address(wallet.publicKey.toBase58()));
  const { registro, cliente: cuentaCliente, venta } = cadena(nombreNegocio, owner.address, idCliente, sku);
  const ixVenta = aWeb3(getRegistrarVentaInstruction({ owner, registro, cliente: cuentaCliente, venta, idCliente, sku, descripcion, monto }));

  const firma = await enviarTx([ixVenta, ...ixsCashback(wallet.publicKey, mint, cliente, cantidad)], wallet, connection, opciones);
  return { firma, cashback: aTokens(cantidad) };
}

/*
hacer_devolucion + recuperacion del cashback en una sola transaccion.
Se recupera el porcentaje ACTUAL del monto de la venta, limitado al saldo del
cliente (si ya gasto sus tokens, solo se recupera lo que tenga).
*/
export async function hacerDevolucionConCashback(
  wallet: WalletFirma, connection: Connection, config: ConfigCashback,
  nombreNegocio: string, idCliente: number, sku: string, destino: string,
  opciones?: OpcionesEnvio,
) {
  if (!wallet.publicKey) throw new Error('Conecta tu wallet primero.');
  nombreNegocio = negocioValido(nombreNegocio); idCliente = idValido(idCliente); sku = skuValido(sku);
  const mint = publica(config.mint, 'El token de cashback');
  const cliente = publica(destino, 'La wallet de recompensa');
  await comprobarPrograma(connection);

  const owner = createNoopSigner(address(wallet.publicKey.toBase58()));
  const { registro, cliente: cuentaCliente, venta } = cadena(nombreNegocio, owner.address, idCliente, sku);
  const cuentaVenta = await fetchMaybeVenta(rpc, venta);
  if (!cuentaVenta.exists) throw new Error('Esa venta no existe o ya fue devuelta.');

  const disponible = await saldoBase(connection, mint, cliente);
  const calculado = cashbackBase(cuentaVenta.data.monto, config.porcentaje);
  const recuperar = calculado < disponible ? calculado : disponible;

  const ixs = [aWeb3(getHacerDevolucionInstruction({ owner, registro, cliente: cuentaCliente, venta, idCliente, sku }))];
  if (recuperar > 0n) ixs.push(ixRecuperar(wallet.publicKey, mint, cliente, recuperar));

  const firma = await enviarTx(ixs, wallet, connection, opciones);
  return { firma, recuperado: aTokens(recuperar) };
}
