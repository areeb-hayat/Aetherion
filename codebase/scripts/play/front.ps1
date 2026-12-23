# Put the game's window in front before measuring: Windows runs a covered window on slow cores.
param([int]$Port = 9333)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class F { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); }
"@
# ours is the one whose web view listens on the port
$owner = (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess
$p = $owner; while ($p) { $q = Get-CimInstance Win32_Process -Filter "ProcessId=$p"; if (-not $q) { break }; if ($q.Name -like 'aetherion*') { break }; $p = $q.ParentProcessId }
$w = (Get-Process -Id $p).MainWindowHandle
# a tap on Alt lets us change the front window; with ours already in front it would open its system menu and hold everything
if ([F]::GetForegroundWindow() -ne $w) { [F]::keybd_event(0x12,0,0,[UIntPtr]::Zero); [void][F]::ShowWindow($w,9); [void][F]::SetForegroundWindow($w); [F]::keybd_event(0x12,0,2,[UIntPtr]::Zero) }
Start-Sleep -Milliseconds 300; "in front: $([F]::GetForegroundWindow() -eq $w)"
