import { randomUUID } from 'node:crypto'
import type {
  Boveda,
  BovedaResumen,
  Contacto,
  Dueno,
  Empresa,
  EmpresaEntrada,
  EmpresaFila,
  Proyecto,
  Tarea,
  TareaConEmpresa
} from '../../../shared/arcan/arcan-tipos'
import type { ArcanSql, SqlSentencia } from './arcan-sql'
import { ESQUEMA_DATOS } from './arcan-esquema'
import { importarDatos, volcarDatos, type VolcadoArcan } from './arcan-copia'
import {
  aTarea,
  DUENO_PRINCIPAL,
  estadoDe,
  limpio,
  nombreDeCarpeta,
  numero,
  rolDe,
  texto,
  textoONulo,
  tipoDe
} from './arcan-filas'

export class ArcanRepositorio {
  constructor(private readonly sql: ArcanSql) {}

  async prepararEsquema(): Promise<void> {
    await this.sql.lote(ESQUEMA_DATOS.map((s) => ({ sql: s })))
  }

  async listarBovedas(): Promise<BovedaResumen[]> {
    const filas = await this.sql.consultar(
      `SELECT b.id, b.nombre, b.creada,
        (SELECT COUNT(*) FROM empresa e WHERE e.boveda_id = b.id) AS empresas,
        (SELECT COUNT(*) FROM tarea t JOIN empresa e ON e.id = t.empresa_id
          WHERE e.boveda_id = b.id AND t.hecha = 0) AS tareas
      FROM boveda b ORDER BY b.nombre COLLATE NOCASE`
    )
    return filas.map((f) => ({
      id: texto(f.id),
      nombre: texto(f.nombre),
      creada: numero(f.creada),
      empresas: numero(f.empresas),
      conMensajesNuevos: 0,
      tareasPendientes: numero(f.tareas)
    }))
  }

  async crearBoveda(nombre: string): Promise<Boveda> {
    const boveda = { id: randomUUID(), nombre: nombre.trim(), creada: Date.now() }
    await this.sql.ejecutar('INSERT INTO boveda (id, nombre, creada) VALUES (?, ?, ?)', [
      boveda.id,
      boveda.nombre,
      boveda.creada
    ])
    return boveda
  }

  async renombrarBoveda(id: string, nombre: string): Promise<void> {
    await this.sql.ejecutar('UPDATE boveda SET nombre = ? WHERE id = ?', [nombre.trim(), id])
  }

  async existeBoveda(id: string): Promise<boolean> {
    const filas = await this.sql.consultar('SELECT 1 AS si FROM boveda WHERE id = ?', [id])
    return filas.length > 0
  }

  async listarEmpresas(bovedaId: string): Promise<EmpresaFila[]> {
    const filas = await this.sql.consultar(
      `SELECT e.id, e.boveda_id, e.nombre, e.tipo, e.estado, d.id AS dueno_id, d.nombre AS dueno_nombre
      FROM empresa e LEFT JOIN dueno d ON d.id = ${DUENO_PRINCIPAL}
      WHERE e.boveda_id = ? ORDER BY e.nombre COLLATE NOCASE`,
      [bovedaId]
    )
    return filas.map((f) => ({
      id: texto(f.id),
      bovedaId: texto(f.boveda_id),
      nombre: texto(f.nombre),
      tipo: tipoDe(f.tipo),
      estado: estadoDe(f.estado),
      duenoId: textoONulo(f.dueno_id),
      duenoNombre: textoONulo(f.dueno_nombre),
      mensajesNuevos: false
    }))
  }

