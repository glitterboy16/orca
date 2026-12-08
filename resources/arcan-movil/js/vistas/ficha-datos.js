// A company's data: address, web and networks, contacts, projects and its library. Passwords stay on
// the computer: the phone only says that one is saved.
import { invocar } from '../api.js'
import { anadir, h } from '../dom.js'
import { ICONOS } from '../iconos.js'

/** Only web links become links; anything else (javascript:, file:) shows as text. */
function enlaceWeb(url, texto = url) {
  const limpio = String(url ?? '').trim()
  if (!limpio) {
    return null
  }
  const conEsquema = /^https?:\/\//i.test(limpio) ? limpio : `https://${limpio}`
  try {
    const valido = new URL(conEsquema)
    return h('a', { href: valido.href, target: '_blank', rel: 'noopener noreferrer' }, texto)
  } catch {
    return limpio
  }
}

function dato(nombre, valor) {
  return valor ? h('div', { class: 'dato' }, h('dt', null, nombre), h('dd', null, valor)) : null
}

function tarjeta(titulo, ...hijos) {
  const visibles = hijos.flat().filter(Boolean)
  return visibles.length
    ? h('section', { class: 'tarjeta' }, h('h2', null, titulo), h('dl', null, visibles))
    : null
}

const telefono = (t) => (t ? h('a', { href: `tel:${t.replace(/[^\d+]/g, '')}` }, t) : null)
const correo = (c) => (c ? h('a', { href: `mailto:${c}` }, c) : null)

function elementoBiblioteca(e) {
  if (e.apartado === 'contacto') {
    return h(
      'div',
      { class: 'dato' },
      h('dt', null, e.valor || 'Contacto'),
      h(
        'dd',
        null,
        e.titulo,
        e.telefono && h('div', null, telefono(e.telefono)),
        e.email && h('div', null, correo(e.email)),
        e.notas && h('div', { class: 'tenue pequeno texto-largo' }, e.notas)
      )
    )
  }
  if (e.apartado === 'credencial') {
    return h(
      'div',
      { class: 'dato' },
      h('dt', null, e.titulo),
      h(
        'dd',
        null,
        e.valor
          ? h('span', { class: 'mono' }, e.valor)
          : h('span', { class: 'tenue' }, 'Sin usuario'),
        e.enlace && h('div', null, enlaceWeb(e.enlace)),
        h(
          'div',
          { class: 'tenue pequeno' },
          e.tieneSecreto
            ? 'Contraseña guardada: solo se ve en el ordenador.'
            : 'Sin contraseña guardada.'
        )
      )
    )
  }
  return dato(e.titulo, e.apartado === 'asset' ? e.archivo || 'Archivo' : e.valor || e.notas || '—')
}

export async function pintarDatos(el, empresa) {
  const biblioteca = await invocar('biblioteca.listar', { empresaId: empresa.id }).catch(() => [])
  const grupo = (apartado) => biblioteca.filter((e) => e.apartado === apartado)
  const mapa = empresa.direccion
    ? h(
        'a',
        {
          href: `https://maps.apple.com/?q=${encodeURIComponent(empresa.direccion)}`,
          target: '_blank',
          rel: 'noopener noreferrer'
        },
        empresa.direccion
      )
    : null
  anadir(
    el,
    ...[
      tarjeta(
        'Empresa',
        dato('Dirección', mapa),
        dato('Web', enlaceWeb(empresa.webUrl)),
        dato('Instagram', enlaceWeb(empresa.instagramUrl)),
        dato('Facebook', enlaceWeb(empresa.facebookUrl)),
        dato('TikTok', enlaceWeb(empresa.tiktokUrl)),
        dato('Notas', empresa.notas && h('span', { class: 'texto-largo' }, empresa.notas)),
        dato('También', empresa.alias.length ? empresa.alias.join(', ') : null)
      ),
      tarjeta(
        'Contactos',
        empresa.contactos.map((c) => dato(c.rol === 'encargado' ? 'Encargado' : 'Dueño', c.nombre)),
        grupo('contacto').map(elementoBiblioteca)
      ),
      tarjeta(
        'Proyectos',
        empresa.proyectos.map((p) =>
          dato(
            p.nombre,
            p.repoUrl
              ? enlaceWeb(p.repoUrl, p.repoUrl.replace(/^https?:\/\//, ''))
              : 'Solo en el ordenador'
          )
        )
      ),
      tarjeta('Accesos', grupo('credencial').map(elementoBiblioteca)),
      tarjeta(
        'Datos',
        grupo('dato').map(elementoBiblioteca),
        grupo('asset').map(elementoBiblioteca)
      )
    ].filter(Boolean)
  )
  if (empresa.otrasDelDueno.length) {
    anadir(
      el,
      h('div', { class: 'seccion' }, h('h2', { class: 'etiqueta' }, 'Otras empresas del dueño')),
      h(
        'ul',
        { class: 'lista' },
        empresa.otrasDelDueno.map((o) =>
          h(
            'li',
            null,
            h(
              'a',
              { class: 'fila', href: `#/empresa/${encodeURIComponent(o.id)}` },
              h(
                'div',
                { class: 'fila-cuerpo' },
                h('div', { class: 'fila-titulo' }, h('span', null, o.nombre))
              ),
              h('span', { html: ICONOS.chevron })
            )
          )
        )
      )
    )
  }
}
