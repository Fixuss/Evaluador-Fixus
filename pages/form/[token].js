import { useState, useEffect } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { normalizePerfil } from '../../lib/perfil'
import { INP, PREGUNTAS, COMERCIALES, IDS_RESPUESTA, faltaFinanciamiento, faltaComercial, faltaCuit, volcarSolicitud, Financiamiento, Comercial, Filas } from '../../components/formulario'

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
