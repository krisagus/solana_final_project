import '../src/polyfills';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, PublicKey, Transaction } from '@solana/web3.js';
import { address, createNoopSigner } from '@solana/kit';
import type { Umi } from '@metaplex-foundation/umi';
import { getRegistrarVentaInstruction } from '../clients/js/src/generated';
import { cadena } from '../src/solana/pdas';
import { aWeb3 } from '../src/solana/tx';
import { HITOS, hitoAlcanzado, hitosPendientes, uriMetadata } from '../src/solana/certificados';
import {
  crearUmi,
  ixsCertificado,
  ixsColeccion,
  leerEmitidos,
  nombreCnft,
} from '../src/solana/certificadoCnft';

const MPL_CORE_PROGRAM_ID = 'CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d';
const BUBBLEGUM_V2_PROGRAM_ID = 'BGUMAp9Gq7iTEuizy4pqaxsTyUCBK68MDfK752saRPUY';

test('nombreCnft respeta el limite de 32 bytes UTF-8 incluso para id u16 maximo', () => {
  const nombre1 = nombreCnft(1, 1);
  const nombreMax = nombreCnft(5, 65_535);
  assert.equal(nombre1, 'Reconocimiento 1 compra #1');
  assert.equal(nombreMax, 'Reconocimiento 5 compras #65535');
  assert.ok(new TextEncoder().encode(nombreMax).length <= 32);

  assert.deepEqual(HITOS, [1, 3, 5]);
  assert.equal(hitoAlcanzado(1), 1);
  assert.equal(hitoAlcanzado(2), null);
  assert.equal(hitoAlcanzado(3), 3);
  assert.equal(
    uriMetadata('https://github.com/krisagus/solana_final_project/blob/taller-4-reconocimientos-cnft/metadata/reconocimiento.json'),
    'https://raw.githubusercontent.com/krisagus/solana_final_project/taller-4-reconocimientos-cnft/metadata/reconocimiento.json',
  );
});

test('ixsColeccion (con BubblegumV2) e ixsCertificado (mintV2) requieren 1 sola firma en venta atomica y caben en 1232 bytes', () => {
  const umi = crearUmi('https://api.devnet.solana.com');
  const negocio = Keypair.generate();
  const arbol = Keypair.generate().publicKey.toBase58();
  const beneficiario = new PublicKey(new Uint8Array(32).fill(42));
  const uri = 'https://raw.githubusercontent.com/krisagus/solana_final_project/taller-4-reconocimientos-cnft/metadata/reconocimiento.json';

  const col = ixsColeccion(umi, negocio.publicKey, 'Reconocimientos Cafe WayLearn D5', uri);
  assert.ok(col.ixs.length >= 1);
  assert.equal(col.ixs[0].programId.toBase58(), MPL_CORE_PROGRAM_ID);
  assert.equal(col.firmante.publicKey.toBase58(), col.direccion);

  const owner = createNoopSigner(address(negocio.publicKey.toBase58()));
  const c = cadena('N'.repeat(30), owner.address, 65_535, 'SKU99');
  const ixVenta = aWeb3(
    getRegistrarVentaInstruction({
      owner,
      ...c,
      idCliente: 65_535,
      sku: 'SKU99',
      descripcion: 'D'.repeat(50),
      monto: 4_294_967_295,
    }),
  );
  const ixsMint = ixsCertificado(umi, negocio.publicKey, arbol, col.direccion, beneficiario, 5, 65_535, uri);
  assert.ok(ixsMint.some((ix) => ix.programId.toBase58() === BUBBLEGUM_V2_PROGRAM_ID));
  // El beneficiario NO firma para recibir el cNFT
  assert.equal(ixsMint.some((ix) => ix.keys.some((k) => k.pubkey.equals(beneficiario) && k.isSigner)), false);

  // En venta + cNFT firma UNICAMENTE el negocio (sin keypair adicional de Asset)
  const tx = new Transaction({
    feePayer: negocio.publicKey,
    blockhash: '11111111111111111111111111111111',
    lastValidBlockHeight: 100,
  }).add(ixVenta, ...ixsMint);
  tx.sign(negocio);
  const bytes = tx.serialize().length;
  assert.ok(bytes <= 1232, `Transaccion atomica cNFT excede 1232 bytes (${bytes})`);
});

test('leerEmitidos interpreta la respuesta DAS y detecta hitos pendientes sin duplicar', async () => {
  const fakeUmi = {
    rpc: {
      getAssetsByGroup: async () => ({
        items: [
          {
            id: 'AssetCnft1',
            ownership: { owner: 'WalletCli' },
            content: { metadata: { name: 'Reconocimiento 1 compra #7' } },
          },
          {
            id: 'AssetCnft3',
            ownership: { owner: 'WalletCli' },
            content: { metadata: { name: 'Reconocimiento 3 compras #7' } },
          },
          {
            id: 'Otro',
            ownership: { owner: 'WalletCli' },
            content: { metadata: { name: 'Elemento ajeno' } },
          },
        ],
      }),
    },
  } as unknown as Umi;

  const emitidos = await leerEmitidos(fakeUmi, 'Col1', 'Reg1');
  assert.equal(emitidos.length, 2);
  assert.deepEqual(hitosPendientes('Reg1', 7, 3, emitidos), []);
  assert.deepEqual(hitosPendientes('Reg1', 7, 5, emitidos), [5]);
  assert.deepEqual(hitosPendientes('Reg1', 8, 1, emitidos), [1]);

  const brokenUmi = {
    rpc: {
      getAssetsByGroup: async () => {
        throw new Error('Method not found');
      },
    },
  } as unknown as Umi;
  await assert.rejects(leerEmitidos(brokenUmi, 'Col1', 'Reg1'), /DAS API/);
});
