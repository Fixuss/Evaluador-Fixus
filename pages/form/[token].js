import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { normalizePerfil } from '../../lib/perfil'

const INP = { width:'100%', boxSizing:'border-box', padding:'11px 12px', fontSize:16, border:'1px solid #c9d2ee', borderRadius:8, background:'#fff', fontFamily:'inherit', color:'#1a2840' }

// Versión corta para el cliente. Lo que no se pregunta acá (identificación,
// accionistas, facturación, solicitud) llega precargado desde el perfil del
// analista y se conserva tal cual al enviar.
const PREGUNTAS = [
  { id:'historia', label:'¿Cómo empezó la empresa y a qué se dedica hoy?', ayuda:'Año de inicio, quiénes la fundaron, cómo creció y qué hace actualmente.' },
  { id:'productos', label:'¿Qué vende y cómo lo comercializa?', ayuda:'Productos o servicios, en qué zonas y por qué canales.' },
  { id:'clientes_tabla', label:'¿Quiénes son sus principales clientes?', ayuda:'Nombre, CUIT y porcentaje aproximado.', colPct:'% de ventas' },
  { id:'proveedores_tabla', label:'¿Quiénes son sus principales proveedores?', ayuda:'Nombre, CUIT y porcentaje aproximado.', colPct:'% de compras' },
  { id:'infraestructura', label:'¿Con qué cuenta para operar?', ayuda:'Instalaciones, equipos, vehículos, personal y certificaciones.' },
  { id:'ventajas_competitivas', label:'¿Qué la diferencia de su competencia?', ayuda:'Por qué sus clientes la eligen.' },
  { id:'oportunidades_crecimiento', label:'¿Qué planes y desafíos tiene para los próximos años?', ayuda:'Inversiones, nuevos mercados y lo que hoy les preocupa.' },
]

// Preguntas comerciales: no forman parte de la reseña que se envía a las SGR.
const COMERCIALES = [
  { id:'cheques_terceros', label:'¿Reciben cheques de terceros?', detalleId:'cheques_uso', detalle:'¿Qué hacen con ellos? Podés marcar varias.', opciones:['Los depositamos al vencimiento','Los entregamos a proveedores','Los descontamos o vendemos'], montoId:'cheques_monto', monto:'Monto aproximado por mes (opcional)' },
  { id:'inversiones', label:'¿La empresa tiene inversiones o fondos disponibles para invertir?', detalleId:'inversiones_tipo', detalle:'¿Dónde los tienen? Podés marcar varias.', opciones:['Cuenta bancaria, sin invertir','Plazo fijo','Fondos comunes de inversión','Dólares','Bonos, acciones u obligaciones','Otro'] },
]
const INSTRUMENTOS = ['Cheque propio', 'Cheques de terceros', 'Préstamo bancario']
const DESTINOS = {
  'Capital de trabajo': 'Contanos para qué: compra de mercadería o insumos, stock, plazo a clientes, inicio de una obra o contrato, etc.',
  'Proyecto de inversión': 'Contanos qué van a comprar o construir, cuánto cuesta en total y qué esperan lograr.',
}
const IDS_RESPUESTA = ['fin', ...PREGUNTAS.map(q => q.id), ...COMERCIALES.flatMap(q => [q.id, q.detalleId, q.montoId].filter(Boolean))]

const miles = v => { const d = (v || '').replace(/\D/g, ''); return d ? Number(d).toLocaleString('es-AR') : '' }

function faltaFinanciamiento(form) {
  const fin = form.fin || {}
  const inst = fin.instrumentos || []
  const dest = fin.destinos || []
  if (!inst.length) return ['En el financiamiento, marcá al menos una opción.', '#fin-instrumentos']
  const sinMonto = inst.find(i => !fin.montos?.[i])
  if (sinMonto) return [`En el financiamiento, falta el monto de: ${sinMonto}.`, `[aria-label="Monto ${sinMonto}"]`]
  if (inst.includes('Préstamo bancario') && !fin.plazo) return ['En el financiamiento, falta el plazo del préstamo.', '[aria-label="Plazo en meses"]']
  if (!dest.length) return ['En el financiamiento, marcá el destino de los fondos.', '#fin-destinos']
  const sinDetalle = dest.find(d => !fin.detalles?.[d]?.trim())
  if (sinDetalle) return [`En el financiamiento, contanos un poco más sobre: ${sinDetalle}.`, `[aria-label="Detalle ${sinDetalle}"]`]
  return null
}

