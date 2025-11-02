import net from 'net';
import tls from 'tls';
import fs from 'fs';
import { CertificateGenerator } from './certGenerator.js';
import { HTTPParser } from './httpParser.js';
import logger from './logger.js';

/**
 * MITM Proxy Server
 * Intercepts HTTPS traffic by acting as a proxy between client and server
 */
export class MITMProxy {
  constructor(options = {}) {
    this.listenPort = options.port || 8080;
    this.caCertPath = options.caCertPath || './certs/ca-cert.pem';
    this.caKeyPath = options.caKeyPath || './certs/ca-key.pem';
    this.certGenerator = new CertificateGenerator(this.caCertPath, this.caKeyPath);
    this.httpParser = new HTTPParser();
    this.interceptedData = [];
    this.server = null;
    this.activeConnections = new Set(); // Track active connections
    
    // Domains known to use certificate pinning (will fail with MITM)
    this.pinnedDomains = [
      'google.com',
      'googleapis.com',
      'googleusercontent.com',
      'gstatic.com',
      'gmail.com',
      'youtube.com',
      'facebook.com',
      'twitter.com',
      'x.com',
      'instagram.com',
      'whatsapp.com',
      'apple.com',
      'icloud.com'
    ];
  }
  
  /**
   * Check if a domain uses certificate pinning
   */
  isPinnedDomain(host) {
    return this.pinnedDomains.some(domain => host.includes(domain));
  }
  
  start() {
    return new Promise((resolve, reject) => {
      this.server = net.createServer((clientSocket) => {
        const clientAddr = `${clientSocket.remoteAddress}:${clientSocket.remotePort}`;
        logger.info(`🔌 New connection from ${clientAddr}`);
        
        // Track this connection
        this.activeConnections.add(clientSocket);
        
        // Remove from tracking when connection closes
        clientSocket.on('close', () => {
          this.activeConnections.delete(clientSocket);
        });
        
        clientSocket.on('error', () => {
          this.activeConnections.delete(clientSocket);
        });
        
        this.handleClient(clientSocket, clientAddr).catch((err) => {
          logger.error(`Error handling client ${clientAddr}: ${err.message}`);
        });
      });
      
      this.server.on('error', (err) => {
        logger.error(`Server error: ${err.message}`);
        reject(err);
      });
      
      this.server.listen(this.listenPort, '0.0.0.0', () => {
        logger.info(`MITM Proxy listening on port ${this.listenPort}`);
        logger.info(`Configure your client to use proxy: 127.0.0.1:${this.listenPort}`);
        logger.warn('⚠️  Install CA certificate in client\'s trust store for HTTPS interception');
        if (logger.level === 'info') {
          logger.info('ℹ️  Note: Google/Facebook/etc. use certificate pinning - connection failures are expected');
          logger.info('   These errors are logged at DEBUG level to reduce noise');
        }
        resolve();
      });
    });
  }
  
  async handleClient(clientSocket, clientAddr) {
    try {
      // Set timeout for initial data
      clientSocket.setTimeout(10000);
      
      const data = await this.readSocketData(clientSocket, 4096);
      if (!data || data.length === 0) {
        logger.debug(`Empty data from ${clientAddr}, closing connection`);
        clientSocket.end();
        return;
      }
      
      // Log raw request for debugging
      const requestPreview = data.toString('utf8', 0, Math.min(200, data.length));
      logger.debug(`Raw request from ${clientAddr}: ${requestPreview.substring(0, 100)}...`);
      
      // Check if it's HTTP CONNECT (HTTPS proxy request)
      if (data.toString('utf8', 0, Math.min(7, data.length)) === 'CONNECT') {
        await this.handleHTTPSConnect(clientSocket, data, clientAddr);
      } else {
        // Regular HTTP request
        await this.handleHTTPRequest(clientSocket, data, clientAddr);
      }
    } catch (err) {
      logger.error(`Error handling client ${clientAddr}: ${err.message}`);
      try {
        clientSocket.end();
      } catch (e) {
        // Ignore
      }
    }
  }
  
