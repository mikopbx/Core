-- MikoPBX Nchan Access Control
-- Validates JWT tokens for WebSocket connections (nchan pub/sub)
-- JWT validation is delegated to PHP ValidateTokenController via ngx.location.capture
-- Legacy file-based tokens (/var/etc/auth/{token}) are supported for module compatibility
--
-- ARCHITECTURE NOTES:
-- - This script runs at LOCATION level (/pbxcore/api/nchan/sub/*) and is ALWAYS active
-- - Independent of firewall settings (PBX_FIREWALL_ENABLED)
-- - Related: unified-security.lua handles general security for HTTP API
-- - Both scripts use validate_jwt_via_php() - keep logic synchronized
-- - The admin cabinet sends a one-time ticket (?ticket=xxx) issued by nchan-ticket.lua:
--   WebSocket can't send custom headers, and a JWT in the URL would end up in nginx logs
-- - ?token=xxx is kept for modules
--
-- IPv6 COMPATIBILITY:
-- - This script does not perform IP-based filtering
-- - Works transparently with both IPv4 and IPv6 client connections
-- - ngx.var.remote_addr supports both protocols natively
-- - IP filtering for WebSocket connections is handled by unified-security.lua
--
-- Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov

-- ===== NCHAN ACCESS CONTROL =====

-- One-time ticket: add() is atomic, so only one request can use it
local ticket = ngx.var.arg_ticket
if ticket then
    local tickets = ngx.shared.nchan_tickets
    if #ticket == 32 and tickets:get(ticket) and tickets:add("used:" .. ticket, true, 60) then
        tickets:delete(ticket)
        return
    end
    ngx.log(ngx.WARN, "[access-nchan] Unknown, expired or used ticket, denying access")
    return ngx.exec("/pbxcore/api/nchan/auth")
end

-- Check if the token parameter is present in the request
local token = ngx.var.arg_token

if not token then
    -- No token in query string - deny access
    -- Session-based authentication was removed in favor of JWT-only approach
    ngx.log(ngx.WARN, "[access-nchan] No token provided, denying access")
    return ngx.exec("/pbxcore/api/nchan/auth")
end

-- Token present - validate via PHP endpoint (internal location with camelCase method name)
local res = ngx.location.capture("/pbxcore/api/v3/auth:validateToken?token=" .. ngx.escape_uri(token))

if res.status == 200 then
    -- JWT token is valid - allow access
    ngx.log(ngx.NOTICE, "[access-nchan] Token validated successfully")
    return
end

-- Fallback: check for legacy token file (for backwards compatibility with modules)
-- Some modules still use file-based token authentication via /var/etc/auth/{token}
-- This mechanism is kept for compatibility until all modules migrate to JWT.
--
-- SECURITY: the token is concatenated into a filesystem path, so it must be a bare
-- file name and must not be able to escape /var/etc/auth/ (GHSA-jjqg-6c4f-69gj).
-- Reject any path separator, NUL byte or parent-directory sequence before io.open ever
-- sees it; otherwise accept the token verbatim so legacy module tokens in any format
-- (hex, base64url with -/_/=, UUIDs with dashes, etc.) keep working. Length is bounded
-- only to avoid a pathologically long open() argument.
if #token > 0 and #token <= 256
    and not string.find(token, "/", 1, true)
    and not string.find(token, "\0", 1, true)
    and not string.find(token, "..", 1, true) then
    local file_path = "/var/etc/auth/" .. token
    local file = io.open(file_path, "rb")
    if file then
        ngx.log(ngx.NOTICE, "[access-nchan] Legacy file-based token used - module compatibility mode")
        file:close()
        return
    end
end

-- Token is neither valid JWT nor valid file - deny access
ngx.log(ngx.WARN, "[access-nchan] Authentication failed, denying access")
return ngx.exec("/pbxcore/api/nchan/auth")
