#!/bin/sh
# Starts the dev server and makes it reachable for your own devices at an https
# address, because browsers hand out motion data only over https. The address
# works in your tailnet only and is gone as soon as this script ends.
port=5183
https=8445
tailscale serve --https=$https $port &
trap 'kill $! 2>/dev/null' EXIT INT TERM
# Tailscale asks at the IPv4 address, "localhost" could be IPv6 only.
npx vite --host 127.0.0.1 --port $port --strictPort
