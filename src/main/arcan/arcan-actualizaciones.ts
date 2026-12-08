/** Arcan builds define ARCAN_ORCA_UPDATES=false; tests leave it undefined and keep Orca's updater. */
export function actualizacionesDeOrca(): boolean {
  // Orca's release feeds are hardcoded: left on, they would download and run Orca's installer.
  return typeof ARCAN_ORCA_UPDATES === 'undefined' || ARCAN_ORCA_UPDATES
}