  async handleHTTPSConnect(clientSocket, connectRequest, clientAddr) {
    let serverSocket = null;
    let clientTLS = null;
    let serverTLS = null;
    
    try {
      // Parse CONNECT request: CONNECT example.com:443 HTTP/1.1
      const text = connectRequest.toString('utf8');
      const lines = text.split('\r\n');
      const connectLine = lines[0];
      const parts = connectLine.split(/\s+/);
      
      if (parts.length < 2) {
        clientSocket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        clientSocket.end();
        return;
      }
      
      const hostPort = parts[1];
      let host, port;
      
      if (hostPort.includes(':')) {
        [host, port] = hostPort.split(':');
        port = parseInt(port, 10);
      } else {
        host = hostPort;
        port = 443;
      }
      
      // Reduce verbosity for pinned domains
      if (this.isPinnedDomain(host)) {
        logger.debug(`🔒 HTTPS CONNECT to ${host}:${port} (will likely fail - certificate pinning)`);
      } else {
        logger.info(`🔒 HTTPS CONNECT request to ${host}:${port} from ${clientAddr}`);
      }
      
      // Connect to the actual server
      serverSocket = await this.connectToServer(host, port);
      
      // Establish TLS connection with server
      serverTLS = await this.establishTLSToServer(serverSocket, host);
      
      // Generate certificate for this host
      const { certPath, keyPath } = this.certGenerator.generateCertificate(host);
      const cert = fs.readFileSync(certPath);
      const key = fs.readFileSync(keyPath);
      
      // Set up TLS server BEFORE sending 200
      // This ensures TLS socket is ready when Chrome sends handshake
      const tlsServerOptions = {
        key: key,
        cert: cert,
        rejectUnauthorized: false
      };
      
      // Send 200 Connection Established first
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      
      // Create TLS socket - it will handle the handshake
      // Chrome sends TLS handshake immediately after 200
      clientTLS = await new Promise((resolve, reject) => {
        const secureSocket = new tls.TLSSocket(clientSocket, {
          isServer: true,
          key: key,
          cert: cert,
          rejectUnauthorized: false
        });
        
        let resolved = false;
        const doResolve = () => {
          if (!resolved) {
            resolved = true;
            resolve(secureSocket);
          }
        };
        
        // Success - handshake completed
        secureSocket.on('secureConnect', () => {
          logger.debug(`TLS handshake completed for ${host}`);
          doResolve();
        });
        
        // Error handling
        secureSocket.on('error', (err) => {
          const errorMsg = err.message || err.toString();
          
          // Certificate errors - Chrome will show warning but might proceed
          if (errorMsg.includes('certificate') || 
              errorMsg.includes('alert') || 
              errorMsg.includes('unknown') ||
              errorMsg.includes('SSL routines')) {
            logger.debug(`TLS certificate issue for ${host} (expected): ${errorMsg}`);
            // Give Chrome time to process - connection might still work
            setTimeout(() => {
              if (!resolved && secureSocket && !secureSocket.destroyed) {
                logger.debug(`Proceeding with TLS for ${host} despite certificate warning`);
                doResolve();
              } else if (!resolved) {
                reject(err);
              }
            }, 1000);
          } else if (!resolved) {
            logger.error(`TLS error for ${host}: ${errorMsg}`);
            reject(err);
          }
        });
        
        // If socket becomes readable, handshake is progressing
        secureSocket.once('readable', () => {
          if (!resolved) {
            logger.debug(`TLS readable for ${host} - handshake in progress`);
            setTimeout(() => doResolve(), 300);
          }
        });
        
        // If data arrives, connection is working
        secureSocket.once('data', () => {
          if (!resolved) {
            logger.debug(`TLS data received for ${host} - connection working`);
            doResolve();
          }
        });
        
        // Timeout - proceed if socket exists
        setTimeout(() => {
          if (!resolved) {
            if (secureSocket && !secureSocket.destroyed) {
              logger.debug(`TLS timeout for ${host} - proceeding`);
              doResolve();
            } else {
              reject(new Error(`TLS handshake failed for ${host}`));
            }
          }
        }, 4000);
      });
      
      // Check if this is a pinned domain - warn but proceed
      if (this.isPinnedDomain(host)) {
        logger.warn(`⚠️  SSL tunnel established for ${host}, but certificate pinning may cause Chrome to reject this connection`);
        logger.warn(`   Some resources may load (non-pinned subdomains), but pinned resources will fail`);
      } else {
        logger.info(`✅ SSL tunnel established for ${host} - Traffic is being intercepted!`);
      }
      
      // Intercept and relay traffic
      await this.interceptSSLTunnel(clientTLS, serverTLS, host);
      
    } catch (err) {
      const errorMsg = err.message || err.toString();
      
      // Certificate errors are expected when CA not trusted
      // Chrome will show warning and might reconnect
      if (errorMsg.includes('certificate') || 
          errorMsg.includes('alert') || 
          errorMsg.includes('unknown') ||
          errorMsg.includes('SSL routines')) {
        logger.info(`Certificate rejected by client (expected if CA not trusted): ${errorMsg}`);
        logger.info('Chrome will show certificate warning. If user accepts, connection will retry.');
      } else {
        // Reduce verbosity for pinned domains
        if (this.isPinnedDomain(host)) {
          // Only log once per domain type, keep it minimal
          if (errorMsg.includes('timeout')) {
            logger.debug(`⏱️  Timeout for ${host} (expected - certificate pinning prevents MITM)`);
          } else {
            logger.debug(`⚠️  ${host} uses certificate pinning - connection failed (expected)`);
          }
        } else {
          logger.error(`❌ Error handling HTTPS CONNECT to ${host}: ${errorMsg}`);
          if (logger.level === 'debug') {
            logger.error(`   Stack: ${err.stack || 'No stack trace'}`);
          }
        }
      }
      
      try {
        // Handle error responses differently for pinned domains
        if (this.isPinnedDomain(host)) {
          // For pinned domains, Chrome will detect pinning and show its own error
          // We don't need to send 502 - just close gracefully
          // Chrome's pinning detection happens during TLS handshake
          if (!clientSocket.destroyed && !errorMsg.includes('certificate') && !errorMsg.includes('alert')) {
            // Connection failed before TLS - send informative error
            const errorBody = `<!DOCTYPE html>
<html>
<head><title>Certificate Pinning Detected</title></head>
<body>
<h1>MITM Proxy: Certificate Pinning Detected</h1>
<p><strong>${host}</strong> uses certificate pinning, which prevents MITM interception.</p>
<p>This is expected behavior - Chrome will show its own error (ERR_EMPTY_RESPONSE or similar).</p>
<p><small>Some resources from this domain may load (non-pinned subdomains), but pinned resources will fail.</small></p>
</body>
</html>`;
            clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n');
            clientSocket.write('Content-Type: text/html\r\n');
            clientSocket.write(`Content-Length: ${Buffer.byteLength(errorBody)}\r\n`);
            clientSocket.write('Connection: close\r\n\r\n');
            clientSocket.write(errorBody);
          }
        } else {
          // For non-pinned domains, send standard 502 if not a certificate error
          if (!errorMsg.includes('certificate') && !errorMsg.includes('alert')) {
            if (!clientSocket.destroyed) {
              clientSocket.write('HTTP/1.1 502 Bad Gateway\r\n');
              clientSocket.write('Connection: close\r\n\r\n');
            }
          }
        }
        if (!clientSocket.destroyed) {
          clientSocket.end();
        }
      } catch (e) {
        logger.debug(`Cleanup error: ${e.message}`);
      }
    } finally {
      // Cleanup
      try {
        if (clientTLS) clientTLS.destroy();
        if (serverTLS) serverTLS.destroy();
        if (serverSocket) serverSocket.destroy();
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  }
  
  connectToServer(host, port) {
    return new Promise((resolve, reject) => {
      const socket = new net.Socket();
      socket.setTimeout(10000);
      
      socket.on('connect', () => {
        logger.debug(`Connected to server ${host}:${port}`);
        resolve(socket);
      });
      
      socket.on('error', (err) => {
        if (this.isPinnedDomain(host)) {
          logger.debug(`Failed to connect to ${host}:${port} - ${err.message} (expected - certificate pinning)`);
        } else {
          logger.error(`Failed to connect to ${host}:${port} - ${err.message}`);
        }
        reject(err);
      });
      
      socket.on('timeout', () => {
        if (this.isPinnedDomain(host)) {
          // Reduce verbosity for pinned domains - timeouts are expected
          logger.debug(`Connection timeout to ${host}:${port} (expected - certificate pinning)`);
        } else {
          logger.error(`Connection timeout to ${host}:${port}`);
        }
        socket.destroy();
        reject(new Error(`Connection timeout to ${host}:${port}`));
      });
      
      logger.debug(`Connecting to server ${host}:${port}...`);
      socket.connect(port, host);
    });
  }
  
  establishTLSToServer(socket, hostname) {
    return new Promise((resolve, reject) => {
      logger.debug(`Establishing TLS connection to ${hostname}...`);
      const tlsSocket = tls.connect({
        socket: socket,
        servername: hostname,
        rejectUnauthorized: false // We're intercepting, so we don't verify
      }, () => {
        logger.debug(`TLS connection to ${hostname} established`);
        resolve(tlsSocket);
      });
      
      tlsSocket.on('error', (err) => {
        if (this.isPinnedDomain(hostname)) {
          logger.debug(`TLS error connecting to ${hostname}: ${err.message} (expected - certificate pinning)`);
        } else {
          logger.error(`TLS error connecting to ${hostname}: ${err.message}`);
        }
        reject(err);
      });
      
      // Set timeout for TLS handshake
      const handshakeTimeout = setTimeout(() => {
        if (this.isPinnedDomain(hostname)) {
          logger.debug(`TLS handshake timeout for ${hostname} (expected - certificate pinning)`);
        } else {
          logger.error(`TLS handshake timeout for ${hostname}`);
        }
        tlsSocket.destroy();
        reject(new Error(`TLS handshake timeout for ${hostname}`));
      }, 10000);
      
      tlsSocket.once('secureConnect', () => {
        clearTimeout(handshakeTimeout);
      });
    });
  }
  
  establishTLSToClient(socket, cert, key) {
    return new Promise((resolve, reject) => {
      // Create secure context
      const secureContext = tls.createSecureContext({
        cert: cert,
        key: key
      });
      
      // Pause the socket to prevent data loss
      // TLS socket will resume it when ready
      socket.pause();
      
      // Create TLS socket wrapper
      // It will automatically handle TLS handshake from underlying socket
      const secureSocket = new tls.TLSSocket(socket, {
        isServer: true,
        secureContext: secureContext,
        rejectUnauthorized: false
      });
      
      // Resume socket - TLS socket will now process data
      socket.resume();
      
      let resolved = false;
      const resolveOnce = (value) => {
        if (!resolved) {
          resolved = true;
          resolve(value);
        }
      };
      
      // Handle successful TLS handshake
      secureSocket.on('secureConnect', () => {
        logger.debug(`TLS handshake completed for client`);
        resolveOnce(secureSocket);
      });
      
      // Handle TLS errors
      secureSocket.on('error', (err) => {
        const errorMsg = err.message || err.toString();
        
        // Certificate/handshake errors - Chrome might still proceed
        if (errorMsg.includes('certificate') || 
            errorMsg.includes('alert') || 
            errorMsg.includes('unknown') ||
            errorMsg.includes('SSL routines') ||
            errorMsg.includes('handshake') ||
            errorMsg.includes('ECONNRESET')) {
          logger.debug(`TLS issue (may be recoverable): ${errorMsg}`);
          
          // Wait briefly - connection might still work
          setTimeout(() => {
            if (!resolved && secureSocket && !secureSocket.destroyed) {
              logger.debug('TLS connection proceeding despite error');
              resolveOnce(secureSocket);
            } else if (!resolved) {
              reject(err);
            }
          }, 300);
        } else {
          // Other errors
          if (!resolved) {
            logger.error(`TLS error: ${errorMsg}`);
            reject(err);
          }
        }
      });
      
      // Set timeout - resolve if socket is still usable
      const handshakeTimeout = setTimeout(() => {
        if (!resolved) {
          if (secureSocket && !secureSocket.destroyed) {
            logger.debug('TLS handshake timeout - proceeding anyway');
            resolveOnce(secureSocket);
          } else {
            reject(new Error('TLS handshake timeout'));
          }
        }
      }, 5000);
      
      // Clear timeout on success
      secureSocket.once('secureConnect', () => {
        clearTimeout(handshakeTimeout);
      });
      
      // If socket becomes readable, handshake progressing
      secureSocket.once('readable', () => {
        clearTimeout(handshakeTimeout);
      });
    });
  }
  
  async interceptSSLTunnel(clientTLS, serverTLS, host) {
    const isPinned = this.isPinnedDomain(host);
    
    // Forward data bidirectionally
    const setupForwarding = (source, dest, direction) => {
      source.on('data', (data) => {
        // Try to parse HTTP requests/responses
        try {
          if (direction === 'client_to_server') {
            const parsed = this.httpParser.parseRequest(data);
            if (parsed) {
              this.logIntercepted('request', host, parsed);
            }
          } else {
            const parsed = this.httpParser.parseResponse(data);
            if (parsed) {
              this.logIntercepted('response', host, parsed);
            }
          }
        } catch (e) {
          // If not HTTP, log raw data size
          this.logIntercepted('data', host, {
            direction,
            size: data.length,
            hexPreview: data.slice(0, 100).toString('hex')
          });
        }
        
        if (dest && !dest.destroyed) {
          try {
            dest.write(data);
          } catch (writeErr) {
            logger.debug(`Write error (${direction}): ${writeErr.message}`);
          }
        }
      });
      
      source.on('end', () => {
        logger.debug(`Connection ended (${direction}) for ${host}`);
        if (dest && !dest.destroyed) {
          dest.end();
        }
      });
      
      source.on('error', (err) => {
        const errorMsg = err.message || err.toString();
        // For pinned domains, client-side errors are expected (certificate pinning detection)
        if (direction === 'client_to_server' && isPinned) {
          logger.debug(`Client closed connection for ${host} (likely certificate pinning rejection): ${errorMsg}`);
        } else {
          logger.debug(`Forwarding error (${direction}) for ${host}: ${errorMsg}`);
        }
        if (dest && !dest.destroyed) {
          dest.destroy();
        }
      });
      
      source.on('close', () => {
        logger.debug(`Connection closed (${direction}) for ${host}`);
      });
    };
    
    // Set up bidirectional forwarding
    setupForwarding(clientTLS, serverTLS, 'client_to_server');
    setupForwarding(serverTLS, clientTLS, 'server_to_client');
    
    // Wait for either connection to close
    await new Promise((resolve) => {
      const cleanup = () => {
        clientTLS.removeListener('close', cleanup);
        serverTLS.removeListener('close', cleanup);
        resolve();
      };
      clientTLS.once('close', cleanup);
      serverTLS.once('close', cleanup);
    });
  }
  
  async handleHTTPRequest(clientSocket, requestData, clientAddr) {
    try {
      const parsed = this.httpParser.parseRequest(requestData);
      if (parsed) {
        const host = parsed.host || 'unknown';
        const method = parsed.method || 'UNKNOWN';
        const path = parsed.path || '/';
        logger.info(`🌐 HTTP ${method} ${host}${path} from ${clientAddr}`);
        this.logIntercepted('request', host, parsed);
      } else {
        logger.debug(`Could not parse HTTP request from ${clientAddr}`);
      }
      
      // Forward to actual server
      const text = requestData.toString('utf8');
      const lines = text.split('\r\n');
      const firstLine = lines[0];
      
      if (firstLine.startsWith('GET') || firstLine.startsWith('POST') ||
          firstLine.startsWith('PUT') || firstLine.startsWith('DELETE')) {
        // Extract host from headers
        let host = null;
        let port = 80;
        
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].toLowerCase();
          if (line.startsWith('host:')) {
            const hostPort = line.split(':')[1].trim();
            if (hostPort.includes(':')) {
              [host, port] = hostPort.split(':');
              port = parseInt(port, 10);
            } else {
              host = hostPort;
            }
            break;
          }
        }
        
        if (host) {
          // Connect to server
          const serverSocket = await this.connectToServer(host, port);
          serverSocket.write(requestData);
          
          // Forward response
          serverSocket.on('data', (data) => {
            clientSocket.write(data);
            
            // Parse and log response
            const parsedResp = this.httpParser.parseResponse(data);
            if (parsedResp) {
              this.logIntercepted('response', host, parsedResp);
            }
          });
          
          serverSocket.on('end', () => {
            clientSocket.end();
          });
          
          serverSocket.on('error', (err) => {
            logger.error(`Server socket error: ${err.message}`);
            clientSocket.end();
          });
          
          clientSocket.on('error', () => {
            serverSocket.destroy();
          });
        } else {
          clientSocket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
          clientSocket.end();
        }
      } else {
        clientSocket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        clientSocket.end();
      }
    } catch (err) {
      logger.error(`Error handling HTTP request: ${err.message}`);
      try {
        clientSocket.write('HTTP/1.1 500 Internal Server Error\r\n\r\n');
        clientSocket.end();
      } catch (e) {
        // Ignore
      }
    }
  }
  
