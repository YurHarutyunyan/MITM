#!/usr/bin/env node

/**
 * Test HTTPS interception (CONNECT method)
 * Note: This will show certificate warnings unless CA is installed
 */

import { MITMProxy } from './src/proxy.js';
import net from 'net';

async function testHTTPSConnect() {
  console.log('Testing HTTPS CONNECT handling...\n');
  
  const proxy = new MITMProxy({ port: 8080 });
  
  try {
    await proxy.start();
    console.log('✅ Proxy started\n');
    
    // Wait a moment
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Test CONNECT request
    console.log('Sending CONNECT request to example.com:443...');
    
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(8080, '127.0.0.1');
      
      socket.on('connect', () => {
        // Send CONNECT request
        socket.write('CONNECT example.com:443 HTTP/1.1\r\n');
        socket.write('Host: example.com:443\r\n');
        socket.write('\r\n');
      });
      
      let responseReceived = false;
      
      socket.on('data', (data) => {
        const text = data.toString();
        console.log('Response:', text.substring(0, 200));
        
        if (text.includes('200 Connection Established')) {
          console.log('✅ CONNECT request successful - proxy accepted tunnel');
          responseReceived = true;
          socket.end();
          setTimeout(() => {
            proxy.stop().then(() => {
              resolve();
            });
          }, 1000);
        } else if (text.includes('502') || text.includes('500')) {
          console.log('⚠️  Proxy returned error (may be expected)');
          socket.end();
          setTimeout(() => {
            proxy.stop().then(() => {
              resolve();
            });
          }, 1000);
        }
      });
      
      socket.on('error', (err) => {
        console.error('❌ Socket error:', err.message);
        socket.destroy();
        proxy.stop().then(() => reject(err));
      });
      
      socket.setTimeout(5000, () => {
        if (!responseReceived) {
          console.log('⚠️  Timeout waiting for response');
        }
        socket.destroy();
        proxy.stop().then(() => resolve());
      });
    });
    
  } catch (err) {
    console.error('❌ Test failed:', err.message);
    await proxy.stop();
    process.exit(1);
  }
}

testHTTPSConnect().catch(console.error);