function faltaComercial(form) {
  for (const q of COMERCIALES) {
    if (!form[q.id]) return [`Falta responder: ${q.label}`, `#campo-${q.id}`]
    if (form[q.id] === 'Sí' && !(form[q.detalleId] || []).length) return [`Marcá al menos una opción en: ${q.label}`, `#campo-${q.id}`]
  }
  return null
}

// Solo se puede pedir en dólares si la empresa factura en dólares.
const monedaDe = (fin, i) => fin.facturaUsd && fin.monedas?.[i] === 'USD' ? 'USD' : '$'

// Pasa la respuesta a los campos que ya usan el perfil y la reseña.
function volcarSolicitud(form) {
  const fin = form.fin || {}
  const inst = INSTRUMENTOS.filter(i => fin.instrumentos?.includes(i))
  const dest = Object.keys(DESTINOS).filter(d => fin.destinos?.includes(d))
  const total = moneda => inst.filter(i => monedaDe(fin, i) === moneda).reduce((s, i) => s + Number((fin.montos?.[i] || '').replace(/\D/g, '')), 0)
  const pesos = total('$'), usd = total('USD')
  const prestamo = inst.includes('Préstamo bancario')
  const detalleInst = inst.map(i => `${i} ${monedaDe(fin, i)} ${fin.montos[i]}${i === 'Préstamo bancario' ? ` a ${fin.plazo} meses` : ''}`).join(' + ')
  const detalleDest = dest.map(d => `${d}: ${fin.detalles[d].trim().replace(/\.+$/, '')}`).join('. ')
  return {
    ...form,
    // Sin dólares queda el número solo, como siempre; las monedas no se suman entre sí.
    sol_monto: !usd ? miles(String(pesos)) : [pesos && `$ ${miles(String(pesos))}`, `USD ${miles(String(usd))}`].filter(Boolean).join(' + '),
    sol_plazo: prestamo ? `${fin.plazo} meses (préstamo bancario)` : '',
    sol_destino: `${detalleDest}. Instrumentos: ${detalleInst}${usd ? '. La empresa declara facturar en dólares' : ''}`,
    destino_fondos: '',
  }
}

