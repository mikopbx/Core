-- MikoPBX Unified Security Filter
-- Combines JWT validation (via PHP), IP filtering, rate limiting, and basic attack protection
-- JWT validation is delegated to PHP endpoint /pbxcore/api/nchan/validate-token for consistency
--
-- ARCHITECTURE NOTES:
-- - This script runs at SERVER level when firewall is enabled (PBX_FIREWALL_ENABLED=1)
-- - Related: access-nchan.lua handles WebSocket-specific JWT validation
-- - Both scripts use validate_jwt_via_php() with same PHP endpoint
-- - Keep validation logic synchronized between both files
--
-- Copyright © 2017-2025 Alexey Portnov and Nikolay Beketov

local redis = require "resty.redis"

-- Get configuration from nginx variables
local redis_host = ngx.var.redis_host or "127.0.0.1"
local redis_port = tonumber(ngx.var.redis_port) or 6379
local redis_db = tonumber(ngx.var.redis_db) or 1
local is_docker = ngx.var.is_docker == "1"
local security_mode = ngx.var.security_mode or "balanced"
local rate_limit_enabled = ngx.var.rate_limit_enabled == "1"
local session_check_required = ngx.var.session_check_required == "1"

-- Get client IP address (use only remote_addr to prevent header spoofing)
local client_ip = ngx.var.remote_addr
if not client_ip then
    return
end

-- Cache settings
local cache_ttl = 10
local blocked_ips_cache = ngx.shared.blocked_ips
local firewall_state_cache = ngx.shared.firewall_state
local access_cache = ngx.shared.access_cache
local rate_limit_cache = ngx.shared.rate_limit
-- Module-declared WAF exemptions. Mirrors the firewall path:
-- six per-scope Redis SETs (_PH_REDIS_CLIENT:waf:exempt:<scope>:<exact|prefix>),
-- read on miss, results cached in shared-dict with a 10 s TTL (same as
-- blocked_ips_cache / firewall_state_cache).
--
-- Cache key shape: "<uri>|<scope>" → numeric 0/1 (negative/positive). Keeping
-- the result per-(uri, scope) lets each call site answer with a single
-- shared-dict get; the trade-off is up to three cache entries per active URI,
-- which costs ~150 bytes apiece in `ngx.shared.waf_exemptions`.
local waf_exemptions_cache = ngx.shared.waf_exemptions
local WAF_EXEMPT_PREFIX = "_PH_REDIS_CLIENT:waf:exempt:"
local WAF_EXEMPTIONS_TTL = 10

-- Redis key prefixes
local REDIS_PREFIX = "_PH_REDIS_CLIENT:firewall:"
local CATEGORY_HTTP = "http"
local CATEGORY_WHITELIST = "whitelist"
local RATE_LIMIT_PREFIX = "_PH_REDIS_CLIENT:rate_limit:"

-- Rate limiting profiles indexed by security_mode.
-- Window is fixed at 60s; per-mode values cover anonymous/authenticated/api caps,
-- burst slack, and the IP block duration when an IP exceeds the effective cap.
local rate_limit_window = 60
local rate_limit_progressive_multiplier = 2
local rate_limit_profiles = {
    relaxed  = { anon = 360,  auth = 2400, api = 800,  burst = 60, block = 60  },
    balanced = { anon = 240,  auth = 1500, api = 500,  burst = 40, block = 120 },
    strict   = { anon = 180,  auth = 900,  api = 300,  burst = 25, block = 300 },
    paranoid = { anon = 90,   auth = 450,  api = 180,  burst = 15, block = 600 },
}
local rate_limit_profile = rate_limit_profiles[security_mode] or rate_limit_profiles.balanced
local rate_limit_requests       = rate_limit_profile.anon
local rate_limit_requests_auth  = rate_limit_profile.auth
local rate_limit_requests_api   = rate_limit_profile.api
local rate_limit_burst          = rate_limit_profile.burst
local rate_limit_block_time     = rate_limit_profile.block

-- ===== JWT VALIDATION FUNCTIONS =====

-- Extract token from Authorization header
local function extract_bearer_token(auth_header)
    if not auth_header then
        return nil
    end
    local token = string.match(auth_header, "^Bearer%s+(.+)$")
    return token
end

-- Validate JWT token via PHP endpoint
local function validate_jwt_via_php(token)
    if not token or token == "" then
        return false
    end

    -- Check cache first
    local jwt_cache_key = "jwt:valid:" .. token
    local cached_result = access_cache:get(jwt_cache_key)

    if cached_result == "1" then
        return true
    elseif cached_result == "0" then
        return false
    end

    -- Validate via PHP endpoint
    local res = ngx.location.capture("/pbxcore/api/v3/auth:validate-token?token=" .. ngx.escape_uri(token))

    local is_valid = (res.status == 200)

    -- Cache the result (valid tokens for 60s, invalid for 10s)
    if is_valid then
        access_cache:set(jwt_cache_key, "1", 60)
    else
        access_cache:set(jwt_cache_key, "0", 10)
    end

    return is_valid
end

-- ===== COMMON FUNCTIONS =====

-- Check if IP is localhost
local function is_localhost(ip)
    if ip == "127.0.0.1" or ip == "::1" or ip == "localhost" then
        return true
    end
    if string.sub(ip, 1, 4) == "127." then
        return true
    end
    return false
end

-- Allow localhost immediately
if is_localhost(client_ip) then
    return
end

