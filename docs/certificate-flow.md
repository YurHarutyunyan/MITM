# Certificate Validation Flow

This document explains how certificate validation works and the decision process that determines whether a MITM attack succeeds or fails.

## Certificate Validation Process

### Step-by-Step Validation Flow

```
┌─────────────────────────────────────────────────────────┐
│         Certificate Validation Decision Tree             │
└─────────────────────────────────────────────────────────┘

                    [Certificate Received]
                            │
                            ▼
                ┌───────────────────────┐
                │  Step 1: Check if    │
                │  CA is trusted       │
                └───────────┬───────────┘
                            │
            ┌───────────────┴───────────────┐
            │                               │
         YES │                               │ NO
            ▼                               ▼
    ┌───────────────┐              ┌──────────────────┐
    │ CA is trusted │              │ Show Warning:    │
    │ Continue...   │              │ "Untrusted CA"   │
    └───────┬───────┘              └────────┬─────────┘
            │                                │
            │                                ▼
            │                        ┌───────────────┐
            │                        │ User Choice:  │
            │                        │ Accept/Reject │
            │                        └───────┬───────┘
            │                                │
            │                    ┌───────────┴───────────┐
            │                    │                      │
            │                 Accept                 Reject
            │                    │                      │
            │                    ▼                      ▼
            │            [Continue...]         [Connection Failed]
            │                    │
            ▼                    │
    ┌───────────────┐            │
    │ Step 2: Check │            │
    │ certificate   │            │
    │ validity      │            │
    └───────┬───────┘            │
            │                    │
    ┌───────┴────────┐           │
    │                │           │
 Valid │         Invalid│       │
    │                │           │
    ▼                ▼           │
Continue        Reject           │
    │            │               │
    │            │               │
    ▼            │               │
┌───────────────┐│               │
│ Step 3: Check ││               │
│ domain match  ││               │
└───────┬───────┘│               │
        │        │               │
   Match│   No Match│            │
        │        │               │
        ▼        ▼               │
    Continue   Reject            │
        │        │               │
        │        │               │
        ▼        │               │
┌───────────────┐│               │
│ Step 4: Check ││               │
│ certificate   ││               │
│ pinning       ││               │
└───────┬───────┘│               │
        │        │               │
   No Pin│   Pinned│            │
        │        │               │
        ▼        ▼               │
    Continue   Reject            │
        │        │               │
        │        │               │
        ▼        │               │
┌───────────────┐│               │
│ Step 5: Check ││               │
│ revocation    ││               │
│ (CRL/OCSP)    ││               │
└───────┬───────┘│               │
        │        │               │
   Valid│   Revoked│            │
        │        │               │
        ▼        ▼               │
    ✓ SUCCESS   ✗ FAILED        │
        │        │               │
        └────────┴───────────────┘
```

## Detailed Validation Steps

### Step 1: CA Trust Check

**What happens:**
- Client receives certificate from server (or proxy)
- Client checks the certificate chain
- Client verifies if the root CA is in the trust store

**For MITM to succeed:**
- ✅ MITM CA certificate must be installed in client's trust store
- ✅ Certificate must be signed by the MITM CA

**For MITM to fail:**
- ❌ CA not in trust store → Certificate warning shown
- ❌ User rejects the warning → Connection blocked

```
┌─────────────────────────────────────────┐
│  Certificate Chain Validation           │
└─────────────────────────────────────────┘

Server Certificate
    │
    │ signed by
    ▼
Intermediate CA (optional)
    │
    │ signed by
    ▼
Root CA
    │
    │ Check: Is Root CA in trust store?
    ▼
  [YES] → Continue to Step 2
  [NO]  → Show Warning
```

### Step 2: Certificate Validity Check

**What is checked:**
- Certificate expiration date
- Certificate not before date
- Certificate signature algorithm
- Certificate key length

**For MITM to succeed:**
- ✅ Certificate not expired
- ✅ Certificate not used before valid date
- ✅ Strong signature algorithm (SHA-256+)
- ✅ Adequate key length (2048+ bits)

**For MITM to fail:**
- ❌ Certificate expired → Rejected
- ❌ Certificate not yet valid → Rejected
- ❌ Weak signature algorithm → May be rejected

```
Certificate Dates:
┌─────────────────────────────────────┐
│ Not Before: 2024-01-01              │
│ Not After:  2025-01-01              │
│                                     │
│ Current Date: 2024-06-15            │
│                                     │
│ ✓ Certificate is valid             │
└─────────────────────────────────────┘
```

### Step 3: Domain Name Match

**What is checked:**
- Common Name (CN) in certificate
- Subject Alternative Names (SAN)
- Wildcard certificates

**For MITM to succeed:**
- ✅ Certificate CN matches requested domain
- ✅ Domain in SAN list
- ✅ Wildcard matches (e.g., *.example.com matches api.example.com)

**For MITM to fail:**
- ❌ Domain mismatch → Certificate error
- ❌ Missing SAN for subdomain → May fail

```
Certificate Details:
┌─────────────────────────────────────┐
│ Common Name: example.com             │
│ Subject Alternative Names:           │
│   - example.com                      │
│   - www.example.com                 │
│   - api.example.com                 │
│                                     │
│ Requested: example.com               │
│ ✓ Match found                        │
└─────────────────────────────────────┘
```

### Step 4: Certificate Pinning Check

