# MITM Proxy Flow Diagrams

This document contains detailed flow diagrams showing how the MITM proxy intercepts HTTPS traffic.

## 1. Normal HTTPS Flow (Without MITM)

```
┌─────────┐                                    ┌─────────┐
│ Client  │                                    │ Server  │
└────┬────┘                                    └────┬────┘
     │                                              │
     │ 1. TCP Connection                           │
     │──────────────────────────────────────────────>│
     │                                              │
     │ 2. TLS Handshake                             │
     │    - ClientHello                             │
     │<──────────────────────────────────────────────│
     │    - ServerHello + Certificate                │
     │                                              │
     │ 3. Certificate Validation                    │
     │    ✓ Certificate signed by trusted CA        │
     │    ✓ Domain matches                          │
     │    ✓ Certificate not expired                 │
     │                                              │
     │ 4. Encrypted Data Exchange                   │
     │<══════════════════════════════════════════════>│
     │    [All data encrypted end-to-end]           │
     │                                              │
     │                                              │
```

**Key Points:**
- Direct connection between client and server
- Certificate validated by client
- End-to-end encryption
- No interception possible

## 2. MITM Flow (With Proxy)

```
┌─────────┐         ┌──────────┐         ┌─────────┐
│ Client  │         │  MITM   │         │ Server  │
│         │         │  Proxy  │         │         │
└────┬────┘         └────┬────┘         └────┬────┘
     │                    │                   │
     │ 1. Configure Proxy │                   │
     │    Proxy: 127.0.0.1:8080              │
     │                    │                   │
     │ 2. HTTPS Request   │                   │
     │    CONNECT example.com:443             │
     │───────────────────>│                   │
     │                    │                   │
     │ 3. Proxy connects to server            │
     │                    │───────────────────>│
     │                    │                   │
     │ 4. Proxy establishes TLS with server  │
     │                    │<══════════════════>│
     │                    │ TLS Encrypted     │
     │                    │                   │
     │ 5. Proxy generates certificate         │
     │    for example.com                      │
     │    (signed by MITM CA)                 │
     │                    │                   │
     │ 6. Send 200 Connection Established      │
     │<───────────────────│                   │
     │                    │                   │
     │ 7. TLS Handshake with Proxy            │
     │    - ClientHello                        │
     │<───────────────────│                   │
     │    - ProxyHello + MITM Certificate      │
     │                    │                   │
     │ 8. Certificate Validation               │
     │    ✓ Certificate signed by MITM CA      │
     │    ✓ (CA installed in trust store)      │
     │    ✓ Domain matches                      │
     │                    │                   │
     │ 9. Encrypted Data Exchange              │
     │<═══════════════════>│<══════════════════>│
     │ [Client↔Proxy]      │ [Proxy↔Server]    │
     │ Encrypted           │ Encrypted          │
     │                    │                    │
     │ 10. Proxy intercepts and logs           │
     │     all decrypted traffic                │
     │                    │                    │
```

**Key Points:**
- Client connects to proxy instead of server
- Proxy maintains two separate TLS connections
- Proxy can decrypt and inspect all traffic
- Requires CA certificate to be trusted by client

## 3. Detailed Connection Sequence

```
Client                    MITM Proxy                 Server
  │                          │                         │
  │── CONNECT example.com:443 ────────────────────────>│
  │                          │                         │
  │                          │── TCP Connect ─────────>│
  │                          │                         │
  │                          │── TLS Handshake ───────>│
  │                          │<─ Server Certificate ───│
  │                          │                         │
  │                          │ [Generate cert for      │
  │                          │  example.com]           │
  │                          │                         │
  │<─ 200 Connection Est. ───│                         │
  │                          │                         │
  │── ClientHello ──────────>│                         │
  │                          │                         │
  │<─ ServerHello + Cert ────│                         │
  │   (MITM's certificate)   │                         │
  │                          │                         │
  │ [Validate certificate]    │                         │
  │ ✓ MITM CA trusted        │                         │
  │                          │                         │
  │── Encrypted Request ────>│                         │
  │                          │── Decrypt ──────────────│
  │                          │── Log Request ──────────│
  │                          │── Encrypt ──────────────│
  │                          │── Forward to Server ───>│
  │                          │                         │
  │                          │<─ Encrypted Response ───│
  │                          │── Decrypt ──────────────│
  │                          │── Log Response ─────────│
  │                          │── Encrypt ──────────────│
  │<─ Encrypted Response ────│                         │
  │                          │                         │
```

## 4. HTTP Request Flow (Non-HTTPS)

```
Client                    MITM Proxy                 Server
  │                          │                         │
  │── GET http://example.com ────────────────────────>│
  │                          │                         │
  │                          │── Parse Request ────────│
  │                          │── Log Request ──────────│
  │                          │                         │
  │                          │── Forward to Server ───>│
  │                          │                         │
  │                          │<─ HTTP Response ────────│
  │                          │── Log Response ─────────│
  │<─ HTTP Response ─────────│                         │
  │                          │                         │
```

**Key Points:**
- HTTP traffic is not encrypted
- Proxy can directly read and log all data
- No certificate needed for HTTP