-- Shared dictionaries expire by the wall clock: entries made while it was ahead outlive a step back
-- (a 60 s request counter lived for an hour and locked the admin out with 429), so drop them all.
-- shortcut: steps up to 5 s are ignored, they extend an entry by those seconds at most.
local last_request_at = rate_limit_cache:get("last_request_at")
if last_request_at and ngx.now() < last_request_at - 5 then
    -- ngx.now() is cached per worker and lags in a busy one: decide by the fresh time
    ngx.update_time()
    if ngx.now() < last_request_at - 5 then
        ngx.log(ngx.WARN, "System clock stepped back, security caches are reset")
        for _, cache in ipairs({blocked_ips_cache, firewall_state_cache, access_cache, rate_limit_cache,
            waf_exemptions_cache}) do
            cache:flush_all()
        end
    end
end
rate_limit_cache:set("last_request_at", ngx.now())

-- ===== IPv6 SUPPORT AND PERFORMANCE OPTIMIZATION =====
--
-- CIDR CACHING MECHANISM:
--   Cache structure: cidr_cache[cidr_string] = {network_bytes={...}, prefix_len=N, is_ipv6=boolean}
--   Purpose: Avoid re-parsing CIDR notation on every HTTP request
--   Performance impact:
--     - Cache miss (first request): ~20-30 Lua operations (IPv6 parsing overhead)
--     - Cache hit (subsequent): ~5 table lookups (negligible overhead, <1ms)
--     - IPv4 path: unchanged performance (existing optimized code)
--
-- IPv6 BINARY REPRESENTATION:
--   - Lua 5.1 lacks native 128-bit integers
--   - Solution: Represent IPv6 as table of 16 bytes {b1, b2, ..., b16}
--   - Example: 2001:db8::1 = {0x20, 0x01, 0x0d, 0xb8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1}
--
-- SUPPORTED IPv6 FORMATS:
--   - Compressed notation: ::1, 2001:db8::1, fe80::
--   - Full notation: 2001:0db8:0000:0000:0000:0000:0000:0001
--   - IPv4-mapped: ::ffff:192.0.2.1
--   - Link-local with scope: fe80::1%eth0 (scope ID ignored for CIDR matching)
--
-- CIDR MATCHING ALGORITHM:
--   - Byte-by-byte comparison up to prefix length
--   - prefix_len=64: Compare first 8 bytes (64 bits)
--   - Remaining bits: Apply bit mask to partial byte
--   - Example: /65 compares first 8 full bytes + 1 bit of byte 9
--
-- PERFORMANCE EXPECTATIONS (per request):
--   - IPv4 exact match: ~5 operations (hash lookup + string compare)
--   - IPv4 CIDR match: ~15 operations (parse + 32-bit math)
--   - IPv6 exact match: ~5 operations (hash lookup + string compare)
--   - IPv6 CIDR match (cached): ~20 operations (hash lookup + byte compare)
--   - IPv6 CIDR match (uncached): ~50 operations (parse + cache + byte compare)
--
-- CACHE INVALIDATION:
--   - Cache lives for lifetime of nginx worker process
--   - Reload nginx to clear cache: `nginx -s reload`
--   - No TTL - CIDR networks change rarely
--
local cidr_cache = {}

-- Detect if IP is IPv6 (contains colon)
local function is_ipv6(ip)
    return string.find(ip, ":") ~= nil
end

-- Split colon-separated hex groups; nil if any group is not 1-4 hex digits
-- (an empty group means a stray ':' such as in "2001:db8:::")
local function parse_ipv6_groups(str)
    local groups = {}
    if str == "" then
        return groups
    end
    for part in string.gmatch(str .. ":", "([^:]*):") do
        if not string.match(part, "^%x%x?%x?%x?$") then
            return nil
        end
        table.insert(groups, tonumber(part, 16))
    end
    return groups
end

-- Convert IPv6 address string to 16-byte table representation
-- Handles compressed notation (::), full notation, and IPv4-mapped IPv6
-- Returns: table of 16 bytes {b1, b2, ..., b16} or nil on error
local function ipv6_to_bytes(ipv6_str)
    -- Handle IPv4-mapped IPv6: ::ffff:192.0.2.1
    local ipv4_mapped = string.match(ipv6_str, "::ffff:(%d+%.%d+%.%d+%.%d+)")
    if ipv4_mapped then
        local a, b, c, d = ipv4_mapped:match("(%d+)%.(%d+)%.(%d+)%.(%d+)")
        if not a then return nil end
        -- First 10 bytes are zeros, bytes 11-12 are 0xFF, last 4 are IPv4
        local bytes = {}
        for i = 1, 10 do bytes[i] = 0 end
        bytes[11], bytes[12] = 0xFF, 0xFF
        bytes[13] = tonumber(a)
        bytes[14] = tonumber(b)
        bytes[15] = tonumber(c)
        bytes[16] = tonumber(d)
        return bytes
    end

    -- Parse standard IPv6 notation
    local parts = {}
    local double_colon_pos = string.find(ipv6_str, "::")

    if double_colon_pos then
        -- Handle :: compression
        local left = string.sub(ipv6_str, 1, double_colon_pos - 1)
        local right = string.sub(ipv6_str, double_colon_pos + 2)

        -- Parse both sides; only one "::" is allowed
        parts = parse_ipv6_groups(left)
        local right_parts = parse_ipv6_groups(right)
        if not parts or not right_parts then
            return nil
        end

        -- Calculate number of zero groups, "::" stands for at least one
        local zeros_needed = 8 - #parts - #right_parts
        if zeros_needed < 1 then
            return nil
        end
        for i = 1, zeros_needed do
            table.insert(parts, 0)
        end

        -- Add right side
        for _, part in ipairs(right_parts) do
            table.insert(parts, part)
        end
    else
        -- No compression, parse all 8 groups
        parts = parse_ipv6_groups(ipv6_str)
    end

    -- Convert 8 x 16-bit words to 16 x 8-bit bytes
    if not parts or #parts ~= 8 then
        return nil
    end

    local bytes = {}
    for i = 1, 8 do
        local word = parts[i]
        bytes[(i-1)*2 + 1] = math.floor(word / 256)  -- High byte
        bytes[(i-1)*2 + 2] = word % 256               -- Low byte
    end

    return bytes