**What is checked:**
- Application has hardcoded certificate fingerprint
- Application compares received certificate with pinned certificate

**For MITM to succeed:**
- ✅ No certificate pinning → MITM succeeds
- ✅ User can disable pinning (rooted/jailbroken devices)

**For MITM to fail:**
- ❌ Certificate pinning enabled → Immediate rejection
- ❌ Fingerprint mismatch → Connection blocked

```
Certificate Pinning Flow:
┌─────────────────────────────────────┐
│ App has pinned certificate:         │
│ SHA-256: abc123...                  │
│                                     │
│ Received certificate:               │
│ SHA-256: xyz789...                  │
│                                     │
│ Comparison:                         │
│ abc123... ≠ xyz789...               │
│                                     │
│ ✗ PINNING FAILURE                   │
│ Connection Rejected                  │
└─────────────────────────────────────┘
```

### Step 5: Certificate Revocation Check

**What is checked:**
- Certificate Revocation List (CRL)
- Online Certificate Status Protocol (OCSP)
- OCSP Stapling

**For MITM to succeed:**
- ✅ Certificate not revoked
- ✅ CRL/OCSP check passes (or is skipped)
- ✅ OCSP stapling valid (if used)

**For MITM to fail:**
- ❌ Certificate revoked → Connection rejected
- ❌ OCSP check fails → May be rejected

```
Revocation Check:
┌─────────────────────────────────────┐
│ Check OCSP:                          │
│ GET http://ocsp.example.com/...     │
│                                     │
│ Response:                            │
│ Status: good                         │
│                                     │
│ ✓ Certificate is valid               │
└─────────────────────────────────────┘
```

## Complete Validation Flow Example

### Success Case: MITM Works

```
1. Client receives certificate from MITM proxy
   └─> Certificate signed by MITM CA

2. Check CA trust
   └─> ✓ MITM CA is in trust store (installed)

3. Check certificate validity
   └─> ✓ Not expired
   └─> ✓ Valid dates
   └─> ✓ Strong signature

4. Check domain match
   └─> ✓ CN matches requested domain
   └─> ✓ Domain in SAN

5. Check certificate pinning
   └─> ✓ No pinning (or disabled)

6. Check revocation (optional)
   └─> ✓ Not revoked (or check skipped)

Result: ✓ CONNECTION ESTABLISHED
        ✓ MITM Interception Active
```

### Failure Case: Certificate Pinning

```
1. Client receives certificate from MITM proxy
   └─> Certificate signed by MITM CA

2. Check CA trust
   └─> ✓ MITM CA is in trust store

3. Check certificate validity
   └─> ✓ Valid certificate

4. Check domain match
   └─> ✓ Domain matches

5. Check certificate pinning
   └─> ✗ App has pinned certificate
   └─> Fingerprint mismatch detected

Result: ✗ CONNECTION REJECTED
        ✗ MITM Failed
        Error: "Certificate pinning violation"
```

### Failure Case: Untrusted CA

```
1. Client receives certificate from MITM proxy
   └─> Certificate signed by MITM CA

2. Check CA trust
   └─> ✗ MITM CA NOT in trust store

3. Show warning to user
   └─> "Certificate not trusted"
   └─> Option: Continue Anyway / Cancel

4. User choice:
   └─> Reject → ✗ CONNECTION FAILED
   └─> Accept → Continue to validation steps

Result (if rejected): ✗ MITM Failed
Result (if accepted):  ✓ MITM Succeeds (user bypassed warning)
```

## Browser Certificate Validation

### Chrome/Edge Certificate Validation

```
Certificate Received
    │
    ├─> Check Windows Certificate Store
    ├─> Check macOS Keychain
    ├─> Check system trust store
    │
    ├─> Verify certificate chain
    ├─> Check expiration
    ├─> Check domain match
    │
    ├─> Check HSTS (if applicable)
    ├─> Check certificate transparency
    │
    └─> Display result
```

### Firefox Certificate Validation

```
Certificate Received
    │
    ├─> Check Firefox's own certificate store
    │   (separate from system store)
    │
    ├─> Verify certificate chain
    ├─> Check expiration
    ├─> Check domain match
    │
    └─> Display result
```

### Mobile App Certificate Validation

```
Certificate Received
    │
    ├─> Check system trust store
    ├─> Check app-specific pinning
    │
    ├─> Verify certificate chain
    ├─> Check expiration
    ├─> Check domain match
    │
    ├─> Check certificate pinning
    │   (if implemented)
    │
    └─> Display result
```

## Certificate Validation Errors

### Common Error Messages

1. **"NET::ERR_CERT_AUTHORITY_INVALID"**
   - CA not trusted
   - MITM CA not installed

2. **"NET::ERR_CERT_COMMON_NAME_INVALID"**
   - Domain name mismatch
   - Certificate CN doesn't match URL

3. **"NET::ERR_CERT_DATE_INVALID"**
   - Certificate expired or not yet valid
   - System clock incorrect

4. **"NET::ERR_CERT_REVOKED"**
   - Certificate has been revoked
   - OCSP/CRL check failed

5. **"SSL certificate error"**
   - Generic SSL/TLS error
   - Could be various validation failures

## Best Practices for MITM Testing

1. **Always install CA certificate** in trust store
2. **Test certificate pinning** separately
3. **Check HSTS** status of target domains
4. **Verify certificate validation** is working
5. **Document any warnings** or errors
6. **Use only for authorized testing**

