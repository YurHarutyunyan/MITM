# MITM Proxy - HTTPS Interception Tool

⚠️ **LEGAL WARNING** ⚠️

**This tool is for AUTHORIZED security testing, debugging, and educational purposes ONLY.**

Unauthorized interception of network traffic is:
- **ILLEGAL** in most jurisdictions
- **UNETHICAL** and violates privacy
- **Prohibited** by most terms of service

## Authorized Use Cases

✅ Legitimate use cases:
- Penetration testing with **written authorization**
- Security research on **your own systems**
- Application debugging on **your own network**
- Educational purposes in **controlled environments**
- Testing applications you **own or have permission to test**

❌ Illegal/Unethical use cases:
- Intercepting traffic without authorization
- Spying on other users
- Stealing credentials or personal data
- Testing systems you don't own or have permission to test

## How It Works

This MITM proxy intercepts HTTPS traffic by:

1. **Acting as a proxy**: Client connects to the proxy instead of the destination server
2. **Generating certificates**: Creates SSL certificates signed by a custom CA using `node-forge`
3. **SSL termination**: Terminates SSL connection with client using generated certificate
4. **Forwarding**: Establishes new SSL connection to actual server
5. **Interception**: Logs and analyzes traffic between client and server

For this to work, **you must install the CA certificate** in your client's trust store.

See detailed flow diagrams in [`docs/flow-diagrams.md`](docs/flow-diagrams.md)

## Installation

### Prerequisites

- Node.js 18+ (ES modules support)
- npm or yarn

### Install Dependencies

```bash
npm install
```

## Usage

### Start the Proxy

```bash
npm start
```

Or with custom options:

```bash
node src/index.js --port 8080 --log-level info
```

### Command Line Options

```bash
Options:
  -p, --port <port>           Port to listen on (default: 8080)
  -c, --ca-cert <path>       Path to CA certificate (default: ./certs/ca-cert.pem)
  -k, --ca-key <path>        Path to CA private key (default: ./certs/ca-key.pem)
  -l, --log-level <level>    Logging level: error, warn, info, debug (default: info)
  -o, --output <file>        Output file for intercepted data (default: intercepted_data.json)
  -h, --help                 Display help
  -V, --version              Display version
```

### Example

```bash
# Start proxy on port 8080
node src/index.js --port 8080

# Start with debug logging
node src/index.js --port 8080 --log-level debug

# Custom certificate paths
node src/index.js --ca-cert ./my-ca.pem --ca-key ./my-ca-key.pem
```

## Setup Instructions

### Step 1: Generate CA Certificate

The proxy will automatically create a CA certificate on first run in `./certs/ca-cert.pem`

When you first start the proxy, you'll see:
```
Creating new CA certificate...
CA certificate created: ./certs/ca-cert.pem
CA key created: ./certs/ca-key.pem
⚠️  You MUST install the CA certificate in your client's trust store!
```

### Step 2: Install CA Certificate

**On macOS:**
```bash
# Option 1: Use the install script
./install_ca.sh

# Option 2: Manual installation
# Open Keychain Access
open /Applications/Utilities/Keychain\ Access.app

# Import the CA certificate
# File -> Import Items -> Select ./certs/ca-cert.pem

# Double-click the imported certificate
# Expand "Trust" section
# Set "When using this certificate" to "Always Trust"
```

**On Linux:**
```bash
# Copy to system trust store (requires sudo)
sudo cp certs/ca-cert.pem /usr/local/share/ca-certificates/mitm-proxy-ca.crt
sudo update-ca-certificates
```

**On Windows:**
1. Double-click `certs/ca-cert.pem`
2. Click "Install Certificate"
3. Select "Current User" or "Local Machine"
4. Select "Place all certificates in the following store"
5. Click "Browse" and select "Trusted Root Certification Authorities"
6. Click "Next" and "Finish"

**On Mobile Devices:**
- Android: Settings → Security → Install from storage → Select `ca-cert.pem`
- iOS: Settings → General → About → Certificate Trust Settings → Enable trust

### Step 3: Configure Client

**Browser Proxy Settings:**
- HTTP Proxy: `127.0.0.1:8080`
- HTTPS Proxy: `127.0.0.1:8080`

**Chrome/Edge:**

⚠️ **Important**: The `--proxy-server` flag only affects the specific Chrome window you launch with this command. It does NOT change Chrome's permanent settings. Other Chrome windows will NOT use the proxy.

```bash
# Launch with proxy (only affects this Chrome instance)
google-chrome --proxy-server="http://127.0.0.1:8080"

# For testing, also disable proxy bypass list:
google-chrome --proxy-server="http://127.0.0.1:8080" \
  --disable-features=ProxyBypassList \
  --user-data-dir=/tmp/chrome-proxy-test
```

