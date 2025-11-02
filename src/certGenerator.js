import forge from 'node-forge';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Certificate Generator for MITM Proxy
 * Generates dynamic SSL certificates for intercepted HTTPS connections
 */
export class CertificateGenerator {
  constructor(caCertPath = './certs/ca-cert.pem', caKeyPath = './certs/ca-key.pem') {
    this.caCertPath = caCertPath;
    this.caKeyPath = caKeyPath;
    this.certDir = path.join(__dirname, '../certs/generated');
    this.caCert = null;
    this.caKey = null;
    
    // Create directories
    const certsDir = path.join(__dirname, '../certs');
    if (!fs.existsSync(certsDir)) {
      fs.mkdirSync(certsDir, { recursive: true });
    }
    if (!fs.existsSync(this.certDir)) {
      fs.mkdirSync(this.certDir, { recursive: true });
    }
    
    // Load or create CA
    this.loadOrCreateCA();
  }
  
  loadOrCreateCA() {
    const caCertFullPath = path.resolve(this.caCertPath);
    const caKeyFullPath = path.resolve(this.caKeyPath);
    
    if (fs.existsSync(caCertFullPath) && fs.existsSync(caKeyFullPath)) {
      console.log('Loading existing CA certificate...');
      this.loadCA();
    } else {
      console.log('Creating new CA certificate...');
      this.createCA();
      console.log(`CA certificate created: ${this.caCertPath}`);
      console.log(`CA key created: ${this.caKeyPath}`);
      console.warn('⚠️  You MUST install the CA certificate in your client\'s trust store!');
    }
  }
  
  createCA() {
    // Generate CA key pair
    const keys = forge.pki.rsa.generateKeyPair(2048);
    this.caKey = keys.privateKey;
    
    // Create CA certificate
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytes(8));
    
    // Set certificate validity (10 years)
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 10);
    
    // Set certificate subject and issuer
    cert.setSubject([
      { name: 'countryName', value: 'US' },
      { name: 'stateOrProvinceName', value: 'MITM Proxy' },
      { name: 'localityName', value: 'Security Testing' },
      { name: 'organizationName', value: 'MITM Proxy CA' },
      { name: 'commonName', value: 'MITM Proxy Root CA' }
    ]);
    
    cert.setIssuer(cert.subject.attributes);
    
    // Set extensions
    cert.setExtensions([
      {
        name: 'basicConstraints',
        cA: true
      },
      {
        name: 'keyUsage',
        keyCertSign: true,
        cRLSign: true,
        digitalSignature: true,
        keyEncipherment: true
      },
      {
        name: 'subjectKeyIdentifier'
      }
    ]);
    
    // Sign certificate
    cert.sign(this.caKey, forge.md.sha256.create());
    
    this.caCert = cert;
    
    // Save CA certificate
    const caCertPem = forge.pki.certificateToPem(cert);
    fs.writeFileSync(path.resolve(this.caCertPath), caCertPem);
    
    // Save CA private key
    const caKeyPem = forge.pki.privateKeyToPem(this.caKey);
    fs.writeFileSync(path.resolve(this.caKeyPath), caKeyPem);
  }
  
  loadCA() {
    // Load CA certificate
    const caCertPem = fs.readFileSync(path.resolve(this.caCertPath), 'utf8');
    this.caCert = forge.pki.certificateFromPem(caCertPem);
    
    // Load CA private key
    const caKeyPem = fs.readFileSync(path.resolve(this.caKeyPath), 'utf8');
    this.caKey = forge.pki.privateKeyFromPem(caKeyPem);
  }
  
  generateCertificate(hostname) {
    const certPath = path.join(this.certDir, `${hostname.replace(/[^a-zA-Z0-9.-]/g, '_')}.pem`);
    const keyPath = path.join(this.certDir, `${hostname.replace(/[^a-zA-Z0-9.-]/g, '_')}-key.pem`);
    
    // Check if certificate already exists
    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
      return { certPath, keyPath };
    }
    
    console.log(`Generating certificate for ${hostname}...`);
    
    // Generate key pair
    const keys = forge.pki.rsa.generateKeyPair(2048);
    
    // Create certificate
    const cert = forge.pki.createCertificate();
    cert.publicKey = keys.publicKey;
    cert.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytes(8));
    
    // Set certificate validity (1 year)
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date();
    cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 1);
    
    // Set certificate subject
    cert.setSubject([
      { name: 'countryName', value: 'US' },
      { name: 'stateOrProvinceName', value: 'MITM Proxy' },
      { name: 'localityName', value: 'Security Testing' },
      { name: 'organizationName', value: 'MITM Proxy' },
      { name: 'commonName', value: hostname }
    ]);
    
    // Set issuer to CA
    cert.setIssuer(this.caCert.subject.attributes);
    
    // Subject Alternative Names
    const altNames = [
      { type: 2, value: hostname } // DNS
    ];
    
    // Add www. variant if not present
    if (!hostname.startsWith('www.')) {
      altNames.push({ type: 2, value: `www.${hostname}` });
    }
    
    // Set extensions
    cert.setExtensions([
      {
        name: 'basicConstraints',
        cA: false
      },
      {
        name: 'keyUsage',
        digitalSignature: true,
        keyEncipherment: true,
        keyAgreement: true
      },
      {
        name: 'extKeyUsage',
        serverAuth: true
      },
      {
        name: 'subjectAltName',
        altNames: altNames
      },
      {
        name: 'subjectKeyIdentifier'
      }
    ]);
    
    // Sign certificate with CA
    cert.sign(this.caKey, forge.md.sha256.create());
    
    // Save certificate
    const certPem = forge.pki.certificateToPem(cert);
    fs.writeFileSync(certPath, certPem);
    
    // Save private key
    const keyPem = forge.pki.privateKeyToPem(keys.privateKey);
    fs.writeFileSync(keyPath, keyPem);
    
    return { certPath, keyPath, cert, key: keys.privateKey };
  }
  
  getCAKey() {
    return this.caKey;
  }
  
  getCACert() {
    return this.caCert;
  }
}