## 5. Data Flow in SSL Tunnel

```
┌─────────────────────────────────────────────────────────┐
│                   SSL Tunnel Interception               │
└─────────────────────────────────────────────────────────┘

Client → [Encrypted] → Proxy → [Decrypt] → [Log] → [Encrypt] → Server
                          │
                          └──→ intercepted_data.json

Request Flow:
1. Client sends encrypted HTTPS request
2. Proxy receives and decrypts (using MITM certificate)
3. Proxy logs request details (method, path, headers, body)
4. Proxy encrypts and forwards to server (using server's certificate)
5. Server responds with encrypted data
6. Proxy receives, decrypts, logs response
7. Proxy encrypts and sends to client

Key: Both connections are encrypted, but proxy can decrypt both
```

## 6. Certificate Generation Flow

```
┌─────────────────────────────────────────────────────────┐
│              Certificate Generation Process              │
└─────────────────────────────────────────────────────────┘

First Run:
1. Generate Root CA Certificate
   - RSA 2048-bit key pair
   - Self-signed certificate
   - Valid for 10 years
   - Saved to: certs/ca-cert.pem
   - Private key: certs/ca-key.pem

For Each Domain:
1. Receive CONNECT request for example.com
2. Check if certificate exists for example.com
3. If not, generate new certificate:
   - Create RSA 2048-bit key pair
   - Set Common Name = example.com
   - Add Subject Alternative Names (example.com, www.example.com)
   - Sign with CA private key
   - Valid for 1 year
   - Save to: certs/generated/example.com.pem
4. Use certificate for TLS connection with client
```

## 7. Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                    MITM Proxy System                     │
└─────────────────────────────────────────────────────────┘

┌──────────────┐
│   Client     │
│  (Browser)   │
└──────┬───────┘
       │
       │ Proxy: 127.0.0.1:8080
       │
       ▼
┌─────────────────────────────────────┐
│         MITM Proxy Server            │
│  ┌───────────────────────────────┐   │
│  │  Certificate Generator       │   │
│  │  - CA Certificate            │   │
│  │  - Dynamic Certificates      │   │
│  └───────────────────────────────┘   │
│  ┌───────────────────────────────┐   │
│  │  HTTP Parser                 │   │
│  │  - Parse Requests            │   │
│  │  - Parse Responses           │   │
│  └───────────────────────────────┘   │
│  ┌───────────────────────────────┐   │
│  │  Traffic Interceptor         │   │
│  │  - Log all traffic           │   │
│  │  - Save to JSON              │   │
│  └───────────────────────────────┘   │
└──────┬───────────────────────────────┘
       │
       │ Forward to actual server
       │
       ▼
┌──────────────┐
│   Server     │
│ (example.com)│
└──────────────┘
```

## 8. Failure Scenarios

### Scenario 1: Certificate Not Trusted

```
Client                    MITM Proxy                 Server
  │                          │                         │
  │── CONNECT example.com ──>│                         │
  │                          │                         │
  │<─ 200 Connection Est. ───│                         │
  │                          │                         │
  │── ClientHello ──────────>│                         │
  │                          │                         │
  │<─ ServerHello + Cert ────│                         │
  │   (MITM's certificate)    │                         │
  │                          │                         │
  │ [Validate certificate]    │                         │
  │ ✗ CA not in trust store  │                         │
  │                          │                         │
  │── Show Warning ──────────│                         │
  │   "Certificate not trusted"                        │
  │                          │                         │
  │ [User rejects]           │                         │
  │                          │                         │
  │── Connection Closed ────>│                         │
  │                          │                         │
```

**Result:** MITM fails - user sees certificate warning

### Scenario 2: Certificate Pinning

```
Client                    MITM Proxy                 Server
  │                          │                         │
  │── CONNECT example.com ──>│                         │
  │                          │                         │
  │<─ 200 Connection Est. ───│                         │
  │                          │                         │
  │── ClientHello ──────────>│                         │
  │                          │                         │
  │<─ ServerHello + Cert ────│                         │
  │   (MITM's certificate)    │                         │
  │                          │                         │
  │ [Check pinned certificate]│                         │
  │ ✗ Certificate doesn't     │                         │
  │   match pinned cert       │                         │
  │                          │                         │
  │── Connection Rejected ───>│                         │
  │                          │                         │
```

**Result:** MITM fails - app detects certificate mismatch

### Scenario 3: HSTS Preload

```
Client                    MITM Proxy                 Server
  │                          │                         │
  │ [Check HSTS preload list]│                         │
  │ ✓ example.com in list    │                         │
  │                          │                         │
  │── Force HTTPS ───────────│                         │
  │   (Cannot downgrade)      │                         │
  │                          │                         │
  │── CONNECT example.com ──>│                         │
  │                          │                         │
  │ [Validate certificate]    │                         │
  │ ✗ Certificate not from   │                         │
  │   original CA            │                         │
  │                          │                         │
  │── Connection Rejected ───│                         │
  │                          │                         │
```

**Result:** MITM fails - HSTS prevents interception

