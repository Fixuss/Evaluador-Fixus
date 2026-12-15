// Preguntas y controles que comparten el formulario del cliente y la pantalla del analista.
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
// Tolera respuestas a medias: la pantalla del analista no exige completar todo.
function volcarSolicitud(form) {
  const fin = form.fin || {}
  const inst = INSTRUMENTOS.filter(i => fin.instrumentos?.includes(i))
  const dest = Object.keys(DESTINOS).filter(d => fin.destinos?.includes(d))
  const total = moneda => inst.filter(i => monedaDe(fin, i) === moneda).reduce((s, i) => s + Number((fin.montos?.[i] || '').replace(/\D/g, '')), 0)
  const pesos = total('$'), usd = total('USD')
  const prestamo = inst.includes('Préstamo bancario') && fin.plazo
  const detalleInst = inst.map(i => [i, fin.montos?.[i] && `${monedaDe(fin, i)} ${fin.montos[i]}`, i === 'Préstamo bancario' && fin.plazo && `a ${fin.plazo} meses`].filter(Boolean).join(' ')).join(' + ')
  const detalleDest = dest.map(d => { const t = (fin.detalles?.[d] || '').trim().replace(/\.+$/, ''); return t ? `${d}: ${t}` : d }).join('. ')
  return {
    ...form,
    // Sin dólares queda el número solo, como siempre; las monedas no se suman entre sí.
    sol_monto: !usd ? (pesos ? miles(String(pesos)) : '') : [pesos && `$ ${miles(String(pesos))}`, `USD ${miles(String(usd))}`].filter(Boolean).join(' + '),
    sol_plazo: prestamo ? `${fin.plazo} meses (préstamo bancario)` : '',
    sol_destino: [detalleDest, detalleInst && `Instrumentos: ${detalleInst}`, usd && 'La empresa declara facturar en dólares'].filter(Boolean).join('. '),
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

export { INP, PREGUNTAS, COMERCIALES, IDS_RESPUESTA, faltaFinanciamiento, faltaComercial, faltaCuit, volcarSolicitud, Financiamiento, Comercial, Filas, Opcion }
