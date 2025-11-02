#!/bin/bash

# Test script to verify Chrome proxy interception
# This script helps diagnose if Chrome is using the proxy correctly

echo "🔍 Chrome Proxy Test Diagnostic"
echo "================================"
echo ""

# Check if proxy is running
echo "1. Checking if proxy is running on port 8080..."
if lsof -i :8080 | grep -q LISTEN; then
    echo "   ✅ Proxy is running"
    lsof -i :8080 | grep LISTEN
else
    echo "   ❌ Proxy is NOT running!"
    echo "   Start it with: node src/index.js --port 8080 --log-level debug"
    exit 1
fi

echo ""
echo "2. Checking active proxy connections..."
CONNECTIONS=$(lsof -i :8080 | grep ESTABLISHED | wc -l | tr -d ' ')
if [ "$CONNECTIONS" -gt 0 ]; then
    echo "   ✅ Found $CONNECTIONS active connection(s)"
    lsof -i :8080 | grep ESTABLISHED
else
    echo "   ⚠️  No active connections (Chrome might not be using proxy)"
fi

echo ""
echo "3. Testing direct HTTPS request through proxy..."
echo "   Running: curl --proxy http://127.0.0.1:8080 https://httpbin.org/get"
echo ""
curl -v --proxy http://127.0.0.1:8080 https://httpbin.org/get 2>&1 | head -20

echo ""
echo "4. Checking for CA certificate..."
if [ -f "./certs/ca-cert.pem" ]; then
    echo "   ✅ CA certificate exists"
    echo "   📋 Certificate info:"
    openssl x509 -in ./certs/ca-cert.pem -noout -subject -issuer 2>/dev/null || echo "   ⚠️  Could not read certificate"
else
    echo "   ❌ CA certificate not found at ./certs/ca-cert.pem"
fi

echo ""
echo "================================"
echo "💡 Tips:"
echo "   - Run proxy with debug logging: node src/index.js --port 8080 --log-level debug"
echo "   - Chrome may bypass proxy for localhost, Chrome services, and some extensions"
echo "   - To force Chrome to use proxy, disable direct connections in Chrome settings"
echo "   - Visit a public HTTPS site (not localhost) to test interception"
echo ""
echo "   Recommended test sites:"
echo "   - https://example.com"
echo "   - https://httpbin.org/get"
echo "   - https://www.google.com"
echo ""