  async obtenerEmpresa(id: string): Promise<Empresa | null> {
    const [fila] = await this.sql.consultar('SELECT * FROM empresa WHERE id = ?', [id])
    if (!fila) {
      return null
    }
    const [contactos, alias, proyectos, tareas, otras] = await Promise.all([
      this.sql.consultar(
        `SELECT c.dueno_id, c.rol, d.nombre, d.whatsapp_jid FROM empresa_contacto c
        JOIN dueno d ON d.id = c.dueno_id WHERE c.empresa_id = ?
        ORDER BY CASE c.rol WHEN 'dueno' THEN 0 ELSE 1 END, c.rowid`,
        [id]
      ),
      this.sql.consultar('SELECT alias FROM empresa_alias WHERE empresa_id = ? ORDER BY rowid', [
        id
      ]),
      this.sql.consultar(
        'SELECT * FROM proyecto WHERE empresa_id = ? ORDER BY nombre COLLATE NOCASE',
        [id]
      ),
      this.sql.consultar('SELECT * FROM tarea WHERE empresa_id = ? ORDER BY hecha, creada', [id]),
      this.sql.consultar(
        `SELECT DISTINCT e.id, e.nombre, e.boveda_id FROM empresa e
        JOIN empresa_contacto c ON c.empresa_id = e.id AND c.rol = 'dueno'
        WHERE e.id <> ? AND c.dueno_id IN
          (SELECT dueno_id FROM empresa_contacto WHERE empresa_id = ? AND rol = 'dueno')
        ORDER BY e.nombre COLLATE NOCASE`,
        [id, id]
      )
    ])
    return {
      id: texto(fila.id),
      bovedaId: texto(fila.boveda_id),
      nombre: texto(fila.nombre),
      tipo: tipoDe(fila.tipo),
      direccion: textoONulo(fila.direccion),
      estado: estadoDe(fila.estado),
      notas: textoONulo(fila.notas),
      webUrl: textoONulo(fila.web_url),
      tiktokUrl: textoONulo(fila.tiktok_url),
      facebookUrl: textoONulo(fila.facebook_url),
      instagramUrl: textoONulo(fila.instagram_url),
      contactos: contactos.map((c): Contacto => ({
        duenoId: texto(c.dueno_id),
        nombre: texto(c.nombre),
        whatsappJid: textoONulo(c.whatsapp_jid),
        rol: rolDe(c.rol)
      })),
      alias: alias.map((a) => texto(a.alias)),
      proyectos: proyectos.map((p): Proyecto => ({
        id: texto(p.id),
        empresaId: texto(p.empresa_id),
        nombre: texto(p.nombre),
        rutaLocal: textoONulo(p.ruta_local),
        repoUrl: textoONulo(p.repo_url)
      })),
      tareas: tareas.map(aTarea),
      otrasDelDueno: otras.map((o) => ({
        id: texto(o.id),
        nombre: texto(o.nombre),
        bovedaId: texto(o.boveda_id)
      }))
    }
  }

  async guardarEmpresa(entrada: EmpresaEntrada): Promise<{ id: string }> {
    const id = entrada.id ?? randomUUID()
    const lote: SqlSentencia[] = [
      {
        sql: `INSERT INTO empresa (id, boveda_id, nombre, tipo, direccion, estado, notas, web_url,
          tiktok_url, facebook_url, instagram_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET boveda_id = excluded.boveda_id, nombre = excluded.nombre,
          tipo = excluded.tipo, direccion = excluded.direccion, estado = excluded.estado,
          notas = excluded.notas, web_url = excluded.web_url, tiktok_url = excluded.tiktok_url,
          facebook_url = excluded.facebook_url, instagram_url = excluded.instagram_url`,
        args: [
          id,
          entrada.bovedaId,
          entrada.nombre.trim(),
          entrada.tipo,
          limpio(entrada.direccion),
          entrada.estado,
          limpio(entrada.notas),
          limpio(entrada.webUrl),
          limpio(entrada.tiktokUrl),
          limpio(entrada.facebookUrl),
          limpio(entrada.instagramUrl)
        ]
      },
      { sql: 'DELETE FROM empresa_contacto WHERE empresa_id = ?', args: [id] },
      { sql: 'DELETE FROM empresa_alias WHERE empresa_id = ?', args: [id] }
    ]

    const vistos = new Set<string>()
    for (const contacto of entrada.contactos) {
      const nombre = contacto.nombre.trim()
      if (!nombre && !contacto.duenoId) {
        continue
      }
      const duenoId = contacto.duenoId ?? randomUUID()
      if (vistos.has(duenoId)) {
        continue
      }
      vistos.add(duenoId)
      lote.push(
        contacto.duenoId
          ? {
              sql: 'UPDATE dueno SET nombre = ?, whatsapp_jid = ? WHERE id = ?',
              args: [nombre, limpio(contacto.whatsappJid), duenoId]
            }
          : {
              sql: 'INSERT INTO dueno (id, nombre, whatsapp_jid, notas) VALUES (?, ?, ?, NULL)',
              args: [duenoId, nombre, limpio(contacto.whatsappJid)]
            },
        {
          sql: 'INSERT INTO empresa_contacto (empresa_id, dueno_id, rol) VALUES (?, ?, ?)',
          args: [id, duenoId, contacto.rol]
        }
      )
    }

    const aliasUnicos = [...new Set(entrada.alias.map((a) => a.trim()).filter(Boolean))]
    for (const alias of aliasUnicos) {
      lote.push({
        sql: 'INSERT INTO empresa_alias (empresa_id, alias) VALUES (?, ?)',
        args: [id, alias]
      })
    }

    const proyectos = entrada.proyectos
      .map((p) => ({ ...p, id: p.id ?? randomUUID(), nombre: p.nombre.trim() }))
      .filter((p) => p.nombre || p.rutaLocal)
    lote.push({
      sql: `DELETE FROM proyecto WHERE empresa_id = ?${
        proyectos.length > 0 ? ` AND id NOT IN (${proyectos.map(() => '?').join(', ')})` : ''
      }`,
      args: [id, ...proyectos.map((p) => p.id)]
    })
    for (const p of proyectos) {
      lote.push({
        sql: `INSERT INTO proyecto (id, empresa_id, nombre, ruta_local, repo_url) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, ruta_local = excluded.ruta_local,
          repo_url = excluded.repo_url`,
        args: [
          p.id,
          id,
          p.nombre || nombreDeCarpeta(p.rutaLocal),
          limpio(p.rutaLocal),
          limpio(p.repoUrl)
        ]
      })
    }

    await this.sql.lote(lote)
    return { id }
  }

