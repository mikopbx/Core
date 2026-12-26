-- MikoPBX Nchan Ticket
-- Issues a one-time WebSocket ticket. The JWT from the Authorization header is already
-- checked by auth_request in longpool.conf.
-- The ticket is redeemed by access-nchan.lua. It lives 30 seconds, less than the
-- 60 seconds access-nchan.lua remembers a used one.
--
-- Copyright © 2017-2026 Alexey Portnov and Nikolay Beketov

local TICKET_TTL = 30

if ngx.req.get_method() ~= "POST" then
    ngx.header["Allow"] = "POST"
    return ngx.exit(ngx.HTTP_NOT_ALLOWED)
end

local random = io.open("/dev/urandom", "rb")
local bytes = random and random:read(16)
if random then
    random:close()
end
if not bytes or #bytes ~= 16 then
    ngx.log(ngx.ERR, "[nchan-ticket] Failed to read random bytes")
    return ngx.exit(ngx.HTTP_INTERNAL_SERVER_ERROR)
end
local ticket = string.gsub(bytes, ".", function(char)
    return string.format("%02x", string.byte(char))
end)

local ok, err = ngx.shared.nchan_tickets:set(ticket, true, TICKET_TTL)
if not ok then
    ngx.log(ngx.ERR, "[nchan-ticket] Failed to store the ticket: ", err)
    return ngx.exit(ngx.HTTP_INTERNAL_SERVER_ERROR)
end

ngx.header["Cache-Control"] = "no-store"
ngx.say('{"ticket":"' .. ticket .. '"}')
