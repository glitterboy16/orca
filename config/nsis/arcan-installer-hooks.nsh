; Arcan installs beside a real Orca: keep only Orca's path-based running-app check, so neither
; installing nor uninstalling Arcan registers Orca's file associations or cleans up the shared
; ~/.orca agent hooks, terminal daemons and LOCALAPPDATA\Orca hosts.
!include "${__FILEDIR__}\orca-process-check.nsh"
