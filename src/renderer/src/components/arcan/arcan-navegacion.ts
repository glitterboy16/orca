import { create } from 'zustand'
import type { EmpresaTipo } from '../../../../shared/arcan/arcan-tipos'

export type ArcanPantalla =
  | { tipo: 'arranque' }
  | { tipo: 'inicio' }
  | { tipo: 'boveda'; bovedaId: string; empresaId: string | null; recienEntrada: boolean }
  | { tipo: 'formulario'; bovedaId: string; empresaId: string | null; tipoInicial: EmpresaTipo }
  | { tipo: 'ajustes'; volverA: ArcanPantalla }

type ArcanNavegacion = {
  pantalla: ArcanPantalla
  ir: (pantalla: ArcanPantalla) => void
}

// Module state so leaving the Clientes view and coming back lands on the same screen.
export const useArcanNavegacion = create<ArcanNavegacion>((set) => ({
  pantalla: { tipo: 'arranque' },
  ir: (pantalla) => set({ pantalla })
}))

export function abrirBoveda(bovedaId: string): void {
  useArcanNavegacion
    .getState()
    .ir({ tipo: 'boveda', bovedaId, empresaId: null, recienEntrada: true })
  void window.api.arcan.invocar('estado.recordarBoveda', { bovedaId })
}

export function abrirEmpresa(bovedaId: string, empresaId: string | null): void {
  const actual = useArcanNavegacion.getState().pantalla
  if (actual.tipo !== 'boveda' || actual.bovedaId !== bovedaId) {
    void window.api.arcan.invocar('estado.recordarBoveda', { bovedaId })
  }
  useArcanNavegacion.getState().ir({ tipo: 'boveda', bovedaId, empresaId, recienEntrada: false })
}
