# MITM Success and Failure Scenarios

This document details when MITM attacks succeed and when they fail, with real-world examples and explanations.

## MITM Success Scenarios

### Scenario 1: CA Certificate Installed, No Pinning

**Setup:**
- MITM CA certificate installed in client's trust store
- Target application does not use certificate pinning
- No HSTS enforcement

**Flow:**
```
1. Client connects to proxy
2. Proxy generates certificate for target domain
3. Certificate signed by MITM CA
4. Client validates certificate:
   ✓ CA is trusted (MITM CA in trust store)
   ✓ Certificate valid (not expired)
   ✓ Domain matches
   ✓ No pinning check
5. Connection established
6. MITM intercepts all traffic
```

**Result:** ✅ **MITM SUCCEEDS**

**Example:**
- Testing a web application without certificate pinning
- Debugging API calls in a development environment
- Analyzing network traffic for security research

---

### Scenario 2: User Accepts Certificate Warning

**Setup:**
- MITM CA certificate NOT installed
- User ignores browser warning
- Clicks "Advanced" → "Proceed anyway"

**Flow:**
```
1. Client connects to proxy
2. Proxy generates certificate
3. Client validates certificate:
   ✗ CA not trusted
4. Browser shows warning:
   "Your connection is not private"
   "NET::ERR_CERT_AUTHORITY_INVALID"
5. User clicks "Advanced" → "Proceed"
6. User bypasses security warning
7. Connection established (user bypassed validation)
8. MITM intercepts traffic
```

**Result:** ✅ **MITM SUCCEEDS** (with user bypass)

**Example:**
- Internal corporate tools with self-signed certificates
- Development servers
- Testing environments

**Risk:** User may not understand the security implications

---

### Scenario 3: HTTP Traffic (No Encryption)

**Setup:**
- Target uses HTTP (not HTTPS)
- No encryption to break

**Flow:**
```
1. Client connects to proxy
2. HTTP request intercepted
3. No certificate needed
4. Proxy can read all traffic directly
5. No validation required
```

**Result:** ✅ **MITM SUCCEEDS** (trivially)

**Example:**
- Legacy applications using HTTP
- Internal tools without encryption
- Development environments

**Note:** HTTP traffic is always vulnerable to interception

---

### Scenario 4: Corporate Proxy Environment

**Setup:**
- Corporate network with proxy
- Company CA certificate pre-installed
- Employees trust company infrastructure

**Flow:**
```
1. Employee's device has company CA installed
2. Company proxy intercepts all HTTPS traffic
3. Proxy uses company CA to sign certificates
4. Employee's browser trusts company CA
5. All traffic intercepted for security/monitoring
```

**Result:** ✅ **MITM SUCCEEDS** (legitimate corporate use)

**Example:**
- Corporate firewalls inspecting traffic
- DLP (Data Loss Prevention) systems
- Content filtering systems

---

### Scenario 5: Mobile Device with Root Access

**Setup:**
- Android device with root access
- iOS device with jailbreak
- Can install CA certificate system-wide
- Can disable certificate pinning

**Flow:**
```
1. Install MITM CA certificate (requires root)
2. Disable certificate pinning (if app has it)
3. Configure device to use proxy
4. All apps trust MITM CA
5. Traffic intercepted successfully
```

**Result:** ✅ **MITM SUCCEEDS**

**Example:**
- Security testing on mobile apps
- Reverse engineering mobile applications
- Malware analysis

**Risk:** Rooting/jailbreaking voids device warranty and security

---

## MITM Failure Scenarios

### Scenario 1: Certificate Pinning

**Setup:**
- Application uses certificate pinning
- App has hardcoded certificate fingerprint
- MITM certificate doesn't match pinned certificate

**Flow:**
```
1. Client connects to proxy
2. Proxy generates certificate
3. App receives certificate
4. App checks certificate pinning:
   ✗ Received cert fingerprint ≠ Pinned cert fingerprint
5. App immediately rejects connection
6. Connection blocked
```

**Result:** ❌ **MITM FAILS**

**Example Apps:**
- Banking apps (most use pinning)
- Social media apps (Facebook, Twitter)
- Messaging apps (WhatsApp, Signal)
- Payment apps (PayPal, Venmo)

**Bypass Methods:**
- Root/jailbreak device and modify app
- Use Frida to hook certificate validation
- Modify app binary (illegal without authorization)

---

### Scenario 2: HSTS with Preload

**Setup:**
- Target domain in HSTS preload list
- Browser enforces HTTPS only
- Cannot downgrade to HTTP

**Flow:**
```
1. User types example.com
2. Browser checks HSTS preload list
3. ✓ example.com is in list
4. Browser forces HTTPS connection
5. Cannot use HTTP (downgrade prevented)
6. If MITM cert doesn't validate properly:
   ✗ Connection rejected
```

**Result:** ❌ **MITM FAILS** (if CA not trusted)

**Example Domains:**
- google.com
- facebook.com
- twitter.com
- github.com
- Most major websites

**Note:** HSTS prevents downgrade attacks but doesn't prevent MITM if CA is trusted

---

### Scenario 3: Untrusted CA, User Rejects

**Setup:**
- MITM CA certificate NOT installed
- User sees certificate warning
- User chooses NOT to proceed

**Flow:**
```
1. Client connects to proxy
2. Proxy generates certificate
3. Client validates certificate:
   ✗ CA not trusted
4. Browser shows warning:
   "Your connection is not private"
5. User clicks "Go Back" or closes tab
6. Connection never established
```

**Result:** ❌ **MITM FAILS**