function Financiamiento({ numero, form, setForm }) {
  const fin = form.fin || {}
  const inst = fin.instrumentos || []
  const dest = fin.destinos || []
  const set = cambios => setForm(f => ({ ...f, fin: { ...(f.fin || {}), ...cambios } }))
  const alternar = (lista, v) => lista.includes(v) ? lista.filter(x => x !== v) : [...lista, v]
  const sub = { fontSize:13, color:'#64748b', margin:'14px 0 8px' }
  return (
    <div className="card section-gap card--indigo">
      <div className="card-body">
        <div style={{ fontSize:15, fontWeight:700, color:'#0e2c50' }}>{numero}. ¿Qué financiamiento necesitan?</div>
        <div id="fin-instrumentos" style={sub}>¿Con qué instrumento? Podés combinar varios.</div>
        <div style={{ marginBottom:8 }}>
          <Opcion type="checkbox" checked={!!fin.facturaUsd} onChange={() => set({ facturaUsd: !fin.facturaUsd })}>Facturamos en dólares (permite pedir en USD)</Opcion>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {INSTRUMENTOS.map(i => (
            <div key={i} style={{ display:'flex', flexDirection:'column', gap:8 }}>
              <Opcion type="checkbox" checked={inst.includes(i)} onChange={() => set({ instrumentos: alternar(inst, i) })}>{i}</Opcion>
              {inst.includes(i) && (
                <div style={{ display:'flex', flexWrap:'wrap', gap:8, paddingLeft:16 }}>
                  {fin.facturaUsd && (
                    <label style={{ flex:'0 0 80px', fontSize:12, color:'#64748b' }}>Moneda
                      <select aria-label={`Moneda ${i}`} value={monedaDe(fin, i)} onChange={e => set({ monedas: { ...fin.monedas, [i]: e.target.value } })} style={{ ...INP, marginTop:4, padding:'11px 6px' }}>
                        <option value="$">$</option>
                        <option value="USD">USD</option>
                      </select>
                    </label>
                  )}
                  <label style={{ flex:'2 1 130px', minWidth:0, fontSize:12, color:'#64748b' }}>{fin.facturaUsd ? 'Monto' : 'Monto en pesos'}
                    <input aria-label={`Monto ${i}`} inputMode="numeric" value={fin.montos?.[i] || ''} onChange={e => set({ montos: { ...fin.montos, [i]: miles(e.target.value) } })} style={{ ...INP, marginTop:4 }} />
                  </label>
                  {i === 'Préstamo bancario' && (
                    <label style={{ flex:'1 1 100px', fontSize:12, color:'#64748b' }}>Plazo en meses
                      <input aria-label="Plazo en meses" inputMode="numeric" value={fin.plazo || ''} onChange={e => set({ plazo: e.target.value.replace(/\D/g, '') })} style={{ ...INP, marginTop:4 }} />
                    </label>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
        <div id="fin-destinos" style={sub}>¿Para qué es? Podés marcar ambos.</div>
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          {Object.entries(DESTINOS).map(([d, ayuda]) => (
            <div key={d} style={{ display:'flex', flexDirection:'column', gap:8 }}>
              <Opcion type="checkbox" checked={dest.includes(d)} onChange={() => set({ destinos: alternar(dest, d) })}>{d}</Opcion>
              {dest.includes(d) && (
                <>
                  <div style={{ fontSize:13, color:'#64748b' }}>{ayuda}</div>
                  <textarea aria-label={`Detalle ${d}`} rows={3} value={fin.detalles?.[d] || ''} onChange={e => set({ detalles: { ...fin.detalles, [d]: e.target.value } })} style={{ ...INP, resize:'vertical', lineHeight:1.5 }} />
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// Devuelve el primer cliente o proveedor local cargado sin un CUIT de 11 dígitos.
function faltaCuit(form) {
  for (const [id, tipo] of [['clientes_tabla','cliente'], ['proveedores_tabla','proveedor']]) {
    const i = (form[id] || []).findIndex(it => it.nombre?.trim() && !it.exterior && (it.cuit || '').replace(/\D/g, '').length !== 11)
    if (i >= 0) return [`Falta completar el CUIT (11 números) del ${tipo} ${i+1}: ${form[id][i].nombre.trim()}.`, `#campo-${id} [aria-label="CUIT ${i+1}"]`]
  }
  return null
}

function Opcion({ type, name, checked, onChange, children }) {
  return (
    <label style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', border:'1px solid #c9d2ee', borderRadius:8, fontSize:14, color:'#1a2840', cursor:'pointer', background: checked ? '#eef2ff' : '#fff' }}>
      <input type={type} name={name} checked={checked} onChange={onChange} style={{ width:18, height:18, margin:0 }} />
      {children}
    </label>
  )
}

function Comercial({ q, numero, form, setForm }) {
  const marcadas = form[q.detalleId] || []
  const set = (id, v) => setForm(f => ({ ...f, [id]: v }))
  return (
    <div id={`campo-${q.id}`} className="card section-gap card--indigo">
      <div className="card-body">
        <div style={{ fontSize:15, fontWeight:700, color:'#0e2c50', marginBottom:10 }}>{numero}. {q.label}</div>
        <div style={{ display:'flex', gap:8 }}>
          {['Sí','No'].map(v => <Opcion key={v} type="radio" name={q.id} checked={form[q.id] === v} onChange={() => set(q.id, v)}>{v}</Opcion>)}
        </div>
        {form[q.id] === 'Sí' && (
          <div style={{ marginTop:14, display:'flex', flexDirection:'column', gap:8 }}>
            <div style={{ fontSize:13, color:'#64748b' }}>{q.detalle}</div>
            {q.opciones.map(o => (
              <Opcion key={o} type="checkbox" checked={marcadas.includes(o)} onChange={() => set(q.detalleId, marcadas.includes(o) ? marcadas.filter(x => x !== o) : [...marcadas, o])}>{o}</Opcion>
            ))}
            {q.montoId && <input aria-label={q.monto} placeholder={q.monto} inputMode="numeric" value={form[q.montoId] || ''} onChange={e => set(q.montoId, e.target.value)} style={INP} />}
          </div>
        )}
      </div>
    </div>
  )
}

function fmtCuit(v) {
  const d = (v || '').replace(/\D/g, '')
  return d.length === 11 ? `${d.slice(0,2)}-${d.slice(2,10)}-${d.slice(10)}` : v
}

function Filas({ id, colPct, form, setForm }) {
  const items = form[id] || []
  const upd = (i, f, v) => setForm(p => { const a=[...(p[id]||[])]; a[i]={...a[i],[f]:v}; return {...p,[id]:a} })
  const add = () => setForm(p => ({ ...p, [id]:[...(p[id]||[]),{nombre:'',cuit:'',porcentaje:''}] }))
  return (
    <div>
      {items.map((it,i)=>(
        <div key={i} style={{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:12, paddingBottom:12, borderBottom:'1px solid #e8edf8' }}>
          <input aria-label={`Nombre ${i+1}`} placeholder={`${i+1}. Nombre o razón social`} value={it.nombre} onChange={e=>upd(i,'nombre',e.target.value)} style={{ ...INP, flex:'1 1 100%' }} />
          <input aria-label={`${colPct} ${i+1}`} placeholder={colPct} inputMode="decimal" value={it.porcentaje} onChange={e=>upd(i,'porcentaje',e.target.value)} style={{ ...INP, flex:'1 1 100px', width:'auto', minWidth:0 }} />
          <input aria-label={`CUIT ${i+1}`} placeholder={it.exterior ? 'Sin CUIT' : 'CUIT'} disabled={!!it.exterior} inputMode="numeric" value={it.cuit} onChange={e=>upd(i,'cuit',e.target.value)} onBlur={e=>upd(i,'cuit',fmtCuit(e.target.value))} style={{ ...INP, flex:'2 1 160px', width:'auto', minWidth:0, ...(it.exterior ? { background:'#f1f5f9' } : {}) }} />
          {(it.exterior || (it.nombre?.trim() && !it.cuit)) && (
            <label style={{ flex:'1 1 100%', display:'flex', alignItems:'center', gap:8, fontSize:13, color:'#64748b', cursor:'pointer' }}>
              <input type="checkbox" aria-label={`Del exterior ${i+1}`} checked={!!it.exterior} onChange={()=>setForm(p => { const a=[...(p[id]||[])]; a[i]={...a[i],exterior:!it.exterior,cuit:''}; return {...p,[id]:a} })} style={{ width:18, height:18, margin:0 }} />
              Es del exterior (no tiene CUIT)
            </label>
          )}
        </div>
      ))}
      <button type="button" className="btn btn-ghost" onClick={add} style={{ fontSize:13 }}>+ Agregar otro</button>
    </div>
  )
}

function EstadoFinal({ icon, title, text, color='#059669' }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:'60vh', gap:20, padding:'40px 20px' }}>
      <div style={{ fontSize:56 }}>{icon}</div>
      <div style={{ textAlign:'center' }}>
        <div style={{ fontSize:22, fontWeight:700, color, marginBottom:10 }}>{title}</div>
        <div style={{ fontSize:15, color:'#475569', maxWidth:480, lineHeight:1.6 }}>{text}</div>
      </div>
    </div>
  )
}

export default function FormularioCliente() {
  const router = useRouter()
  const { token } = router.query

  const [status, setStatus] = useState('loading')
  const [entry, setEntry] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const setErrMsg = (msg, campo) => setError(msg ? { msg, campo } : null)

  useEffect(() => {
    if (!token) return
    fetch(`/api/formulario?token=${token}`)
      .then(r => r.json())
      .then(d => {
        if (!d.data) { setStatus('notfound'); return }
        if (d.data.submitted) { setStatus('already_submitted'); setEntry(d.data); return }
        if (d.data.vencido) { setStatus('expired'); return }
        setEntry(d.data)
        let borrador = null
        try { borrador = JSON.parse(window.localStorage.getItem(`fixus_form_${token}`)) } catch {}
        setForm(normalizePerfil({ ...(d.data.prefill || {}), ...(borrador || {}) }))
        setStatus('ready')
      })
      .catch(() => setStatus('error'))
  }, [token])

  // Guarda solo las respuestas del cliente, para que pueda seguir más tarde.
  useEffect(() => {
    if (!token || !form || status !== 'ready') return
    const respuestas = Object.fromEntries(IDS_RESPUESTA.map(id => [id, form[id]]))
    try { window.localStorage.setItem(`fixus_form_${token}`, JSON.stringify(respuestas)) } catch {}
  }, [token, form, status])

  // Lleva al cliente hasta el dato que falta y lo marca.
  useEffect(() => {
    const el = error?.campo && document.querySelector(error.campo)
    if (!el) return
    el.style.outline = '3px solid #DC2626'
    el.style.outlineOffset = '3px'
    el.scrollIntoView({ behavior:'smooth', block:'center' })
    if (el.matches('input, textarea')) el.focus({ preventScroll:true })
    return () => { el.style.outline = ''; el.style.outlineOffset = '' }
  }, [error])

  // El aviso de dato faltante se borra apenas el cliente sigue completando.
  useEffect(() => { setErrMsg('') }, [form])

  const handleSubmit = async () => {
    if (!form?.razon?.trim()) { setErrMsg('Por favor completá al menos la Razón Social antes de enviar.'); return }
    const falta = faltaFinanciamiento(form) || faltaCuit(form) || faltaComercial(form)
    if (falta) { setErrMsg(...falta); return }
    setErrMsg('')
    setStatus('submitting')
    try {
      const res = await fetch('/api/formulario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', payload: { token, respuesta: volcarSolicitud(form) } }),
      })
      const d = await res.json()
      if (d.ok) {
        try { window.localStorage.removeItem(`fixus_form_${token}`) } catch {}
        setStatus('submitted')
      }
      else { setErrMsg(d.error || 'Error al enviar. Intentá de nuevo.'); setStatus('ready') }
    } catch {
      setErrMsg('Error de conexión. Verificá tu internet e intentá de nuevo.')
      setStatus('ready')
    }
  }

  const razon = entry?.razon || entry?.prefill?.razon || ''

  return (
    <>
      <Head>
        <title>{razon ? `Formulario — ${razon} · Fixus` : 'Formulario Empresarial · Fixus'}</title>
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div style={{ maxWidth:780, margin:'0 auto', padding:'28px 16px 60px' }}>
        <div style={{ background:'linear-gradient(135deg, #0e2c50 0%, #1a3c5e 100%)', borderRadius:14, padding:'24px 28px', marginBottom:24, color:'#fff' }}>
          <div style={{ display:'flex', alignItems:'center', gap:14, marginBottom: razon ? 12 : 0 }}>
            <img src="/logo_white.png" alt="Fixus" style={{ height:36, width:'auto', objectFit:'contain' }} />
            <div>
              <div style={{ fontSize:18, fontWeight:700 }}>Formulario de Perfil Empresarial</div>
            </div>
          </div>
          {razon && (
            <div style={{ borderTop:'1px solid rgba(255,255,255,.15)', marginTop:14, paddingTop:14, fontSize:13, opacity:.9 }}>
              Empresa: <strong>{razon}</strong>
            </div>
          )}
        </div>

        {status === 'loading' && (
          <div style={{ display:'flex', justifyContent:'center', padding:60 }}>
            <span className="spinner" style={{ width:32, height:32, borderWidth:3 }} />
          </div>
        )}
        {status === 'notfound' && <EstadoFinal icon="🔍" title="Formulario no encontrado" color='#DC2626' text="El link no es válido o fue eliminado. Pedile un nuevo link al analista de Fixus." />}
        {status === 'expired' && <EstadoFinal icon="⏳" title="El link venció" color='#D97706' text="Por seguridad, los links duran 30 días. Pedile uno nuevo al analista de Fixus." />}
        {status === 'error' && <EstadoFinal icon="⚠️" title="Error al cargar" color='#D97706' text="Ocurrió un error inesperado. Intentá recargar la página." />}
        {status === 'already_submitted' && <EstadoFinal icon="✅" title="Formulario ya enviado" color='#059669' text={`Este formulario ya fue completado. El equipo de Fixus tiene la información. ¡Gracias${razon ? `, ${razon}` : ''}!`} />}
        {status === 'submitted' && <EstadoFinal icon="🎉" title="¡Formulario enviado!" color='#059669' text="Tu información fue recibida. El equipo de Fixus se pondrá en contacto a la brevedad. ¡Muchas gracias!" />}

        {(status === 'ready' || status === 'submitting') && form && (
          <>
            <div style={{ background:'#fff', border:'1px solid rgba(74,105,204,.18)', borderRadius:12, padding:'16px 20px', marginBottom:24, fontSize:14, color:'#334155', lineHeight:1.6 }}>
              <strong style={{ color:'#0e2c50' }}>Son 10 preguntas, unos 15 minutos.</strong> Respondé con tus palabras, nosotros nos ocupamos de la redacción. Podés usar el micrófono del teclado. Lo que escribas se guarda en este dispositivo. Por cada cliente o proveedor que cargues, necesitamos su CUIT.
            </div>
            <Financiamiento numero={1} form={form} setForm={setForm} />
            <div style={{ margin:'28px 0 12px', fontSize:14, color:'#0e2c50', fontWeight:700 }}>Ahora, sobre la empresa</div>
            {PREGUNTAS.map((q, i) => (
              <div key={q.id} id={`campo-${q.id}`} className="card section-gap card--indigo">
                <div className="card-body">
                  <label htmlFor={q.id} style={{ display:'block', fontSize:15, fontWeight:700, color:'#0e2c50', marginBottom:4 }}>{i+2}. {q.label}</label>
                  <div style={{ fontSize:13, color:'#64748b', marginBottom:10 }}>{q.ayuda}</div>
                  {q.colPct
                    ? <Filas id={q.id} colPct={q.colPct} form={form} setForm={setForm} />
                    : <textarea id={q.id} rows={4} value={form[q.id] || ''} onChange={e => setForm(f => ({ ...f, [q.id]: e.target.value }))} style={{ ...INP, resize:'vertical', lineHeight:1.5 }} />}
                </div>
              </div>
            ))}
            <div style={{ margin:'28px 0 12px', fontSize:14, color:'#334155' }}><strong style={{ color:'#0e2c50' }}>Para terminar:</strong> con esto vemos si podemos ofrecerte otras herramientas.</div>
            {COMERCIALES.map((q, i) => <Comercial key={q.id} q={q} numero={PREGUNTAS.length + i + 2} form={form} setForm={setForm} />)}
            {error && (
              <div role="alert" style={{ position:'fixed', left:12, right:12, bottom:12, zIndex:50, maxWidth:750, margin:'0 auto', padding:'12px 16px', background:'#FEF2F2', border:'1px solid #FECACA', borderRadius:10, boxShadow:'0 6px 20px rgba(0,0,0,.15)', fontSize:14, color:'#DC2626' }}>
                {error.msg}
              </div>
            )}
            <div style={{ marginTop:28, display:'flex', flexWrap:'wrap', alignItems:'center', gap:14 }}>
              <button className="btn btn-success" onClick={handleSubmit} disabled={status === 'submitting'} style={{ fontSize:15, padding:'13px 32px', fontWeight:700 }}>
                {status === 'submitting' ? <><span className="spinner" /> Enviando…</> : '✓ Enviar formulario'}
              </button>
              <div style={{ fontSize:12, color:'#94a3b8' }}>Datos enviados de forma segura a Fixus</div>
            </div>
          </>
        )}
      </div>
    </>
  )
}