end

-- Check if IPv6 address is in CIDR network
-- ip: IPv6 address string (e.g., "2001:db8::1")
-- network: IPv6 CIDR string (e.g., "2001:db8::/64")
-- Returns: true if IP is in network, false otherwise
local function ipv6_in_network(ip, network)
    -- Parse CIDR notation
    local pos = string.find(network, "/")
    if not pos then
        return false
    end

    local net_addr = string.sub(network, 1, pos - 1)
    local prefix_len = tonumber(string.sub(network, pos + 1))

    if not prefix_len or prefix_len < 0 or prefix_len > 128 then
        return false
    end

    -- Convert both addresses to byte arrays
    local ip_bytes = ipv6_to_bytes(ip)
    local net_bytes = ipv6_to_bytes(net_addr)

    if not ip_bytes or not net_bytes then
        return false
    end

    -- Compare bytes up to prefix length
    -- prefix_len=64 means first 64 bits (8 bytes) must match
    local full_bytes = math.floor(prefix_len / 8)  -- Full bytes to compare
    local remaining_bits = prefix_len % 8           -- Remaining bits in partial byte

    -- Compare full bytes
    for i = 1, full_bytes do
        if ip_bytes[i] ~= net_bytes[i] then
            return false
        end
    end

    -- Compare remaining bits in partial byte
    if remaining_bits > 0 then
        local byte_idx = full_bytes + 1
        local mask = 0xFF - (2^(8 - remaining_bits) - 1)  -- Create bit mask
        if (ip_bytes[byte_idx] - ip_bytes[byte_idx] % (2^(8 - remaining_bits))) ~=
           (net_bytes[byte_idx] - net_bytes[byte_idx] % (2^(8 - remaining_bits))) then
            return false
        end
    end

    return true
end

-- Function to check IP in network (CIDR support)
-- Supports both IPv4 and IPv6 CIDR notation with caching
local function ip_in_network(ip, network)
    -- Exact match (no CIDR)
    if ip == network then
        return true
    end

    -- Check if CIDR notation
    local pos = string.find(network, "/")
    if not pos then
        return false
    end

    -- Determine IP version and route to appropriate handler
    local ip_is_v6 = is_ipv6(ip)
    local net_is_v6 = is_ipv6(network)

    -- Version mismatch - cannot match
    if ip_is_v6 ~= net_is_v6 then
        return false
    end

    -- Route to IPv6 handler
    if ip_is_v6 then
        -- Check cache first
        local cache_entry = cidr_cache[network]
        if cache_entry and cache_entry.is_ipv6 then
            -- Cache hit - use cached parsed network
            local ip_bytes = ipv6_to_bytes(ip)
            if not ip_bytes then return false end

            local prefix_len = cache_entry.prefix_len
            local net_bytes = cache_entry.network_bytes

            -- Fast comparison using cached network bytes
            local full_bytes = math.floor(prefix_len / 8)
            local remaining_bits = prefix_len % 8

            for i = 1, full_bytes do
                if ip_bytes[i] ~= net_bytes[i] then
                    return false
                end
            end

            if remaining_bits > 0 then
                local byte_idx = full_bytes + 1
                if (ip_bytes[byte_idx] - ip_bytes[byte_idx] % (2^(8 - remaining_bits))) ~=
                   (net_bytes[byte_idx] - net_bytes[byte_idx] % (2^(8 - remaining_bits))) then
                    return false
                end
            end

            return true
        else
            -- Cache miss - parse and cache
            local result = ipv6_in_network(ip, network)

            -- Cache the parsed network for future requests
            local net_addr = string.sub(network, 1, pos - 1)
            local prefix_len = tonumber(string.sub(network, pos + 1))
            local net_bytes = ipv6_to_bytes(net_addr)

            if net_bytes and prefix_len then
                cidr_cache[network] = {
                    network_bytes = net_bytes,
                    prefix_len = prefix_len,
                    is_ipv6 = true
                }
            end

            return result
        end
    end

    -- IPv4 handling (existing logic - unchanged for performance)
    local net_addr = string.sub(network, 1, pos - 1)
    local mask_bits = tonumber(string.sub(network, pos + 1))

    local function ip_to_number(addr)
        local a, b, c, d = addr:match("(%d+)%.(%d+)%.(%d+)%.(%d+)")
        if not a then return nil end
        return tonumber(a) * 16777216 + tonumber(b) * 65536 + tonumber(c) * 256 + tonumber(d)
    end

    local ip_num = ip_to_number(ip)
    local net_num = ip_to_number(net_addr)

    if not ip_num or not net_num or not mask_bits then
        return false
    end

    local mask = 0
    for i = 1, mask_bits do
        mask = mask + 2^(32 - i)
    end

    return (ip_num - ip_num % 2^(32 - mask_bits)) == (net_num - net_num % 2^(32 - mask_bits))
end

