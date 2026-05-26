# coturn Setup Notes

Wingrid needs TURN for reliable WebRTC when two computers are not on the same network or are behind strict NAT/firewall rules.

## Recommended coturn Configuration

```txt
listening-port=3478
tls-listening-port=5349
fingerprint
lt-cred-mech
use-auth-secret
static-auth-secret=replace-with-a-long-random-secret
realm=wingrid
total-quota=100
bps-capacity=0
stale-nonce=600
no-loopback-peers
no-multicast-peers
```

Use the same `static-auth-secret` value as `TURN_SECRET` in `.env`.

## DNS and Firewall

- Point `turn.yourdomain.com` to the TURN server.
- Open UDP/TCP `3478`.
- Open TCP `5349` if using TLS TURN.
- Allow the UDP relay range configured on the TURN server.

## Environment Example

```txt
TURN_SECRET=replace-with-the-same-static-auth-secret
TURN_URIS=turn:turn.yourdomain.com:3478?transport=udp,turn:turn.yourdomain.com:3478?transport=tcp
STUN_URIS=stun:stun.l.google.com:19302
```