**Alternative: Configure Chrome Settings (affects all Chrome windows):**
1. Open Chrome Settings → Advanced → System
2. Click "Open your computer's proxy settings"
3. Configure proxy in macOS System Preferences → Network → Advanced → Proxies
4. Set HTTP/HTTPS proxy to `127.0.0.1:8080`
5. **Note**: This affects ALL Chrome windows and other applications

**Firefox:**
1. Settings → Network Settings → Manual proxy configuration
2. HTTP Proxy: `127.0.0.1`, Port: `8080`
3. Check "Use this proxy server for all protocols"

**Command Line (curl):**
```bash
curl --proxy http://127.0.0.1:8080 https://example.com
```

**Environment Variables:**
```bash
export http_proxy=http://127.0.0.1:8080
export https_proxy=http://127.0.0.1:8080

# Test
curl https://example.com
```

**Mobile Devices:**
- Configure WiFi proxy settings to point to your computer's IP and port 8080
- Install CA certificate on the device

## Features

- ✅ HTTPS interception with dynamic certificate generation
- ✅ HTTP request/response logging
- ✅ SSL/TLS tunnel interception
- ✅ Request/response parsing and analysis
- ✅ JSON export of intercepted data
- ✅ Support for multiple concurrent connections
- ✅ Colored console logging with Winston
- ✅ Graceful shutdown handling
- ✅ CLI interface with Commander

## Project Structure

```
mim/
├── src/
│   ├── index.js              # Main entry point (CLI)
│   ├── proxy.js              # Core proxy server
│   ├── certGenerator.js      # Certificate generation (node-forge)
│   ├── httpParser.js         # HTTP request/response parsing
│   └── logger.js             # Winston logger configuration
├── docs/
│   ├── flow-diagrams.md      # Detailed flow diagrams
│   ├── certificate-flow.md   # Certificate validation process
│   └── mitm-scenarios.md    # Success/failure scenarios
├── certs/
│   ├── ca-cert.pem          # CA certificate (install this!)
│   ├── ca-key.pem           # CA private key (keep secret!)
│   └── generated/           # Generated certificates per domain
├── examples/
│   └── usage.js             # Usage examples
├── package.json             # Node.js dependencies
├── .gitignore              # Git ignore rules
└── README.md               # This file
```

## Dependencies

### Core Dependencies
- **node-forge** - Cryptography library for certificate generation
- **winston** - Logging framework
- **commander** - CLI argument parsing
- **chalk** - Terminal colors

### Built-in Node.js Modules
- **net** - TCP socket handling
- **tls** - SSL/TLS connections
- **fs** - File system operations
- **crypto** - Cryptographic operations

## Documentation

Detailed documentation is available in the `docs/` directory:

- **[Flow Diagrams](docs/flow-diagrams.md)** - Visual diagrams showing how MITM works
- **[Certificate Flow](docs/certificate-flow.md)** - Certificate validation process
- **[MITM Scenarios](docs/mitm-scenarios.md)** - When MITM succeeds and fails

## Security Notes

1. **Keep CA private key secure**: `certs/ca-key.pem` must remain private
2. **Use only on trusted networks**: Don't run on public networks
3. **Remove CA certificate after testing**: Uninstall from trust store when done
4. **Don't commit certificates**: `certs/` is in `.gitignore`

## Limitations

### Certificate Pinning

**What is Certificate Pinning?**
Certificate pinning is a security feature where an application expects a specific certificate (or certificate chain) for a domain. If the certificate doesn't match, the connection is rejected even if the certificate is technically valid.

**Why Google Sometimes Loads Partially, Then Fails:**

1. **Mixed Resources**: Google pages load resources from many subdomains:
   - `www.google.com` - Main page (uses pinning)
   - `www.googleapis.com` - APIs (uses pinning)
   - `ssl.gstatic.com` - Static assets (may not use pinning)
   - `fonts.googleapis.com` - Fonts (may not use pinning)

2. **Partial Success**: Some non-pinned resources may load successfully, making it appear the page is loading

3. **Critical Failure**: When Chrome tries to load pinned resources (main page, APIs), it detects the certificate mismatch and rejects the connection

4. **Result**: Chrome shows `ERR_EMPTY_RESPONSE` because critical resources failed, even though some assets may have loaded

**This is Expected Behavior**: The proxy logs will show warnings for pinned domains. Some connections may succeed initially, but Chrome will eventually detect pinning and close connections.

**Sites with Certificate Pinning** (will fail with MITM):
- Google services (google.com, gmail.com, youtube.com, googleapis.com)
- Facebook, Twitter/X, Instagram
- Apple services (apple.com, icloud.com)
- Many banking and financial apps
- WhatsApp, Signal, and other secure messaging apps

