param(
    [Parameter(Mandatory = $true)]
    [string] $ApiPort,
    [Parameter(Mandatory = $true)]
    [string] $FrontendPort
)

$ErrorActionPreference = 'Stop'

if ($ApiPort -eq $FrontendPort) {
    Write-Error 'The API and frontend ports must be different.'
    exit 1
}

try {
    $running = @(
        Get-Process -Name cmd -ErrorAction SilentlyContinue |
            Where-Object { $_.MainWindowTitle -match 'MuleTrace (API|Worker|Beat|Frontend)' }
    )
} catch {
    Write-Error 'Could not safely check for an existing MuleTrace application window.'
    exit 1
}

if ($running.Count -gt 0) {
    Write-Error 'A MuleTrace service window is already open. Close it before relaunching.'
    exit 1
}

foreach ($rawPort in @($ApiPort, $FrontendPort)) {
    $port = 0
    if (-not [int]::TryParse($rawPort, [ref] $port) -or $port -lt 1 -or $port -gt 65535) {
        Write-Error 'The configured API or frontend port is invalid.'
        exit 1
    }

    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Any, $port)
    try {
        $listener.Server.ExclusiveAddressUse = $true
        $listener.Server.SetSocketOption(
            [Net.Sockets.SocketOptionLevel]::Socket,
            [Net.Sockets.SocketOptionName]::ReuseAddress,
            $false
        )
        $listener.Start()
    } catch {
        Write-Error "Port $port is already in use; MuleTrace was not started."
        exit 1
    } finally {
        $listener.Stop()
    }
}

exit 0
