import { useCallback, useEffect, useState } from 'react';
import { address } from '@solana/kit';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { NEGOCIO_INICIAL } from '../config/interfaz';
import { traducir, enlaceTransaccion } from '../solana/tx';
import { leerRegistro, type RegistroUI } from '../solana/lecturas';
import { HITOS, hitosPendientes, nombreCertificado, uriMetadata, type Emitido } from '../solana/certificados';
import { crearColeccion, emitirCertificado, guardarConfig, leerCertificados, leerConfig, type ConfigReconocimientos } from '../solana/reconocimientos';

const enlaceCuenta = (dir: string) => 'https://explorer.solana.com/address/' + dir + '?cluster=devnet';
const corta = (dir: string) => dir.slice(0, 4) + '…' + dir.slice(-4);

export function Certificados() {
  const wallet = useWallet();
  const { connection } = useConnection();
  const dueno = wallet.publicKey?.toBase58() ?? '';
  const [config, setConfig] = useState<ConfigReconocimientos | null>(null);
  const [negocio, setNegocio] = useState(NEGOCIO_INICIAL);
  const [uri, setUri] = useState('');
  const [coleccionExistente, setColeccionExistente] = useState('');
  const [registro, setRegistro] = useState<RegistroUI | null>(null);
  const [emitidos, setEmitidos] = useState<Emitido[]>([]);
  const [wallets, setWallets] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [fase, setFase] = useState('');
  const [resultado, setResultado] = useState<{ texto: string; firma: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { const c = dueno ? leerConfig(dueno) : null; setConfig(c); setUri(c?.uri ?? ''); setResultado(null); setError(''); }, [dueno]);

  const cargar = useCallback(async () => {
    if (!dueno || !config) return;
    try {
      const [r, e] = await Promise.all([leerRegistro(negocio.trim(), address(dueno)), leerCertificados(config.coleccion)]);
      setRegistro(r); setEmitidos(e);
    } catch (e) { setError(traducir(e)); }
  }, [dueno, config, negocio]);
  useEffect(() => { cargar(); }, [cargar]);

  function actualizar(nueva: ConfigReconocimientos | null) { guardarConfig(dueno, nueva); setConfig(nueva); }
  const estado = { onEstado: (e: 'firma' | 'confirmacion') => setFase(e === 'firma' ? 'Revisa la solicitud en tu wallet…' : 'Esperando confirmación de la red…') };

  async function ejecutar(accion: () => Promise<{ texto: string; firma: string }>) {
    setOcupado(true); setError(''); setResultado(null); setFase('Preparando…');
    try { setResultado(await accion()); await cargar(); } catch (e) { setError(traducir(e)); } finally { setOcupado(false); setFase(''); }
  }

  const crear = (evento: React.FormEvent) => { evento.preventDefault(); ejecutar(async () => {
    const r = await crearColeccion(wallet, connection, negocio, uri, estado);
    actualizar({ coleccion: r.coleccion, uri: r.uri });
    return { texto: 'Colección creada.', firma: r.firma };
  }); };

  const emitir = (idCliente: number, hito: number) => ejecutar(async () => {
    const r = await emitirCertificado(wallet, connection, config!, negocio, idCliente, hito, wallets[idCliente + ':' + hito] ?? '', estado);
    const costo = r.costoSol === null ? 'Medición de saldo no disponible.' : `Costo estimado: ${r.costoSol.toFixed(6)} SOL.`;
    return { texto: `${nombreCertificado(hito)} emitido. ${costo}`, firma: r.firma };
  });

  const pendientes = registro && config ? registro.clientes.flatMap((c) =>
    hitosPendientes(registro.direccion, c.idCliente, c.compras, emitidos).map((hito) => ({ cliente: c, hito }))) : [];
  const nombreDe = (id: number) => registro?.clientes.find((c) => c.idCliente === id)?.nombre ?? '#' + id;

  return <>
    <div className="section-heading"><div><p className="eyebrow">METAPLEX CORE · NFT</p><h2>Reconocimientos por compras</h2></div><span className="tag">Hitos: {HITOS.join(', ')} compras</span></div>
    {!wallet.publicKey ? <section className="panel"><p className="help">Conecta la wallet que es autoridad de tu registro.</p></section> : <>
    <div className="two-columns">
      <section className="panel">
        <div className="panel-heading"><h3>Colección</h3><span className="small-note">Con firma</span></div>
        <label>Nombre del negocio<input value={negocio} onChange={(e) => setNegocio(e.target.value)} disabled={ocupado} /></label>
        {!config ? <>
          <form onSubmit={crear}><fieldset disabled={ocupado}>
            <label>URL de la metadata (JSON público)<input value={uri} onChange={(e) => setUri(e.target.value)} placeholder="https://raw.githubusercontent.com/usuario/repo/main/metadata.json" spellCheck={false} required /><span className="help">Se usa para la colección y para cada certificado. Un enlace github.com/…/blob/… se convierte a raw.</span></label>
            <button className="button primary">{ocupado ? 'Creando…' : 'Crear colección'}</button>
          </fieldset></form>
          <details className="technical-details"><summary>Usar una colección que ya creaste</summary>
            <label>Dirección de la colección<input value={coleccionExistente} onChange={(e) => setColeccionExistente(e.target.value)} spellCheck={false} /></label>
            <button className="button secondary" disabled={!coleccionExistente.trim() || !uri.trim()} onClick={() => { try { actualizar({ coleccion: coleccionExistente.trim(), uri: uriMetadata(uri) }); } catch (e) { setError(traducir(e)); } }}>Usar esta colección</button>
          </details>
        </> : <>
          <p className="label">Colección</p><a href={enlaceCuenta(config.coleccion)} target="_blank" rel="noreferrer"><code className="address">{config.coleccion}</code></a>
          <label>Metadata de los certificados<input value={uri} onChange={(e) => setUri(e.target.value)} spellCheck={false} /></label>
          <button className="button secondary" disabled={ocupado || uri === config.uri} onClick={() => { try { actualizar({ ...config, uri: uriMetadata(uri) }); setUri(uriMetadata(uri)); } catch (e) { setError(traducir(e)); } }}>Guardar metadata</button>
          <button className="text-button" onClick={() => actualizar(null)}>Configurar otra colección</button>
        </>}
      </section>
      <section className="panel">
        <div className="panel-heading"><h3>Pendientes</h3><span className="small-note">Clientes que ya alcanzaron un hito</span></div>
        {!config ? <p className="help">Crea la colección primero.</p> : !registro ? <p className="help">No se encontró el registro de “{negocio}” para esta wallet.</p> :
          pendientes.length === 0 ? <p className="help">No hay reconocimientos pendientes. Las ventas con wallet de reconocimiento los emiten automáticamente.</p> :
          pendientes.map(({ cliente, hito }) => <div key={cliente.idCliente + ':' + hito} className="two-fields">
            <label>{cliente.nombre} · {nombreCertificado(hito)}<input value={wallets[cliente.idCliente + ':' + hito] ?? ''} onChange={(e) => setWallets({ ...wallets, [cliente.idCliente + ':' + hito]: e.target.value })} placeholder="Wallet del cliente" spellCheck={false} autoComplete="off" disabled={ocupado} /></label>
            <button className="button" disabled={ocupado || !(wallets[cliente.idCliente + ':' + hito] ?? '').trim()} onClick={() => emitir(cliente.idCliente, hito)}>Emitir</button>
          </div>)}
      </section>
    </div>
    {ocupado && <p className="notice information" role="status">{fase}</p>}
    {resultado && <p className="notice success" role="status"><strong>{resultado.texto}</strong><br/><a href={enlaceTransaccion(resultado.firma)} target="_blank" rel="noreferrer">Ver transacción en Explorer</a></p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    {config && <section className="panel">
      <div className="panel-heading"><h3>Emitidos</h3><button className="text-button" onClick={cargar} disabled={ocupado}>Actualizar</button></div>
      {emitidos.length === 0 ? <p className="help">Todavía no hay certificados en esta colección.</p> :
        <ul>{emitidos.map((e) => <li key={e.direccion}>{nombreCertificado(e.hito)} · {nombreDe(e.cliente)} → <code>{corta(e.owner)}</code> · <a href={enlaceCuenta(e.direccion)} target="_blank" rel="noreferrer">ver asset</a></li>)}</ul>}
    </section>}
    </>}
    <aside className="explanation"><strong>Cada certificado es una cuenta.</strong><p>Con Metaplex Core cada reconocimiento es un Asset: una cuenta propia con dueño, metadata y atributos on-chain (hito, cliente y registro). El negocio cubre la creación. El Asset nace congelado y el negocio conserva la autoridad para descongelarlo.</p></aside>
  </>;
}
