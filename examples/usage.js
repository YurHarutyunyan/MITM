/**
 * MITM Proxy Usage Examples
 * 
 * These examples demonstrate how to use the MITM proxy programmatically
 */

import { MITMProxy } from '../src/proxy.js';

// Example 1: Basic usage
async function basicExample() {
  const proxy = new MITMProxy({
    port: 8080
  });
  
  try {
    await proxy.start();
    console.log('Proxy started on port 8080');
    
    // Proxy will run until interrupted
    // Press Ctrl+C to stop
    
  } catch (err) {
    console.error('Failed to start proxy:', err);
  }
}

// Example 2: Custom configuration
async function customConfigExample() {
  const proxy = new MITMProxy({
    port: 9090,
    caCertPath: './custom-certs/ca-cert.pem',
    caKeyPath: './custom-certs/ca-key.pem'
  });
  
  // Handle graceful shutdown
  process.on('SIGINT', async () => {
    console.log('Shutting down...');
    await proxy.stop();
    proxy.saveInterceptedData('custom_output.json');
    process.exit(0);
  });
  
  await proxy.start();
}

// Example 3: Access intercepted data
async function accessInterceptedDataExample() {
  const proxy = new MITMProxy({ port: 8080 });
  
  await proxy.start();
  
  // Access intercepted data after some time
  setTimeout(() => {
    const data = proxy.interceptedData;
    console.log(`Intercepted ${data.length} requests/responses`);
    
    // Filter for specific host
    const googleRequests = data.filter(
      entry => entry.host && entry.host.includes('google.com')
    );
    console.log(`Google requests: ${googleRequests.length}`);
  }, 60000); // After 1 minute
}

// Run example
if (import.meta.url === `file://${process.argv[1]}`) {
  basicExample().catch(console.error);
}

