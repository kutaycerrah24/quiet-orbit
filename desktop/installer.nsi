!include "MUI2.nsh"
!include "x64.nsh"

Name "Quiet Orbit"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Quiet Orbit"

!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\QuietOrbit"
!define ORBIT_EXE "Quiet Orbit.exe"
!define ORBIT_ICON "Quiet Orbit.ico"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

!macro CheckAppClosed
  nsProcess::_FindProcess "${ORBIT_EXE}"
  Pop $0
  nsProcess::_Unload
  ${If} $0 == 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "Close Quiet Orbit before continuing." /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Quiet Orbit requires 64-bit Windows." /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
  SetRegView 64
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Quiet Orbit"
  !insertmacro CheckAppClosed
FunctionEnd

Section "Quiet Orbit"
  InitPluginsDir
  File /oname=$PLUGINSDIR\app.7z "${APP_64}"
  SetOutPath "$INSTDIR"
  ClearErrors
  Nsis7z::Extract "$PLUGINSDIR\app.7z"
  IfErrors InstallFailed
  IfFileExists "$INSTDIR\${ORBIT_EXE}" 0 InstallFailed
  File "/oname=${ORBIT_ICON}" "${BUILD_RESOURCES_DIR}\icon.ico"
  ClearErrors
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  IfErrors InstallFailed
  CreateShortcut "$SMPROGRAMS\Quiet Orbit.lnk" "$INSTDIR\${ORBIT_EXE}" "" "$INSTDIR\${ORBIT_ICON}"
  WinShell::SetLnkAUMI "$SMPROGRAMS\Quiet Orbit.lnk" "${APP_ID}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "Quiet Orbit"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "kutaycerrah"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${ORBIT_ICON}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  Goto InstallDone

InstallFailed:
  MessageBox MB_OK|MB_ICONSTOP "Quiet Orbit could not be installed. Close the app and try again." /SD IDOK
  SetErrorLevel 1
  Abort

InstallDone:
SectionEnd

Function un.onInit
  SetRegView 64
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Quiet Orbit"
  !insertmacro CheckAppClosed
FunctionEnd

Section "Uninstall"
  SetOutPath "$LOCALAPPDATA"
  Delete "$SMPROGRAMS\Quiet Orbit.lnk"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  RMDir /r "$INSTDIR"
SectionEnd
