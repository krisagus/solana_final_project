import { Keypair, PublicKey, type TransactionInstruction } from '@solana/web3.js';
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import { createNoopSigner, generateSigner, publicKey, some, type KeypairSigner, type TransactionBuilder, type Umi } from '@metaplex-foundation/umi';
import { mplCore, createCollection } from '@metaplex-foundation/mpl-core';
import { mplBubblegum, createTreeV2, mintV2, fetchTreeConfigFromSeeds, parseLeafFromMintV2Transaction } from '@metaplex-foundation/mpl-bubblegum';
import { dasApi, type DasApiInterface } from '@metaplex-foundation/digital-asset-standard-api';
import { toWeb3JsInstruction } from '@metaplex-foundation/umi-web3js-adapters';
import { base58 } from '@metaplex-foundation/umi/serializers';
import { nombreCertificado, type Emitido } from './certificados';

/*
CERTIFICADOS COMO cNFTs (BUBBLEGUM V2) — funciones puras (sin wallet)

Un cNFT NO tiene cuenta propia: es una hoja dentro de un arbol de Merkle. Por eso
emitirlo no crea cuentas (una sola firma) y cuesta muy poco, pero leerlo requiere
un indexador: la DAS API de un RPC como Helius.

Como en el Dia 3, Umi solo ARMA instrucciones; la wallet de la app firma.
*/

export const crearUmi = (endpoint: string) => createUmi(endpoint).use(mplCore()).use(mplBubblegum()).use(dasApi());
const das = (umi: Umi) => umi.rpc as unknown as DasApiInterface;

const negocioUmi = (negocio: PublicKey) => createNoopSigner(publicKey(negocio.toBase58())); // firma la wallet, no Umi
const aWeb3 = (builder: TransactionBuilder) => builder.getInstructions().map(toWeb3JsInstruction);
const firmante = (cuentaNueva: KeypairSigner) => Keypair.fromSecretKey(cuentaNueva.secretKey);

/*
La hoja compromete el estado del cNFT mediante hashes. No usamos el plugin
Attributes de un Asset de Core: el cliente se codifica en el nombre (maximo 32
bytes) y el registro queda implicito en la coleccion (una por negocio).
*/
export const nombreCnft = (hito: number, idCliente: number) => `${nombreCertificado(hito)} #${idCliente}`;
function leerNombre(nombre: string) {
  const m = nombre.match(/^Reconocimiento (\d+) compras? #(\d+)$/);
  return m ? { hito: Number(m[1]), cliente: Number(m[2]) } : null;
}

/** Coleccion de Core con el plugin BubblegumV2: requisito para agrupar cNFTs de Bubblegum V2. */
export function ixsColeccion(umi: Umi, negocio: PublicKey, nombre: string, uri: string) {
  const coleccion = generateSigner(umi);
  const autoridad = negocioUmi(negocio);
  const ixs = aWeb3(createCollection(umi, { collection: coleccion, name: nombre, uri, payer: autoridad, updateAuthority: autoridad.publicKey, plugins: [{ type: 'BubblegumV2' }] }));
  return { ixs, firmante: firmante(coleccion), direccion: coleccion.publicKey.toString() };
}

/*
Arbol PUBLICO (lo crea el mentor una vez): cualquier wallet puede emitir en el.
Capacidad = 2^profundidad hojas. 14/64 -> 16,384 cNFTs por ~0.22 SOL de renta.
*/
export async function ixsArbol(umi: Umi, negocio: PublicKey, profundidad = 14, buffer = 64) {
  const arbol = generateSigner(umi);
  const autoridad = negocioUmi(negocio);
  const builder = await createTreeV2(umi, { merkleTree: arbol, maxDepth: profundidad, maxBufferSize: buffer, public: true, payer: autoridad, treeCreator: autoridad });
  return { ixs: aWeb3(builder), firmante: firmante(arbol), direccion: arbol.publicKey.toString() };
}

/** Lee la configuracion del arbol (capacidad, emitidos, si es publico). */
export async function infoArbol(umi: Umi, arbol: string) {
  const c = await fetchTreeConfigFromSeeds(umi, { merkleTree: publicKey(arbol) });
  return { capacidad: Number(c.totalMintCapacity), emitidos: Number(c.numMinted), publico: c.isPublic, creador: c.treeCreator.toString() };
}

/*
Emitir el certificado = agregar una hoja al arbol (mintV2):
  - leafOwner: la wallet del cliente
  - coleccion: el negocio firma como su autoridad
  - no se crea ninguna cuenta: no hay keypair extra que firme
*/
export function ixsCertificado(umi: Umi, negocio: PublicKey, arbol: string, coleccion: string, cliente: PublicKey, hito: number, idCliente: number, uri: string): TransactionInstruction[] {
  const autoridad = negocioUmi(negocio);
  return aWeb3(mintV2(umi, {
    payer: autoridad,
    treeCreatorOrDelegate: autoridad, // en un arbol publico cualquier firmante es valido
    collectionAuthority: autoridad,
    leafOwner: publicKey(cliente.toBase58()),
    merkleTree: publicKey(arbol),
    coreCollection: publicKey(coleccion),
    metadata: { name: nombreCnft(hito, idCliente), uri, sellerFeeBasisPoints: 0, collection: some(publicKey(coleccion)), creators: [] },
  }));
}

/** Id del cNFT emitido: sale del leaf registrado en la propia transaccion. */
export async function idDesdeTransaccion(umi: Umi, firma: string, intentos = 6): Promise<string | null> {
  for (let i = 0; i < intentos; i++) {
    try { return (await parseLeafFromMintV2Transaction(umi, base58.serialize(firma))).id.toString(); }
    catch { if (i + 1 < intentos) await new Promise((r) => setTimeout(r, 2000)); }
  }
  return null; // la transaccion aun no esta disponible; el cNFT aparecera en Emitidos cuando DAS lo indexe
}

/** Certificados de la coleccion segun la DAS API (requiere RPC con DAS). */
export async function leerEmitidos(umi: Umi, coleccion: string, registro: string): Promise<Emitido[]> {
  let resultado;
  try { resultado = await das(umi).getAssetsByGroup({ groupKey: 'collection', groupValue: coleccion, limit: 1000 }); }
  catch { throw new Error('No se pudo consultar la DAS API. Revisa VITE_SOLANA_RPC_URL, la red Devnet y los límites de tu proveedor.'); }
  return resultado.items.flatMap((a) => {
    const datos = leerNombre(a.content.metadata.name);
    return datos ? [{ direccion: a.id.toString(), owner: a.ownership.owner.toString(), hito: datos.hito, cliente: datos.cliente, registro }] : [];
  });
}
