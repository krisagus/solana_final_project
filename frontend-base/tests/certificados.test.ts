import '../src/polyfills';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, PublicKey, Transaction } from '@solana/web3.js';
import { address, createNoopSigner } from '@solana/kit';
import { getRegistrarVentaInstruction } from '../clients/js/src/generated';
import { cadena } from '../src/solana/pdas';
import { aWeb3 } from '../src/solana/tx';
import {
  HITOS,
  hitoAlcanzado,
  hitosPendientes,
  nombreCertificado,
  uriMetadata,
  yaEmitido,
  type Emitido,
} from '../src/solana/certificados';
import { crearUmi, ixsCertificado, ixsColeccion } from '../src/solana/certificadoCore';

const MPL_CORE_PROGRAM_ID = 'CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d';

test('reglas de hitos, nombres, pendientes y deteccion de duplicados por registro + cliente + hito', () => {
  assert.deepEqual(HITOS, [1, 3, 5]);
  assert.equal(nombreCertificado(1), 'Reconocimiento 1 compra');
  assert.equal(nombreCertificado(3), 'Reconocimiento 3 compras');
  assert.equal(hitoAlcanzado(0), null);
  assert.equal(hitoAlcanzado(1), 1);
  assert.equal(hitoAlcanzado(2), null);
  assert.equal(hitoAlcanzado(3), 3);
  assert.equal(hitoAlcanzado(5), 5);

  const emitidos: Emitido[] = [
    { direccion: 'Asset1', owner: 'Cli1', hito: 1, cliente: 2, registro: 'RegA' },
    { direccion: 'Asset3', owner: 'Cli1', hito: 3, cliente: 2, registro: 'RegA' },
  ];

  // Si ya alcanzo 3 compras y los hitos 1 y 3 ya estan emitidos, no hay pendientes
  assert.equal(yaEmitido('RegA', 2, 3, emitidos), true);
  assert.deepEqual(hitosPendientes('RegA', 2, 3, emitidos), []);
  // Si sube a 5 compras, solo queda pendiente el hito 5
  assert.deepEqual(hitosPendientes('RegA', 2, 5, emitidos), [5]);
  // Otro cliente en el mismo registro con 3 compras tiene pendientes [1, 3]
  assert.deepEqual(hitosPendientes('RegA', 3, 3, emitidos), [1, 3]);
  // Mismo ID de cliente pero en otro registro no colisiona
  assert.equal(yaEmitido('RegB', 2, 1, emitidos), false);
});

test('uriMetadata convierte enlaces GitHub blob a raw y valida HTTPS y longitud maxima', () => {
  assert.equal(
    uriMetadata('https://github.com/krisagus/solana_final_project/blob/taller-3-reconocimientos/metadata/reconocimiento.json'),
    'https://raw.githubusercontent.com/krisagus/solana_final_project/taller-3-reconocimientos/metadata/reconocimiento.json',
  );
  assert.equal(
    uriMetadata('  https://raw.githubusercontent.com/krisagus/solana_final_project/main/metadata.json  '),
    'https://raw.githubusercontent.com/krisagus/solana_final_project/main/metadata.json',
  );
  assert.throws(() => uriMetadata('http://example.com/metadata.json'), /https pública/);
  assert.throws(() => uriMetadata('https://example.com/' + 'a'.repeat(200)), /demasiado larga/);
});

test('ixsColeccion e ixsCertificado apuntan a Metaplex Core, no requieren firma del cliente y caben en una TX atomica con datos maximos', () => {
  const umi = crearUmi('https://api.devnet.solana.com');
  const negocio = Keypair.generate();
  const beneficiario = new PublicKey(new Uint8Array(32).fill(42));
  const uriMax = 'https://raw.githubusercontent.com/krisagus/solana_final_project/' + 'a'.repeat(130) + '.json';
  assert.ok(uriMax.length <= 200);

  const col = ixsColeccion(umi, negocio.publicKey, 'Reconocimientos Cafe WayLearn D5', uriMax);
  assert.ok(col.ixs.length >= 1);
  assert.equal(col.ixs[0].programId.toBase58(), MPL_CORE_PROGRAM_ID);
  assert.equal(col.firmante.publicKey.toBase58(), col.direccion);

  const owner = createNoopSigner(address(negocio.publicKey.toBase58()));
  const nombreNegocioMax = 'N'.repeat(30);
  const nombreClienteMax = 'C'.repeat(30);
  const skuMax = 'SKU99';
  const descMax = 'D'.repeat(50);
  const c = cadena(nombreNegocioMax, owner.address, 65_535, skuMax);

  const ixVenta = aWeb3(
    getRegistrarVentaInstruction({
      owner,
      ...c,
      idCliente: 65_535,
      sku: skuMax,
      descripcion: descMax,
      monto: 4_294_967_295,
    }),
  );
  const cert = ixsCertificado(
    umi,
    negocio.publicKey,
    col.direccion,
    beneficiario,
    {
      hito: 5,
      idCliente: 65_535,
      nombreCliente: nombreClienteMax,
      registro: c.registro,
      negocio: nombreNegocioMax,
    },
    uriMax,
  );

  assert.equal(cert.ixs[0].programId.toBase58(), MPL_CORE_PROGRAM_ID);
  assert.equal(cert.firmante.publicKey.toBase58(), cert.direccion);
  // La wallet beneficiaria NO debe aparecer como firmante
  assert.equal(cert.ixs.some((ix) => ix.keys.some((k) => k.pubkey.equals(beneficiario) && k.isSigner)), false);

  const tx = new Transaction({
    feePayer: negocio.publicKey,
    blockhash: '11111111111111111111111111111111',
    lastValidBlockHeight: 100,
  }).add(ixVenta, ...cert.ixs);
  tx.sign(negocio, cert.firmante);
  const size = tx.serialize().length;
  assert.ok(size <= 1232, `Transaccion atomica excede 1232 bytes (${size})`);
});
