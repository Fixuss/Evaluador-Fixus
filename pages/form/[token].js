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
const IDS_RESPUESTA = [...PREGUNTAS.map(q => q.id), ...COMERCIALES.flatMap(q => [q.id, q.detalleId, q.montoId].filter(Boolean))]

// Devuelve el primer cliente o proveedor cargado sin un CUIT de 11 dígitos.
function faltaCuit(form) {
  for (const [id, tipo] of [['clientes_tabla','cliente'], ['proveedores_tabla','proveedor']]) {
    const i = (form[id] || []).findIndex(it => it.nombre?.trim() && (it.cuit || '').replace(/\D/g, '').length !== 11)
    if (i >= 0) return `Falta completar el CUIT (11 números) del ${tipo} ${i+1}: ${form[id][i].nombre.trim()}.`
  }
  return ''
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
    <div className="card section-gap card--indigo">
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
          <input aria-label={`CUIT ${i+1}`} placeholder="CUIT" inputMode="numeric" value={it.cuit} onChange={e=>upd(i,'cuit',e.target.value)} onBlur={e=>upd(i,'cuit',fmtCuit(e.target.value))} style={{ ...INP, flex:'2 1 160px', width:'auto', minWidth:0 }} />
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
  const [errMsg, setErrMsg] = useState('')

  useEffect(() => {
    if (!token) return
    fetch(`/api/formulario?token=${token}`)
      .then(r => r.json())
      .then(d => {
        if (!d.data) { setStatus('notfound'); return }
        if (d.data.submitted) { setStatus('already_submitted'); setEntry(d.data); return }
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

  const handleSubmit = async () => {
    if (!form?.razon?.trim()) { setErrMsg('Por favor completá al menos la Razón Social antes de enviar.'); return }
    const error = faltaCuit(form)
    if (error) { setErrMsg(error); return }
    setErrMsg('')
    setStatus('submitting')
    try {
      const res = await fetch('/api/formulario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', payload: { token, respuesta: form } }),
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
        {status === 'error' && <EstadoFinal icon="⚠️" title="Error al cargar" color='#D97706' text="Ocurrió un error inesperado. Intentá recargar la página." />}
        {status === 'already_submitted' && <EstadoFinal icon="✅" title="Formulario ya enviado" color='#059669' text={`Este formulario ya fue completado. El equipo de Fixus tiene la información. ¡Gracias${razon ? `, ${razon}` : ''}!`} />}
        {status === 'submitted' && <EstadoFinal icon="🎉" title="¡Formulario enviado!" color='#059669' text="Tu información fue recibida. El equipo de Fixus se pondrá en contacto a la brevedad. ¡Muchas gracias!" />}

        {(status === 'ready' || status === 'submitting') && form && (
          <>
            <div style={{ background:'#fff', border:'1px solid rgba(74,105,204,.18)', borderRadius:12, padding:'16px 20px', marginBottom:24, fontSize:14, color:'#334155', lineHeight:1.6 }}>
              <strong style={{ color:'#0e2c50' }}>Son 9 preguntas cortas, unos 10 minutos.</strong> Respondé con tus palabras, nosotros nos ocupamos de la redacción. Podés usar el micrófono del teclado. Lo que escribas se guarda en este dispositivo. Por cada cliente o proveedor que cargues, necesitamos su CUIT.
            </div>
            {PREGUNTAS.map((q, i) => (
              <div key={q.id} className="card section-gap card--indigo">
                <div className="card-body">
                  <label htmlFor={q.id} style={{ display:'block', fontSize:15, fontWeight:700, color:'#0e2c50', marginBottom:4 }}>{i+1}. {q.label}</label>
                  <div style={{ fontSize:13, color:'#64748b', marginBottom:10 }}>{q.ayuda}</div>
                  {q.colPct
                    ? <Filas id={q.id} colPct={q.colPct} form={form} setForm={setForm} />
                    : <textarea id={q.id} rows={4} value={form[q.id] || ''} onChange={e => setForm(f => ({ ...f, [q.id]: e.target.value }))} style={{ ...INP, resize:'vertical', lineHeight:1.5 }} />}
                </div>
              </div>
            ))}
            <div style={{ margin:'28px 0 12px', fontSize:14, color:'#334155' }}><strong style={{ color:'#0e2c50' }}>Para terminar:</strong> con esto vemos si podemos ofrecerte otras herramientas.</div>
            {COMERCIALES.map((q, i) => <Comercial key={q.id} q={q} numero={PREGUNTAS.length + i + 1} form={form} setForm={setForm} />)}
            {errMsg && (
              <div style={{ marginTop:20, padding:'12px 16px', background:'#FEF2F2', border:'1px solid #FECACA', borderRadius:10, fontSize:13, color:'#DC2626' }}>
                {errMsg}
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