-- Function to connect to Redis
--
-- Circuit breaker + fail-open. Redis being unreachable is an infrastructure
-- problem, not a client/security event, so we must not:
--   (a) retry a 1s-timeout connect on every request (that stalls every
--       request for a full second during an outage), nor
--   (b) log at ERROR level per attempt — the mikopbx-nginx-errors fail2ban
--       jail bans the visitor on those "client: <HOST>" error lines, locking
--       out legitimate admins/softphones on a transient Redis hiccup.
-- Instead: remember the "down" state for a few seconds, fail fast, log once at
-- WARN, and let callers degrade to fail-open (the firewall/WAF gates already
-- treat a nil connection as "disabled").
local function connect_to_redis()
    if firewall_state_cache:get("redis_down") then
        return nil
    end

    local red = redis:new()
    red:set_timeout(1000)

    local ok, err = red:connect(redis_host, redis_port)
    if not ok then
        firewall_state_cache:set("redis_down", true, 5)
        ngx.log(ngx.WARN, "Redis unavailable, WAF checks bypassed (fail-open): ", err)
        return nil
    end

    local ok, err = red:select(redis_db)
    if not ok then
        firewall_state_cache:set("redis_down", true, 5)
        ngx.log(ngx.WARN, "Redis select failed, WAF checks bypassed (fail-open): ", err)
        return nil
    end

    return red
end

-- ===== WAF MODULE-DECLARED EXEMPTIONS =====
--
-- Answer "is this URI exempt from the given WAF scope?" backed by six
-- per-scope Redis SETs published by `WafRegistry::rebuildAll()`:
--
--   _PH_REDIS_CLIENT:waf:exempt:body-scan:exact      SET of exact URIs
--   _PH_REDIS_CLIENT:waf:exempt:body-scan:prefix     SET of URI prefixes
--   …same pair for request-line, rate-limit
--
-- Resolution path:
--   1. Shared-dict cache hit (per `(uri, scope)`) returns immediately.
--   2. Pipelined `SISMEMBER` against `:exact` and `:prefix` for the literal
--      URI. Either set returning 1 → exempt.
--   3. Walk-up loop strips a trailing `:method` (so `/r/{id}:copy` becomes
--      `/r/{id}`), then trailing `/segment`, capped at WAF_WALK_UP_MAX
--      hops. At each level a `SISMEMBER` consults only `:prefix`, because
--      exact-stored entries on a parent do NOT cover descendants.
--   4. Negative result cached for 10 s under the same `(uri, scope)` key.
--
-- WAF_WALK_UP_MAX caps the parent-path walk. A class-level #[WafExempt]
-- sitting at `/pbxcore/api/v3/<resource>` resolves any descendant within
-- five hops (worst case today: `/<resource>/{id}:<method>` is one
-- :method-strip + one /segment-strip below the base). If MikoPBX ever
-- adds an API surface deeper than 5 segments below the controller base,
-- raise this constant — the limit exists to bound worst-case Redis SISMEMBERs.
local WAF_WALK_UP_MAX = 5

-- Build the cache key for a (uri, scope) pair. The `|` separator is safe
-- because allowed scope names contain only `[a-z-]`.
local function waf_cache_key(uri, scope)
    return uri .. "|" .. scope
end

-- Strip one URI segment for walk-up matching:
--   "/r/{id}:copy" → "/r/{id}"   (drop trailing `:method`)
--   "/r/{id}"     → "/r"        (drop trailing `/segment`)
-- Returns nil when the path can no longer be shortened (root reached).
local function strip_one_segment(u)
    local colon = string.find(u, ":[^/:]*$")
    if colon then
        return string.sub(u, 1, colon - 1)
    end
    local slash = string.find(u, "/[^/]*$")
    if not slash or slash <= 1 then
        return nil
    end
    return string.sub(u, 1, slash - 1)
end

local function is_scope_exempt(uri, scope)
    local cache_key = waf_cache_key(uri, scope)
    local cached = waf_exemptions_cache:get(cache_key)
    if cached == 1 then
        return true
    end
    if cached == 0 then
        return false
    end

    local red = connect_to_redis()
    if not red then
        -- Redis down → cannot resolve → WAF defaults apply. Do NOT cache the
        -- transient state in the shared dict.
        return false
    end

    local exact_key  = WAF_EXEMPT_PREFIX .. scope .. ":exact"
    local prefix_key = WAF_EXEMPT_PREFIX .. scope .. ":prefix"

    -- One round-trip: ask both sets in a pipeline.
    red:init_pipeline()
    red:sismember(exact_key, uri)
    red:sismember(prefix_key, uri)
    local res, perr = red:commit_pipeline()
    if type(res) == "table"
        and (res[1] == 1 or res[2] == 1) then
        red:set_keepalive(10000, 100)
        waf_exemptions_cache:set(cache_key, 1, WAF_EXEMPTIONS_TTL)
        return true
    end
    if perr then
        ngx.log(ngx.WARN, "WAF SISMEMBER pipeline failed (fail-open): ", perr)
        red:close()
        return false
    end

    -- Walk-up loop — only the `:prefix` set is consulted at parent levels.
    local u = uri
    for _ = 1, WAF_WALK_UP_MAX do
        u = strip_one_segment(u)
        if not u or u == "" then
            break
        end
        local pval, serr = red:sismember(prefix_key, u)
        if serr then
            ngx.log(ngx.WARN, "WAF SISMEMBER failed (fail-open): ", serr)
            break
        end
        if pval == 1 then
            red:set_keepalive(10000, 100)
            waf_exemptions_cache:set(cache_key, 1, WAF_EXEMPTIONS_TTL)
            return true
        end
    end

    red:set_keepalive(10000, 100)
    waf_exemptions_cache:set(cache_key, 0, WAF_EXEMPTIONS_TTL)
    return false
end

-- ===== BASIC ATTACK PROTECTION =====

