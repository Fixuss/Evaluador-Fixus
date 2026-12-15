import Anthropic from '@anthropic-ai/sdk'
import { requireSesion } from '../../lib/sesion'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Etapa 7②/①1 (12-oct-2026): agregado el mismo chequeo de sesión que
// pages/api/perfiles.js — este endpoint tampoco lo tenía (quien conociera
// la URL podía generar texto con la API de Anthropic a costo de Fixus,
// sin loguearse).
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  if (!requireSesion(req, res)) return

  const { secciones, empresa } = req.body
  if (!secciones || !Array.isArray(secciones)) {
    return res.status(400).json({ error: 'secciones requeridas' })
  }

  const bloqueResena = secciones
    .map(s => `**${s.titulo}**\n${s.texto}`)
    .join('\n\n')

  const systemPrompt = `Sos redactor de Fixus, una consultora financiera para PyMEs argentinas.

La reseña que vas a reescribir se envía a Sociedades de Garantía Recíproca (SGR) para presentar a la empresa y pedir su calificación. El análisis de riesgo lo hace la SGR.

Tu tarea es mejorar la redacción: dar fluidez, ordenar y corregir errores, sin extenderte.

Reglas:
- Mantené TODOS los datos factuales exactamente como están (montos, monedas, fechas, nombres, CUIT, porcentajes).
- No agregues opiniones, valoraciones, riesgos, debilidades, recomendaciones ni conclusiones crediticias.
- No inventes datos ni deduzcas efectos que no estén en el original (por ejemplo, coberturas, solvencia o proyecciones).
- Si el original incluye riesgos o desafíos declarados por la empresa, conservalos como tales, sin ampliarlos.
- Lo que el original presenta como declarado por la empresa tiene que seguir figurando como declarado.
- Tono formal, claro y directo, en español rioplatense. Sin relleno ni redundancias.
- Respetá los títulos, la numeración y el orden de las secciones recibidas.
- Respondé SOLO con la reseña reescrita, sin comentarios adicionales.
- Formato: cada sección con "**Título**\nTexto." separadas por línea en blanco. No uses "#".`

  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Transfer-Encoding', 'chunked')
  res.setHeader('Cache-Control', 'no-cache')

  try {
    const stream = await client.messages.stream({
      model: 'claude-opus-4-7',
      max_tokens: 4096,
      thinking: { type: 'adaptive' },
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: `Profesionaliza la siguiente reseña corporativa${empresa ? ` de ${empresa}` : ''}:\n\n${bloqueResena}`,
        },
      ],
    })

    for await (const chunk of stream) {
      if (
        chunk.type === 'content_block_delta' &&
        chunk.delta.type === 'text_delta'
      ) {
        res.write(chunk.delta.text)
      }
    }

    res.end()
  } catch (err) {
    console.error('Claude API error:', err)
    if (!res.headersSent) {
      res.status(500).json({ error: err.message })
    } else {
      res.end()
    }
  }
}