**Recommended test sites** (these work with MITM):
- `https://example.com` - Simple test site
- `https://httpbin.org` - Shows request details and works great for testing
- `https://www.wikipedia.org` - Wikipedia (usually works)
- `https://www.reddit.com` - Reddit (usually works)

### Other Limitations

- **HSTS**: Some sites may prevent interception due to HSTS
- **Client validation**: Sophisticated clients may detect MITM
- **Performance**: Adds latency due to SSL termination
- **TLS 1.3**: Full support depends on Node.js TLS implementation

## Troubleshooting

### Certificate warnings

**Problem:** Browser shows "Certificate not trusted" warning

**Solution:**
- Ensure CA certificate is installed in trust store
- Check that certificate is set to "Always Trust" (macOS)
- Verify certificate file is valid: `openssl x509 -in certs/ca-cert.pem -text`

### Connection refused

**Problem:** Cannot connect to proxy

**Solution:**
- Check that proxy is running: `lsof -i :8080`
- Verify firewall allows connections
- Ensure correct port is configured
- Check proxy logs for errors

### HTTPS not intercepted

**Problem:** HTTPS traffic not being intercepted

**Solution:**
- Verify proxy is configured correctly in client
- Check that CA certificate is trusted
- Some apps may bypass system proxy (mobile apps)
- Verify CONNECT requests are being received (check logs)

### Certificate generation errors

**Problem:** Certificate generation fails

**Solution:**
- Check file permissions on `certs/` directory
- Ensure `node-forge` is installed: `npm install`
- Check disk space availability
- Review error logs for specific issues

## Examples

### Basic Usage

```bash
# Start proxy
npm start

# In another terminal, test with curl
curl --proxy http://127.0.0.1:8080 https://httpbin.org/get
```

### Intercept Browser Traffic

```bash
# Start proxy
node src/index.js --port 8080 --log-level debug

# Launch Chrome with proxy (only this window uses proxy)
google-chrome --proxy-server="http://127.0.0.1:8080" \
  --disable-features=ProxyBypassList \
  --user-data-dir=/tmp/chrome-proxy-test

# Browse to any HTTPS site (NOT localhost - Chrome bypasses proxy for localhost)
# Visit: https://example.com or https://httpbin.org/get
# Watch intercepted traffic in proxy console
```

**Note**: The `--proxy-server` flag only affects this specific Chrome window. Other Chrome windows will NOT use the proxy unless you launch them with the same flag or configure system-wide proxy settings.

⚠️ **Important**: Google and other major sites use certificate pinning, which prevents MITM interception.

**Why Google Sometimes Loads Partially:**
- Google pages load resources from many subdomains
- Some subdomains (like static assets) may not use pinning and load successfully
- Critical resources (main page, APIs) use pinning and fail
- Chrome shows `ERR_EMPTY_RESPONSE` when critical resources fail, even if some assets loaded

**Reduced Logging**: The proxy automatically reduces verbose error logging for known certificate-pinned domains (Google, Facebook, Twitter, etc.) to keep logs clean. Use `--log-level debug` to see all connection attempts and pinning rejections.

**Recommended Test Sites** (work with MITM):
- `https://example.com` - Simple test site
- `https://httpbin.org/get` - Shows request details (best for testing)
- `https://www.wikipedia.org` - Wikipedia (usually works)
- `https://www.reddit.com` - Reddit (usually works)

### Save Intercepted Data

```bash
# Start proxy with custom output file
node src/index.js --output my_intercepted_data.json

# Make requests through proxy
# On shutdown (Ctrl+C), data is saved to my_intercepted_data.json
```

## When MITM Works vs Fails

### ✅ MITM Succeeds When:
- CA certificate is installed in trust store
- Target application doesn't use certificate pinning
- User accepts certificate warnings (if CA not installed)
- HTTP traffic (no encryption needed)

### ❌ MITM Fails When:
- Certificate pinning is enabled
- CA certificate not trusted and user rejects
- Certificate validation errors
- Application-level security checks
- HSTS with strict enforcement

See [`docs/mitm-scenarios.md`](docs/mitm-scenarios.md) for detailed scenarios.

## Legal Disclaimer

By using this tool, you agree that:
- You will only use it for authorized testing
- You understand the legal implications
- You take full responsibility for your actions
- The authors are not responsible for misuse

## License

This tool is provided for educational purposes. Use at your own risk.

## Contributing

This is an educational project. Contributions that improve documentation, add examples, or fix bugs are welcome. Please ensure all code follows security best practices.

## References

- [TLS/SSL Documentation](https://nodejs.org/api/tls.html)
- [node-forge Documentation](https://github.com/digitalbazaar/forge)
- [Certificate Pinning](https://owasp.org/www-community/controls/Certificate_and_Public_Key_Pinning)
- [HSTS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security)