  logIntercepted(type, host, data) {
    const entry = {
      timestamp: new Date().toISOString(),
      type,
      host,
      data
    };
    
    this.interceptedData.push(entry);
    
    // Print summary
    if (type === 'request') {
      const method = data.method || 'UNKNOWN';
      const path = data.path || '/';
      logger.info(`📥 REQUEST: ${method} ${host}${path}`);
      if (data.headers && Object.keys(data.headers).length > 0) {
        logger.debug(`   Headers: ${JSON.stringify(data.headers)}`);
      }
    } else if (type === 'response') {
      const status = data.status || 'UNKNOWN';
      logger.info(`📤 RESPONSE: ${host} - ${status}`);
    } else {
      const direction = data.direction || 'unknown';
      const size = data.size || 0;
      logger.info(`📊 DATA: ${direction} - ${size} bytes`);
    }
  }
  
  saveInterceptedData(filename = 'intercepted_data.json') {
    fs.writeFileSync(filename, JSON.stringify(this.interceptedData, null, 2));
    logger.info(`Intercepted data saved to ${filename}`);
  }
  
  stop() {
    return new Promise((resolve) => {
      if (this.server) {
        // Close all active connections first
        const connectionCount = this.activeConnections.size;
        if (connectionCount > 0) {
          logger.debug(`Closing ${connectionCount} active connection(s)`);
          for (const socket of this.activeConnections) {
            try {
              socket.destroy();
            } catch (e) {
              // Ignore errors when destroying sockets
            }
          }
          this.activeConnections.clear();
        }
        
        // Close server
        this.server.close(() => {
          logger.info('Proxy server stopped');
          resolve();
        });
        
        // Timeout - force exit if server doesn't close in 2 seconds
        setTimeout(() => {
          logger.info('Forcing shutdown...');
          resolve();
        }, 2000);
      } else {
        resolve();
      }
    });
  }
}

// Helper function to read socket data
function readSocketData(socket, maxSize) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timeout waiting for data'));
    }, 10000);
    
    socket.once('data', (data) => {
      clearTimeout(timeout);
      resolve(data);
    });
    
    socket.once('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

// Add method to MITMProxy class
MITMProxy.prototype.readSocketData = readSocketData;

