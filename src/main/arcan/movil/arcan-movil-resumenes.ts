// A summary runs Claude on this computer and can take minutes, longer than a phone keeps a request open:
// the phone starts it here and checks back.
const enCurso = new Set<string>()
const errores = new Map<string, string>()

export function actualizarResumenEnSegundoPlano(duenoId: string): void {
  if (enCurso.has(duenoId)) {
    return
  }
  enCurso.add(duenoId)
  errores.delete(duenoId)
  void (async () => {
    const { invocarArcan } = await import('../arcan-ipc')
    const respuesta = await invocarArcan('resumenes.actualizar', { duenoId })
    if (!respuesta.ok) {
      errores.set(duenoId, respuesta.error)
    }
  })()
    .catch((error: unknown) => errores.set(duenoId, String(error)))
    .finally(() => enCurso.delete(duenoId))
}

export function resumenesEnCurso(): { enCurso: string[]; errores: Record<string, string> } {
  return { enCurso: [...enCurso], errores: Object.fromEntries(errores) }
}