  async borrarEmpresa(id: string): Promise<void> {
    await this.sql.lote(
      ['tarea', 'proyecto', 'empresa_alias', 'empresa_contacto']
        .map((tabla) => ({
          sql: `DELETE FROM ${tabla} WHERE empresa_id = ?`,
          args: [id]
        }))
        .concat([{ sql: 'DELETE FROM empresa WHERE id = ?', args: [id] }])
    )
  }

  async listarDuenos(): Promise<Dueno[]> {
    const filas = await this.sql.consultar('SELECT * FROM dueno ORDER BY nombre COLLATE NOCASE')
    return filas.map((f) => ({
      id: texto(f.id),
      nombre: texto(f.nombre),
      whatsappJid: textoONulo(f.whatsapp_jid),
      notas: textoONulo(f.notas)
    }))
  }

  async contactosDeEmpresas(): Promise<{ empresaId: string; bovedaId: string; duenoId: string }[]> {
    const filas = await this.sql.consultar(
      `SELECT c.empresa_id, e.boveda_id, c.dueno_id FROM empresa_contacto c
        JOIN empresa e ON e.id = c.empresa_id`
    )
    return filas.map((f) => ({
      empresaId: texto(f.empresa_id),
      bovedaId: texto(f.boveda_id),
      duenoId: texto(f.dueno_id)
    }))
  }

  async crearTarea(empresaId: string, textoTarea: string): Promise<Tarea> {
    const tarea: Tarea = {
      id: randomUUID(),
      empresaId,
      texto: textoTarea.trim(),
      hecha: false,
      creada: Date.now()
    }
    await this.sql.ejecutar(
      'INSERT INTO tarea (id, empresa_id, texto, hecha, creada) VALUES (?, ?, ?, 0, ?)',
      [tarea.id, empresaId, tarea.texto, tarea.creada]
    )
    return tarea
  }

  async marcarTarea(id: string, hecha: boolean): Promise<void> {
    await this.sql.ejecutar('UPDATE tarea SET hecha = ? WHERE id = ?', [hecha ? 1 : 0, id])
  }

  async borrarTarea(id: string): Promise<void> {
    await this.sql.ejecutar('DELETE FROM tarea WHERE id = ?', [id])
  }

  async tareasPendientesBoveda(bovedaId: string): Promise<TareaConEmpresa[]> {
    const filas = await this.sql.consultar(
      `SELECT t.*, e.nombre AS empresa_nombre FROM tarea t JOIN empresa e ON e.id = t.empresa_id
      WHERE e.boveda_id = ? AND t.hecha = 0 ORDER BY t.creada`,
      [bovedaId]
    )
    return filas.map((f) => ({ ...aTarea(f), empresaNombre: texto(f.empresa_nombre) }))
  }

  volcar(): Promise<VolcadoArcan> {
    return volcarDatos(this.sql)
  }

  importar(volcado: VolcadoArcan): Promise<void> {
    return importarDatos(this.sql, volcado)
  }
}
