import { useEffect, useState } from 'react';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Transaction } from '@solana/web3.js';
import {
  REGISTRO_PROGRAM_ADDRESS,
  REGISTRAR_VENTA_DISCRIMINATOR,
  getRegistrarVentaInstructionDataDecoder,
} from '../../clients/js/src/generated';
import { comprobarPrograma } from '../solana/seguridad';
import { enlaceTransaccion, traducir } from '../solana/tx';

type Ficha = { title: string; description: string; label: string; icon: string };
const ruta = '/api/actions/venta-rapida';

// Este cliente abre su propia Action. No ejecuta URLs de terceros.
function rutaDeLaAction() {
  const pedida = new URLSearchParams(window.location.search).get('action');
  const propia = 'solana-action:' + new URL(ruta, window.location.origin).href;
  if (pedida !== null && pedida !== propia)
    throw Error('Esta página solo admite la Action de venta rápida del negocio.');
  return ruta;
}

export function VentaRapida() {
  const wallet = useWallet();
  const { connection } = useConnection();
  const [ficha, setFicha] = useState<Ficha>();
  const [mensaje, setMensaje] = useState('');
  const [firma, setFirma] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let activa = true;
    async function cargar() {
      try {
        const res = await fetch(rutaDeLaAction());
        if (!res.ok) throw Error('No se pudo cargar la tarjeta. Revisa la terminal del servicio.');
        const datos: Ficha = await res.json();
        if (activa) setFicha(datos);
      } catch (error) {
        if (activa) setMensaje(traducir(error));
      }
    }
    void cargar();
    return () => {
      activa = false;
    };
  }, []);

  async function registrar() {
    if (!wallet.publicKey || ocupado) return;
    setOcupado(true);
    setMensaje('Preparando la venta…');
    setFirma('');
    try {
      await comprobarPrograma(connection);
      const res = await fetch(rutaDeLaAction(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: wallet.publicKey.toBase58() }),
      });
      const datos = await res.json();
      if (!res.ok) throw Error(datos.message || 'El servidor no pudo preparar la venta.');
      if (datos.type !== 'transaction') throw Error('La Action no devolvió una transacción.');

      // Lee los bytes que vas a firmar; no confíes solo en el título de la tarjeta.
      const tx = Transaction.from(Buffer.from(datos.transaction, 'base64'));
      const [ix] = tx.instructions;
      if (
        !tx.feePayer?.equals(wallet.publicKey) ||
        tx.instructions.length !== 1 ||
        ix.programId.toBase58() !== REGISTRO_PROGRAM_ADDRESS ||
        !ix.keys[0]?.pubkey.equals(wallet.publicKey) ||
        !ix.data.subarray(0, 8).equals(Buffer.from(REGISTRAR_VENTA_DISCRIMINATOR))
      ) {
        throw Error('La transacción no corresponde al registro de ventas.');
      }
      const venta = getRegistrarVentaInstructionDataDecoder().decode(ix.data);
      const detalle = `Cliente #${venta.idCliente}: ${venta.descripcion} (${venta.sku}), ${venta.monto} unidades.`;
      if (!window.confirm(detalle + ' ¿Revisar en Solflare?')) {
        setMensaje('Cancelada antes de pedir la firma.');
        return;
      }

      const recibo = await wallet.sendTransaction(tx, connection, {
        preflightCommitment: 'confirmed',
      });
      setFirma(recibo);
      setMensaje('Enviada. Esperando confirmación…');
      // Conserva la firma si el RPC deja de responder: no repitas la escritura a ciegas.
      for (let intento = 0; intento < 24; intento++) {
        let estado;
        try {
          const respuesta = await connection.getSignatureStatuses([recibo]);
          estado = respuesta.value[0];
        } catch {
          break;
        }
        if (estado?.err) throw Error('La operación falló en la red. Revisa la firma en Explorer.');
        if (
          estado?.confirmationStatus === 'confirmed' ||
          estado?.confirmationStatus === 'finalized'
        ) {
          setMensaje('Venta confirmada. Vuelve al registro y pulsa «Consultar registro».');
          return;
        }
        await new Promise((resolver) => setTimeout(resolver, 1250));
      }
      setMensaje('Confirmación pendiente. Consulta la firma en Explorer antes de reintentar.');
    } catch (error) {
      setMensaje(traducir(error));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className="panel" style={{ maxWidth: 600, margin: '5vh auto', padding: 32 }}>
      <p>TALLER 5 · SOLANA DEVNET</p>
      {ficha && (
        <>
          <img src={ficha.icon} width={56} height={56} alt="Taza de café" />
          <h1>{ficha.title}</h1>
          <p>{ficha.description}</p>
        </>
      )}
      <WalletMultiButton />
      <p>
        <button
          className="button"
          disabled={!ficha || !wallet.publicKey || ocupado}
          onClick={registrar}
        >
          {ficha?.label ?? 'Cargando…'}
        </button>
      </p>
      <p role="status">{mensaje}</p>
      {firma && (
        <p>
          <a href={enlaceTransaccion(firma)} target="_blank" rel="noreferrer">
            Ver transacción en Explorer
          </a>
        </p>
      )}
      <a href="/">Volver al registro</a>
    </main>
  );
}