**Example:**
- Security-conscious users
- Automated security tools
- Applications with strict certificate validation

---

### Scenario 4: Certificate Validation Failure

**Setup:**
- Certificate expired
- Domain name mismatch
- Certificate revoked

**Flow:**
```
1. Client connects to proxy
2. Proxy generates certificate
3. Client validates certificate:
   ✗ Certificate expired (or other validation error)
4. Browser shows error:
   "NET::ERR_CERT_DATE_INVALID"
   "NET::ERR_CERT_COMMON_NAME_INVALID"
5. Connection rejected
```

**Result:** ❌ **MITM FAILS**

**Example:**
- Expired certificates
- Wrong domain in certificate
- Revoked certificates

**Note:** Proper certificate generation should prevent these errors

---

### Scenario 5: Application-Level Validation

**Setup:**
- Application performs additional certificate checks
- App validates certificate chain independently
- App checks certificate transparency logs

**Flow:**
```
1. Client connects to proxy
2. Proxy generates certificate
3. Browser validates certificate:
   ✓ Certificate appears valid
4. Application performs additional checks:
   ✗ Certificate not in transparency logs
   ✗ Certificate chain suspicious
   ✗ Additional validation fails
5. Application rejects connection
```

**Result:** ❌ **MITM FAILS**

**Example:**
- Applications checking Certificate Transparency
- Custom certificate validation logic
- Security-focused applications

---

### Scenario 6: Public Key Pinning (HPKP)

**Setup:**
- Server sends Public-Key-Pins header
- Browser caches pinned public keys
- MITM certificate uses different key

**Flow:**
```
1. Client previously visited site
2. Site sent Public-Key-Pins header
3. Browser cached pinned keys
4. Client connects to proxy
5. Proxy generates certificate with different key
6. Browser checks pinned keys:
   ✗ Key mismatch
7. Connection rejected
```

**Result:** ❌ **MITM FAILS**

**Note:** HPKP is deprecated but some sites still use it

---

## Real-World Examples

### Success: Burp Suite / OWASP ZAP

**Scenario:**
- Security researcher testing web application
- Has authorization to test
- Installs Burp Suite CA certificate
- Successfully intercepts HTTPS traffic

**Why it works:**
- CA certificate installed in trust store
- Application doesn't use certificate pinning
- Researcher has proper authorization

**Use Case:** Legitimate security testing

---

### Failure: Banking App

**Scenario:**
- Attacker tries to intercept banking app traffic
- App uses certificate pinning
- App checks certificate fingerprint
- MITM certificate doesn't match

**Why it fails:**
- Certificate pinning prevents interception
- App has hardcoded security checks
- Additional validation layers

**Protection:** Certificate pinning prevents MITM

---

### Success: Corporate Network Monitoring

**Scenario:**
- Company uses proxy to monitor employee traffic
- Company CA certificate installed on all devices
- All HTTPS traffic intercepted

**Why it works:**
- CA certificate pre-installed
- Employees trust company infrastructure
- No certificate pinning for internal tools

**Use Case:** Legitimate corporate security

---

### Failure: Signal Messenger

**Scenario:**
- Attacker tries to intercept Signal messages
- Signal uses certificate pinning
- Additional security checks

**Why it fails:**
- Strong certificate pinning
- Additional security measures
- Designed to prevent interception

**Protection:** Multiple security layers

---

## Decision Matrix

| Condition | CA Installed | Pinning | HSTS | Result |
|-----------|--------------|---------|------|--------|
| ✅ | ✅ | ❌ | ❌ | ✅ MITM Succeeds |
| ✅ | ✅ | ❌ | ✅ | ✅ MITM Succeeds* |
| ✅ | ✅ | ✅ | ❌ | ❌ MITM Fails |
| ✅ | ✅ | ✅ | ✅ | ❌ MITM Fails |
| ❌ | ✅ | ❌ | ❌ | ⚠️ User Warning |
| ❌ | ✅ | ❌ | ✅ | ⚠️ User Warning |
| ❌ | ✅ | ✅ | ❌ | ❌ MITM Fails |
| ❌ | ✅ | ✅ | ✅ | ❌ MITM Fails |

*HSTS doesn't prevent MITM if CA is trusted, only prevents downgrade

## Mitigation Strategies

### For Application Developers

1. **Implement Certificate Pinning**
   - Pin certificate or public key
   - Update pins regularly
   - Have fallback pins

2. **Use HSTS**
   - Enable HSTS headers
   - Submit to HSTS preload list
   - Prevent downgrade attacks

3. **Certificate Transparency**
   - Monitor CT logs
   - Validate certificates against logs
   - Detect unauthorized certificates

4. **Strong Certificate Validation**
   - Validate certificate chain
   - Check revocation status
   - Verify domain match

### For Users

1. **Don't Ignore Warnings**
   - Don't bypass certificate warnings
   - Understand security implications
   - Report suspicious certificates

2. **Keep Software Updated**
   - Update browsers regularly
   - Update applications
   - Install security patches

3. **Use Trusted Networks**
   - Avoid public WiFi for sensitive operations
   - Use VPN when on untrusted networks
   - Verify network security

## Summary

**MITM succeeds when:**
- CA certificate is trusted (installed)
- No certificate pinning
- User accepts warnings (if CA not installed)
- HTTP traffic (no encryption)

**MITM fails when:**
- Certificate pinning is enabled
- CA certificate not trusted and user rejects
- Certificate validation errors
- Application-level security checks
- HSTS with strict enforcement (in some cases)

The key to preventing MITM is combining multiple security measures: certificate pinning, HSTS, proper certificate validation, and user education.