-- Return the request path used for WAF checks:
--   1. Starts from `ngx.var.request_uri` (the URI as received from the client,
--      BEFORE nginx's internal rewrites). `ngx.var.uri` is post-rewrite and
--      for MikoPBX API requests is always `/pbxcore/index.php`, which would
--      defeat whitelist lookups and path-based checks.
--   2. Query string is stripped.
--   3. Percent-encoded sequences are decoded via `ngx.unescape_uri()`, so
--      attacks like `%2e%2e%2f` or `%00` are visible to the Lua pattern
--      matchers (`%.%.`, `%z`, SQL patterns). A separate check above catches
--      double-encoded (`%252e%252e`) sequences on the raw request URI.
local function get_request_path()
    local req = ngx.var.request_uri or ngx.var.uri or ""
    local qmark = string.find(req, "?", 1, true)
    if qmark then
        req = string.sub(req, 1, qmark - 1)
    end
    return ngx.unescape_uri(req)
end

-- Body scan limit = the REST body limit decided in #1171; 413 has no ngx.HTTP_* constant.
local BODY_SCAN_LIMIT = 4 * 1024 * 1024
local HTTP_PAYLOAD_TOO_LARGE = 413
-- Scanned bytes per IP per rate-limit window: worst case ~5 s of CPU a minute at 150 ns/B (#1239, #1240).
local BODY_SCAN_BUDGET = 8 * BODY_SCAN_LIMIT
local JSON_ESCAPES = {b = "\b", f = "\f", n = "\n", r = "\r", t = "\t", ["/"] = "/", ['"'] = '"', ["\\"] = "\\"}

-- SQL-injection patterns shared by the request-line and body checks.
local sql_patterns = {
    "union%s+select",
    "insert%s+into",
    "delete%s+from",
    "drop%s+table",
    "';",
    '";',
    "' or ",
    '" or ',
    "1=1",
    "1' or '1'='1"
}
-- `select%s+.*%s+from` as two finds: `.*` backtracked to the end of the string after every
-- `select`, 2.3 s of CPU on a 64 KiB body before auth (#1238). A lazy `[^;]-` is quadratic too.
-- The tail is searched from head_end + 1: the original needs two whitespace characters.
local sql_pairs = {
    {"select%s", "%sfrom"},
    {"update%s", "%sset"}
}
local function find_sql(str)
    for _, pattern in ipairs(sql_patterns) do
        if string.find(str, pattern) then
            return pattern
        end
    end
    for _, pair in ipairs(sql_pairs) do
        local _, head_end = string.find(str, pair[1])
        if head_end and string.find(str, pair[2], head_end + 1) then
            return pair[1] .. "..." .. pair[2]
        end
    end
    return nil
end

-- Notes on security_mode interaction with module-declared exemptions:
--   - In `relaxed`, check_basic_security() and the body scan are skipped
--     wholesale (see the "MAIN SECURITY LOGIC" section).
--   - check_path_traversal() runs in every mode, `relaxed` included: no client
--     sends "..", so it is an attack, not a false positive to relax away.
--     A `request-line` exemption turns it off in every mode.
--   - In `balanced` / `strict` / `paranoid`, exemptions apply uniformly to
--     the `request-line` and `body-scan` scopes below.

-- Path traversal in the request line. The 403 response is logged in access.log,
-- where the mikopbx-exploit-scanner fail2ban jail bans the client.
local function check_path_traversal()
    local uri = get_request_path()
    local raw_args = ngx.var.args
    -- Decode query args so %2e%2e%2f is caught as ../
    local args = raw_args and ngx.unescape_uri(raw_args) or nil

    -- Check for double-encoded traversal anywhere in the raw request URI
    -- (path + query). `%252e%252e` = double-encoded "..". This has to run
    -- on the raw bytes because get_request_path() already single-decodes.
    -- This check is INTENTIONALLY not exposed as a WAF scope — double-encoding
    -- is a parser-targeting attack with no legitimate content carrier.
    local raw_request_uri = ngx.var.request_uri
    if raw_request_uri then
        local lower_raw = string.lower(raw_request_uri)
        if string.find(lower_raw, "%252e%252e", 1, true) then
            ngx.log(ngx.WARN, "WAF: double-encoded traversal attempt from: ", client_ip)
            return false
        end
    end

    -- Note: "//" is not checked — it false-positives on /files/{absolute_path}
    -- where the file path starts with "/" (e.g. /files//tmp/foo). Real traversal
    -- is caught by the ".." check; "//" alone has no traversal value.
    -- The exemption lookup runs only on a match: an explicit
    -- #[WafExempt(scopes: ['request-line'])] still turns the ".." check off.
    if (string.match(uri, "%.%.") or (args and string.match(args, "%.%.")))
        and not is_scope_exempt(uri, 'request-line') then
        ngx.log(ngx.WARN, "Path traversal attempt from: ", client_ip)
        return false
    end

    return true
end

local function check_basic_security()
    local uri = get_request_path()
    local raw_args = ngx.var.args
    local args = raw_args and ngx.unescape_uri(raw_args) or nil
    local user_agent = ngx.var.http_user_agent or ""

    -- WAF scope `request-line` — covers SQL / null-byte checks
    -- against URI, query args and User-Agent. Skipped when the URI declares
    -- it via #[WafExempt(scopes: ['request-line'])].
    if not is_scope_exempt(uri, 'request-line') then
        -- Check each component separately to avoid false matches across boundaries
        -- Build table without nil holes so ipairs iterates all entries
        local check_strings = {string.lower(uri)}
        if args then check_strings[#check_strings + 1] = string.lower(args) end
        check_strings[#check_strings + 1] = string.lower(user_agent)
        for _, str in ipairs(check_strings) do
            local pattern = find_sql(str)
            if pattern then
                ngx.log(ngx.WARN, "SQL injection attempt from: ", client_ip, " pattern: ", pattern)
                return false
            end
        end

        -- Check for null bytes
        if string.match(uri, "%z") or (args and string.match(args, "%z")) then
            ngx.log(ngx.WARN, "Null byte injection attempt from: ", client_ip)
            return false
        end
    end

    return true
end

-- Scanned-body budget per IP (#1240). Before read_body it is only checked: the bytes actually received
-- are charged after it, so a Content-Length that never arrives costs nothing and a slow body is charged
-- in the window it is scanned in. Not counted: whitelisted IPs, rate limiting turned off (localhost
-- skips the whole script).
local function body_budget_spent(charge)
    if not charge or not rate_limit_enabled then
        return false
    end
    return (tonumber(rate_limit_cache:get("body_bytes:" .. client_ip)) or 0) >= BODY_SCAN_BUDGET
end

local function charge_body_budget(bytes, charge)
    if not charge or not rate_limit_enabled then
        return true
    end
    local used, err = rate_limit_cache:incr("body_bytes:" .. client_ip, bytes, 0, rate_limit_window)
    if not used then
        ngx.log(ngx.WARN, "WAF: body budget not counted (fail-open): ", err)
        return true
    end
    return used <= BODY_SCAN_BUDGET
end

-- Runs after blacklist and rate limit: only headers are checked before it (#1240).
-- `charge` is false for whitelisted IPs, whose bodies are still scanned.
local function check_body_scan(charge)
    local uri = get_request_path()
    -- WAF scope `body-scan` — covers the body-consuming REST methods.
    -- GET/HEAD bodies are ignored by Request::getData() and are not read here (#1161).
    -- Do not gate on Content-Length/Transfer-Encoding: HTTP/2 DATA needs neither header.
    -- Defense in depth, skipped when the URI declares it via
    -- #[WafExempt(scopes: ['body-scan'])]. Core controllers that legitimately
    -- accept SQL / shell / dialplan code in their bodies (system:executeSqlRequest,
    -- system:executeBashCommand, dialplan-applications, custom-files) declare
    -- this scope; see src/PBXCoreREST/Controllers/.
    if not is_scope_exempt(uri, 'body-scan') then
        local method = ngx.req.get_method()
        if method == "POST" or method == "PUT" or method == "PATCH" or method == "DELETE" then
            -- Base media type the way PHP SAPI cuts it (at `;`, `,` or space, not tab). Only a multipart
            -- POST (file uploads) is skipped, and not when "json" makes Request::getData() json_decode it.
            -- Phalcon parses multipart PUT/PATCH bodies into fields; text fields of a multipart POST are
            -- an accepted gap (#1239).
            local lower_content_type = string.lower(ngx.var.content_type or "")
            local base_type = string.match(lower_content_type, "^([^;, ]*)")
            if not (method == "POST" and base_type == "multipart/form-data"
                    and not string.find(lower_content_type, "json", 1, true)) then
                -- Whole bodies up to the REST limit are scanned (#1239). A larger REST body gets 413
                -- (#1171); elsewhere (admin cabinet, modules) it passes unscanned, as 64 KiB+ did before.
                -- Post-rewrite URI: REST is always /pbxcore/index.php, so `//pbxcore/api` cannot dodge it.
                local is_rest = string.find(ngx.var.uri or "", "^/pbxcore/") ~= nil
                local function over_limit()
                    ngx.log(ngx.WARN, "WAF: ", method, " body over the scan limit from: ", client_ip, " uri: ", uri)
                    if is_rest then
                        return false, HTTP_PAYLOAD_TOO_LARGE
                    end
                    return true
                end
                local function over_budget()
                    ngx.log(ngx.WARN, "WAF: body budget spent by: ", client_ip, " uri: ", uri)
                    return false, ngx.HTTP_TOO_MANY_REQUESTS
                end
                local content_length = tonumber(ngx.var.content_length)
                if (content_length or 0) > BODY_SCAN_LIMIT then
                    return over_limit()
                end
                if body_budget_spent(charge) then
                    return over_budget()
                end
                ngx.req.read_body()
                local body = ngx.req.get_body_data()
                -- Fallback: read from temp file if body was buffered to disk
                if not body then
                    local body_file = ngx.req.get_body_file()
                    if body_file then
                        local f = io.open(body_file, "rb")
                        if f then
                            body = f:read(BODY_SCAN_LIMIT + 1)
                            f:close()
                        end
                    end
                end
                if body and not charge_body_budget(#body, charge) then
                    return over_budget()
                end
                if body and #body > BODY_SCAN_LIMIT then
                    return over_limit()
                end
                if body then
                    -- Scan every decoding PHP may apply whatever the Content-Type says: parse_str
                    -- (`+` and %XX) and json_decode (\u00XX, then \t \n \" \\ ...). Over-decoding
                    -- (`\\u002e`) can only add a false positive, never hide what PHP will see.
                    local variants = {body}
                    if string.find(body, "[%%+]") then
                        variants[#variants + 1] = ngx.unescape_uri((string.gsub(body, "%+", " ")))
                    end
                    if string.find(body, "\\", 1, true) then
                        variants[#variants + 1] = (string.gsub(string.gsub(body, "\\[uU]00(%x%x)", function(h)
                            return string.char(tonumber(h, 16))
                        end), "\\(.)", JSON_ESCAPES))
                    end
                    for _, check_body in ipairs(variants) do
                        -- Traversal in body (require path separator after "..")
                        if string.find(check_body, "%.%.[/\\]") then
                            ngx.log(ngx.WARN, "WAF: path traversal in ", method, " body from: ", client_ip,
                                    " uri: ", uri)
                            return false
                        end

                        if string.find(check_body, "%z") then
                            ngx.log(ngx.WARN, "WAF: null byte in ", method, " body from: ", client_ip,
                                    " uri: ", uri)
                            return false
                        end

                        local pattern = find_sql(string.lower(check_body))
                        if pattern then
                            ngx.log(ngx.WARN, "WAF: SQL injection in ", method, " body from: ", client_ip,
                                    " uri: ", uri, " pattern: ", pattern)
                            return false
                        end
                    end
                end
            end
        end
    end

    return true
end

-- ===== RATE LIMITING =====

-- Log warning when rate limiting is disabled (once per hour)
if not rate_limit_enabled then
    local warned = rate_limit_cache:get("rate_limit_disabled_warned")
    if not warned then
        ngx.log(ngx.WARN, "Rate limiting is DISABLED via MIKOPBX_RATE_LIMIT_ENABLED=0. ",
                "All HTTP endpoints are unprotected from abuse.")
        rate_limit_cache:set("rate_limit_disabled_warned", "1", 3600)
    end
end

-- Check if request is for static resource.
-- Intentionally uses `ngx.var.uri` (post-rewrite) rather than the raw request
-- path: for real static files nginx does not rewrite, so `ngx.var.uri` stays
-- as the filename (e.g. `/assets/style.css`); for API requests nginx rewrites
-- to `/pbxcore/index.php`, which naturally fails every extension match. Using
-- the raw request path here would misclassify API routes whose last segment
-- happens to end in `.js`/`.css`/`.map` and let them bypass rate limiting.
local function is_static_resource()
    local uri = ngx.var.uri or ""
    local static_extensions = {
        "%.css$", "%.js$", "%.jpg$", "%.jpeg$", "%.png$", "%.gif$", "%.ico$",
        "%.svg$", "%.woff$", "%.woff2$", "%.ttf$", "%.eot$", "%.map$"
    }

    for _, pattern in ipairs(static_extensions) do
        if string.match(uri, pattern) then
            return true
        end
    end

    return false
end

local function check_rate_limit(is_authenticated)
    if not rate_limit_enabled then
        return true
    end

    -- Skip rate limiting for static resources
    if is_static_resource() then
        return true
    end

    -- WAF scope `rate-limit` — skipped when the URI declares it via
    -- #[WafExempt(scopes: ['rate-limit'])] or via ConfigClass::getWafExemptions().
    -- Checked AFTER the static-resource skip (which is engine-level) but
    -- BEFORE any rate-block lookup, so exempt endpoints never count against
    -- the IP's bucket and cannot be IP-blocked by their own traffic.
    if is_scope_exempt(get_request_path(), 'rate-limit') then
        return true
    end

    -- Skip rate limiting for HEAD on audio metadata endpoints. List views
    -- (sound files, CDR recordings) fire one HEAD per row in parallel just to
    -- read X-Audio-Duration; counting those toward the cap turns a single page
    -- render into an IP-block event. Scoped to the playback/CDR routes only —
    -- a global HEAD bypass would let a client flood any dynamic endpoint.
    if ngx.req.get_method() == "HEAD" then
        local req_path = get_request_path()
        if req_path == "/pbxcore/api/v3/sound-files:playback"
            or req_path == "/pbxcore/api/v3/cdr:playback" then
            return true
        end
    end

    -- Skip rate limiting for chunked file upload POST requests (many sequential chunks)
    if ngx.req.get_method() == "POST" and get_request_path() == "/pbxcore/api/v3/files:upload" then
        return true
    end

    -- Check if IP is already blocked for rate limiting
    local rate_block_key = "rate_blocked:" .. client_ip
    local block_info = rate_limit_cache:get(rate_block_key)

    if block_info then
        return false
    end

    -- Progressive blocking check
    local offense_key = "rate_offenses:" .. client_ip
    local offense_count = tonumber(rate_limit_cache:get(offense_key) or "0")

    -- Get current counter using atomic increment
    local rate_key = "rate:" .. client_ip
    local current_count, err = rate_limit_cache:incr(rate_key, 1)

    if not current_count then
        -- Key doesn't exist, initialize it
        rate_limit_cache:set(rate_key, 1, rate_limit_window)
        current_count = 1
    end

    -- Determine limit based on request type
    local limit = rate_limit_requests
    if is_authenticated then
        limit = rate_limit_requests_auth
    elseif string.match(get_request_path(), "^/pbxcore/api/") then
        limit = rate_limit_requests_api
    end

    -- Add burst allowance
    local effective_limit = limit + rate_limit_burst

    if current_count > effective_limit then
        -- Calculate progressive block time
        local block_time = rate_limit_block_time * (rate_limit_progressive_multiplier ^ offense_count)
        if block_time > 3600 then -- Cap at 1 hour
            block_time = 3600
        end

        -- Block IP for excessive requests
        rate_limit_cache:set(rate_block_key, "1", block_time)

        -- Increment offense counter
        offense_count = offense_count + 1
        rate_limit_cache:set(offense_key, offense_count, 86400) -- Remember for 24 hours

        -- Also add to Redis for persistence
        local red = connect_to_redis()
        if red then
            local key = RATE_LIMIT_PREFIX .. client_ip
            red:setex(key, block_time, tostring(offense_count))
            red:set_keepalive(10000, 100)
        end

        ngx.log(ngx.WARN, "Rate limit exceeded for IP: ", client_ip,
                " count: ", current_count, "/", effective_limit,
                " offenses: ", offense_count, " block_time: ", block_time)
        return false
    end

    -- Log warning when approaching limit
    if current_count > (limit * 0.8) then
        ngx.log(ngx.NOTICE, "IP approaching rate limit: ", client_ip,
                " count: ", current_count, "/", limit)
    end

    return true
end

-- ===== AUTHENTICATION VALIDATION =====

local function check_auth()
    if not session_check_required then
        return true
    end

    -- Check JWT Bearer token (via PHP endpoint)
    local auth_header = ngx.var.http_authorization
    if auth_header then
        local token = extract_bearer_token(auth_header)
        if token then
            -- Validate JWT via PHP endpoint
            if validate_jwt_via_php(token) then
                -- JWT is valid - authenticated user
                return true
            else
                ngx.log(ngx.INFO, "JWT validation failed via PHP endpoint")
            end
        end
    end

    -- No valid authentication found
    return false
end

-- ===== IP FILTERING (FROM ip-filter-redis.lua) =====

local function is_firewall_enabled()
    local enabled = firewall_state_cache:get("enabled")
    if enabled ~= nil then
        return enabled == "1"
    end

    local red = connect_to_redis()
    if not red then
        firewall_state_cache:set("enabled", "0", 30)
        return false
    end

    local keys, err = red:keys(REDIS_PREFIX .. "*")
    if err then
        ngx.log(ngx.WARN, "Failed to check firewall status (fail-open): ", err)
        firewall_state_cache:set("enabled", "0", 30)
        red:set_keepalive(10000, 100)
        return false
    end

    enabled = (#keys > 0) and "1" or "0"
    firewall_state_cache:set("enabled", enabled, 30)
    red:set_keepalive(10000, 100)

    return enabled == "1"
end

local function check_whitelist()
    local whitelist_key = "whitelist:" .. client_ip
    local is_whitelisted = blocked_ips_cache:get(whitelist_key)

    if is_whitelisted == nil then
        local red = connect_to_redis()
        if not red then
            return false
        end

        local res, err = red:smembers(REDIS_PREFIX .. CATEGORY_WHITELIST)
        if err then
            ngx.log(ngx.WARN, "Failed to get whitelist (fail-open): ", err)
            red:set_keepalive(10000, 100)
            return false
        end

        is_whitelisted = "0"
        if res then
            for _, allowed_ip in ipairs(res) do
                if allowed_ip == client_ip or ip_in_network(client_ip, allowed_ip) then
                    is_whitelisted = "1"
                    break
                end
            end
        end

        blocked_ips_cache:set(whitelist_key, is_whitelisted, cache_ttl)
        red:set_keepalive(10000, 100)
    end

    return is_whitelisted == "1"
end

local function check_blacklist()
    local block_key = "blocked:" .. client_ip
    local is_blocked = blocked_ips_cache:get(block_key)

    if is_blocked == nil then
        local red = connect_to_redis()
        if not red then
            return false
        end

        local key = REDIS_PREFIX .. CATEGORY_HTTP .. ":" .. client_ip
        local res, err = red:exists(key)

        if err then
            ngx.log(ngx.WARN, "Failed to check blocked IP (fail-open): ", err)
            red:set_keepalive(10000, 100)
            return false
        end

        is_blocked = (res == 1) and "1" or "0"
        blocked_ips_cache:set(block_key, is_blocked, cache_ttl)
        red:set_keepalive(10000, 100)
    end

    return is_blocked == "1"
end

-- ===== MAIN SECURITY LOGIC =====
-- Header-only checks come first; the body is read last, after blacklist and rate limit (#1240).
-- So requests the body scan rejects are counted by the rate limit too.

local function deny(status, text)
    ngx.status = status
    ngx.say(text)
    return ngx.exit(status)
end

-- 1. Basic security checks on the request line
if not check_path_traversal() then
    return deny(ngx.HTTP_FORBIDDEN, "Security violation detected")
end
if security_mode ~= "relaxed" and not check_basic_security() then
    return deny(ngx.HTTP_FORBIDDEN, "Security violation detected")
end

-- 2. Firewall: whitelist skips the blacklist and authentication
local firewall_enabled = is_firewall_enabled()
local whitelisted = firewall_enabled and check_whitelist()

-- 3. Check blacklist
if firewall_enabled and not whitelisted and check_blacklist() then
    ngx.log(ngx.WARN, "Access denied for blacklisted IP: ", client_ip)
    return deny(ngx.HTTP_FORBIDDEN, "Access denied")
end

-- 4. Check authentication (JWT or session) if required
local is_authenticated = false
if firewall_enabled and not whitelisted and session_check_required then
    is_authenticated = check_auth()
    if not is_authenticated then
        ngx.log(ngx.WARN, "Access denied for unauthenticated request from: ", client_ip)
        return deny(ngx.HTTP_FORBIDDEN, "Authentication required")
    end
end

-- 5. Rate limiting (whitelisted IPs only in strict mode)
if rate_limit_enabled and (not whitelisted or security_mode == "strict") then
    if not check_rate_limit(is_authenticated or whitelisted) then
        return deny(ngx.HTTP_TOO_MANY_REQUESTS, "Too many requests")
    end
end

-- 6. Body scan
if security_mode ~= "relaxed" then
    local passed, status = check_body_scan(not whitelisted)
    if not passed then
        status = status or ngx.HTTP_FORBIDDEN
        local text = "Security violation detected"
        if status == HTTP_PAYLOAD_TOO_LARGE then
            -- Only REST gets 413 here: answer with its JSON error, as nginx and PHP do (#1171)
            ngx.header.content_type = "application/json"
            text = '{"result":false,"data":[],"messages":{"error":["Request body too large"]}}'
        elseif status == ngx.HTTP_TOO_MANY_REQUESTS then
            text = "Too many requests"
        end
        return deny(status, text)
    end
end

-- Allow access
