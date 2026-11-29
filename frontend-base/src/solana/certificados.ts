/*
CERTIFICADOS POR HITOS DE COMPRAS — logica comun (sin red ni SDK de NFTs)

Se usa igual con Metaplex Core (Dia 3) y con cNFTs de Bubblegum (Dia 4): lo
unico que cambia entre talleres es COMO se emite y se consulta el certificado.
*/

export const HITOS = [1, 3, 5]; // compras necesarias para cada reconocimiento (demostrativo)

export type Emitido = { direccion: string; owner: string; hito: number; cliente: number; registro: string };

export const nombreCertificado = (hito: number) => `Reconocimiento ${hito} ${hito === 1 ? 'compra' : 'compras'}`;

/** Hito que se alcanza EXACTAMENTE con este numero de compras (o null). */
export const hitoAlcanzado = (compras: number) => (HITOS.includes(compras) ? compras : null);

/** Hitos alcanzados por un cliente que todavia no tienen certificado. */
export function hitosPendientes(registro: string, cliente: number, compras: number, emitidos: Emitido[]) {
  return HITOS.filter((hito) => compras >= hito && !yaEmitido(registro, cliente, hito, emitidos));
}

export const yaEmitido = (registro: string, cliente: number, hito: number, emitidos: Emitido[]) =>
  emitidos.some((e) => e.registro === registro && e.cliente === cliente && e.hito === hito);

/*
La metadata del NFT es un JSON publico. Un enlace "github.com/.../blob/..." abre
la pagina de GitHub (HTML), no el JSON: se convierte a raw.githubusercontent.com.
*/
export function uriMetadata(valor: string): string {
  let uri = valor.trim();
  const blob = uri.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
  if (blob) uri = `https://raw.githubusercontent.com/${blob[1]}/${blob[2]}/${blob[3]}`;
  if (!/^https:\/\/\S+$/.test(uri)) throw new Error('La metadata debe ser una URL https pública.');
  if (uri.length > 200) throw new Error('La URL de la metadata es demasiado larga (máximo 200 caracteres).');
  return uri;
}
