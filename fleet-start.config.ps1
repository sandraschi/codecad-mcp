# Per-repo fleet start config for codecad-mcp
# Edit ports/backend target here - start.ps1 is fleet-standard.
@{
    Name         = 'codecad-mcp'
    BackendPort  = 11082
    FrontendPort = 11083
    HealthPath   = '/api/health'
    WebRoot      = 'web_sota'
    Backend = @{
        Kind          = 'uvicorn-web-app'
        UvicornTarget = 'codecad_mcp.server:app'
        SyncExtras    = @('dev')
        SyncOnStart  = $true
        Env           = @{ WEB_PORT = '11082' }
    }
    Frontend = @{
        Kind           = 'vite-bun'
        PackageManager = 'bun'
        PortEnvVar     = 'VITE_PORT'
        ApiTargetEnv   = 'VITE_API_TARGET'
    }
}
