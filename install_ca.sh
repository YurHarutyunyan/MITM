#!/bin/bash
# Script to help install CA certificate on macOS

echo "MITM Proxy - CA Certificate Installer"
echo "======================================"
echo ""
echo "This script helps install the CA certificate on macOS."
echo ""

CA_CERT="./certs/ca-cert.pem"

if [ ! -f "$CA_CERT" ]; then
    echo "❌ CA certificate not found at $CA_CERT"
    echo "   Please run the proxy first to generate the certificate."
    exit 1
fi

echo "Found CA certificate at $CA_CERT"
echo ""
echo "Installing certificate..."
echo ""

# Copy to Keychain
security add-trusted-cert -d -r trustRoot -k ~/Library/Keychains/login.keychain "$CA_CERT"

if [ $? -eq 0 ]; then
    echo "✅ Certificate installed successfully!"
    echo ""
    echo "To verify:"
    echo "  1. Open Keychain Access"
    echo "  2. Search for 'MITM Proxy Root CA'"
    echo "  3. Double-click and ensure 'Trust' is set to 'Always Trust'"
else
    echo "❌ Installation failed. Please install manually:"
    echo ""
    echo "Manual installation:"
    echo "  1. Open Keychain Access"
    echo "  2. File -> Import Items"
    echo "  3. Select $CA_CERT"
    echo "  4. Double-click imported certificate"
    echo "  5. Expand 'Trust' section"
    echo "  6. Set 'When using this certificate' to 'Always Trust'"
fi

