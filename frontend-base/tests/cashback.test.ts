import '../src/polyfills';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { address, createNoopSigner } from '@solana/kit';
import { getRegistrarVentaInstruction } from '../clients/js/src/generated';
import { cadena } from '../src/solana/pdas';
import { aWeb3 } from '../src/solana/tx';
import {
  DECIMALES,
  RESERVA_INICIAL,
  aBase,
  aTokens,
  ata,
  cashbackBase,
  ixRecuperar,
  ixsCashback,
  ixsCrearToken,
  metadataDe,
  tamanoMint,
} from '../src/solana/cashback';

const negocio = new PublicKey(new Uint8Array(32).fill(11));
const cliente = new PublicKey(new Uint8Array(32).fill(22));
const mint = new PublicKey(new Uint8Array(32).fill(33));

test('conversion entre tokens y unidades base con 2 decimales y redondeo hacia abajo', () => {
  assert.equal(DECIMALES, 2);
  assert.equal(aBase(1), 100n);
  assert.equal(aBase(2.25), 225n);
  assert.equal(aBase(RESERVA_INICIAL), 100_000_000n);
  assert.equal(aTokens(225n), 2.25);
  assert.equal(aTokens(100_000_000n), 1_000_000);

  // Caso de referencia del taller: monto 45 al 5 % = 2.25 tokens = 225 unidades base
  assert.equal(cashbackBase(45, 5), 225n);
  // Redondeo hacia abajo cuando existen fracciones menores a la unidad minima
  assert.equal(cashbackBase(1, 0.5), 0n);
  assert.equal(cashbackBase(1, 1.5), 1n);

  for (const invalido of [0, -5, 100.5, NaN]) {
    assert.throws(() => cashbackBase(100, invalido), /entre 0 y 100/);
  }
});

test('ata usa TOKEN_2022_PROGRAM_ID y difiere de la ATA del Token Program clasico', () => {
  const ata2022 = ata(mint, cliente);
  const ataClasica = getAssociatedTokenAddressSync(mint, cliente, false, TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  assert.notEqual(ata2022.toBase58(), ataClasica.toBase58());
  assert.equal(
    ata2022.toBase58(),
    getAssociatedTokenAddressSync(mint, cliente, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID).toBase58(),
  );
});

test('ixsCrearToken construye 7 instrucciones Token-2022 en el orden requerido', () => {
  const metadata = metadataDe(mint, negocio, 'Cashback Cafe WayLearn D5', 'CBK');
  const { mintLen, totalLen } = tamanoMint(metadata);
  assert.ok(totalLen > mintLen);

  const ixs = ixsCrearToken(negocio, mint, metadata, 3_500_000);
  assert.equal(ixs.length, 7);
  assert.equal(ixs[0].programId.toBase58(), SystemProgram.programId.toBase58());
  assert.equal(ixs[1].programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());
  assert.equal(ixs[2].programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());
  assert.equal(ixs[3].programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());
  assert.equal(ixs[4].programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());
  assert.equal(ixs[5].programId.toBase58(), ASSOCIATED_TOKEN_PROGRAM_ID.toBase58());
  assert.equal(ixs[6].programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());

  // El mint debe ser firmante en SystemProgram.createAccount
  assert.equal(ixs[0].keys[1].pubkey.toBase58(), mint.toBase58());
  assert.equal(ixs[0].keys[1].isSigner, true);
});

test('ixsCashback e ixRecuperar respetan roles, cuentas ATA y tamaño de transaccion atomica', () => {
  const reserva = ata(mint, negocio);
  const destino = ata(mint, cliente);

  const ixsVentaCashback = ixsCashback(negocio, mint, cliente, 225n);
  assert.equal(ixsVentaCashback.length, 2);
  assert.equal(ixsVentaCashback[0].programId.toBase58(), ASSOCIATED_TOKEN_PROGRAM_ID.toBase58());
  assert.equal(ixsVentaCashback[1].programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());
  // TransferChecked: [source, mint, destination, authority]
  assert.equal(ixsVentaCashback[1].keys[0].pubkey.toBase58(), reserva.toBase58());
  assert.equal(ixsVentaCashback[1].keys[2].pubkey.toBase58(), destino.toBase58());
  assert.equal(ixsVentaCashback[1].keys[3].pubkey.toBase58(), negocio.toBase58());
  assert.equal(ixsVentaCashback[1].keys[3].isSigner, true);

  // Recuperacion con PermanentDelegate: mueve desde cliente -> reserva firmando solo el negocio
  const ixRec = ixRecuperar(negocio, mint, cliente, 225n);
  assert.equal(ixRec.programId.toBase58(), TOKEN_2022_PROGRAM_ID.toBase58());
  assert.equal(ixRec.keys[0].pubkey.toBase58(), destino.toBase58());
  assert.equal(ixRec.keys[2].pubkey.toBase58(), reserva.toBase58());
  assert.equal(ixRec.keys[3].pubkey.toBase58(), negocio.toBase58());
  assert.equal(ixRec.keys[3].isSigner, true);
  assert.equal(ixRec.keys.some((k) => k.pubkey.equals(cliente) && k.isSigner), false);

  // Transaccion compuesta (registrar_venta + ATA idempotente + TransferChecked) cabe dentro del limite de paquete Solana
  const kpNegocio = Keypair.generate();
  const owner = createNoopSigner(address(kpNegocio.publicKey.toBase58()));
  const { registro, cliente: cuentaCliente, venta } = cadena('Cafe WayLearn D5', owner.address, 2, 'CBK01');
  const ixVenta = aWeb3(
    getRegistrarVentaInstruction({
      owner,
      registro,
      cliente: cuentaCliente,
      venta,
      idCliente: 2,
      sku: 'CBK01',
      descripcion: 'Cafe con cashback',
      monto: 45,
    }),
  );
  const tx = new Transaction({
    feePayer: kpNegocio.publicKey,
    blockhash: '11111111111111111111111111111111',
    lastValidBlockHeight: 100,
  }).add(ixVenta, ...ixsCashback(kpNegocio.publicKey, mint, cliente, 225n));
  tx.sign(kpNegocio);
  const bytes = tx.serialize().length;
  assert.ok(bytes <= 1232, `Transaccion excede el limite de 1232 bytes (${bytes})`);
});
