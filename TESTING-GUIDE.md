# Testing Guide: Verifying MITM Proxy Works

## Problem: Chrome loads pages but proxy doesn't show activity

If Chrome loads pages without showing proxy activity, Chrome might be bypassing the proxy for certain requests.

## Step-by-Step Testing

### 1. Start Proxy with Debug Logging

**Terminal 1 - Start proxy:**
```bash
node src/index.js --port 8080 --log-level debug
```

You should see:
```
MITM Proxy listening on port 8080
Configure your client to use proxy: 127.0.0.1:8080
⚠️  Install CA certificate in client's trust store for HTTPS interception
```

### 2. Launch Chrome with Proxy

**Terminal 2 - Launch Chrome:**
```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --proxy-server="http://127.0.0.1:8080" \
  --disable-features=ProxyBypassList \
  --no-first-run \
  --user-data-dir=/tmp/chrome-proxy-test
```

**Important flags:**
- `--disable-features=ProxyBypassList` - Forces Chrome to use proxy for all requests
- `--user-data-dir=/tmp/chrome-proxy-test` - Uses a fresh profile (avoids conflicts)

### 3. Test with a Public HTTPS Site

**In Chrome, visit:**
- `https://example.com` (simple test site)
- `https://httpbin.org/get` (good for testing - shows your IP/proxy info)
- `https://www.google.com` (may have certificate pinning)

**What to look for in proxy logs:**
```
🔌 New connection from 127.0.0.1:xxxxx
🔒 HTTPS CONNECT request to example.com:443 from 127.0.0.1:xxxxx
✅ SSL tunnel established for example.com - Traffic is being intercepted!
📥 REQUEST: GET example.com/
```

### 4. Verify Proxy is Working

**Run the diagnostic script:**
```bash
./test-chrome-proxy.sh
```

### 5. Common Issues and Solutions

#### Issue: No connections appear in proxy logs

**Chrome might be bypassing proxy for:**
- `localhost` and `127.0.0.1`
- Chrome services (sync, updates, etc.)
- Extensions (some extensions bypass proxy)
- Direct IP connections

**Solution:**
1. Use `--disable-features=ProxyBypassList` flag
2. Visit public HTTPS sites (not localhost)
3. Disable extensions: `--disable-extensions`
4. Check Chrome's proxy bypass list: `chrome://net-internals/#proxy`

#### Issue: Certificate warnings in Chrome

**This is EXPECTED if CA certificate is not installed.**

**Solution:**
1. Install CA certificate:
   ```bash
   ./install_ca.sh
   ```
2. Or manually:
   - Open Keychain Access
   - Import `./certs/ca-cert.pem`
   - Set trust to "Always Trust"

#### Issue: Connection refused

**Check:**
1. Proxy is running: `lsof -i :8080`
2. Port is correct: `--port 8080`
3. No firewall blocking: `sudo pfctl -sr | grep 8080`

### 6. Manual Testing with curl

**Test HTTP:**
```bash
curl -v --proxy http://127.0.0.1:8080 http://httpbin.org/get
```

**Test HTTPS:**
```bash
curl -v --proxy http://127.0.0.1:8080 https://httpbin.org/get
```

**What you should see:**
- Proxy logs showing connection
- Request/response data in proxy console
- Successful response from httpbin

### 7. Check Intercepted Data

**After making requests, check:**
```bash
# View intercepted data (when proxy stops)
cat intercepted_data.json | jq '.'
```

### 8. Verify Traffic is Intercepted

**Signs proxy is working:**
- ✅ See "🔌 New connection" in logs
- ✅ See "🔒 HTTPS CONNECT request" for HTTPS sites
- ✅ See "✅ SSL tunnel established" messages
- ✅ See "📥 REQUEST" logs with URLs
- ✅ Chrome loads pages successfully
- ✅ Data appears in `intercepted_data.json`

**Signs proxy is NOT working:**
- ❌ No connections in proxy logs
- ❌ Chrome shows "No internet connection"
- ❌ Pages don't load
- ❌ Certificate errors (if CA not installed)

## Expected Proxy Output

When working correctly, you should see:

```
2025-11-02 21:15:00 INFO 🔌 New connection from 127.0.0.1:55486
2025-11-02 21:15:00 INFO 🔒 HTTPS CONNECT request to example.com:443 from 127.0.0.1:55486
2025-11-02 21:15:01 INFO ✅ SSL tunnel established for example.com - Traffic is being intercepted!
2025-11-02 21:15:01 INFO 📥 REQUEST: GET example.com/
2025-11-02 21:15:01 INFO 📤 RESPONSE: example.com - 200
```

## Testing Checklist

- [ ] Proxy starts without errors
- [ ] Chrome launches with proxy flag
- [ ] Visit public HTTPS site (not localhost)
- [ ] See connections in proxy logs
- [ ] See CONNECT requests in logs
- [ ] See SSL tunnel established messages
- [ ] See request/response logs
- [ ] Chrome loads pages successfully
- [ ] Intercepted data appears in JSON file

## Advanced Testing

### Test with Multiple Sites

```bash
# In Chrome, visit multiple sites:
# - https://example.com
# - https://httpbin.org/get
# - https://www.wikipedia.org
# - https://github.com
```

### Monitor All Traffic

```bash
# Run proxy with debug logging
node src/index.js --port 8080 --log-level debug > proxy.log 2>&1

# In another terminal, watch the log
tail -f proxy.log
```

### Test Certificate Generation

```bash
# Check if certificates are being generated
ls -la certs/generated/

# View a generated certificate
openssl x509 -in certs/generated/example.com.pem -text -noout
```

## Troubleshooting

If still not working:

1. **Check Chrome's proxy settings:**
   - Visit `chrome://net-internals/#proxy`
   - Verify proxy is configured correctly

2. **Check Chrome's bypass list:**
   - Visit `chrome://net-internals/#proxy`
   - Look for "Bypass list" - should be empty or minimal

3. **Try with curl first:**
   ```bash
   curl -v --proxy http://127.0.0.1:8080 https://example.com
   ```
   If curl works but Chrome doesn't, it's a Chrome configuration issue.

4. **Check for conflicts:**
   - Other proxies running?
   - VPN interfering?
   - Firewall rules?

5. **Try different port:**
   ```bash
   node src/index.js --port 9090 --log-level debug
   # Chrome: --proxy-server="http://127.0.0.1:9090"
   ```

