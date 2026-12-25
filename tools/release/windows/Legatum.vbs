' Legatum: opens the game in its own window without a console (the same start as Legatum.cmd).
Option Explicit
Dim fso, sh, base
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.Run """" & base & "\runtime\node.exe"" """ & base & "\server\server.cjs"" --root """ & base & "\web""", 0, False
