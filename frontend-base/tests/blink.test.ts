import test from 'node:test';
import assert from 'node:assert/strict';
import { PublicKey, Transaction } from '@solana/web3.js';
import { instruccion, metadata, preparar, Problema } from '../taller-blinks/action';
import {
  getRegistrarVentaInstructionDataDecoder,
  REGISTRO_PROGRAM_ADDRESS,
} from '../clients/js/src/generated';
import { prepararVerificada } from '../taller-blinks/action';
import { address } from '@solana/kit';
import { getClienteEncoder, getRegistroEncoder } from '../clients/js/src/generated';
const c = {
  owner: new PublicKey(new Uint8Array(32).fill(8)),
  negocio: 'Cafeteria',
  id: 1,
  origen: 'https://cafe.example',
};
test('la tarjeta describe el mismo café y monto que la instrucción', () => {
  const ficha = metadata(c),
    { ix, p } = instruccion(c);
  const tx = new Transaction({
    feePayer: c.owner,
    recentBlockhash: new PublicKey(new Uint8Array(32).fill(5)).toBase58(),
  }).add(ix);
  const leida = Transaction.from(
    tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
  );
  assert.equal(leida.instructions.length, 1);
  assert.equal(leida.signature, null);
  assert.ok(leida.feePayer?.equals(c.owner));
  const [i] = leida.instructions;
  assert.equal(i.programId.toBase58(), REGISTRO_PROGRAM_ADDRESS);
  assert.deepEqual(
    i.keys.map((k) => k.pubkey.toBase58()),
    [c.owner.toBase58(), p.registro, p.cliente, p.venta, '11111111111111111111111111111111'],
  );
  assert.equal(i.keys.filter((k) => k.isSigner).length, 1);
  const d = getRegistrarVentaInstructionDataDecoder().decode(i.data);
  assert.equal(d.sku, 'CAF01');
  assert.equal(d.descripcion, 'Café de la casa');
  assert.equal(d.monto, 50);
  assert.equal(d.idCliente, c.id);
  assert.ok(ficha.description.includes(d.sku));
  assert.ok(ficha.description.includes('50 unidades'));
});
test('el POST no llega al RPC con account inválida o wallet ajena', async () => {
  for (const [cuenta, status] of [
    ['no-es-una-wallet', 400],
    [new PublicKey(new Uint8Array(32).fill(7)).toBase58(), 403],
  ] as const) {
    await assert.rejects(
      preparar(c, cuenta, {} as never),
      (e: unknown) => e instanceof Problema && e.status === status,
    );
  }
});

test('con estado simulado, el POST arma la venta sin firma; evita duplicado y cliente ausente', async () => {
  const { p } = instruccion(c),
    owner = new PublicKey(REGISTRO_PROGRAM_ADDRESS);
  const estado = (data: Uint8Array) => ({
    data: Buffer.from(data),
    owner,
    lamports: 1,
    rentEpoch: 0,
    executable: false,
  });
  const registro = estado(
    Uint8Array.from(
      getRegistroEncoder().encode({
        owner: address(c.owner.toBase58()),
        nombreNegocio: c.negocio,
        clientes: [p.cliente],
        idCounter: 1,
      }),
    ),
  );
  const cliente = estado(
    Uint8Array.from(
      getClienteEncoder().encode({ idCliente: c.id, nombre: 'Ana', compras: 0, historial: [] }),
    ),
  );
  let cuentas = [registro, cliente, null] as (typeof registro | null)[];
  const rpc = {
    getMultipleAccountsInfo: async () => cuentas,
    getLatestBlockhash: async () => ({
      blockhash: new PublicKey(new Uint8Array(32).fill(4)).toBase58(),
      lastValidBlockHeight: 100,
    }),
  };
  const { transaction } = await prepararVerificada(c, rpc);
  const tx = Transaction.from(Buffer.from(transaction, 'base64'));
  assert.equal(tx.signature, null);
  assert.ok(tx.feePayer?.equals(c.owner));
  assert.equal(tx.instructions.length, 1);
  cuentas = [registro, cliente, estado(new Uint8Array())];
  await assert.rejects(prepararVerificada(c, rpc), /venta activa/);
  cuentas = [registro, null, null];
  await assert.rejects(prepararVerificada(c, rpc), /Crea el negocio/);
});
